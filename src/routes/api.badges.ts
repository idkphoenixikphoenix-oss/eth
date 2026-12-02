import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import {
  isPrimaryOwnerEmail,
  json,
  originAllowed,
  verifyOwner,
} from "@/lib/server/discord-admin";

type BadgeRow = {
  id: string;
  name: string;
  description: string;
  color: string;
  variant: string;
  image_url: string | null;
  visible: number;
  created_at: string;
  updated_at: string;
  assigned_count: number;
};

const variants = [
  "checkmark",
  "boxed-checkmark",
  "circle-checkmark",
  "shield",
  "star",
  "crown",
  "developer",
  "founder",
  "supporter",
  "custom",
];

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

function safeBadgeImage(value: unknown): string | null | undefined {
  if (value === undefined) return null;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;

  const image = value.trim();
  if (/^\/api\/media\/[0-9a-f-]{36}$/i.test(image)) return image;

  try {
    const url = new URL(image);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

type D1StatementLike = {
  bind(...values: (string | number | null)[]): D1StatementLike;
  all<T>(): Promise<{ results?: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
};

type D1DatabaseLike = {
  prepare(query: string): D1StatementLike;
};

const database = env.DB as unknown as D1DatabaseLike;

async function audit(
  actor: string,
  action: string,
  details: Record<string, unknown>,
) {
  await database
    .prepare(
      "INSERT INTO eth_owner_audit_log (id, actor, action, target_profile_id, details, created_at) VALUES (?, ?, ?, NULL, ?, ?)",
    )
    .bind(
      crypto.randomUUID(),
      actor,
      action,
      JSON.stringify(details),
      Date.now(),
    )
    .run();
}

async function listBadges() {
  const builtIns = [
    ["owner", "Owner", "Runs ETH", "#F5F5F6"],
    ["og", "OG", "One of the first members", "#758DEB"],
    ["dev", "Developer", "Builds software", "#7FD1B9"],
    ["creator", "Creator", "Makes things people watch", "#E8B86B"],
    ["designer", "Designer", "Works in pixels and type", "#D79BE8"],
    ["early", "Early Supporter", "Joined during the first wave", "#A0A2A9"],
    ["verified", "Verified", "Identity confirmed by the owners", "#94A6F4"],
  ];
  for (const [id, name, description, color] of builtIns) {
    await database
      .prepare(
        `
      INSERT OR IGNORE INTO badges (id, name, description, color, variant, visible)
      VALUES (?, ?, ?, ?, 'checkmark', 1)
    `,
      )
      .bind(id, name, description, color)
      .run();
  }

  const result = await database
    .prepare(
      `
    SELECT
      b.id,
      b.name,
      b.description,
      b.color,
      b.variant,
      b.image_url,
      b.visible,
      b.created_at,
      b.updated_at,
      (
        SELECT COUNT(*)
        FROM eth_profiles p, json_each(p.badges) assigned
        WHERE assigned.value = b.id
      ) AS assigned_count
    FROM badges b
    ORDER BY b.created_at DESC
  `,
    )
    .all<BadgeRow>();

  return result.results ?? [];
}

export const Route = createFileRoute("/api/badges")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const actor = await verifyOwner(request);
        if (!actor || !isPrimaryOwnerEmail(actor))
          return json(
            { error: "Only a primary owner can manage this section." },
            403,
          );

        try {
          return json({ badges: await listBadges() });
        } catch {
          return json({ error: "Could not load badge definitions." }, 500);
        }
      },

      POST: async ({ request }) => {
        if (!originAllowed(request)) {
          return json({ error: "Origin rejected" }, 403);
        }

        const actor = await verifyOwner(request);
        if (!actor || !isPrimaryOwnerEmail(actor))
          return json(
            { error: "Only a primary owner can manage this section." },
            403,
          );

        try {
          const body = (await request.json()) as Record<string, unknown>;
          const action = cleanText(body.action, 20);

          if (action === "create") {
            const name = cleanText(body.name, 60);
            const description = cleanText(body.description, 300);
            const color = body.color;
            const variant = cleanText(body.variant, 40);
            const imageUrl = safeBadgeImage(body.imageUrl);

            if (imageUrl === undefined)
              return json(
                { error: "Use an HTTPS image URL or upload an image." },
                400,
              );
            if (!name) return json({ error: "Badge name is required." }, 400);
            if (!validColor(color))
              return json({ error: "Choose a valid badge color." }, 400);
            if (!variants.includes(variant))
              return json({ error: "Invalid badge variant." }, 400);

            const id = `badge_${crypto.randomUUID().replaceAll("-", "")}`;

            await database
              .prepare(
                `
              INSERT INTO badges (id, name, description, color, variant, image_url, visible)
              VALUES (?, ?, ?, ?, ?, ?, 1)
            `,
              )
              .bind(id, name, description, color, variant, imageUrl)
              .run();
            await audit(actor, "badge.create", { badgeId: id, name });

            return json({ ok: true, id });
          }

          if (action === "update") {
            const id = cleanText(body.id, 100);
            const name = cleanText(body.name, 60);
            const description = cleanText(body.description, 300);
            const color = body.color;
            const variant = cleanText(body.variant, 40);
            const imageUrl = safeBadgeImage(body.imageUrl);

            if (imageUrl === undefined)
              return json(
                { error: "Use an HTTPS image URL or upload an image." },
                400,
              );
            if (!id || !name)
              return json({ error: "Badge ID and name are required." }, 400);
            if (!validColor(color))
              return json({ error: "Choose a valid badge color." }, 400);
            if (!variants.includes(variant))
              return json({ error: "Invalid badge variant." }, 400);

            const result = await database
              .prepare(
                `
              UPDATE badges
              SET name = ?, description = ?, color = ?, variant = ?, image_url = ?,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `,
              )
              .bind(name, description, color, variant, imageUrl, id)
              .run();

            if (!result.meta.changes)
              return json({ error: "Badge not found." }, 404);
            await audit(actor, "badge.update", { badgeId: id, name });
            return json({ ok: true });
          }

          if (action === "visibility") {
            const id = cleanText(body.id, 100);
            if (!id || typeof body.visible !== "boolean") {
              return json({ error: "Invalid visibility update." }, 400);
            }

            const result = await database
              .prepare(
                `
              UPDATE badges
              SET visible = ?, updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `,
              )
              .bind(body.visible ? 1 : 0, id)
              .run();

            if (!result.meta.changes)
              return json({ error: "Badge not found." }, 404);
            await audit(actor, "badge.visibility", {
              badgeId: id,
              visible: body.visible,
            });
            return json({ ok: true });
          }

          if (action === "delete") {
            const id = cleanText(body.id, 100);
            if (!id) return json({ error: "Badge ID is required." }, 400);

            const assigned = await database
              .prepare(
                `
              SELECT COUNT(*) AS total
              FROM eth_profiles p, json_each(p.badges) item
              WHERE item.value = ?
            `,
              )
              .bind(id)
              .first<{ total: number }>();

            if ((assigned?.total ?? 0) > 0) {
              return json(
                {
                  error:
                    "This badge is assigned to profiles. Unassign it from every profile before deleting it.",
                },
                409,
              );
            }

            const result = await database
              .prepare("DELETE FROM badges WHERE id = ?")
              .bind(id)
              .run();

            if (!result.meta.changes)
              return json({ error: "Badge not found." }, 404);

            await database
              .prepare("DELETE FROM profile_badges WHERE badge_id = ?")
              .bind(id)
              .run();
            await audit(actor, "badge.delete", { badgeId: id });

            return json({ ok: true });
          }

          return json({ error: "Unknown badge action." }, 400);
        } catch (error) {
          return json(
            {
              error:
                error instanceof Error
                  ? error.message
                  : "Badge operation failed.",
            },
            400,
          );
        }
      },
    },
  },
});
