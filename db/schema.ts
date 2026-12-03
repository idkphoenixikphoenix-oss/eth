import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

const id = () => text().primaryKey().$defaultFn(() => crypto.randomUUID())
const createdAt = (name = 'created_at') => integer(name, { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date())
const updatedAt = (name = 'updated_at') => integer(name, { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date())
const jsonArray = (name: string) => text(name, { mode: 'json' }).$type<string[]>().notNull().default([])
const jsonObject = (name: string) => text(name, { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({})

export const badges = sqliteTable('badges', {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull().default(''),
  color: text().notNull().default('#94A6F4'),
  variant: text().notNull().default('checkmark'),
  visible: integer({ mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const profiles = sqliteTable('eth_profiles', {
  id: id(),
  username: text().notNull(),
  displayName: text('display_name').notNull(),
  title: text(),
  bio: text().notNull().default(''),
  status: text(),
  location: text(),
  accent: text().notNull().default('#758DEB'),
  layout: text().notNull().default('default'),
  backgroundUrl: text('background_url'),
  avatarUrl: text('avatar_url'),
  bannerUrl: text('banner_url'),
  category: text(),
  skills: jsonArray('skills'),
  badges: jsonArray('badges'),
  featured: integer({ mode: 'boolean' }).notNull().default(false),
  usernameSlotLimit: integer('username_slot_limit').notNull().default(3),
  customization: jsonObject('customization'),
  musicEnabled: integer('music_enabled', { mode: 'boolean' }).notNull().default(false),
  musicUrl: text('music_url'),
  musicVolume: integer('music_volume').notNull().default(25),
  visibility: text().notNull().default('draft'),
  accountState: text('account_state').notNull().default('active'),
  joinedAt: createdAt('joined_at'),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('eth_profiles_username_lower_idx').on(sql`lower(${t.username})`),
  index('eth_profiles_listing_idx').on(t.visibility, t.accountState, t.joinedAt),
])

export const usernameSlots = sqliteTable('eth_username_slots', {
  id: id(),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  username: text().notNull(),
  usernameLower: text('username_lower').notNull(),
  isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
  createdAt: createdAt('created_at'),
}, (t) => [
  uniqueIndex('eth_username_slots_username_lower_idx').on(t.usernameLower),
  index('eth_username_slots_profile_idx').on(t.profileId, t.createdAt),
])

export const socialLinks = sqliteTable('eth_social_links', {
  id: id(),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  platform: text().notNull(),
  title: text().notNull(),
  url: text().notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [index('eth_social_links_profile_idx').on(t.profileId, t.sortOrder)])

export const projects = sqliteTable('eth_projects', {
  id: id(),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  slug: text().notNull(),
  title: text().notNull(),
  summary: text().notNull().default(''),
  category: text().notNull().default('Other'),
  status: text().notNull().default('Active'),
  technologies: jsonArray('technologies'),
  imageUrl: text('image_url'),
  url: text(),
  repo: text(),
  featured: integer({ mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [
  uniqueIndex('eth_projects_profile_slug_idx').on(t.profileId, t.slug),
  index('eth_projects_featured_idx').on(t.featured),
])

export const collections = sqliteTable('eth_collections', {
  id: id(),
  name: text().notNull(),
  description: text().notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
})

export const collectionMembers = sqliteTable('eth_collection_members', {
  collectionId: text('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.collectionId, t.profileId] })])

export const profileViews = sqliteTable('eth_profile_views', {
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  visitorHash: text('visitor_hash').notNull(),
  visitDate: text('visit_date').notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.profileId, t.visitorHash, t.visitDate] })])

export const profileReactions = sqliteTable('eth_profile_reactions', {
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  memberId: text('member_id').notNull(),
  kind: text().notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.profileId, t.memberId] })])

export const discordIdentities = sqliteTable('eth_discord_identities', {
  profileId: text('profile_id').primaryKey().references(() => profiles.id, { onDelete: 'cascade' }),
  discordId: text('discord_id').notNull(),
  username: text().notNull(),
  globalName: text('global_name'),
  discriminator: text(),
  avatarHash: text('avatar_hash'),
  avatarUrl: text('avatar_url'),
  publicFlags: integer('public_flags').notNull().default(0),
  verified: integer({ mode: 'boolean' }).notNull().default(false),
  verificationMethod: text('verification_method').notNull().default('owner_manual'),
  linkedAt: createdAt('linked_at'),
  lastSyncedAt: integer('last_synced_at', { mode: 'timestamp_ms' }),
  presenceStatus: text('presence_status').notNull().default('unknown'),
  activities: text({ mode: 'json' }).$type<unknown[]>().notNull().default([]),
  presenceUpdatedAt: integer('presence_updated_at', { mode: 'timestamp_ms' }),
}, (t) => [
  uniqueIndex('eth_discord_identities_discord_id_unique').on(t.discordId),
  index('eth_discord_identities_status_idx').on(t.presenceStatus),
])

export const globalMusicSettings = sqliteTable('eth_global_music_settings', {
  id: integer().primaryKey().default(1),
  enabled: integer({ mode: 'boolean' }).notNull().default(false),
  assetKey: text('asset_key'),
  assetUrl: text('asset_url'),
  volume: integer().notNull().default(25),
  autoplay: integer({ mode: 'boolean' }).notNull().default(false),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by'),
})

export const globalMusicAssets = sqliteTable('eth_global_music_assets', {
  id: text().primaryKey(),
  fileName: text('file_name').notNull(),
  contentType: text('content_type').notNull(),
  objectKey: text('object_key'),
  createdAt: createdAt(),
})

export const ownerAuditLog = sqliteTable('eth_owner_audit_log', {
  id: id(),
  actor: text().notNull(),
  action: text().notNull(),
  targetProfileId: text('target_profile_id').references(() => profiles.id, { onDelete: 'set null' }),
  details: jsonObject('details'),
  createdAt: createdAt(),
}, (t) => [index('eth_owner_audit_log_created_idx').on(t.createdAt)])

export const delegatedAdmins = sqliteTable('eth_delegated_admins', {
  email: text().primaryKey(),
  role: text().notNull().default('admin'),
  permissions: text({ mode: 'json' }).$type<string[]>().notNull().default(['dashboard', 'members', 'profiles', 'discord', 'music']),
  grantedBy: text('granted_by').notNull(),
  createdAt: createdAt(),
})

export const platformSettings = sqliteTable('eth_platform_settings', {
  key: text('setting_key').primaryKey(),
  value: text({ mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by').notNull(),
})


export const mediaAssets = sqliteTable('eth_media_assets', {
  id: text().primaryKey(),
  fileName: text('file_name').notNull(),
  contentType: text('content_type').notNull(),
  objectKey: text('object_key').notNull(),
  bytes: integer().notNull(),
  kind: text().notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
}, (t) => [index('eth_media_assets_created_idx').on(t.createdAt)])



export const accounts = sqliteTable('accounts', {
  id: text().primaryKey(),
  email: text().notNull(),
  username: text().notNull(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text().notNull().default('member'),
  accountStatus: text('account_status').notNull().default('active'),
  forcePasswordChange: integer('force_password_change').notNull().default(0),
  emailVerified: integer('email_verified').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  discordId: text('discord_id'),
}, (t) => [uniqueIndex('accounts_email_unique').on(t.email), uniqueIndex('accounts_username_unique').on(t.username), uniqueIndex('accounts_username_lower_idx').on(sql`lower(${t.username})`)])

export const arcadeGrants = sqliteTable('eth_arcade_grants', {
  id: text().primaryKey(),
  accountId: text('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  amount: integer().notNull(),
  grantedBy: text('granted_by').notNull(),
  createdAt: createdAt(),
}, (t) => [index('eth_arcade_grants_account_created_idx').on(t.accountId, t.createdAt)])

export const profileComments = sqliteTable('eth_profile_comments', {
  id: text().primaryKey(),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  authorId: text('author_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  parentId: text('parent_id').references((): AnySQLiteColumn => profileComments.id, { onDelete: 'set null' }),
  body: text().notNull(),
  status: text().notNull().default('pending'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('eth_profile_comments_profile_status_idx').on(t.profileId, t.status, t.createdAt),
  index('eth_profile_comments_author_idx').on(t.authorId, t.createdAt),
])

export const commentReports = sqliteTable('eth_comment_reports', {
  id: text().primaryKey(),
  commentId: text('comment_id').notNull().references(() => profileComments.id, { onDelete: 'cascade' }),
  reporterId: text('reporter_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  reason: text().notNull(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex('eth_comment_reports_comment_reporter_idx').on(t.commentId, t.reporterId),
  index('eth_comment_reports_created_idx').on(t.createdAt),
])

export const authRateLimits = sqliteTable('eth_auth_rate_limits', {
  key: text().primaryKey(),
  windowStartedAt: integer('window_started_at').notNull(),
  attempts: integer().notNull().default(0),
}, (t) => [index('eth_auth_rate_limits_window_idx').on(t.windowStartedAt)])
