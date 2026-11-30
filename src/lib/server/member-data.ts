import { and, count, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../../../db'
import {
  discordIdentities,
  profileReactions,
  profileViews,
  profiles,
  projects,
  socialLinks,
} from '../../../db/schema'
import { DEFAULT_PROFILE_CUSTOMIZATION, type Member, type ProfileCustomization } from '@/lib/fixtures'

export async function listPublicMembers(): Promise<Member[]> {
  const rows = await db
    .select()
    .from(profiles)
    .where(and(eq(profiles.visibility, 'public'), eq(profiles.accountState, 'active')))
  return hydrate(rows)
}


export async function getAdminProfileById(id: string): Promise<Member | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1)
  return (await hydrate(rows))[0] ?? null
}

export async function getPublicProfile(username: string): Promise<Member | null> {
  const rows = await db
    .select()
    .from(profiles)
    .where(sql`lower(${profiles.username}) = ${username.toLowerCase()}`)
    .limit(1)
  const row = rows[0]
  if (!row || row.accountState !== 'active' || !['public', 'unlisted'].includes(row.visibility)) {
    return null
  }
  return (await hydrate([row]))[0] ?? null
}

async function hydrate(rows: typeof profiles.$inferSelect[]): Promise<Member[]> {
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  const [links, projectRows, discordRows, viewRows, reactionRows] = await Promise.all([
    db.select().from(socialLinks).where(inArray(socialLinks.profileId, ids)),
    db.select().from(projects).where(inArray(projects.profileId, ids)),
    db.select().from(discordIdentities).where(inArray(discordIdentities.profileId, ids)),
    db
      .select({ profileId: profileViews.profileId, total: count() })
      .from(profileViews)
      .where(inArray(profileViews.profileId, ids))
      .groupBy(profileViews.profileId),
    db
      .select({ profileId: profileReactions.profileId, kind: profileReactions.kind, total: count() })
      .from(profileReactions)
      .where(inArray(profileReactions.profileId, ids))
      .groupBy(profileReactions.profileId, profileReactions.kind),
  ])

  return rows.map((row) => {
    const discord = discordRows.find((item) => item.profileId === row.id)
    const reactions = reactionRows.filter((item) => item.profileId === row.id)
    const likes = reactions.find((item) => item.kind === 'like')?.total ?? 0
    const dislikes = reactions.find((item) => item.kind === 'dislike')?.total ?? 0

    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      title: row.title ?? undefined,
      bio: row.bio,
      status: row.status ?? undefined,
      location: row.location ?? undefined,
      accent: row.accent,
      layout: row.layout as Member['layout'],
      background: row.backgroundUrl ?? undefined,
      badges: row.badges ?? [],
      category: row.category ?? 'Member',
      joined: row.joinedAt.toISOString(),
      featured: row.featured,
      visibility: row.visibility as Member['visibility'],
      links: links
        .filter((item) => item.profileId === row.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({ id: item.id, platform: item.platform, title: item.title, url: item.url })),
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
          status: item.status as Member['projects'][number]['status'],
          technologies: item.technologies ?? [],
          image: item.imageUrl ?? '',
          url: item.url ?? undefined,
          repo: item.repo ?? undefined,
          featured: item.featured,
        })),
      stats: {
        views: viewRows.find((item) => item.profileId === row.id)?.total ?? 0,
        likes,
        dislikes,
      },
      email: '',
      account:
        row.accountState === 'suspended' || row.accountState === 'disabled'
          ? row.accountState
          : 'active',
      invitedBy: '',
      ...(discord
        ? {
            discord: {
              id: discord.discordId,
              username: discord.username,
              globalName: discord.globalName,
              avatarUrl: discord.avatarUrl ?? '',
              presenceStatus: discord.presenceStatus as NonNullable<
                Member['discord']
              >['presenceStatus'],
              activities: Array.isArray(discord.activities)
                ? (discord.activities as NonNullable<Member['discord']>['activities'])
                : [],
            },
          }
        : {}),
      customization: { ...DEFAULT_PROFILE_CUSTOMIZATION, ...((row.customization && typeof row.customization === 'object' ? row.customization : {}) as Partial<ProfileCustomization>) },
      music: {
        enabled: row.musicEnabled,
        src: row.musicUrl,
        volume: row.musicVolume / 100,
      },
    } satisfies Member
  })
}
