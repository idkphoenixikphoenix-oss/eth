import { env } from "cloudflare:workers";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../../db";
import {
  discordIdentities,
  profileReactions,
  profileViews,
  platformSettings,
  profiles,
  projects,
  socialLinks,
  usernameSlots,
} from "../../../db/schema";
import {
  type BadgeDef,
  type Member,
  type ProfileCustomization,
} from "@/lib/fixtures";
import { discordPublicBadges } from "@/lib/discord-identity";

type BadgeD1 = {
  prepare(query: string): { all<T>(): Promise<{ results?: T[] }> };
};

function safeWebUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function safeAssetUrl(value: string | null | undefined) {
  if (
    !value ||
    value.length > 1000 ||
    [...value].some((character) => {
      const code = character.charCodeAt(0);
      return code <= 31 || code === 127;
    })
  )
    return undefined;
  return safeWebUrl(value) || (/^\/(?!\/)/.test(value) ? value : undefined);
}

export async function listPublicMembers(): Promise<Member[]> {
  const rows = await db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.visibility, "public"),
        eq(profiles.accountState, "active"),
      ),
    );
  return hydrate(rows);
}

export async function getAdminProfileById(id: string): Promise<Member | null> {
  const rows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, id))
    .limit(1);
  return (await hydrate(rows))[0] ?? null;
}

export async function getPublicProfile(
  username: string,
): Promise<Member | null> {
  let rows = await db
    .select()
    .from(profiles)
    .where(sql`lower(${profiles.username}) = ${username.toLowerCase()}`)
    .limit(1);
  if (!rows[0]) {
    const [alias] = await db.select({ profileId: usernameSlots.profileId })
      .from(usernameSlots)
      .where(eq(usernameSlots.usernameLower, username.toLowerCase()))
      .limit(1);
    if (alias) {
      rows = await db.select().from(profiles).where(eq(profiles.id, alias.profileId)).limit(1);
    }
  }
  const row = rows[0];
  if (
    !row ||
    row.accountState !== "active" ||
    !["public", "unlisted"].includes(row.visibility)
  ) {
    return null;
  }
  return (await hydrate([row]))[0] ?? null;
}

