/** Shared data types and safe static defaults. Live member data comes from D1 APIs. */

export type BadgeDef = {
  id: string;
  name: string;
  tooltip: string;
  color: string;
  category: string;
  variant?: string;
  imageUrl?: string;
};

export type SocialLink = {
  id: string;
  platform: string;
  title: string;
  url: string;
};

export type ProjectStatus =
  "In development" | "Active" | "Completed" | "Archived";

export type Project = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  status: ProjectStatus;
  technologies: string[];
  image: string;
  url?: string;
  repo?: string;
  featured?: boolean;
};

export type ProfileLayout = "default" | "minimal" | "portfolio";

export type Visibility =
  "public" | "unlisted" | "hidden" | "disabled" | "draft";

export type ProfileCustomization = {
  clickSound: "off" | "soft" | "click" | "pop" | "retro";
  soundVolume: number;
  hoverSound: boolean;
  cursor: "default" | "crosshair" | "glow";
  cursorTrail: boolean;
  effect: "none" | "glow" | "scanlines" | "grain";
  entrance: "none" | "fade" | "rise" | "glitch";
  discordServerId?: string;
  discordWidgetEnabled?: boolean;
  cursorSize?: number;
  cursorColor?: string;
  cursorTrailStyle?: "dots" | "ring" | "spark";
  cursorTrailDensity?: number;
  effectIntensity?: number;
  effectColor?: string;
  entranceDuration?: number;
  entranceDelay?: number;
  avatarShape?: "circle" | "rounded" | "square";
  avatarFit?: "cover" | "contain";
  avatarZoom?: number;
  avatarBorder?: boolean;
  avatarGlow?: boolean;
  bannerFit?: "cover" | "contain";
  bannerPositionX?: number;
  bannerPositionY?: number;
  bannerBrightness?: number;
  bannerBlur?: number;
  backgroundFit?: "cover" | "contain";
  backgroundPositionX?: number;
  backgroundPositionY?: number;
  backgroundBrightness?: number;
  backgroundBlur?: number;
  layoutAlignment?: "center" | "left";
  linkStyle?: "icons" | "list";
  projectColumns?: 1 | 2 | 3;
  sectionSpacing?: "compact" | "normal" | "relaxed";
  showBio?: boolean;
  showLinks?: boolean;
  showProjects?: boolean;
  showSkills?: boolean;
  showMeta?: boolean;
  showStatus?: boolean;
  showReactions?: boolean;
  showDiscordWidget?: boolean;
  showHighlights?: boolean;
  showGallery?: boolean;
  showGuestbook?: boolean;
  galleryImages?: string[];
  showActivity?: boolean;
  showOnline?: boolean;
  showProfileViews?: boolean;
  showFollowers?: boolean;
  themePreset?: 'default' | 'midnight' | 'mono' | 'glass' | 'terminal' | 'soft';
  statusExpiresAt?: number | null;
  discordWidgetTheme?: "dark" | "light";
  discordWidgetHeight?: number;
  fakeStats?: { views?: number; likes?: number; dislikes?: number; followers?: number };
  fakeComments?: string[];
};

export const DEFAULT_PROFILE_CUSTOMIZATION: ProfileCustomization = {
  clickSound: "off",
  soundVolume: 0.35,
  hoverSound: false,
  cursor: "default",
  cursorTrail: false,
  effect: "none",
  entrance: "fade",
  cursorSize: 1,
  cursorColor: "#FFFFFF",
  cursorTrailStyle: "dots",
  cursorTrailDensity: 2,
  effectIntensity: 0.35,
  effectColor: "#FFFFFF",
  entranceDuration: 650,
  entranceDelay: 0,
  avatarShape: "circle",
  avatarFit: "cover",
  avatarZoom: 1,
  avatarBorder: true,
  avatarGlow: false,
  bannerFit: "cover",
  bannerPositionX: 50,
  bannerPositionY: 50,
  bannerBrightness: 32,
  bannerBlur: 2,
  backgroundFit: "cover",
  backgroundPositionX: 50,
  backgroundPositionY: 50,
  backgroundBrightness: 32,
  backgroundBlur: 2,
  layoutAlignment: "center",
  linkStyle: "icons",
  projectColumns: 2,
  sectionSpacing: "normal",
  showBio: true,
  showLinks: true,
  showProjects: true,
  showSkills: true,
  showMeta: true,
  showStatus: true,
  showReactions: true,
  showDiscordWidget: true,
  showHighlights: true,
  showGallery: true,
  showGuestbook: true,
  showActivity: true,
  showOnline: true,
  showProfileViews: true,
  showFollowers: true,
  themePreset: 'default',
  discordWidgetTheme: "dark",
  discordWidgetHeight: 350,
};

export type Member = {
  id: string;
  username: string;
  displayName: string;
  title?: string;
  bio: string;
  status?: string;
  location?: string;
  accent: string;
  layout: ProfileLayout;
  background?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  badges: string[];
  badgeDetails?: BadgeDef[];
  category: string;
  joined: string;
  featured?: boolean;
  usernameSlotLimit?: number;
  usernameSlots?: { id: string; username: string; isPublic: boolean }[];
  visibility: Visibility;
  links: SocialLink[];
  skills: string[];
  projects: Project[];
  stats: { views: number; likes: number; dislikes: number };
  email: string;
  account: "active" | "suspended" | "disabled";
  invitedBy: string;
  discord?: {
    id: string;
    username: string;
    globalName: string | null;
    avatarUrl: string;
    publicFlags: number;
    publicBadges: string[];
    presenceStatus: "online" | "idle" | "dnd" | "offline" | "unknown";
    activities: {
      name: string;
      type: number;
      details?: string | null;
      state?: string | null;
    }[];
  };
  music?: { enabled: boolean; src: string | null; volume: number };
  customization?: Partial<ProfileCustomization>;
};

export const SITE = {
  name: "ETH",
  domain: "https://ethereums.me",
  tagline: "A place for your identity.",
  supporting:
    "An invite-only home for people, projects and the things they build.",
  copyright: "ETH",
};

export const RESERVED_ROUTES = [
  "owner",
  "admin",
  "api",
  "login",
  "invite",
  "discover",
  "members",
  "account",
  "settings",
  "terms",
  "privacy",
  "assets",
  "support",
  "404",
  "img",
];

export function profileUrl(username: string) {
  return `${SITE.domain}/${username}`;
}
