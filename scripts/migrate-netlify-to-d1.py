#!/usr/bin/env python3
"""Non-destructive Netlify PostgreSQL -> Cloudflare D1/R2 copy.

The source database is read-only from this script's perspective. Audio bytes
are uploaded directly to R2; D1 receives metadata and object keys only.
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
DATABASE_URL = os.environ["NETLIFY_DB_URL"]
ROOT = Path(__file__).resolve().parents[1]

# source table, destination table, columns, JSON columns, boolean columns
TABLES: list[tuple[str, str, list[str], set[str], set[str]]] = [
    ("profiles", "eth_profiles", [
        "id", "username", "display_name", "title", "bio", "status", "location",
        "accent", "layout", "background_url", "category", "skills", "badges",
        "featured", "customization", "music_enabled", "music_url", "music_volume",
        "visibility", "account_state", "joined_at", "updated_at",
    ], {"skills", "badges", "customization"}, {"featured", "music_enabled"}),
    ("social_links", "eth_social_links", [
        "id", "profile_id", "platform", "title", "url", "sort_order",
    ], set(), set()),
    ("projects", "eth_projects", [
        "id", "profile_id", "slug", "title", "summary", "category", "status",
        "technologies", "image_url", "url", "repo", "featured", "sort_order",
    ], {"technologies"}, {"featured"}),
    ("collections", "eth_collections", [
        "id", "name", "description", "sort_order", "created_at",
    ], set(), set()),
    ("collection_members", "eth_collection_members", [
        "collection_id", "profile_id", "sort_order",
    ], set(), set()),
    ("profile_views", "eth_profile_views", [
        "profile_id", "visitor_hash", "visit_date", "created_at",
    ], set(), set()),
    ("profile_reactions", "eth_profile_reactions", [
        "profile_id", "member_id", "kind", "created_at",
    ], set(), set()),
    ("discord_identities", "eth_discord_identities", [
        "profile_id", "discord_id", "username", "global_name", "discriminator",
        "avatar_hash", "avatar_url", "verified", "verification_method", "linked_at",
        "last_synced_at", "presence_status", "activities", "presence_updated_at",
    ], {"activities"}, {"verified"}),
    ("global_music_settings", "eth_global_music_settings", [
        "id", "enabled", "asset_key", "asset_url", "volume", "autoplay",
        "updated_at", "updated_by",
    ], set(), {"enabled", "autoplay"}),
    ("owner_audit_log", "eth_owner_audit_log", [
        "id", "actor", "action", "target_profile_id", "details", "created_at",
    ], {"details"}, set()),
    ("delegated_admins", "eth_delegated_admins", [
        "email", "role", "permissions", "granted_by", "created_at",
    ], {"permissions"}, set()),
]


def quote(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, datetime):
        return str(round(value.timestamp() * 1000))
    if isinstance(value, date):
        return "'" + value.isoformat() + "'"
    if isinstance(value, (dict, list)):
        value = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
    return "'" + str(value).replace("'", "''") + "'"


def run_d1(sql: str) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".sql", encoding="utf-8", delete=False) as handle:
        handle.write(sql)
        path = handle.name
    try:
        subprocess.run(
            [
                "pnpm", "exec", "wrangler", "d1", "execute", DATABASE,
                "--remote", f"--file={path}",
            ],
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
            [
                "pnpm", "exec", "wrangler", "r2", "object", "put",
                f"{BUCKET}/{key}", f"--file={path}",
                f"--content-type={content_type}", "--remote",
            ],
            cwd=ROOT,
            check=True,
        )
    finally:
        Path(path).unlink(missing_ok=True)
    return key


def insert_rows(destination: str, columns: list[str], rows: list[dict[str, Any]],
                json_columns: set[str], bool_columns: set[str]) -> None:
    quoted_columns = ", ".join(f'"{column}"' for column in columns)
    statements: list[str] = []
    for row in rows:
        values = []
        for column in columns:
            value = row[column]
            if column in json_columns:
                if value is None:
                    value = [] if column in {"skills", "badges", "technologies", "activities", "permissions"} else {}
            elif column in bool_columns and value is not None:
                value = bool(value)
            values.append(quote(value))
        statements.append(
            f'INSERT OR IGNORE INTO "{destination}" ({quoted_columns}) '
            f'VALUES ({", ".join(values)});'
        )
    for start in range(0, len(statements), 100):
        run_d1("\n".join(statements[start:start + 100]))


def main() -> None:
    for key in ("CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"):
        if not os.environ.get(key):
            raise SystemExit(f"{key} is required.")

    copied: dict[str, int] = {}
    with psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=20) as source:
        with source.cursor() as cursor:
            cursor.execute("SELECT to_regclass('public.delegated_admins') IS NOT NULL AS present")
            has_admins = bool(cursor.fetchone()["present"])

            for source_table, destination, columns, json_columns, bool_columns in TABLES:
                if source_table == "delegated_admins" and not has_admins:
                    copied[source_table] = 0
                    continue
                selected = ", ".join(f'"{column}"' for column in columns)
                cursor.execute(f'SELECT {selected} FROM "{source_table}"')
                rows = cursor.fetchall()
                copied[source_table] = len(rows)
                insert_rows(destination, columns, rows, json_columns, bool_columns)

            cursor.execute(
                'SELECT id, file_name, content_type, data, created_at '
                'FROM "global_music_assets"'
            )
            assets = cursor.fetchall()
            copied["global_music_assets"] = len(assets)
            asset_statements = []
            for asset in assets:
                raw = bytes(asset["data"]) if asset["data"] is not None else b""
                if not raw:
                    raise RuntimeError(
                        f"Music asset {asset['id']} has no source bytes. "
                        "Resolve it before switching production."
                    )
                object_key = upload_r2(
                    str(asset["id"]), str(asset["content_type"]), raw
                )
                asset_statements.append(
                    'INSERT OR IGNORE INTO "eth_global_music_assets" '
                    '("id","file_name","content_type","object_key","created_at") '
                    f'VALUES ({quote(asset["id"])},{quote(asset["file_name"])},'
                    f'{quote(asset["content_type"])},{quote(object_key)},'
                    f'{quote(asset["created_at"])});'
                )
            for start in range(0, len(asset_statements), 100):
                run_d1("\n".join(asset_statements[start:start + 100]))

    destination_tables = [destination for _, destination, *_ in TABLES]
    destination_tables.append("eth_global_music_assets")
    verification = "\n".join(
        f"SELECT '{table}' AS table_name, COUNT(*) AS row_count FROM \"{table}\";"
        for table in destination_tables
    )
    print("\nDestination D1 row counts:")
    run_d1(verification)

    print("\nSource rows read (source database was not modified):")
    for table, count in copied.items():
        print(f"  {table}: {count}")
    print(f"R2 audio objects uploaded: {len(assets)}")
    print("Compare each D1 count with its source count before cutover.")


if __name__ == "__main__":
    main()
