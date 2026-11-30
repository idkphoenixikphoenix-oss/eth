#!/usr/bin/env python3
"""One-way, non-destructive PostgreSQL -> D1/R2 data copy for ETH.

Requires psycopg 3, Wrangler authentication, an already-created D1 schema,
and an already-created R2 bucket. It never deletes from the source database.
"""
from __future__ import annotations

import json
import os
import subprocess
import tempfile
from datetime import date, datetime
from pathlib import Path
from typing import Any

import psycopg
from psycopg.rows import dict_row

DATABASE = os.environ["D1_DATABASE_NAME"]
BUCKET = os.environ["R2_BUCKET_NAME"]
DATABASE_URL = os.environ["NETLIFY_DATABASE_URL"]
ROOT = Path(__file__).resolve().parents[1]

TABLES: list[tuple[str, list[str], set[str], set[str]]] = [
    ("profiles", ["id","username","display_name","title","bio","status","location","accent","layout","background_url","category","skills","badges","featured","music_enabled","music_url","music_volume","visibility","account_state","joined_at","updated_at"], {"skills","badges"}, {"featured","music_enabled"}),
    ("social_links", ["id","profile_id","platform","title","url","sort_order"], set(), set()),
    ("projects", ["id","profile_id","slug","title","summary","category","status","technologies","image_url","url","repo","featured","sort_order"], {"technologies"}, {"featured"}),
    ("collections", ["id","name","description","sort_order","created_at"], set(), set()),
    ("collection_members", ["collection_id","profile_id","sort_order"], set(), set()),
    ("profile_views", ["profile_id","visitor_hash","visit_date","created_at"], set(), set()),
    ("profile_reactions", ["profile_id","member_id","kind","created_at"], set(), set()),
    ("discord_identities", ["profile_id","discord_id","username","global_name","discriminator","avatar_hash","avatar_url","verified","verification_method","linked_at","last_synced_at","presence_status","activities","presence_updated_at"], {"activities"}, {"verified"}),
    ("global_music_settings", ["id","enabled","asset_key","asset_url","volume","autoplay","updated_at","updated_by"], set(), {"enabled","autoplay"}),
    ("owner_audit_log", ["id","actor","action","target_profile_id","details","created_at"], {"details"}, set()),
    ("delegated_admins", ["email","role","permissions","granted_by","created_at"], {"permissions"}, set()),
]

def quote(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (datetime, date)):
        if isinstance(value, datetime):
            return str(round(value.timestamp() * 1000))
        return "'" + value.isoformat().replace("'", "''") + "'"
    if isinstance(value, (dict, list)):
        value = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
    if isinstance(value, memoryview):
        value = bytes(value).hex()
    if isinstance(value, bytes):
        value = value.hex()
    return "'" + str(value).replace("'", "''") + "'"

def run_d1(sql: str) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".sql", encoding="utf-8", delete=False) as handle:
        handle.write(sql)
        path = handle.name
    try:
        subprocess.run(
            ["pnpm", "exec", "wrangler", "d1", "execute", DATABASE, "--remote", f"--file={path}"],
            cwd=ROOT,
            check=True,
        )
    finally:
        Path(path).unlink(missing_ok=True)

def upload_r2(asset_id: str, content_type: str, raw: bytes) -> str:
    key = f"music/{asset_id}"
    with tempfile.NamedTemporaryFile("wb", suffix=".audio", delete=False) as handle:
        handle.write(raw)
        path = handle.name
    try:
        subprocess.run(
            ["pnpm", "exec", "wrangler", "r2", "object", "put", f"{BUCKET}/{key}", f"--file={path}", f"--content-type={content_type}", "--remote"],
            cwd=ROOT,
            check=True,
        )
    finally:
        Path(path).unlink(missing_ok=True)
    return key

def main() -> None:
    if not os.environ.get("CLOUDFLARE_API_TOKEN") or not os.environ.get("CLOUDFLARE_ACCOUNT_ID"):
        raise SystemExit("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required.")
    copied: dict[str, int] = {}
    with psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=20) as source:
        with source.cursor() as cursor:
            cursor.execute("SELECT to_regclass('public.delegated_admins') IS NOT NULL AS present")
            has_delegated_admins = bool(cursor.fetchone()["present"])
            for table, columns, json_columns, bool_columns in TABLES:
                if table == "delegated_admins" and not has_delegated_admins:
                    copied[table] = 0
                    continue
                cursor.execute(f'SELECT {", ".join(chr(34)+name+chr(34) for name in columns)} FROM "{table}"')
                rows = cursor.fetchall()
                copied[table] = len(rows)
                statements: list[str] = []
                for row in rows:
                    values: list[str] = []
                    for column in columns:
                        value = row[column]
                        if column in json_columns:
                            values.append(quote(value if value is not None else ([] if column in {"skills","badges","technologies","activities","permissions"} else {})))
                        elif column in bool_columns:
                            values.append(quote(bool(value)))
                        else:
                            values.append(quote(value))
                    statements.append(
                        f'INSERT OR IGNORE INTO "{table}" ({", ".join(chr(34)+name+chr(34) for name in columns)}) VALUES ({", ".join(values)});'
                    )
                for start in range(0, len(statements), 150):
                    run_d1("\n".join(statements[start:start + 150]))

            cursor.execute('SELECT id, file_name, content_type, data, created_at FROM "global_music_assets"')
            assets = cursor.fetchall()
            copied["global_music_assets"] = len(assets)
            statements = []
            for asset in assets:
                raw = bytes(asset["data"]) if asset["data"] is not None else b""
                if not raw:
                    raise RuntimeError(f"Music asset {asset['id']} has no database bytes; resolve it manually before migration.")
                object_key = upload_r2(str(asset["id"]), str(asset["content_type"]), raw)
                statements.append(
                    'INSERT OR IGNORE INTO "global_music_assets" '
                    '("id","file_name","content_type","object_key","created_at") VALUES '
                    f'({quote(asset["id"])},{quote(asset["file_name"])},{quote(asset["content_type"])},{quote(object_key)},{quote(asset["created_at"])});'
                )
            for start in range(0, len(statements), 100):
                run_d1("\n".join(statements[start:start + 100]))

    verification = "\n".join(
        f"SELECT '{table}' AS table_name, COUNT(*) AS row_count FROM \"{table}\";"
        for table in [name for name, *_ in TABLES] + ["global_music_assets"]
    )
    print("\nD1 destination row counts:")
    run_d1(verification)
    print("\nSource rows copied (INSERT OR IGNORE; source remains untouched):")
    for table, count in copied.items():
        print(f"  {table}: {count}")
    print("R2 audio objects uploaded:", len(assets))
    print("Compare destination counts above with source counts before switching the app adapter.")

if __name__ == "__main__":
    main()