async function hydrate(
  rows: (typeof profiles.$inferSelect)[],
): Promise<Member[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [
    links,
    projectRows,
    discordRows,
    viewRows,
    reactionRows,
    badgeResult,
    integrationRows,
    usernameSlotRows,
  ] = await Promise.all([
    db.select().from(socialLinks).where(inArray(socialLinks.profileId, ids)),
    db.select().from(projects).where(inArray(projects.profileId, ids)),
    db
      .select()
      .from(discordIdentities)
      .where(inArray(discordIdentities.profileId, ids)),
    db
      .select({ profileId: profileViews.profileId, total: count() })
      .from(profileViews)
      .where(inArray(profileViews.profileId, ids))
      .groupBy(profileViews.profileId),
    db
      .select({
        profileId: profileReactions.profileId,
        kind: profileReactions.kind,
        total: count(),
      })
      .from(profileReactions)
      .where(inArray(profileReactions.profileId, ids))
      .groupBy(profileReactions.profileId, profileReactions.kind),
    (env.DB as unknown as BadgeD1)
      .prepare(
        "SELECT id, name, description, color, variant, image_url FROM badges WHERE visible = 1",
      )
      .all<{
        id: string;
        name: string;
        description: string;
        color: string;
        variant: string;
        image_url: string | null;
      }>(),
    db
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, "integrations"))
      .limit(1),
    db.select().from(usernameSlots).where(inArray(usernameSlots.profileId, ids)),
  ]);

  const badgeRows = badgeResult.results ?? [];
  const badgeDefinitions: BadgeDef[] = badgeRows.map((badge) => ({
    id: badge.id,
    name: badge.name,
    tooltip: badge.description,
    color: badge.color,
    category: badge.name,
    variant: badge.variant,
    imageUrl: badge.image_url ?? undefined,
  }));
  const integrations = integrationRows[0]?.value ?? {};
  const discordEnabled = integrations.discordEnabled !== false;
  const presenceEnabled = integrations.presenceEnabled !== false;
  const musicEnabled = integrations.musicEnabled !== false;

  return rows.map((row) => {
    const customization = row.customization && typeof row.customization === 'object' ? row.customization as Record<string, unknown> : {}
    const fakeStats = customization.fakeStats && typeof customization.fakeStats === 'object' ? customization.fakeStats as Record<string, unknown> : {}
    const galleryImages = Array.isArray(customization.galleryImages) ? customization.galleryImages.slice(0, 12).map(value => typeof value === 'string' ? safeAssetUrl(value) : undefined).filter((value): value is string => Boolean(value)) : []
    const discord = discordRows.find((item) => item.profileId === row.id);
    const presenceTime =
      discord?.presenceUpdatedAt instanceof Date
        ? discord.presenceUpdatedAt.getTime()
        : Number(discord?.presenceUpdatedAt);
    const presenceFresh =
      Number.isFinite(presenceTime) &&
      presenceTime <= Date.now() + 60_000 &&
      Date.now() - presenceTime <= 5 * 60_000;
    const reactions = reactionRows.filter((item) => item.profileId === row.id);
    const likes = reactions.find((item) => item.kind === "like")?.total ?? 0;
    const dislikes =
      reactions.find((item) => item.kind === "dislike")?.total ?? 0;

    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      title: row.title ?? undefined,
      bio: row.bio,
      status: typeof customization.statusExpiresAt === 'number' && customization.statusExpiresAt <= Date.now() ? undefined : row.status ?? undefined,
      location: row.location ?? undefined,
      accent: /^#[0-9a-f]{6}$/i.test(row.accent) ? row.accent : "#758DEB",
      layout: row.layout as Member["layout"],
      background: safeAssetUrl(row.backgroundUrl),
      avatarUrl: safeAssetUrl(row.avatarUrl),
      bannerUrl: safeAssetUrl(row.bannerUrl),
      badges: row.badges ?? [],
      badgeDetails: badgeDefinitions.filter((badge) =>
        (row.badges ?? []).includes(badge.id),
      ),
      category: row.category ?? "Member",
      joined: row.joinedAt.toISOString(),
      featured: row.featured,
      usernameSlotLimit: row.usernameSlotLimit ?? 3,
      usernameSlots: usernameSlotRows.filter((slot) => slot.profileId === row.id && slot.isPublic).map((slot) => ({ id: slot.id, username: slot.username, isPublic: slot.isPublic })),
      visibility: row.visibility as Member["visibility"],
      links: links
        .filter(
          (item) => item.profileId === row.id && Boolean(safeWebUrl(item.url)),
        )
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({
          id: item.id,
          platform: item.platform,
          title: item.title,
          url: item.url,
        })),
      skills: row.skills ?? [],
      projects: projectRows
        .filter((item) => item.profileId === row.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          summary: item.summary,
          category: item.category,
          status: item.status as Member["projects"][number]["status"],
          technologies: item.technologies ?? [],
          image: safeAssetUrl(item.imageUrl) ?? "",
          url: safeWebUrl(item.url),
          repo: safeWebUrl(item.repo),
          featured: item.featured,
        })),
      stats: {
        views: Math.max(0, Number(fakeStats.views ?? viewRows.find((item) => item.profileId === row.id)?.total ?? 0)),
        likes: Math.max(0, Number(fakeStats.likes ?? likes)),
        dislikes: Math.max(0, Number(fakeStats.dislikes ?? dislikes)),
      },
      email: "",
      account:
        row.accountState === "suspended" || row.accountState === "disabled"
          ? row.accountState
          : "active",
      invitedBy: "",
      ...(discordEnabled && discord
        ? {
            discord: {
              id: discord.discordId,
              username: discord.username,
              globalName: discord.globalName,
              avatarUrl: discord.avatarUrl ?? "",
              publicFlags: discord.publicFlags ?? 0,
              publicBadges: discordPublicBadges(discord.publicFlags ?? 0),
              presenceStatus:
                presenceEnabled && presenceFresh
                  ? (discord.presenceStatus as NonNullable<
                      Member["discord"]
                    >["presenceStatus"])
                  : "unknown",
              activities:
                presenceEnabled &&
                presenceFresh &&
                Array.isArray(discord.activities)
                  ? (discord.activities as NonNullable<
                      Member["discord"]
                    >["activities"])
                  : [],
            },
          }
        : {}),
      customization: row.customization && typeof row.customization === "object"
        ? { ...(row.customization as Partial<ProfileCustomization>), galleryImages }
        : undefined,
      music: {
        enabled: musicEnabled && row.musicEnabled,
        src: safeAssetUrl(row.musicUrl) ?? null,
        volume: row.musicVolume / 100,
      },
    } satisfies Member;
  });
}
