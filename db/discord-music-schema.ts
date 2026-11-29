import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, bytea } from 'drizzle-orm/pg-core'

/** One Discord identity belongs to at most one ETH profile. */
export const discordIdentities = pgTable('discord_identities', {
  profileId: uuid('profile_id').primaryKey().references(() => profiles.id, { onDelete: 'cascade' }),
  discordId: text('discord_id').notNull(), username: text('username').notNull(), globalName: text('global_name'), discriminator: text('discriminator'),
  avatarHash: text('avatar_hash'), avatarUrl: text('avatar_url'), verified: boolean('verified').notNull().default(false),
  verificationMethod: text('verification_method').notNull().default('owner_manual'), linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }), presenceStatus: text('presence_status').notNull().default('unknown'),
  activities: jsonb('activities').notNull().default(sql`'[]'::jsonb`), presenceUpdatedAt: timestamp('presence_updated_at', { withTimezone: true }),
}, (t) => [uniqueIndex('discord_identities_discord_id_unique').on(t.discordId), index('discord_identities_status_idx').on(t.presenceStatus)])

export const globalMusicSettings = pgTable('global_music_settings', {
  id: integer('id').primaryKey().default(1), enabled: boolean('enabled').notNull().default(false), assetKey: text('asset_key'), assetUrl: text('asset_url'),
  volume: integer('volume').notNull().default(25), autoplay: boolean('autoplay').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), updatedBy: text('updated_by'),
}, (t) => [sql`CONSTRAINT global_music_singleton CHECK (id = 1)`, sql`CONSTRAINT global_music_volume_range CHECK (volume BETWEEN 0 AND 100)`])

export const globalMusicAssets = pgTable('global_music_assets', {
  id: text('id').primaryKey(), fileName: text('file_name').notNull(), contentType: text('content_type').notNull(), data: bytea('data').notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const ownerAuditLog = pgTable('owner_audit_log', {
  id: uuid('id').primaryKey().defaultRandom(), actor: text('actor').notNull(), action: text('action').notNull(),
  targetProfileId: uuid('target_profile_id').references(() => profiles.id, { onDelete: 'set null' }), details: jsonb('details').notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('owner_audit_log_created_idx').on(t.createdAt)])

import { profiles } from './schema'
