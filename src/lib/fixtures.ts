/**
 * PREVIEW FIXTURES
 *
 * Every piece of sample content the product surface renders lives in this
 * file. Members, badges, projects and settings here are sample data used to
 * shape the UI before the Netlify Database layer exists (see PLAN.md,
 * milestones 2 to 4). Replace the accessor functions at the bottom of this
 * file with server functions that query the database; the screens only
 * consume those functions and the exported types.
 */

export type BadgeDef = {
  id: string
  name: string
  tooltip: string
  color: string
  category: string
}

export type SocialLink = {
  id: string
  platform: string
  title: string
  url: string
}

export type ProjectStatus = 'In development' | 'Active' | 'Completed' | 'Archived'

export type Project = {
  id: string
  slug: string
  title: string
  summary: string
  category: string
  status: ProjectStatus
  technologies: string[]
  image: string
  url?: string
  repo?: string
  featured?: boolean
}

export type ProfileLayout = 'default' | 'minimal' | 'portfolio'

export type Visibility = 'public' | 'unlisted' | 'hidden' | 'disabled' | 'draft'

export type ProfileCustomization = {
  clickSound: 'off' | 'soft' | 'click' | 'pop' | 'retro'
  soundVolume: number
  hoverSound: boolean
  cursor: 'default' | 'crosshair' | 'glow'
  cursorTrail: boolean
  effect: 'none' | 'glow' | 'scanlines' | 'grain'
  entrance: 'none' | 'fade' | 'rise' | 'glitch'
}

export const DEFAULT_PROFILE_CUSTOMIZATION: ProfileCustomization = {
  clickSound: 'off',
  soundVolume: 0.35,
  hoverSound: false,
  cursor: 'default',
  cursorTrail: false,
  effect: 'none',
  entrance: 'fade',
}

export type Member = {
  id: string
  username: string
  displayName: string
  title?: string
  bio: string
  status?: string
  location?: string
  accent: string
  layout: ProfileLayout
  background?: string
  badges: string[]
  category: string
  joined: string
  featured?: boolean
  visibility: Visibility
  links: SocialLink[]
  skills: string[]
  projects: Project[]
  stats: { views: number; likes: number; dislikes: number }
  email: string
  account: 'active' | 'suspended' | 'disabled'
  invitedBy: string
  discord?: { id: string; username: string; globalName: string | null; avatarUrl: string; presenceStatus: 'online' | 'idle' | 'dnd' | 'offline' | 'unknown'; activities: { name: string; type: number; details?: string | null; state?: string | null }[] }
  music?: { enabled: boolean; src: string | null; volume: number }
  customization?: ProfileCustomization
}

export type IntroStage = {
  id: string
  label: string
  duration: number
  enabled: boolean
  tone?: 'muted' | 'warn' | 'ok'
}

export const SITE = {
  name: 'ETH',
  domain: 'https://ethereums.me',
  tagline: 'A private network.',
  supporting: 'Invite-only profiles and projects.',
  copyright: 'ETH',
}

export const INTRO_STAGES: IntroStage[] = [
  { id: 'loading', label: 'Loading', duration: 900, enabled: true, tone: 'muted' },
  { id: 'unsecured', label: 'Unsecured connection', duration: 700, enabled: true, tone: 'warn' },
  { id: 'creating', label: 'Creating secure connection', duration: 1100, enabled: true, tone: 'muted' },
  { id: 'secure', label: 'Secure connection', duration: 800, enabled: true, tone: 'ok' },
]

export const BADGES: BadgeDef[] = [
  { id: 'owner', name: 'Owner', tooltip: 'Runs ETH', color: '#F5F5F6', category: 'Owner' },
  { id: 'og', name: 'OG', tooltip: 'One of the first members', color: '#758DEB', category: 'OG' },
  { id: 'dev', name: 'Developer', tooltip: 'Builds software', color: '#7FD1B9', category: 'Developer' },
  { id: 'creator', name: 'Creator', tooltip: 'Makes things people watch', color: '#E8B86B', category: 'Creator' },
  { id: 'designer', name: 'Designer', tooltip: 'Works in pixels and type', color: '#D79BE8', category: 'Designer' },
  { id: 'early', name: 'Early Supporter', tooltip: 'Joined during the first wave', color: '#A0A2A9', category: 'Early Supporter' },
  { id: 'verified', name: 'Verified', tooltip: 'Identity confirmed by the owners', color: '#94A6F4', category: 'Verified' },
]

/** Members are created by the owners. No sample people are shipped. */
export const MEMBERS: Member[] = []

export const COLLECTIONS: { id: string; name: string; description: string; members: string[] }[] = []

export const RESERVED_ROUTES = [
  'owner', 'admin', 'api', 'login', 'invite', 'discover', 'members', 'account',
  'settings', 'terms', 'privacy', 'assets', 'support', '404', 'img',
]

/* ---------- Accessors (swap for server functions in milestone 3) ---------- */

export function getBadge(id: string) {
  return BADGES.find((b) => b.id === id)
}

/** Public lookup: hidden, disabled and draft profiles never resolve. */
export function getPublicMember(username: string) {
  const u = username.toLowerCase()
  const m = MEMBERS.find((x) => x.username === u)
  if (!m || m.account !== 'active') return undefined
  if (m.visibility !== 'public' && m.visibility !== 'unlisted') return undefined
  return m
}

/** Members eligible for directory and discovery (public only). */
export function listedMembers() {
  return MEMBERS.filter((m) => m.visibility === 'public' && m.account === 'active')
}

export function profileUrl(username: string) {
  return `${SITE.domain}/${username}`
}
