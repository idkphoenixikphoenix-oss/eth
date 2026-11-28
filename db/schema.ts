import { sql } from 'drizzle-orm'
import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

/**
 * ETH data model. Profiles are created by the owners only; there is no seed
 * data and no sample members. Badge definitions live in `src/lib/catalog.ts`
 * until the badge studio moves them here.
 */

export const profiles = pgTable(
  'profiles',
  {
    id: uuid().primaryKey().defaultRandom(),
    username: text().notNull(),
    displayName: text('display_name').notNull(),
    title: text(),
    bio: text().notNull().default(''),
    status: text(),
    location: text(),
    accent: text().notNull().default('#758DEB'),
    layout: text().notNull().default('default'),
    backgroundUrl: text('background_url'),
    category: text(),
    skills: text().array().notNull().default(sql`'{}'::text[]`),
    badges: text().array().notNull().default(sql`'{}'::text[]`),
    featured: boolean().notNull().default(false),
    visibility: text().notNull().default('draft'),
    accountState: text('account_state').notNull().default('active'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('profiles_username_lower_idx').on(sql`lower(${t.username})`),
    index('profiles_listing_idx').on(t.visibility, t.accountState, t.joinedAt),
  ],
)

export const socialLinks = pgTable(
  'social_links',
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    platform: text().notNull(),
    title: text().notNull(),
    url: text().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('social_links_profile_idx').on(t.profileId, t.sortOrder)],
)

export const projects = pgTable(
  'projects',
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    title: text().notNull(),
    summary: text().notNull().default(''),
    category: text().notNull().default('Other'),
    status: text().notNull().default('Active'),
    technologies: text().array().notNull().default(sql`'{}'::text[]`),
    imageUrl: text('image_url'),
    url: text(),
    repo: text(),
    featured: boolean().notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    uniqueIndex('projects_profile_slug_idx').on(t.profileId, t.slug),
    index('projects_featured_idx').on(t.featured),
  ],
)

export const collections = pgTable('collections', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  description: text().notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const collectionMembers = pgTable(
  'collection_members',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.profileId] })],
)

/** One row per hashed visitor, per profile, per UTC day. */
export const profileViews = pgTable(
  'profile_views',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    visitorHash: text('visitor_hash').notNull(),
    visitDate: date('visit_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.visitorHash, t.visitDate] })],
)

/** One reaction per member per profile. Written once member sign-in exists. */
export const profileReactions = pgTable(
  'profile_reactions',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    memberId: text('member_id').notNull(),
    kind: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.memberId] })],
)
