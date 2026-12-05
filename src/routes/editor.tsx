import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Monitor,
  Plus,
  Smartphone,
} from "lucide-react";
import { ProfileBackdrop, ProfileView } from "@/components/eth/profile";
import {
  DEFAULT_PROFILE_CUSTOMIZATION,
  type Member,
  type ProfileCustomization,
  type ProfileLayout,
  type Project,
  type Visibility,
} from "@/lib/fixtures";
import { cdn } from "@/lib/img";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/editor")({ component: Editor });

const editorGroups = [
  { label: "YOUR PROFILE", items: [
    ["identity", "Name & identity"], ["avatar", "Profile photo"], ["banner", "Banner"], ["bio", "About me"], ["status", "Status"],
  ] },
  { label: "MAKE IT YOURS", items: [
    ["layout", "Page layout"], ["accent", "Colors"], ["background", "Background"],
  ] },
  { label: "YOUR CONTENT", items: [
    ["links", "Social links"], ["projects", "Projects"], ["gallery", "Photo gallery"],
  ] },
  { label: "MORE SETTINGS", items: [
    ["skills", "Skills & interests"], ["privacy", "Privacy"], ["community", "Community widget"], ["usernames", "Extra usernames"],
    ["music", "Profile music"], ["sounds", "Sounds"], ["cursor", "Cursor"], ["effects", "Effects"], ["animation", "Entrance animation"],
    ["preview", "Preview"], ["backup", "Backups"],
  ] },
] as const;
type EditorCategory = (typeof editorGroups)[number]["items"][number][0];
const editorCategoryLabels: Record<EditorCategory, string> = {
  identity: "Identity", avatar: "Avatar", banner: "Banner", bio: "About me",
  status: "Status", skills: "Skills", privacy: "Privacy", layout: "Layout",
  accent: "Colors", background: "Background", links: "Social links",
  projects: "Projects", gallery: "Gallery", community: "Community", usernames: "Username slots", music: "Music",
  sounds: "Sound design", cursor: "Cursor", effects: "Visual effects",
  animation: "Animation", preview: "Preview", backup: "Backup & tools",
};
const layouts: { id: ProfileLayout; label: string; hint: string }[] = [
  { id: "default", label: "Default", hint: "Centered identity" },
  { id: "portfolio", label: "Portfolio", hint: "Work up front" },
  { id: "minimal", label: "Minimal", hint: "Quiet and compact" },
];
const backgrounds = [
  undefined,
  "/img/profile-1.png",
  "/img/profile-2.png",
  "/img/profile-3.png",
  "/img/hero.png",
];
const linkPlatforms = [
  ["website", "Website"], ["discord", "Discord"], ["github", "GitHub"],
  ["youtube", "YouTube"], ["twitch", "Twitch"], ["roblox", "Roblox"],
  ["x", "X"], ["instagram", "Instagram"], ["tiktok", "TikTok"],
  ["spotify", "Spotify"], ["soundcloud", "SoundCloud"],
] as const;

function colorRgb(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}
function rgbHex(r: number, g: number, b: number) {
  return "#" + [r, g, b].map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function hslHex(h: number, s: number, l: number) {
  const saturation = s / 100, lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const sector = Math.floor(h / 60) % 6;
  const rgb = sector === 0 ? [chroma, x, 0] : sector === 1 ? [x, chroma, 0] : sector === 2 ? [0, chroma, x] : sector === 3 ? [0, x, chroma] : sector === 4 ? [x, 0, chroma] : [chroma, 0, x];
  return rgbHex((rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255);
}
function shiftColor(hex: string, amount: number) {
  const { r, g, b } = colorRgb(hex);
  return rgbHex(r + (amount > 0 ? (255 - r) * amount : r * amount), g + (amount > 0 ? (255 - g) * amount : g * amount), b + (amount > 0 ? (255 - b) * amount : b * amount));
}
function relativeLuminance(hex: string) {
  const { r, g, b } = colorRgb(hex);
  const linear = [r, g, b].map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrastRatio(first: string, second: string) {
  const values = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function colorHsl(hex: string) {
  const { r: rr, g: gg, b: bb } = colorRgb(hex);
  const r = rr / 255, g = gg / 255, b = bb / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
  }
  return { h: Math.round((h * 60 + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function validateProfileDraft(profile: Member): string | null {
  const reserved = new Set(["owner", "admin", "api", "login", "invite", "discover", "members", "account", "settings", "terms", "privacy", "assets", "support", "404", "img"]);
  if (!/^[a-z0-9_]{2,20}$/.test(profile.username) || reserved.has(profile.username))
    return "Choose a valid username: 2–20 lowercase letters, numbers or underscores.";
  if (!profile.displayName.trim() || profile.displayName.length > 80)
    return "Your display name must contain 1–80 characters.";
  if (profile.bio.length > 280 || (profile.title?.length ?? 0) > 100 || (profile.status?.length ?? 0) > 80)
    return "One of your identity fields is over its character limit.";
  if (!/^#[0-9a-f]{6}$/i.test(profile.accent))
    return "Choose a valid six-digit accent color.";
  if (!["public", "unlisted", "hidden"].includes(profile.visibility))
    return "Choose a supported profile visibility.";
  if (!["default", "minimal", "portfolio"].includes(profile.layout))
    return "Choose a supported profile layout.";
  if (profile.links.length > 30 || profile.projects.length > 50 || profile.skills.length > 40)
    return "Your profile has reached a content limit.";
  if (profile.skills.some((skill) => skill.length > 60))
    return "A skill tag is over the 60-character limit.";
  if (profile.links.some((link) => link.title.length > 80 || link.url.length > 500))
    return "A social link is over its allowed length.";
  const allowedPlatforms = new Set(["website", "discord", "github", "youtube", "twitch", "roblox", "x", "instagram", "tiktok", "spotify", "soundcloud"]);
  for (const [index, link] of profile.links.entries()) {
    if (!link.title.trim() && !link.url.trim()) continue;
    if (!link.title.trim() || !link.url.trim())
      return `Social link ${index + 1} needs both a title and a URL.`;
    if (!allowedPlatforms.has(link.platform))
      return `Social link ${index + 1} uses an unsupported platform.`;
    const raw = link.url.trim();
    let valid: boolean;
    try {
      const url = new URL(raw);
      valid = ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch {
      const handle = raw.replace(/^@/, "");
      valid = link.platform === "discord"
        ? /^[a-zA-Z0-9-]{2,32}$/i.test(raw) || raw.toLowerCase().startsWith("discord.gg/") || raw.toLowerCase().startsWith("discord.com/invite/")
        : link.platform === "roblox"
          ? /^[0-9]{5,25}$/.test(raw)
          : ["github", "youtube", "twitch", "x", "instagram", "tiktok", "soundcloud"].includes(link.platform)
            && /^[a-zA-Z0-9._-]{1,100}$/.test(handle);
    }
    if (!valid) return `Social link ${index + 1} has an invalid URL or handle.`;
  }
  for (const [index, project] of profile.projects.entries()) {
    if (!project.title.trim()) continue;
    for (const [label, value] of [["project URL", project.url], ["repository URL", project.repo]] as const) {
      if (!value) continue;
      try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
          return `Project ${index + 1} has an invalid ${label}.`;
      } catch {
        return `Project ${index + 1} has an invalid ${label}.`;
      }
    }
    if (project.title.length > 100 || project.category.length > 60 || project.slug.length > 64)
      return `Project ${index + 1} has a field over its allowed length.`;
    if (!["In development", "Active", "Completed", "Archived"].includes(project.status))
      return `Project ${index + 1} has an unsupported status.`;
    if (project.technologies.length > 20 || project.technologies.some((technology) => technology.length > 60))
      return `Project ${index + 1} has too many or oversized technology tags.`;
    if (project.summary.length > 500)
      return `Project ${index + 1} description is over 500 characters.`;
  }
  if (profile.music && (!Number.isFinite(profile.music.volume) || profile.music.volume < 0 || profile.music.volume > 1))
    return "Music volume must be between 0 and 100%.";
  return null;
}

function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function isValidProfileBackup(value: unknown): value is Partial<Member> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  const stringFields = ["username", "displayName", "title", "bio", "status", "location", "accent", "layout", "background", "avatarUrl", "bannerUrl", "category", "visibility"];
  if (stringFields.some((key) => data[key] !== undefined && typeof data[key] !== "string")) return false;
  if (data.skills !== undefined && (!Array.isArray(data.skills) || !data.skills.every((item) => typeof item === "string"))) return false;
  if (data.links !== undefined && (!Array.isArray(data.links) || !data.links.every((item) => {
    if (!item || typeof item !== "object") return false;
    const link = item as Record<string, unknown>;
    return ["id", "platform", "title", "url"].every((key) => typeof link[key] === "string");
  }))) return false;
  if (data.projects !== undefined && (!Array.isArray(data.projects) || !data.projects.every((item) => {
    if (!item || typeof item !== "object") return false;
    const project = item as Record<string, unknown>;
    return ["id", "slug", "title", "summary", "category", "status", "image"].every((key) => typeof project[key] === "string")
      && (project.technologies === undefined || (Array.isArray(project.technologies) && project.technologies.every((item) => typeof item === "string")));
  }))) return false;
  if (data.music !== undefined) {
    if (!data.music || typeof data.music !== "object" || Array.isArray(data.music)) return false;
    const music = data.music as Record<string, unknown>;
    if (typeof music.enabled !== "boolean" || !(typeof music.src === "string" || music.src === null) || typeof music.volume !== "number") return false;
  }
  if (data.customization !== undefined && (!data.customization || typeof data.customization !== "object" || Array.isArray(data.customization))) return false;
  return true;
}

type ProfileVersion = { id: string; createdAt: number; profile: Partial<Member> };
function editableProfileSnapshot(value: Member): Partial<Member> {
  const { id, email, stats, discord, invitedBy, account, badges, badgeDetails, joined, featured, ...editable } = value;
  void id; void email; void stats; void discord; void invitedBy; void account; void badges; void badgeDetails; void joined; void featured;
  return editable;
}
function Editor() {
  const [member, setMember] = useState<Member | null>(null);
  const [versions, setVersions] = useState<ProfileVersion[]>([]);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryDraft, setGalleryDraft] = useState("");
  const [gallerySaving, setGallerySaving] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [draft, setDraft] = useState<Member | null>(null);
  const [activeCategory, setActiveCategory] = useState<EditorCategory>("identity");
  const [showMoreSections, setShowMoreSections] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewWidth, setPreviewWidth] = useState(760);
  const [previewReplayKey, setPreviewReplayKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState("");
  const [usernameSlots, setUsernameSlots] = useState<{ id: string; username: string; is_public: number }[]>([]);
  const [usernameSlotLimit, setUsernameSlotLimit] = useState(3);
  const [newSlotUsername, setNewSlotUsername] = useState("");
  const [slotBusy, setSlotBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/member/gallery", { cache: "no-store" }).then(async response => response.ok ? await response.json() as { images?: string[] } : { images: [] }).then(data => { if (active) setGalleryImages(data.images ?? []); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/member/profile", { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json()) as {
          member?: Member;
          error?: string;
        };
        if (!response.ok || !body.member)
          throw new Error(body.error ?? "Could not load this profile.");
        return body.member;
      })
      .then((value) => {
        if (active) {
          setMember(value);
          setDraft(value);
          const key = "eth-profile-history-v1:" + value.username;
          let initial: ProfileVersion[] = [{ id: crypto.randomUUID(), createdAt: Date.now(), profile: editableProfileSnapshot(value) }];
          try {
            const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
            const valid = Array.isArray(stored) ? stored.filter((entry): entry is ProfileVersion =>
              !!entry && typeof entry === "object" && typeof (entry as ProfileVersion).id === "string" &&
              typeof (entry as ProfileVersion).createdAt === "number" && isValidProfileBackup((entry as ProfileVersion).profile)
            ).slice(0, 12) : [];
            if (valid.length) initial = valid;
            localStorage.setItem(key, JSON.stringify(initial));
          } catch { /* Cloud history still works when browser storage is unavailable. */ }
          setVersions(initial);
          void fetch('/api/member/profile-history', { cache: 'no-store' }).then(async response => response.ok ? await response.json() as { versions?: ProfileVersion[] } : { versions: [] }).then(data => {
            if (!active || !Array.isArray(data.versions)) return;
            const remote = data.versions.filter(entry => !!entry && typeof entry.id === 'string' && typeof entry.createdAt === 'number' && isValidProfileBackup(entry.profile)).slice(0, 12);
            if (remote.length) { setVersions(remote); try { localStorage.setItem(key, JSON.stringify(remote)); } catch { /* Optional local cache. */ } }
            else void Promise.all(initial.map(version => fetch('/api/member/profile-history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(version) }).catch(() => undefined)));
          }).catch(() => undefined);
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load this profile.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setShowOnboarding(localStorage.getItem("eth-profile-onboarding-dismissed") !== "1"); }
      catch { setShowOnboarding(true); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/member/usernames", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json() as { slots?: { id: string; username: string; is_public: number }[]; limit?: number };
        if (!response.ok) throw new Error("Could not load username slots.");
        if (active) { setUsernameSlots(data.slots ?? []); setUsernameSlotLimit(data.limit ?? 3); }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function updateUsernameSlot(action: "claim" | "release" | "visibility", slot?: { id: string; is_public: number }) {
    if (slotBusy) return;
    setSlotBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/member/usernames", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action === "claim" ? { action, username: newSlotUsername } : action === "release" ? { action, id: slot?.id } : { action, id: slot?.id, isPublic: !slot?.is_public }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update username slot.");
      const refreshed = await fetch("/api/member/usernames", { cache: "no-store" });
      const current = await refreshed.json() as { slots?: { id: string; username: string; is_public: number }[]; limit?: number };
      setUsernameSlots(current.slots ?? []); setUsernameSlotLimit(current.limit ?? usernameSlotLimit);
      if (action === "claim") setNewSlotUsername("");
      setNotice(action === "claim" ? "Username claimed." : action === "release" ? "Username released." : "Visibility updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update username slot."); }
    finally { setSlotBusy(false); }
  }

  async function copyValue(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Copied to clipboard.");
    } catch {
      setError("Clipboard access was blocked by this browser.");
    }
  }

  async function saveGallery(next: string[]) {
    setGallerySaving(true); setError("");
    try { const response = await fetch("/api/member/gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images: next }) }); const data = await response.json() as { images?: string[]; error?: string }; if (!response.ok) throw new Error(data.error ?? "Could not save gallery."); setGalleryImages(data.images ?? next); setNotice("Gallery saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save gallery."); }
    finally { setGallerySaving(false); }
  }

  async function uploadGalleryFile(file: File) {
    setGallerySaving(true); setError("");
    try {
      const form = new FormData(); form.append("file", file); form.append("category", "gallery");
      const upload = await fetch("/api/member/media", { method: "POST", body: form });
      const uploaded = await upload.json() as { url?: string; error?: string };
      if (!upload.ok || !uploaded.url) throw new Error(uploaded.error ?? "Could not upload gallery image.");
      const next = [...galleryImages, uploaded.url].slice(0, 12);
      const save = await fetch("/api/member/gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images: next }) });
      const result = await save.json() as { images?: string[]; error?: string };
      if (!save.ok) throw new Error(result.error ?? "Image uploaded, but the gallery could not be saved.");
      setGalleryImages(result.images ?? next); setNotice("Image uploaded and added to your gallery.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not upload gallery image."); }
    finally { setGallerySaving(false); }
  }

  function exportableProfile() { return draft ? editableProfileSnapshot(draft) : {}; }
  function restoreVersion(version: ProfileVersion) {
    if (!draft || !isValidProfileBackup(version.profile)) return;
    setDraft(current => current ? { ...current, ...version.profile } : current);
    setNotice("Version loaded into your draft. Review it and publish to restore it."); setError("");
  }
  function removeVersion(id: string) {
    void fetch('/api/member/profile-history', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => undefined);
    const next = versions.filter(version => version.id !== id); setVersions(next);
    if (draft) { try { localStorage.setItem("eth-profile-history-v1:" + draft.username, JSON.stringify(next)); } catch { /* local history is optional */ } }
  }

  function exportEditableProfile() {
    const blob = new Blob([JSON.stringify(exportableProfile(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `eth-profile-${draft?.username ?? "backup"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Editable profile backup downloaded.");
  }

  function addLink(platform: Member["links"][number]["platform"], title: string) {
    set("links", [...(draft?.links ?? []), { id: crypto.randomUUID(), platform, title, url: "" }]);
  }

  const dirty = Boolean(
    member && draft && JSON.stringify(draft) !== JSON.stringify(member),
  );
  const set = <K extends keyof Member>(key: K, value: Member[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  const updateCustomization = (patch: Partial<ProfileCustomization>) =>
    set("customization", {
      ...DEFAULT_PROFILE_CUSTOMIZATION,
      ...draft?.customization,
      ...patch,
    });

  async function uploadImage(
    category: "avatar" | "banner" | "background" | "project" | "music",
    file?: File,
    projectIndex?: number,
  ) {
    if (!file) return;
    const maxBytes = category === "music" ? 15 * 1024 * 1024 : category === "avatar" ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
    const allowedMime = category === "music"
      ? ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/wav", "audio/x-wav", "audio/ogg", "audio/aac", "audio/flac", "audio/webm"]
      : ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];
    if (!allowedMime.includes(file.type.toLowerCase())) {
      setError(category === "music" ? "Use MP3, M4A, AAC, WAV, OGG, FLAC, or WebM audio." : "Use a PNG, JPG, WebP, GIF, or AVIF image.");
      return;
    }
    if (file.size < 1 || file.size > maxBytes) {
      setError(`This file must be smaller than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
      return;
    }
    setError("");
    setNotice("");
    setUploading(category === "project" ? `project-${projectIndex}` : category);
    setError("");
    setNotice("");
    try {
      const data = new FormData();
      data.set("file", file);
      data.set("category", category);
      const response = await fetch("/api/member/media", {
        method: "POST",
        credentials: "same-origin",
        body: data,
      });
      const result = (await response.json()) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !result.url)
        throw new Error(result.error || "File upload failed.");

      if (category === "avatar") set("avatarUrl", result.url);
      else if (category === "banner") set("bannerUrl", result.url);
      else if (category === "background") set("background", result.url);
      else if (category === "music") {
        set("music", {
          enabled: draft?.music?.enabled ?? false,
          src: result.url,
          volume: draft?.music?.volume ?? 0.25,
        });
      } else if (category === "project" && projectIndex !== undefined) {
        set(
          "projects",
          (draft?.projects ?? []).map((project, itemIndex) =>
            itemIndex === projectIndex
              ? { ...project, image: result.url! }
              : project,
          ),
        );
      }
      setNotice("File uploaded. Save your profile to publish the change.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "File upload failed.");
    } finally {
      setUploading("");
    }
  }

  async function save() {
    if (!draft) return;
    const validationError = validateProfileDraft(draft);
    if (validationError) {
      setError(validationError);
      setNotice("");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/member/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile: draft }),
      });
      const body = (await response.json()) as {
        member?: Member;
        error?: string;
      };
      if (!response.ok || !body.member)
        throw new Error(body.error ?? "Could not save profile changes.");
      const nextVersion: ProfileVersion = { id: crypto.randomUUID(), createdAt: Date.now(), profile: editableProfileSnapshot(body.member) };
      const nextVersions = [nextVersion, ...versions.filter(version => JSON.stringify(version.profile) !== JSON.stringify(nextVersion.profile))].slice(0, 12);
      setVersions(nextVersions);
      let cloudHistorySaved = false;
      try { const historyResponse = await fetch('/api/member/profile-history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(nextVersion) }); cloudHistorySaved = historyResponse.ok; } catch { /* Browser history remains available if cloud history is unavailable. */ }
      try { localStorage.setItem("eth-profile-history-v1:" + body.member.username, JSON.stringify(nextVersions)); } catch { /* local history is optional */ }
      setMember(body.member); setDraft(body.member);
      setNotice(cloudHistorySaved ? "Profile changes saved. Version history synced to your account and this browser." : "Profile saved. A browser-local snapshot was added; cloud history could not sync.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save profile changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!dirty) return;
    const protectUnsavedChanges = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protectUnsavedChanges);
    return () => window.removeEventListener("beforeunload", protectUnsavedChanges);
  }, [dirty]);

  useEffect(() => {
    const handleEditorShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty && !saving) document.getElementById("eth-publish-button")?.click();
      }
    };
    window.addEventListener("keydown", handleEditorShortcut);
    return () => window.removeEventListener("keydown", handleEditorShortcut);
  }, [dirty, saving]);

  if (loading)
    return (
      <p className="py-16 text-center text-sm text-text-3">Loading profile…</p>
    );
  if (!draft)
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-rose-200">
          {error || "Profile not found."}
        </p>
        <Link to="/" className="text-xs text-text-2">
          Back to ETH
        </Link>
      </div>
    );

  const setupSteps = [
    { label: "Add a profile image", done: Boolean(draft.avatarUrl), category: "avatar" as EditorCategory },
    { label: "Write your introduction", done: Boolean(draft.bio.trim()), category: "bio" as EditorCategory },
    { label: "Add a profile title", done: Boolean(draft.title?.trim()), category: "identity" as EditorCategory },
    { label: "Add social links", done: draft.links.some(item => item.title.trim() && item.url.trim()), category: "links" as EditorCategory },
    { label: "Showcase a project", done: draft.projects.some(item => item.title.trim()), category: "projects" as EditorCategory },
    { label: "Add skills", done: draft.skills.length > 0, category: "skills" as EditorCategory },
    { label: "Choose your profile design", done: draft.accent !== "#758DEB" || Boolean(draft.background) || draft.layout !== "default", category: "accent" as EditorCategory },
  ];
  const setupComplete = setupSteps.filter(step => step.done).length;

  return (
    <div className="space-y-6">
      {showOnboarding && setupComplete < setupSteps.length && <section className="rounded-xl border border-border bg-eth-bg-2 p-4 sm:p-5" aria-labelledby="profile-setup-title">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-[.18em] text-text-3">Getting started</p><h2 id="profile-setup-title" className="mt-1 text-sm font-semibold">Make your profile yours</h2><p className="mt-1 text-xs text-text-3">{setupComplete} of {setupSteps.length} essentials completed. Your changes stay in draft until you publish.</p></div><button type="button" onClick={() => { setShowOnboarding(false); try { localStorage.setItem("eth-profile-onboarding-dismissed", "1"); } catch { /* storage is optional */ } }} className="rounded-md px-2 py-1 text-[10px] text-text-3 hover:text-foreground">Dismiss</button></div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#758DEB] transition-all" style={{ width: (setupComplete / setupSteps.length * 100) + "%" }}/></div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{setupSteps.map(step => <button key={step.label} type="button" onClick={() => setActiveCategory(step.category)} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left transition hover:bg-white/[.035]"><span className={'grid size-5 shrink-0 place-items-center rounded-full border text-[10px] '+(step.done?'border-emerald-300/30 bg-emerald-300/10 text-emerald-200':'border-border text-text-3')}>{step.done?'✓':'·'}</span><span className="text-xs">{step.label}</span></button>)}</div>
      </section>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text-2">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> ETH
          </Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">
            {draft.displayName} <span className="font-mono text-sm font-normal text-text-3">@{draft.username}</span>
          </h1>
          <p className="mt-1 text-[11px] text-text-3">Profile studio <span className="mx-1.5">/</span> {editorCategoryLabels[activeCategory]}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("text-xs", dirty ? "text-[#e3b98a]" : "text-text-3")} aria-live="polite">{dirty ? "Unsaved changes" : "All changes saved"}</span>
          <button type="button" disabled={!dirty || saving} onClick={() => setDraft(member)} className="h-8 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground disabled:opacity-40">Discard</button>
          <button id="eth-publish-button" type="button" disabled={!dirty || saving} onClick={() => void save()} className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">{saving ? "Saving…" : "Publish changes"}</button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200">{notice}</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-eth-bg-2">
          <div className="grid min-h-[680px] lg:grid-cols-[12rem_minmax(0,1fr)]">
            <nav aria-label="Profile editor categories" className="border-b border-border bg-black/[0.12] p-2 lg:border-b-0 lg:border-r">
              <div className="mb-3 px-2 pt-2">
                <p className="text-[10px] font-semibold tracking-[0.18em] text-text-3">PROFILE EDITOR</p>
                <p className="mt-1 text-xs text-text-2">Start with the basics. More tools are below.</p>
              </div>
              <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                {editorGroups.filter((group) => showMoreSections || group.label !== "MORE SETTINGS").map((group) => (
                  <div key={group.label} className="shrink-0 lg:mb-3">
                    <p className="hidden px-2 pb-1.5 pt-2 text-[9px] font-semibold tracking-[0.16em] text-text-3 lg:block">{group.label}</p>
                    <div className="flex gap-1 lg:flex-col">
                      {group.items.map(([id, label]) => (
                        <button key={id} type="button" aria-current={activeCategory === id ? "page" : undefined} onClick={() => setActiveCategory(id)} className={cn("flex min-h-8 items-center gap-2 whitespace-nowrap rounded-md px-2.5 py-2 text-left text-[11px] transition-colors lg:w-full", activeCategory === id ? "bg-white/[0.09] text-foreground ring-1 ring-inset ring-white/[0.08]" : "text-text-3 hover:bg-white/[0.04] hover:text-text-2")}>
                          <span className={cn("size-1.5 shrink-0 rounded-full", activeCategory === id ? "bg-[#94A6F4]" : "bg-white/15")} />
                          <span>{label}</span>
                          {activeCategory === id && <span className="ml-auto hidden text-[10px] text-text-3 lg:inline">›</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setShowMoreSections((value) => !value)} aria-expanded={showMoreSections} className="mt-2 flex min-h-9 w-full items-center justify-between rounded-md border border-border px-2.5 text-left text-[11px] text-text-2 transition hover:bg-white/[0.04]">
                <span>{showMoreSections ? "Hide extra settings" : "More settings"}</span><span aria-hidden="true">{showMoreSections ? "−" : "+"}</span>
              </button>
              <div className="mt-3 hidden rounded-lg border border-border/70 p-2.5 lg:block">
                <p className="text-[10px] font-medium text-text-2">Quick status</p>
                <p className="mt-1 text-[10px] leading-relaxed text-text-3">{dirty ? "Your edits are local until you publish." : "Your profile is up to date."}</p>
              </div>
            </nav>

            <div className="min-w-0 p-4 sm:p-5">
              {activeCategory === "identity" && <EditorPanel title="Identity" description="The details people recognize you by. Your username is also your public profile address.">
                <TextField label="Username / profile URL" value={draft.username} onChange={(value) => set("username", value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20))} />
                <p className="-mt-3 text-[10px] text-text-3">2–20 lowercase letters, numbers or underscores. Your address: ethereums.me/{draft.username}</p>
                <TextField label="Display name" value={draft.displayName} onChange={(value) => set("displayName", value.slice(0, 40))} />
                <TextField label="Profile title" value={draft.title ?? ""} onChange={(value) => set("title", value || undefined)} />
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Make username from my name" onClick={() => set("username", draft.displayName.toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20) || draft.username)} />
                  <ToolButton label="Clean up display name" onClick={() => set("displayName", draft.displayName.trim().replace(/\s+/g, " "))} />
                  <ToolButton label="Remove profile title" onClick={() => set("title", undefined)} />
                </div>
              </EditorPanel>}

              {activeCategory === "avatar" && <EditorPanel title="Avatar" description="Set the image that represents you across ETH. Animated GIFs are supported.">
                <div className="flex items-center gap-4 rounded-xl border border-border bg-background/30 p-3">
                  {draft.avatarUrl ? <img src={draft.avatarUrl} alt="Avatar preview" className="size-20 rounded-full border border-border object-cover" /> : <div className="grid size-20 place-items-center rounded-full border border-dashed border-border text-[10px] text-text-3">No avatar</div>}
                  <div className="min-w-0 flex-1"><p className="text-xs font-medium text-foreground">Live avatar preview</p><p className="mt-1 break-all text-[10px] text-text-3">{draft.avatarUrl || "Upload an image or paste a URL."}</p></div>
                </div>
                <label className="block rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-2 hover:bg-white/[0.03]"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={!!uploading} onChange={(event) => { void uploadImage("avatar", event.target.files?.[0]); event.currentTarget.value = ""; }} className="sr-only" /><span className="font-medium text-foreground">{uploading === "avatar" ? "Uploading…" : "Choose avatar file"}</span><span className="mt-1 block text-[10px] text-text-3">PNG · JPG · WebP · GIF · AVIF</span></label>
                <TextField label="Avatar image URL" value={draft.avatarUrl ?? ""} onChange={(value) => set("avatarUrl", value || undefined)} />
                <ChoiceGroup label="Avatar shape" value={draft.customization?.avatarShape??"circle"} options={[["circle","Circle"],["rounded","Rounded"],["square","Square"]]} onChange={(value)=>updateCustomization({avatarShape:value as ProfileCustomization["avatarShape"]})} />
                <ChoiceGroup label="Image fit" value={draft.customization?.avatarFit??"cover"} options={[["cover","Fill frame"],["contain","Fit whole image"]]} onChange={(value)=>updateCustomization({avatarFit:value as ProfileCustomization["avatarFit"]})} />
                <label className="block text-xs text-text-2">Image zoom <span className="float-right font-mono text-text-3">{Math.round((draft.customization?.avatarZoom??1)*100)}%</span><input type="range" min="80" max="140" step="5" value={Math.round((draft.customization?.avatarZoom??1)*100)} onChange={(event)=>updateCustomization({avatarZoom:Number(event.target.value)/100})} className="mt-2 w-full accent-white" /></label>
                <ToggleRow label="Accent border" checked={draft.customization?.avatarBorder??true} onChange={(checked)=>updateCustomization({avatarBorder:checked})} />
                <ToggleRow label="Accent glow" checked={draft.customization?.avatarGlow??false} onChange={(checked)=>updateCustomization({avatarGlow:checked})} />
                <div className="flex flex-wrap gap-2"><ToolButton label="Reset avatar style" onClick={()=>updateCustomization({avatarShape:"circle",avatarFit:"cover",avatarZoom:1,avatarBorder:true,avatarGlow:false})} /><ToolButton label="Copy avatar settings" onClick={()=>void copyValue(JSON.stringify({shape:draft.customization?.avatarShape??"circle",fit:draft.customization?.avatarFit??"cover",zoom:draft.customization?.avatarZoom??1,border:draft.customization?.avatarBorder??true,glow:draft.customization?.avatarGlow??false},null,2))} /></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Remove avatar" onClick={() => set("avatarUrl", undefined)} />
                  <ToolButton label="Copy image URL" onClick={() => void copyValue(draft.avatarUrl ?? "")} />
                  <ToolButton label="Open image" onClick={() => { if (draft.avatarUrl) window.open(draft.avatarUrl,"_blank","noopener,noreferrer"); }} />
                  <ToolButton label="Use banner as avatar" onClick={() => set("avatarUrl",draft.bannerUrl)} />
                  <ToolButton label="Use background as avatar" onClick={() => set("avatarUrl",draft.background)} />
                  <ToolButton label="Use Discord avatar" onClick={() => set("avatarUrl",draft.discord?.avatarUrl)} />
                  <ToolButton label="Reset to Discord avatar" onClick={() => set("avatarUrl",undefined)} />
                </div>
              </EditorPanel>}

              {activeCategory === "banner" && <EditorPanel title="Profile banner" description="Give the top of your profile its own visual identity.">
                {draft.bannerUrl ? <img src={draft.bannerUrl} alt="Banner preview" className="h-32 w-full rounded-lg border border-border object-cover" /> : <div className="grid h-32 place-items-center rounded-lg border border-dashed border-border text-xs text-text-3">No banner selected</div>}
                <label className="block rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-2 hover:bg-white/[0.03]"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={!!uploading} onChange={(event) => { void uploadImage("banner", event.target.files?.[0]); event.currentTarget.value = ""; }} className="sr-only" /><span className="font-medium text-foreground">{uploading === "banner" ? "Uploading…" : "Upload banner artwork"}</span><span className="mt-1 block text-[10px] text-text-3">Wide images work best · GIF supported</span></label>
                <TextField label="Banner image URL" value={draft.bannerUrl ?? ""} onChange={(value) => set("bannerUrl", value || undefined)} />
                <ChoiceGroup label="Banner image fit" value={draft.customization?.bannerFit??"cover"} options={[["cover","Fill frame"],["contain","Fit whole image"]]} onChange={(value)=>updateCustomization({bannerFit:value as ProfileCustomization["bannerFit"]})} />
                <label className="block text-xs text-text-2">Horizontal focal point <span className="float-right font-mono text-text-3">{draft.customization?.bannerPositionX??50}%</span><input type="range" min="0" max="100" step="5" value={draft.customization?.bannerPositionX??50} onChange={(event)=>updateCustomization({bannerPositionX:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Vertical focal point <span className="float-right font-mono text-text-3">{draft.customization?.bannerPositionY??50}%</span><input type="range" min="0" max="100" step="5" value={draft.customization?.bannerPositionY??50} onChange={(event)=>updateCustomization({bannerPositionY:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Brightness <span className="float-right font-mono text-text-3">{draft.customization?.bannerBrightness??32}%</span><input type="range" min="10" max="100" step="5" value={draft.customization?.bannerBrightness??32} onChange={(event)=>updateCustomization({bannerBrightness:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Blur <span className="float-right font-mono text-text-3">{draft.customization?.bannerBlur??2}px</span><input type="range" min="0" max="12" step="1" value={draft.customization?.bannerBlur??2} onChange={(event)=>updateCustomization({bannerBlur:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <div className="flex flex-wrap gap-2"><ToolButton label="Focus left" onClick={()=>updateCustomization({bannerPositionX:20,bannerPositionY:50})} /><ToolButton label="Focus center" onClick={()=>updateCustomization({bannerPositionX:50,bannerPositionY:50})} /><ToolButton label="Focus right" onClick={()=>updateCustomization({bannerPositionX:80,bannerPositionY:50})} /><ToolButton label="Focus top" onClick={()=>updateCustomization({bannerPositionX:50,bannerPositionY:20})} /><ToolButton label="Focus bottom" onClick={()=>updateCustomization({bannerPositionX:50,bannerPositionY:80})} /><ToolButton label="Reset banner style" onClick={()=>updateCustomization({bannerFit:"cover",bannerPositionX:50,bannerPositionY:50,bannerBrightness:32,bannerBlur:2})} /></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Remove banner" onClick={() => set("bannerUrl", undefined)} />
                  <ToolButton label="Copy banner URL" onClick={() => void copyValue(draft.bannerUrl ?? "")} />
                  <ToolButton label="Open banner" onClick={() => { if (draft.bannerUrl) window.open(draft.bannerUrl,"_blank","noopener,noreferrer"); }} />
                  <ToolButton label="Use avatar as banner" onClick={() => set("bannerUrl",draft.avatarUrl)} />
                  <ToolButton label="Use background as banner" onClick={() => set("bannerUrl",draft.background)} />
                  <ToolButton label="Set hero banner" onClick={() => set("bannerUrl","/img/hero.png")} />
                  <ToolButton label="Reset banner" onClick={() => set("bannerUrl",undefined)} />
                </div>
              </EditorPanel>}

              {activeCategory === "bio" && <EditorPanel title="About me" description="Write a short introduction. Keep it readable and make it sound like you.">
                <label className="block"><textarea value={draft.bio} onChange={(event) => set("bio", event.target.value.slice(0, 280))} rows={8} maxLength={280} placeholder="A little about yourself…" className="w-full resize-y rounded-lg border border-border bg-background/60 px-3 py-3 text-sm leading-relaxed outline-none focus:border-white/20" /><span className="mt-1 flex justify-between font-mono text-[10px] text-text-3"><span>{draft.bio.trim() ? draft.bio.trim().split(/\s+/).length + " words" : "Start writing"}</span><span>{draft.bio.length}/280</span></span></label>
                <div className="space-y-2 rounded-lg border border-border p-3">
                  <p className="text-xs font-medium text-foreground">Need a starting point?</p>
                  <p className="text-[10px] text-text-3">Choose an idea to add to your bio, then make it sound like you.</p>
                  <div className="flex flex-wrap gap-2">
                    <ToolButton label="Creator" onClick={() => set("bio", "I make things, share ideas, and enjoy bringing creative projects to life.")} />
                    <ToolButton label="Developer" onClick={() => set("bio", "I build things for the web and love learning how technology works.")} />
                    <ToolButton label="Gamer" onClick={() => set("bio", "Usually gaming, discovering new music, or hanging out with friends.")} />
                    <ToolButton label="Simple intro" onClick={() => set("bio", "Hey, I'm " + draft.displayName + ". Welcome to my corner of ETH.")} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Trim spaces" onClick={() => set("bio", draft.bio.trim().replace(/[ \t]+/g, " "))} />
                  <ToolButton label="Remove line breaks" onClick={() => set("bio", draft.bio.replace(/\s*\n\s*/g, " "))} />
                  <ToolButton label="Compact paragraphs" onClick={() => set("bio", draft.bio.replace(/\n{3,}/g, "\n\n").trim())} />
                  <ToolButton label="Sentence case" onClick={() => set("bio", draft.bio.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix: string, letter: string) => prefix + letter.toUpperCase()))} />
                  <ToolButton label="Title Case" onClick={() => set("bio", draft.bio.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase()))} />
                  <ToolButton label="UPPERCASE" onClick={() => set("bio", draft.bio.toUpperCase())} />
                  <ToolButton label="lowercase" onClick={() => set("bio", draft.bio.toLowerCase())} />
                  <ToolButton label="Remove duplicate lines" onClick={() => set("bio", [...new Set(draft.bio.split("\n").map((line) => line.trim()))].join("\n"))} />
                  <ToolButton label="Sort lines A–Z" onClick={() => set("bio", draft.bio.split("\n").sort((a,b) => a.localeCompare(b)).join("\n"))} />
                  <ToolButton label="Reverse lines" onClick={() => set("bio", draft.bio.split("\n").reverse().join("\n"))} />
                  <ToolButton label="Add bullet points" onClick={() => set("bio", draft.bio.split("\n").map((line) => line.trim() && !/^[•-]\s/.test(line) ? "• " + line.trim() : line).join("\n"))} />
                  <ToolButton label="Remove bullets" onClick={() => set("bio", draft.bio.replace(/^\s*[•*-]\s?/gm, ""))} />
                  <ToolButton label="Strip markdown" onClick={() => set("bio", draft.bio.replace(/[*_~`]/g, ""))} />
                  <ToolButton label="Remove URLs" onClick={() => set("bio", draft.bio.replace(/https?:\/\/\S+/gi, "").replace(/\s{2,}/g, " ").trim())} />
                  <ToolButton label="Reverse text" onClick={() => set("bio", [...draft.bio].reverse().join(""))} />
                  <ToolButton label="Clear bio" onClick={() => set("bio", "")} />
                  <ToolButton label="Copy bio" onClick={() => void copyValue(draft.bio)} />
                </div>
                <div className="rounded-lg border border-border p-3"><p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-text-3">Live text preview</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-2">{draft.bio || "Your bio will appear here."}</p></div>
              </EditorPanel>}

              {activeCategory === "status" && <EditorPanel title="Status & details" description="Add a small signal about what you're doing and where you're based.">
                <TextField label="Current status" value={draft.status ?? ""} onChange={(value) => set("status", value.slice(0, 60) || undefined)} />
                <div className="flex flex-wrap gap-2">{["Building something", "Available", "Busy", "Away", "Creating", "Do not disturb"].map((value) => <ToolButton key={value} label={value} onClick={() => set("status", value)} />)}</div>
                <TextField label="Location" value={draft.location ?? ""} onChange={(value) => set("location", value.slice(0, 60) || undefined)} />
                <TextField label="Profile category" value={draft.category} onChange={(value) => set("category", value.slice(0, 40))} />
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Clear status" onClick={() => set("status", undefined)} />
                  <ToolButton label="Clear location" onClick={() => set("location", undefined)} />
                  <ToolButton label="Copy status" onClick={() => void copyValue(draft.status ?? "")} />
                  <ToolButton label="Copy location" onClick={() => void copyValue(draft.location ?? "")} />
                  <ToolButton label="Copy profile details" onClick={() => void copyValue([draft.status, draft.location, draft.category].filter(Boolean).join(" · "))} />
                  <ToolButton label="Trim status" onClick={() => set("status", draft.status?.trim().replace(/\s+/g, " ") || undefined)} />
                  <ToolButton label="Title Case status" onClick={() => set("status", draft.status?.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) || undefined)} />
                  <ToolButton label="lowercase status" onClick={() => set("status", draft.status?.toLowerCase() || undefined)} />
                  <ToolButton label="UPPERCASE status" onClick={() => set("status", draft.status?.toUpperCase() || undefined)} />
                  <ToolButton label="Trim location" onClick={() => set("location", draft.location?.trim() || undefined)} />
                  <ToolButton label="Clear category" onClick={() => set("category", "")} />
                  <ToolButton label="Reset category" onClick={() => set("category", "Member")} />
                </div>
              </EditorPanel>}

              {activeCategory === "skills" && <EditorPanel title="Skills & interests" description="Manage the tags that describe what you do. Separate items with commas.">
                <TextField label="Skills" value={draft.skills.join(", ")} onChange={(value) => set("skills", value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 40))} />
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Sort A–Z" onClick={() => set("skills", [...draft.skills].sort((a,b) => a.localeCompare(b)))} />
                  <ToolButton label="Sort Z–A" onClick={() => set("skills", [...draft.skills].sort((a,b) => b.localeCompare(a)))} />
                  <ToolButton label="Remove duplicates" onClick={() => set("skills", [...new Map(draft.skills.map((skill) => [skill.toLowerCase(), skill] as const)).values()])} />
                  <ToolButton label="Trim all tags" onClick={() => set("skills", draft.skills.map((skill) => skill.trim()).filter(Boolean))} />
                  <ToolButton label="Title Case" onClick={() => set("skills", draft.skills.map((skill) => skill.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase())))} />
                  <ToolButton label="lowercase" onClick={() => set("skills", draft.skills.map((skill) => skill.toLowerCase()))} />
                  <ToolButton label="UPPERCASE" onClick={() => set("skills", draft.skills.map((skill) => skill.toUpperCase()))} />
                  <ToolButton label="Remove short tags" onClick={() => set("skills", draft.skills.filter((skill) => skill.trim().length >= 3))} />
                  <ToolButton label="Limit to 30 chars" onClick={() => set("skills", draft.skills.map((skill) => skill.slice(0, 30)))} />
                  <ToolButton label="Remove empty tags" onClick={() => set("skills", draft.skills.filter((skill) => skill.trim()))} />
                  <ToolButton label="Reverse order" onClick={() => set("skills", [...draft.skills].reverse())} />
                  <ToolButton label="Copy as list" onClick={() => void copyValue(draft.skills.map((skill) => "• " + skill).join("\n"))} /><ToolButton label="Copy as JSON" onClick={() => void copyValue(JSON.stringify(draft.skills,null,2))} /><ToolButton label="Sort by length" onClick={() => set("skills",[...draft.skills].sort((a,b)=>a.length-b.length||a.localeCompare(b)))} />
                  <ToolButton label="Copy hashtags" onClick={() => void copyValue(draft.skills.map((skill) => "#" + skill.replace(/\s+/g, "")).join(" "))} />
                  <ToolButton label="Clear all skills" onClick={() => set("skills", [])} />
                </div>
                <div className="rounded-lg border border-border p-3"><div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-medium uppercase tracking-wider text-text-3">Your skill tags</span><span className="font-mono text-[10px] text-text-3">{draft.skills.length}/40</span></div><div className="flex flex-wrap gap-1.5">{draft.skills.map((skill, index) => <button key={skill + index} type="button" onClick={() => set("skills", draft.skills.filter((_, itemIndex) => itemIndex !== index))} title="Remove skill" className="rounded-full border border-border px-2.5 py-1 text-[10px] text-text-2 hover:border-rose-400/40 hover:text-rose-200">{skill} ×</button>)}</div></div>
              </EditorPanel>}

              {activeCategory === "privacy" && <EditorPanel title="Privacy & visibility" description="Control whether people can discover your profile by its public address.">
                <ChoiceGroup label="Profile visibility" value={draft.visibility} options={[["public","Public"],["unlisted","Unlisted"],["hidden","Hidden"]]} onChange={(value) => set("visibility", value as Visibility)} />
                <div className="rounded-lg border border-border bg-background/30 p-3"><p className="text-xs font-medium text-foreground">{draft.visibility === "public" ? "Public profile" : draft.visibility === "unlisted" ? "Unlisted profile" : draft.visibility === "hidden" ? "Hidden profile" : draft.visibility === "disabled" ? "Disabled profile" : "Draft profile"}</p><p className="mt-1 text-[11px] leading-relaxed text-text-3">{draft.visibility === "public" ? "Your profile can be discovered and opened by visitors." : draft.visibility === "unlisted" ? "People with your direct link can reach your profile, but it is not listed publicly." : "Your profile is not presented as a normal public profile."}</p></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Set profile public" onClick={() => set("visibility", "public")} />
                  <ToolButton label="Set unlisted" onClick={() => set("visibility", "unlisted")} />
                  <ToolButton label="Hide profile" onClick={() => set("visibility", "hidden")} />
                  <ToolButton label="Copy direct profile URL" onClick={() => void copyValue("https://ethereums.me/"+draft.username)} />
                  <ToolButton label="Copy privacy summary" onClick={() => void copyValue(`Visibility: ${draft.visibility}\nLocation shown: ${draft.customization?.showMeta!==false&&!!draft.location}\nStatus shown: ${draft.customization?.showStatus!==false&&!!draft.status}\nLinks shown: ${draft.customization?.showLinks!==false}\nProjects shown: ${draft.customization?.showProjects!==false}\nDiscord widget shown: ${draft.customization?.showDiscordWidget!==false&&draft.customization?.discordWidgetEnabled===true}`)} />
                  <ToolButton label="Clear location" onClick={() => set("location",undefined)} />
                  <ToolButton label="Clear status" onClick={() => set("status",undefined)} />
                  <ToolButton label="Hide personal details" onClick={() => {set("location",undefined);set("status",undefined);updateCustomization({showMeta:false,showStatus:false,showDiscordWidget:false,discordWidgetEnabled:false});}} />
                  <ToolButton label="Hide social links" onClick={() => updateCustomization({showLinks:false})} />
                  <ToolButton label="Hide projects" onClick={() => updateCustomization({showProjects:false})} />
                  <ToolButton label="Hide about section" onClick={() => updateCustomization({showBio:false})} />
                  <ToolButton label="Hide likes and views" onClick={() => updateCustomization({showReactions:false})} />
                  <ToolButton label="Disable community widget" onClick={() => updateCustomization({showDiscordWidget:false,discordWidgetEnabled:false})} />
                  <ToolButton label="Restore section visibility" onClick={() => updateCustomization({showBio:true,showLinks:true,showProjects:true,showSkills:true,showMeta:true,showStatus:true,showReactions:true,showDiscordWidget:true,showGuestbook:true,showGallery:true})} />
                </div>
                <div className="rounded-lg border border-border p-3"><p className="text-xs font-medium text-foreground">Privacy checklist</p><ul className="mt-2 space-y-1.5 text-[11px] text-text-3"><li>{draft.visibility==="public"?"Public and discoverable":draft.visibility==="unlisted"?"Direct link only":"Profile hidden"}</li><li>{draft.location&&draft.customization?.showMeta!==false?"Location is visible":"Location is hidden or empty"}</li><li>{draft.status&&draft.customization?.showStatus!==false?"Status is visible":"Status is hidden or empty"}</li><li>{draft.customization?.showDiscordWidget!==false&&draft.customization?.discordWidgetEnabled?"Discord widget enabled":"Discord widget disabled"}</li></ul></div>
              </EditorPanel>}

              {activeCategory === "layout" && <EditorPanel title="Profile layout" description="Choose the structure that best fits how you want to present yourself.">
                <div className="grid gap-2">{layouts.map((layout) => <button key={layout.id} type="button" aria-pressed={draft.layout === layout.id} onClick={() => set("layout", layout.id)} className={cn("rounded-lg border p-4 text-left transition-colors", draft.layout === layout.id ? "border-[#758DEB]/50 bg-[#758DEB]/[0.08]" : "border-border hover:bg-white/[0.03]")}><span className="flex items-center justify-between text-sm font-medium text-foreground">{layout.label}{draft.layout === layout.id && <span className="text-[10px] text-[#94A6F4]">SELECTED</span>}</span><span className="mt-1 block text-xs text-text-3">{layout.hint}</span></button>)}</div>
                <ChoiceGroup label="Identity alignment" value={draft.customization?.layoutAlignment??"center"} options={[["center","Centered"],["left","Left aligned"]]} onChange={(value)=>updateCustomization({layoutAlignment:value as ProfileCustomization["layoutAlignment"]})} />
                <ChoiceGroup label="Link presentation" value={draft.customization?.linkStyle??"icons"} options={[["icons","Icon grid"],["list","Full link cards"]]} onChange={(value)=>updateCustomization({linkStyle:value as ProfileCustomization["linkStyle"]})} />
                <ChoiceGroup label="Project columns" value={String(draft.customization?.projectColumns??2)} options={[["1","One"],["2","Two"],["3","Three"]]} onChange={(value)=>updateCustomization({projectColumns:Number(value) as ProfileCustomization["projectColumns"]})} />
                <ChoiceGroup label="Section spacing" value={draft.customization?.sectionSpacing??"normal"} options={[["compact","Compact"],["normal","Normal"],["relaxed","Relaxed"]]} onChange={(value)=>updateCustomization({sectionSpacing:value as ProfileCustomization["sectionSpacing"]})} />
                <div className="space-y-3 rounded-lg border border-border p-3">
                  <p className="text-xs font-medium text-foreground">Visible profile sections</p>
                  <ToggleRow label="About me" checked={draft.customization?.showBio!==false} onChange={(checked)=>updateCustomization({showBio:checked})} />
                  <ToggleRow label="Social links" checked={draft.customization?.showLinks!==false} onChange={(checked)=>updateCustomization({showLinks:checked})} />
                  <ToggleRow label="Projects" checked={draft.customization?.showProjects!==false} onChange={(checked)=>updateCustomization({showProjects:checked})} />
                  <ToggleRow label="Skills" checked={draft.customization?.showSkills!==false} onChange={(checked)=>updateCustomization({showSkills:checked})} />
                  <ToggleRow label="Status" checked={draft.customization?.showStatus!==false} onChange={(checked)=>updateCustomization({showStatus:checked})} />
                  <ToggleRow label="Joined and location details" checked={draft.customization?.showMeta!==false} onChange={(checked)=>updateCustomization({showMeta:checked})} />
                  <ToggleRow label="Likes and views" checked={draft.customization?.showReactions!==false} onChange={(checked)=>updateCustomization({showReactions:checked})} />
                  <ToggleRow label="Discord server widget" checked={draft.customization?.showDiscordWidget!==false} onChange={(checked)=>updateCustomization({showDiscordWidget:checked})} />
                </div>
                <div className="flex flex-wrap gap-2"><ToolButton label="Auto layout" onClick={()=>set("layout",draft.projects.length>2?"portfolio":draft.bio.length<80?"minimal":"default")} /><ToolButton label="Show all sections" onClick={()=>updateCustomization({showBio:true,showLinks:true,showProjects:true,showSkills:true,showMeta:true,showStatus:true,showReactions:true,showDiscordWidget:true})} /><ToolButton label="Hide all optional sections" onClick={()=>updateCustomization({showBio:false,showLinks:false,showProjects:false,showSkills:false,showMeta:false,showStatus:false,showReactions:false,showDiscordWidget:false})} /><ToolButton label="Reset layout controls" onClick={()=>updateCustomization({layoutAlignment:"center",linkStyle:"icons",projectColumns:2,sectionSpacing:"normal",showBio:true,showLinks:true,showProjects:true,showSkills:true,showMeta:true,showStatus:true,showReactions:true,showDiscordWidget:true})} /></div>
              </EditorPanel>}

              {activeCategory === "accent" && <EditorPanel title="Color system" description="Set the accent that carries through interactive details on your profile.">
                <div className="flex items-center gap-3 rounded-lg border border-border p-3"><input type="color" aria-label="Custom accent color" value={draft.accent} onChange={(event) => set("accent", event.target.value)} className="size-12 cursor-pointer rounded-lg border-0 bg-transparent" /><div><p className="text-xs font-medium text-foreground">Custom accent</p><p className="mt-1 font-mono text-xs text-text-3">{draft.accent.toUpperCase()}</p></div></div>
                <div className="space-y-2 rounded-lg border border-border p-3">
                  <div><p className="text-xs font-medium text-foreground">Quick style presets</p><p className="mt-1 text-[10px] text-text-3">Pick a look. You can fine-tune the color any time.</p></div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[
                      ["Ice", "#94A6F4", "#FFFFFF"],
                      ["Midnight", "#758DEB", "#94A6F4"],
                      ["Rose", "#E69AAE", "#E69AAE"],
                      ["Mint", "#7FD1B9", "#7FD1B9"],
                      ["Gold", "#E8B86B", "#E8B86B"],
                      ["Lilac", "#D79BE8", "#D79BE8"],
                    ].map(([name, color, glow]) => <button key={name} type="button" aria-pressed={draft.accent.toLowerCase() === color.toLowerCase()} onClick={() => { set("accent", color); updateCustomization({ effectColor: glow }); }} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition", draft.accent.toLowerCase() === color.toLowerCase() ? "border-foreground bg-white/[0.07]" : "border-border hover:bg-white/[0.04]")}><span className="size-4 rounded-full border border-white/20" style={{ background: color }} /><span>{name}</span></button>)}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3"><div><p className="text-[10px] text-text-3">Contrast on black</p><p className="mt-1 font-mono text-sm text-foreground">{contrastRatio(draft.accent,"#000000").toFixed(2)}:1</p><p className="text-[10px] text-text-3">{contrastRatio(draft.accent,"#000000")>=4.5?"WCAG AA text pass":contrastRatio(draft.accent,"#000000")>=3?"Large text only":"Low contrast"}</p></div><div><p className="text-[10px] text-text-3">Contrast on white</p><p className="mt-1 font-mono text-sm text-foreground">{contrastRatio(draft.accent,"#FFFFFF").toFixed(2)}:1</p><p className="text-[10px] text-text-3">{contrastRatio(draft.accent,"#FFFFFF")>=4.5?"WCAG AA text pass":contrastRatio(draft.accent,"#FFFFFF")>=3?"Large text only":"Low contrast"}</p></div></div>
                <div className="grid grid-cols-4 gap-2">{[["Ice","#94A6F4"],["Slate","#758DEB"],["Mint","#7FD1B9"],["Gold","#E8B86B"],["Lilac","#D79BE8"],["Silver","#A0A2A9"],["Rose","#E69AAE"],["Cyan","#75C9DE"],["Lime","#A9CF82"],["White","#F2F2F2"],["Red","#D87979"],["Violet","#9C83E8"],["Amber","#D99A54"],["Sky","#65A9E8"],["Coral","#E58D7D"],["Mono","#D0D0D0"]].map(([name,color]) => <button key={name} type="button" onClick={() => set("accent",color)} className={cn("flex items-center gap-2 rounded-md border px-2 py-2 text-[10px]",draft.accent.toLowerCase() === color.toLowerCase() ? "border-foreground bg-white/[0.06]" : "border-border")}><span className="size-3 rounded-full" style={{background:color}} />{name}</button>)}</div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Randomize accent" onClick={() => set("accent",["#758DEB","#94A6F4","#7FD1B9","#E8B86B","#D79BE8","#A0A2A9","#E69AAE","#75C9DE","#A9CF82","#F2F2F2","#D87979","#9C83E8","#D99A54","#65A9E8","#E58D7D","#D0D0D0"][Math.floor(Math.random()*16)])} />
                  <ToolButton label="Copy hex" onClick={() => void copyValue(draft.accent)} />
                  <ToolButton label="Copy RGB" onClick={() => { const {r,g,b}=colorRgb(draft.accent); void copyValue(`rgb(${r}, ${g}, ${b})`); }} />
                  <ToolButton label="Copy HSL" onClick={() => { const {h,s,l}=colorHsl(draft.accent); void copyValue(`hsl(${h}, ${s}%, ${l}%)`); }} />
                  <ToolButton label="Invert color" onClick={() => { const {r,g,b}=colorRgb(draft.accent); set("accent",rgbHex(255-r,255-g,255-b)); }} />
                  <ToolButton label="Grayscale" onClick={() => { const {r,g,b}=colorRgb(draft.accent); const v=0.299*r+0.587*g+0.114*b; set("accent",rgbHex(v,v,v)); }} />
                  <ToolButton label="Complementary" onClick={() => { const {h,s,l}=colorHsl(draft.accent); set("accent",hslHex((h+180)%360,s,l)); }} />
                  <ToolButton label="Lighter 15%" onClick={() => set("accent",shiftColor(draft.accent,0.15))} />
                  <ToolButton label="Lighter 30%" onClick={() => set("accent",shiftColor(draft.accent,0.3))} />
                  <ToolButton label="Darker 15%" onClick={() => set("accent",shiftColor(draft.accent,-0.15))} />
                  <ToolButton label="Darker 30%" onClick={() => set("accent",shiftColor(draft.accent,-0.3))} />
                  <ToolButton label="Reset accent" onClick={() => set("accent","#758DEB")} />
                </div>
              </EditorPanel>}

              {activeCategory === "background" && <EditorPanel title="Background" description="Choose a preset or bring your own artwork.">
                <div className="grid grid-cols-3 gap-2">{backgrounds.map((background) => <button key={background ?? "none"} type="button" aria-pressed={draft.background === background} onClick={() => set("background", background)} className={cn("aspect-video overflow-hidden rounded-lg border", draft.background === background ? "border-foreground" : "border-border")}>{background ? <img src={cdn(background,240)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[10px] text-text-3">No image</span>}</button>)}</div>
                {draft.background && <img src={draft.background} alt="Current background" className="h-28 w-full rounded-lg border border-border object-cover" />}
                <label className="block rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-2"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={!!uploading} onChange={(event) => { void uploadImage("background",event.target.files?.[0]); event.currentTarget.value=""; }} className="sr-only" /><span className="font-medium text-foreground">{uploading === "background" ? "Uploading…" : "Upload custom background"}</span><span className="mt-1 block text-[10px] text-text-3">Use your own image or GIF</span></label>
                <TextField label="Background image URL" value={draft.background ?? ""} onChange={(value) => set("background",value || undefined)} />
                <ChoiceGroup label="Background image fit" value={draft.customization?.backgroundFit??"cover"} options={[["cover","Fill screen"],["contain","Fit whole image"]]} onChange={(value)=>updateCustomization({backgroundFit:value as ProfileCustomization["backgroundFit"]})} />
                <label className="block text-xs text-text-2">Horizontal focal point <span className="float-right font-mono text-text-3">{draft.customization?.backgroundPositionX??50}%</span><input type="range" min="0" max="100" step="5" value={draft.customization?.backgroundPositionX??50} onChange={(event)=>updateCustomization({backgroundPositionX:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Vertical focal point <span className="float-right font-mono text-text-3">{draft.customization?.backgroundPositionY??50}%</span><input type="range" min="0" max="100" step="5" value={draft.customization?.backgroundPositionY??50} onChange={(event)=>updateCustomization({backgroundPositionY:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Brightness <span className="float-right font-mono text-text-3">{draft.customization?.backgroundBrightness??32}%</span><input type="range" min="10" max="100" step="5" value={draft.customization?.backgroundBrightness??32} onChange={(event)=>updateCustomization({backgroundBrightness:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Blur <span className="float-right font-mono text-text-3">{draft.customization?.backgroundBlur??2}px</span><input type="range" min="0" max="12" step="1" value={draft.customization?.backgroundBlur??2} onChange={(event)=>updateCustomization({backgroundBlur:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <div className="flex flex-wrap gap-2"><ToolButton label="Focus left" onClick={()=>updateCustomization({backgroundPositionX:20,backgroundPositionY:50})} /><ToolButton label="Focus center" onClick={()=>updateCustomization({backgroundPositionX:50,backgroundPositionY:50})} /><ToolButton label="Focus right" onClick={()=>updateCustomization({backgroundPositionX:80,backgroundPositionY:50})} /><ToolButton label="Focus top" onClick={()=>updateCustomization({backgroundPositionX:50,backgroundPositionY:20})} /><ToolButton label="Focus bottom" onClick={()=>updateCustomization({backgroundPositionX:50,backgroundPositionY:80})} /><ToolButton label="Reset background style" onClick={()=>updateCustomization({backgroundFit:"cover",backgroundPositionX:50,backgroundPositionY:50,backgroundBrightness:32,backgroundBlur:2})} /></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Remove background" onClick={() => set("background",undefined)} />
                  <ToolButton label="Copy image URL" onClick={() => void copyValue(draft.background ?? "")} />
                  <ToolButton label="Use banner as background" onClick={() => set("background",draft.bannerUrl)} />
                  <ToolButton label="Use avatar as background" onClick={() => set("background",draft.avatarUrl)} />
                  <ToolButton label="Use hero preset" onClick={() => set("background","/img/hero.png")} />
                  <ToolButton label="Use preset 1" onClick={() => set("background","/img/profile-1.png")} />
                  <ToolButton label="Use preset 2" onClick={() => set("background","/img/profile-2.png")} />
                  <ToolButton label="Use preset 3" onClick={() => set("background","/img/profile-3.png")} />
                  <ToolButton label="Open image" onClick={() => { if (draft.background) window.open(draft.background,"_blank","noopener,noreferrer"); }} />
                  <ToolButton label="Reset to no image" onClick={() => set("background",undefined)} />
                </div>
              </EditorPanel>}

              {activeCategory === "links" && <EditorPanel title="Social links" description="Build your link collection. Reorder cards to control how visitors encounter them.">
                <div className="flex items-center justify-between"><span className="text-xs text-text-2">{draft.links.length}/30 links · {draft.links.filter((item) => item.title.trim() && item.url.trim()).length} complete</span><button type="button" disabled={draft.links.length >= 30} onClick={() => addLink("website","Website")} className="rounded-md border border-border px-2.5 py-1.5 text-[11px] text-foreground disabled:opacity-40"><Plus className="mr-1 inline size-3" />Add link</button></div>
                {draft.links.map((link,index) => <div key={link.id} className="space-y-2 rounded-lg border border-border p-3"><div className="flex items-center justify-between"><span className="text-[10px] font-medium text-text-3">LINK {String(index+1).padStart(2,"0")}</span><div className="flex gap-1"><button type="button" disabled={index===0} onClick={() => set("links",moveItem(draft.links,index,-1))} className="rounded border border-border px-2 py-1 text-[10px] disabled:opacity-30">↑</button><button type="button" disabled={index===draft.links.length-1} onClick={() => set("links",moveItem(draft.links,index,1))} className="rounded border border-border px-2 py-1 text-[10px] disabled:opacity-30">↓</button><button type="button" onClick={() => set("links",draft.links.filter((_,i)=>i!==index))} className="rounded border border-border px-2 py-1 text-[10px] text-rose-200">Remove</button></div></div><label className="block text-[10px] text-text-3">Platform<select value={link.platform} onChange={(event) => set("links",draft.links.map((item,i)=>i===index?{...item,platform:event.target.value,title:item.title || (linkPlatforms.find(([id])=>id===event.target.value)?.[1] ?? "Link")}:item))} className="mt-1 h-9 w-full rounded-md border border-border bg-black/30 px-3 text-xs text-foreground">{linkPlatforms.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><TextField label="Link label" value={link.title} onChange={(value)=>set("links",draft.links.map((item,i)=>i===index?{...item,title:value}:item))} /><TextField label="URL or username" value={link.url} onChange={(value)=>set("links",draft.links.map((item,i)=>i===index?{...item,url:value}:item))} /><p className="text-[10px] text-text-3">{link.url && !/^(https?:\/\/|discord\.gg\/)/i.test(link.url) ? "Tip: add https:// for a full web address." : link.url ? "Address looks ready." : "Add a destination to complete this link."}</p></div>)}
                <div className="flex flex-wrap gap-2">{[["discord","Discord"],["github","GitHub"],["roblox","Roblox"],["youtube","YouTube"],["twitch","Twitch"],["spotify","Spotify"]].map(([id,label])=><ToolButton key={id} label={"Add "+label} onClick={()=>addLink(id,label)} />)}</div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Copy all links" onClick={()=>void copyValue(draft.links.map((item)=>item.title+": "+item.url).join("\n"))} />
                  <ToolButton label="Copy URLs only" onClick={()=>void copyValue(draft.links.map((item)=>item.url).filter(Boolean).join("\n"))} />
                  <ToolButton label="Copy as Markdown" onClick={()=>void copyValue(draft.links.filter((item)=>item.title&&item.url).map((item)=>`[${item.title}](${item.url})`).join("\n"))} />
                  <ToolButton label="Copy JSON" onClick={()=>void copyValue(JSON.stringify(draft.links,null,2))} />
                  <ToolButton label="Sort by title" onClick={()=>set("links",[...draft.links].sort((a,b)=>a.title.localeCompare(b.title)))} />
                  <ToolButton label="Sort by platform" onClick={()=>set("links",[...draft.links].sort((a,b)=>a.platform.localeCompare(b.platform)))} />
                  <ToolButton label="Reverse order" onClick={()=>set("links",[...draft.links].reverse())} />
                  <ToolButton label="Remove incomplete" onClick={()=>set("links",draft.links.filter((item)=>item.title.trim()&&item.url.trim()))} />
                  <ToolButton label="Remove duplicate URLs" onClick={()=>set("links",[...new Map(draft.links.map((item)=>[item.url.trim().toLowerCase(),item] as const)).values()])} />
                  <ToolButton label="Trim labels and URLs" onClick={()=>set("links",draft.links.map((item)=>({...item,title:item.title.trim(),url:item.url.trim()})))} />
                  <ToolButton label="Add https:// to domains" onClick={()=>set("links",draft.links.map((item)=>({...item,url:item.url.trim()&&!/^(https?:|mailto:)/i.test(item.url)&&item.platform==="website"?"https://"+item.url.trim():item.url.trim()})))} />
                  <ToolButton label="Clear all links" onClick={()=>set("links",[])} />
                </div>
              </EditorPanel>}

              {activeCategory === "gallery" && <EditorPanel title="Profile gallery" description="Build a photo grid on your public profile. Add direct image links or ETH media paths."><ToggleRow label="Show gallery on public profile" checked={draft.customization?.showGallery!==false} onChange={checked=>updateCustomization({showGallery:checked})} /><label className="block rounded-lg border border-dashed border-border p-3 text-xs text-text-2">Upload from your device<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={gallerySaving || galleryImages.length >= 12} onChange={event => { const file = event.target.files?.[0]; event.currentTarget.value = ""; if (file) void uploadGalleryFile(file); }} className="mt-2 block w-full text-[11px]"/></label><div className="flex gap-2"><input value={galleryDraft} onChange={event => setGalleryDraft(event.target.value)} placeholder="https://… or /api/media/…" className="h-10 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-xs"/><button type="button" disabled={gallerySaving || !galleryDraft.trim() || galleryImages.length >= 12} onClick={() => { const next = [...galleryImages, galleryDraft.trim()]; setGalleryDraft(""); void saveGallery(next); }} className="rounded-md border border-border px-3 text-xs disabled:opacity-40">Add</button></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{galleryImages.map((src,index)=><div key={src} className="relative overflow-hidden rounded-lg border border-border"><img src={src} alt={`Gallery image ${index+1}`} className="aspect-[4/3] w-full object-cover"/><button type="button" onClick={() => void saveGallery(galleryImages.filter((_,i)=>i!==index))} className="absolute right-1 top-1 rounded bg-black/80 px-2 py-1 text-[10px] text-white">Remove</button></div>)}</div><p className="mt-3 text-[10px] text-text-3">{galleryImages.length}/12 images · Saves immediately and appears in every profile layout.</p></EditorPanel>}
              {activeCategory === "projects" && <EditorPanel title="Projects & work" description="Show what you've made. Feature your strongest work and keep the order intentional.">
                <div className="flex items-center justify-between"><span className="text-xs text-text-2">{draft.projects.length} projects</span><button type="button" disabled={draft.projects.length>=20} onClick={()=>set("projects",[...draft.projects,{id:crypto.randomUUID(),slug:"project-"+(draft.projects.length+1),title:"",summary:"",category:"Other",status:"In development",technologies:[],image:""}])} className="rounded-md border border-border px-2.5 py-1.5 text-[11px] disabled:opacity-40"><Plus className="mr-1 inline size-3"/>Add project</button></div>
                {draft.projects.map((project,index)=><div key={project.id} className="space-y-2 rounded-lg border border-border p-3"><div className="flex items-center justify-between"><span className="text-[10px] text-text-3">PROJECT {index+1}</span><div className="flex gap-1"><button type="button" disabled={index===0} onClick={()=>set("projects",moveItem(draft.projects,index,-1))} className="rounded border border-border px-2 py-1 text-[10px] disabled:opacity-30">↑</button><button type="button" disabled={index===draft.projects.length-1} onClick={()=>set("projects",moveItem(draft.projects,index,1))} className="rounded border border-border px-2 py-1 text-[10px] disabled:opacity-30">↓</button><button type="button" onClick={()=>set("projects",draft.projects.filter((_,i)=>i!==index))} className="rounded border border-border px-2 py-1 text-[10px] text-rose-200">Remove</button></div></div><TextField label="Project name" value={project.title} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,title:value,slug:value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||item.slug}:item))} /><TextField label="Description" value={project.summary} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,summary:value}:item))} /><TextField label="Project slug" value={project.slug} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,slug:value.toLowerCase().trim().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,"").slice(0,64)}:item))} /><TextField label="Repository URL" value={project.repo??""} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,repo:value||undefined}:item))} /><div className="grid grid-cols-2 gap-2"><label className="text-[10px] text-text-3">Status<select value={project.status} onChange={(event)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,status:event.target.value as Project["status"]}:item))} className="mt-1 h-9 w-full rounded-md border border-border bg-black/30 px-2 text-xs text-foreground"><option>In development</option><option>Active</option><option>Completed</option><option>Archived</option></select></label><label className="flex items-end gap-2 pb-2 text-[11px] text-text-2"><input type="checkbox" checked={project.featured===true} onChange={(event)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,featured:event.target.checked}:item))} className="accent-white"/>Featured work</label></div><TextField label="Category" value={project.category} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,category:value}:item))} /><TextField label="Tools / technologies (comma separated)" value={project.technologies.join(", ")} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,technologies:value.split(",").map((part)=>part.trim()).filter(Boolean)}:item))} /><TextField label="Project URL" value={project.url??""} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,url:value||undefined}:item))} /><TextField label="Artwork URL" value={project.image} onChange={(value)=>set("projects",draft.projects.map((item,i)=>i===index?{...item,image:value}:item))} /><label className="block text-[10px] text-text-3">Upload artwork<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={!!uploading} onChange={(event)=>{void uploadImage("project",event.target.files?.[0],index);event.currentTarget.value="";}} className="mt-1 block w-full text-xs"/></label></div>)}
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Sort projects A–Z" onClick={()=>set("projects",[...draft.projects].sort((a,b)=>a.title.localeCompare(b.title)))} />
                  <ToolButton label="Sort newest first" onClick={()=>set("projects",[...draft.projects].reverse())} />
                  <ToolButton label="Featured first" onClick={()=>set("projects",[...draft.projects].sort((a,b)=>Number(b.featured===true)-Number(a.featured===true)))} />
                  <ToolButton label="Completed first" onClick={()=>set("projects",[...draft.projects].sort((a,b)=>Number(b.status==="Completed")-Number(a.status==="Completed")))} />
                  <ToolButton label="Copy project list" onClick={()=>void copyValue(draft.projects.map((item)=>item.title).join("\n"))} />
                  <ToolButton label="Copy project URLs" onClick={()=>void copyValue(draft.projects.map((item)=>item.url).filter(Boolean).join("\n"))} />
                  <ToolButton label="Copy as Markdown" onClick={()=>void copyValue(draft.projects.filter((item)=>item.title).map((item)=>`- [${item.title}](${item.url||"#"}) — ${item.summary}`).join("\n"))} />
                  <ToolButton label="Copy project JSON" onClick={()=>void copyValue(JSON.stringify(draft.projects,null,2))} />
                  <ToolButton label="Remove empty projects" onClick={()=>set("projects",draft.projects.filter((item)=>item.title.trim()))} />
                  <ToolButton label="Remove duplicates" onClick={()=>set("projects",[...new Map(draft.projects.map((item)=>[item.title.trim().toLowerCase(),item] as const)).values()])} />
                  <ToolButton label="Trim project text" onClick={()=>set("projects",draft.projects.map((item)=>({...item,title:item.title.trim(),summary:item.summary.trim(),category:item.category.trim(),technologies:item.technologies.map((tech)=>tech.trim()).filter(Boolean)})))} />
                  <ToolButton label="Clear all projects" onClick={()=>set("projects",[])} />
                </div>
              </EditorPanel>}

              {activeCategory === "community" && <EditorPanel title="Community connection" description="Connect a Discord server widget to your public profile. The server must have its widget enabled by an administrator.">
                <ToggleRow label="Show guestbook" checked={draft.customization?.showGuestbook!==false} onChange={(checked)=>updateCustomization({showGuestbook:checked})} />
                <ToggleRow label="Show Discord server widget" checked={draft.customization?.discordWidgetEnabled===true} onChange={(checked)=>updateCustomization({discordWidgetEnabled:checked})} />
                <TextField label="Discord server ID" value={draft.customization?.discordServerId??""} onChange={(value)=>updateCustomization({discordServerId:value.replace(/\D/g,"").slice(0,20)})} />
                <ChoiceGroup label="Widget theme" value={draft.customization?.discordWidgetTheme??"dark"} options={[["dark","Dark"],["light","Light"]]} onChange={(value)=>updateCustomization({discordWidgetTheme:value as ProfileCustomization["discordWidgetTheme"]})} />
                <label className="block text-xs text-text-2">Widget height <span className="float-right font-mono text-text-3">{draft.customization?.discordWidgetHeight??350}px</span><input type="range" min="200" max="500" step="10" value={draft.customization?.discordWidgetHeight??350} onChange={(event)=>updateCustomization({discordWidgetHeight:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <div className="rounded-lg border border-border p-3 text-[11px] leading-relaxed text-text-3">In Discord, enable Developer Mode in Advanced settings, right-click your server and choose Copy Server ID. Then enable Server Widget under Server Settings → Widget.</div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Copy server ID" onClick={()=>void copyValue(draft.customization?.discordServerId??"")} />
                  <ToolButton label="Copy widget URL" onClick={()=>void copyValue(draft.customization?.discordServerId? `https://discord.com/widget?id=${draft.customization.discordServerId}&theme=${draft.customization?.discordWidgetTheme??"dark"}`:"")} />
                  <ToolButton label="Open widget preview" onClick={()=>{if(draft.customization?.discordServerId)window.open(`https://discord.com/widget?id=${draft.customization.discordServerId}&theme=${draft.customization?.discordWidgetTheme??"dark"}`,"_blank","noopener,noreferrer");}} />
                  <ToolButton label="Clear server ID" onClick={()=>updateCustomization({discordServerId:"",discordWidgetEnabled:false})} />
                  <ToolButton label="Enable widget" onClick={()=>updateCustomization({discordWidgetEnabled:true})} />
                  <ToolButton label="Disable widget" onClick={()=>updateCustomization({discordWidgetEnabled:false})} />
                  <ToolButton label="Copy setup steps" onClick={()=>void copyValue("Discord → User Settings → Advanced → Developer Mode. Right-click your server → Copy Server ID. Then open Server Settings → Widget and enable Server Widget.")} />
                  <ToolButton label="Compact widget" onClick={()=>updateCustomization({discordWidgetHeight:250})} />
                  <ToolButton label="Standard widget" onClick={()=>updateCustomization({discordWidgetHeight:350})} />
                  <ToolButton label="Tall widget" onClick={()=>updateCustomization({discordWidgetHeight:450})} />
                  <ToolButton label="Dark theme" onClick={()=>updateCustomization({discordWidgetTheme:"dark"})} />
                  <ToolButton label="Light theme" onClick={()=>updateCustomization({discordWidgetTheme:"light"})} />
                  <ToolButton label="Reset widget settings" onClick={()=>updateCustomization({discordWidgetTheme:"dark",discordWidgetHeight:350,discordWidgetEnabled:false,showDiscordWidget:true})} /><ToolButton label="Copy iframe embed" onClick={()=>void copyValue(draft.customization?.discordServerId?`<iframe src="https://discord.com/widget?id=${draft.customization.discordServerId}&theme=${draft.customization?.discordWidgetTheme??"dark"}" width="100%" height="${draft.customization?.discordWidgetHeight??350}" allowtransparency="true" frameborder="0"></iframe>`:"")} /><ToolButton label="Copy widget settings" onClick={()=>void copyValue(JSON.stringify({serverId:draft.customization?.discordServerId??"",enabled:draft.customization?.discordWidgetEnabled??false,visible:draft.customization?.showDiscordWidget!==false,theme:draft.customization?.discordWidgetTheme??"dark",height:draft.customization?.discordWidgetHeight??350},null,2))} />
                </div>
                <p className="text-[10px] text-text-3">{draft.customization?.discordServerId?.length===17||draft.customization?.discordServerId?.length===18||draft.customization?.discordServerId?.length===19||draft.customization?.discordServerId?.length===20?"Server ID length looks valid.":"A Discord server ID is 17–20 digits."}</p>
              </EditorPanel>}

              {activeCategory === "music" && <EditorPanel title="Profile music" description="Add a soundtrack to your page. Visitors may need to interact with the page before audio can play.">
                <ToggleRow label="Enable profile music" checked={draft.music?.enabled??false} onChange={(checked)=>set("music",{enabled:checked,src:draft.music?.src??null,volume:draft.music?.volume??0.25})} />
                <label className="block rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-2"><input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/aac,audio/flac,audio/webm,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm" disabled={!!uploading} onChange={(event)=>{void uploadImage("music",event.target.files?.[0]);event.currentTarget.value="";}} className="sr-only"/><span className="font-medium text-foreground">{uploading==="music"?"Uploading…":"Upload audio track"}</span><span className="mt-1 block text-[10px] text-text-3">MP3 · M4A · WAV · OGG · AAC · FLAC · WebM · 15 MB max</span></label>
                <TextField label="Direct audio URL" value={draft.music?.src??""} onChange={(value)=>set("music",{enabled:draft.music?.enabled??false,src:value||null,volume:draft.music?.volume??0.25})} />
                {draft.music?.src && <div className="rounded-lg border border-border p-3"><p className="mb-2 text-xs font-medium text-text-2">Track preview</p><audio controls preload="none" src={draft.music.src} className="h-9 w-full"/></div>}
                <div className="space-y-2 rounded-lg border border-border p-3"><div className="flex justify-between text-xs"><span className="text-text-2">Default playback level</span><span className="font-mono text-foreground">{Math.round((draft.music?.volume??0.25)*100)}%</span></div><input type="range" min="0" max="100" value={Math.round((draft.music?.volume??0.25)*100)} onChange={(event)=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:Number(event.target.value)/100})} className="w-full accent-[#758DEB]"/><div className="flex justify-between text-[10px] text-text-3"><span>Silent</span><span>Full</span></div></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Remove track" onClick={()=>set("music",{enabled:false,src:null,volume:draft.music?.volume??0.25})} />
                  <ToolButton label="Copy track URL" onClick={()=>void copyValue(draft.music?.src??"")} />
                  <ToolButton label="Open audio source" onClick={()=>{if(draft.music?.src)window.open(draft.music.src,"_blank","noopener,noreferrer");}} />
                  <ToolButton label="Mute" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0})} />
                  <ToolButton label="Volume 15%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0.15})} />
                  <ToolButton label="Volume 25%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0.25})} />
                  <ToolButton label="Volume 50%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0.5})} />
                  <ToolButton label="Volume 75%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0.75})} />
                  <ToolButton label="Volume 100%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:1})} />
                  <ToolButton label="Disable music" onClick={()=>set("music",{enabled:false,src:draft.music?.src??null,volume:draft.music?.volume??0.25})} />
                  <ToolButton label="Enable music" onClick={()=>set("music",{enabled:true,src:draft.music?.src??null,volume:draft.music?.volume??0.25})} /><ToolButton label="Reset volume to 25%" onClick={()=>set("music",{enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:0.25})} /><ToolButton label="Copy music settings" onClick={()=>void copyValue(JSON.stringify({enabled:draft.music?.enabled??false,src:draft.music?.src??null,volume:draft.music?.volume??0.25},null,2))} />
                </div>
              </EditorPanel>}

              {activeCategory === "sounds" && <EditorPanel title="Sound design" description="Customize the tiny interaction sounds visitors hear when using your profile.">
                <ChoiceGroup label="Click sound" value={draft.customization?.clickSound??"off"} options={[["off","Off"],["soft","Soft tap"],["click","Clean click"],["pop","Pop"],["retro","Retro"]]} onChange={(value)=>updateCustomization({clickSound:value as ProfileCustomization["clickSound"]})} />
                <div className="space-y-2"><div className="flex justify-between text-xs"><span className="text-text-2">Sound level</span><span className="font-mono text-text-2">{Math.round((draft.customization?.soundVolume??0.35)*100)}%</span></div><input type="range" min="0" max="100" value={Math.round((draft.customization?.soundVolume??0.35)*100)} onChange={(event)=>updateCustomization({soundVolume:Number(event.target.value)/100})} className="w-full accent-white"/></div>
                <ToggleRow label="Play sounds on hover" checked={draft.customization?.hoverSound??false} onChange={(checked)=>updateCustomization({hoverSound:checked})} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={()=>previewClickSound(draft.customization?.clickSound??"soft",draft.customization?.soundVolume??0.35)} className="h-9 rounded-md border border-border px-3 text-xs text-foreground hover:bg-white/[0.05]">▶ Preview current sound</button>
                  <ToolButton label="Preview soft tap" onClick={()=>previewClickSound("soft",draft.customization?.soundVolume??0.35)} />
                  <ToolButton label="Preview clean click" onClick={()=>previewClickSound("click",draft.customization?.soundVolume??0.35)} />
                  <ToolButton label="Preview pop" onClick={()=>previewClickSound("pop",draft.customization?.soundVolume??0.35)} />
                  <ToolButton label="Preview retro" onClick={()=>previewClickSound("retro",draft.customization?.soundVolume??0.35)} />
                  <ToolButton label="Preview hover sound" onClick={()=>previewHoverSound(draft.customization?.soundVolume??0.35)} />
                  <ToolButton label="Quiet 15%" onClick={()=>updateCustomization({soundVolume:0.15})} />
                  <ToolButton label="Normal 35%" onClick={()=>updateCustomization({soundVolume:0.35})} />
                  <ToolButton label="Loud 65%" onClick={()=>updateCustomization({soundVolume:0.65})} />
                  <ToolButton label="Full 100%" onClick={()=>updateCustomization({soundVolume:1})} />
                  <ToolButton label="Reset sound settings" onClick={()=>updateCustomization({clickSound:"off",soundVolume:0.35,hoverSound:false})} />
                </div>
              </EditorPanel>}

              {activeCategory === "cursor" && <EditorPanel title="Cursor" description="Choose a pointer treatment and tune its size, color and trail. The live preview updates alongside these controls.">
                <ChoiceGroup label="Cursor style" value={draft.customization?.cursor??"default"} options={[["default","System"],["crosshair","Crosshair"],["glow","Glow"]]} onChange={(value)=>updateCustomization({cursor:value as ProfileCustomization["cursor"]})} />
                <ToggleRow label="Enable cursor trail" checked={draft.customization?.cursorTrail??false} onChange={(checked)=>updateCustomization({cursorTrail:checked})} />
                <ChoiceGroup label="Trail shape" value={draft.customization?.cursorTrailStyle??"dots"} options={[["dots","Dots"],["ring","Ring"],["spark","Spark"]]} onChange={(value)=>updateCustomization({cursorTrailStyle:value as ProfileCustomization["cursorTrailStyle"]})} />
                <label className="block text-xs text-text-2">Cursor size <span className="float-right font-mono text-text-3">{Math.round((draft.customization?.cursorSize??1)*100)}%</span><input type="range" min="70" max="150" step="5" value={Math.round((draft.customization?.cursorSize??1)*100)} onChange={(event)=>updateCustomization({cursorSize:Number(event.target.value)/100})} className="mt-2 w-full accent-white" /></label>
                <label className="flex items-center justify-between text-xs text-text-2">Cursor color<input type="color" value={draft.customization?.cursorColor??"#FFFFFF"} onChange={(event)=>updateCustomization({cursorColor:event.target.value})} className="size-9 rounded border-0 bg-transparent" /></label>
                <label className="block text-xs text-text-2">Trail density <span className="float-right font-mono text-text-3">{draft.customization?.cursorTrailDensity??2}/5</span><input type="range" min="1" max="5" step="1" value={draft.customization?.cursorTrailDensity??2} onChange={(event)=>updateCustomization({cursorTrailDensity:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <div className="flex flex-wrap gap-2"><ToolButton label="Copy cursor color" onClick={()=>void copyValue(draft.customization?.cursorColor??"#FFFFFF")} /><ToolButton label="Reset cursor settings" onClick={()=>updateCustomization({cursor:"default",cursorTrail:false,cursorTrailStyle:"dots",cursorSize:1,cursorColor:"#FFFFFF",cursorTrailDensity:2})} /><ToolButton label="Subtle cursor" onClick={()=>updateCustomization({cursor:"default",cursorTrail:false,cursorTrailStyle:"dots",cursorSize:0.9,cursorColor:"#FFFFFF",cursorTrailDensity:1})} /><ToolButton label="Neon ring" onClick={()=>updateCustomization({cursor:"glow",cursorTrail:true,cursorTrailStyle:"ring",cursorSize:1.2,cursorColor:"#94A6F4",cursorTrailDensity:4})} /><ToolButton label="Mint spark" onClick={()=>updateCustomization({cursor:"glow",cursorTrail:true,cursorTrailStyle:"spark",cursorSize:1.1,cursorColor:"#7FD1B9",cursorTrailDensity:3})} /><ToolButton label="Classic crosshair" onClick={()=>updateCustomization({cursor:"crosshair",cursorTrail:false,cursorTrailStyle:"dots",cursorSize:1,cursorColor:"#FFFFFF"})} /><ToolButton label="Copy cursor config" onClick={()=>void copyValue(JSON.stringify({cursor:draft.customization?.cursor??"default",trail:draft.customization?.cursorTrail??false,trailStyle:draft.customization?.cursorTrailStyle??"dots",size:draft.customization?.cursorSize??1,color:draft.customization?.cursorColor??"#FFFFFF",density:draft.customization?.cursorTrailDensity??2},null,2))} /></div>
              </EditorPanel>}

              {activeCategory === "effects" && <EditorPanel title="Visual effects" description="Add atmosphere without making your profile harder to read. Tune intensity and color, then check the live preview.">
                <ChoiceGroup label="Profile treatment" value={draft.customization?.effect??"none"} options={[["none","Clean"],["glow","Soft glow"],["scanlines","Scanlines"],["grain","Film grain"]]} onChange={(value)=>updateCustomization({effect:value as ProfileCustomization["effect"]})} />
                <label className="block text-xs text-text-2">Effect intensity <span className="float-right font-mono text-text-3">{Math.round((draft.customization?.effectIntensity??0.35)*100)}%</span><input type="range" min="0" max="100" step="5" value={Math.round((draft.customization?.effectIntensity??0.35)*100)} onChange={(event)=>updateCustomization({effectIntensity:Number(event.target.value)/100})} className="mt-2 w-full accent-white" /></label>
                <label className="flex items-center justify-between text-xs text-text-2">Effect color<input type="color" value={draft.customization?.effectColor??"#FFFFFF"} onChange={(event)=>updateCustomization({effectColor:event.target.value})} className="size-9 rounded border-0 bg-transparent" /></label>
                <div className="rounded-lg border border-border p-3"><p className="text-xs font-medium text-text-2">Effect guidance</p><p className="mt-1 text-[11px] leading-relaxed text-text-3">Keep effects subtle. Your profile content and links should remain easy to read and use.</p></div>
                <div className="flex flex-wrap gap-2"><ToolButton label="Copy effect color" onClick={()=>void copyValue(draft.customization?.effectColor??"#FFFFFF")} /><ToolButton label="Soft preset" onClick={()=>updateCustomization({effect:"glow",effectIntensity:0.2,effectColor:"#FFFFFF"})} /><ToolButton label="Reset effects" onClick={()=>updateCustomization({effect:"none",effectIntensity:0.35,effectColor:"#FFFFFF"})} /><ToolButton label="Subtle 15%" onClick={()=>updateCustomization({effectIntensity:0.15})} /><ToolButton label="Soft 30%" onClick={()=>updateCustomization({effectIntensity:0.3})} /><ToolButton label="Medium 50%" onClick={()=>updateCustomization({effectIntensity:0.5})} /><ToolButton label="Strong 75%" onClick={()=>updateCustomization({effectIntensity:0.75})} /><ToolButton label="Max 100%" onClick={()=>updateCustomization({effectIntensity:1})} /><ToolButton label="Ice tint" onClick={()=>updateCustomization({effectColor:"#94A6F4"})} /><ToolButton label="Mint tint" onClick={()=>updateCustomization({effectColor:"#7FD1B9"})} /><ToolButton label="Lilac tint" onClick={()=>updateCustomization({effectColor:"#D79BE8"})} /><ToolButton label="Random effect tint" onClick={()=>updateCustomization({effectColor:["#FFFFFF","#94A6F4","#7FD1B9","#D79BE8","#E8B86B"][Math.floor(Math.random()*5)]})} /><ToolButton label="Copy effect config" onClick={()=>void copyValue(JSON.stringify({effect:draft.customization?.effect??"none",intensity:draft.customization?.effectIntensity??0.35,color:draft.customization?.effectColor??"#FFFFFF"},null,2))} /></div>
              </EditorPanel>}

              {activeCategory === "animation" && <EditorPanel title="Entrance animation" description="Control how your profile content appears when someone opens your page. Respect reduced-motion preferences and keep transitions quick.">
                <ChoiceGroup label="Entrance motion" value={draft.customization?.entrance??"fade"} options={[["none","Instant"],["fade","Fade"],["rise","Rise"],["glitch","Glitch"]]} onChange={(value)=>updateCustomization({entrance:value as ProfileCustomization["entrance"]})} />
                <label className="block text-xs text-text-2">Duration <span className="float-right font-mono text-text-3">{draft.customization?.entranceDuration??650} ms</span><input type="range" min="250" max="2000" step="50" value={draft.customization?.entranceDuration??650} onChange={(event)=>updateCustomization({entranceDuration:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <label className="block text-xs text-text-2">Start delay <span className="float-right font-mono text-text-3">{draft.customization?.entranceDelay??0} ms</span><input type="range" min="0" max="1000" step="50" value={draft.customization?.entranceDelay??0} onChange={(event)=>updateCustomization({entranceDelay:Number(event.target.value)})} className="mt-2 w-full accent-white" /></label>
                <div className="flex flex-wrap gap-2"><ToolButton label="Quick fade" onClick={()=>updateCustomization({entrance:"fade",entranceDuration:400,entranceDelay:0})} /><ToolButton label="Slow rise" onClick={()=>updateCustomization({entrance:"rise",entranceDuration:1100,entranceDelay:100})} /><ToolButton label="Instant" onClick={()=>updateCustomization({entrance:"none",entranceDuration:250,entranceDelay:0})} /><ToolButton label="Snappy 300ms" onClick={()=>updateCustomization({entranceDuration:300,entranceDelay:0})} /><ToolButton label="Smooth 650ms" onClick={()=>updateCustomization({entranceDuration:650,entranceDelay:0})} /><ToolButton label="Slow 1200ms" onClick={()=>updateCustomization({entranceDuration:1200,entranceDelay:0})} /><ToolButton label="Delayed 300ms" onClick={()=>updateCustomization({entranceDelay:300})} /><ToolButton label="Delayed 600ms" onClick={()=>updateCustomization({entranceDelay:600})} /><ToolButton label="Replay animation" onClick={()=>setPreviewReplayKey((key)=>key+1)} /><ToolButton label="Copy animation config" onClick={()=>void copyValue(JSON.stringify({entrance:draft.customization?.entrance??"fade",duration:draft.customization?.entranceDuration??650,delay:draft.customization?.entranceDelay??0},null,2))} /><ToolButton label="Reset timing" onClick={()=>updateCustomization({entranceDuration:650,entranceDelay:0})} /><ToolButton label="Fade 400ms" onClick={()=>updateCustomization({entrance:"fade",entranceDuration:400,entranceDelay:0})} /><ToolButton label="Glitch 500ms" onClick={()=>updateCustomization({entrance:"glitch",entranceDuration:500,entranceDelay:0})} /><ToolButton label="Reset animation" onClick={()=>{updateCustomization({entrance:"fade",entranceDuration:650,entranceDelay:0});setPreviewReplayKey((key)=>key+1);}} /></div>
              </EditorPanel>}

              {activeCategory === "usernames" && <EditorPanel title="Username slots" description="Claim extra handles for your place in the OG username community. Each claimed username is reserved to your account.">
              <div className="rounded-lg border border-border bg-white/[0.025] p-3"><div className="flex items-center justify-between text-xs"><span className="text-text-2">Claimed usernames</span><span className="font-mono tabular-nums text-foreground">{usernameSlots.length} / {usernameSlotLimit}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-[#94A6F4] transition-all" style={{ width: `${Math.min(100, usernameSlots.length / Math.max(1, usernameSlotLimit) * 100)}%` }} /></div></div>
              <div className="flex gap-2"><input value={newSlotUsername} onChange={(event) => setNewSlotUsername(event.target.value)} placeholder="username to claim" maxLength={20} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background/60 px-3 text-sm outline-none focus:border-white/20" /><button type="button" disabled={slotBusy || !newSlotUsername.trim() || usernameSlots.length >= usernameSlotLimit} onClick={() => void updateUsernameSlot("claim")} className="h-9 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">Claim</button></div>
              <p className="text-[11px] leading-relaxed text-text-3">2–20 letters, numbers or underscores. Usernames are unique across primary profiles and all claimed slots. Your primary profile username does not use an extra slot.</p>
              <div className="space-y-2">{usernameSlots.map((slot) => <div key={slot.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><span className="min-w-0 flex-1 truncate font-mono text-sm">@{slot.username}</span><button type="button" disabled={slotBusy} onClick={() => void updateUsernameSlot("visibility", slot)} className="rounded-md border border-border px-2 py-1 text-[10px] text-text-2">{slot.is_public ? "Shown" : "Hidden"}</button><button type="button" disabled={slotBusy} onClick={() => void updateUsernameSlot("release", slot)} className="rounded-md px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-400/10">Release</button></div>)}
              {!usernameSlots.length && <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-text-3">No extra usernames claimed yet.</p>}</div>
              <p className="text-[10px] text-text-3">You can control which claimed usernames appear on your public profile. Your current allowance is set by ETH staff.</p>
            </EditorPanel>}
            {activeCategory === "preview" && <EditorPanel title="Responsive preview" description="Check how your profile reads at different screen sizes before publishing.">
                <div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={device==="desktop"} onClick={()=>{setDevice("desktop");setPreviewWidth(760);}} className={cn("rounded-lg border p-4 text-center",device==="desktop"?"border-[#758DEB]/50 bg-[#758DEB]/[0.08]":"border-border")}><Monitor className="mx-auto mb-2 size-5"/><span className="text-xs">Desktop</span></button><button type="button" aria-pressed={device==="mobile"} onClick={()=>{setDevice("mobile");setPreviewWidth(380);}} className={cn("rounded-lg border p-4 text-center",device==="mobile"?"border-[#758DEB]/50 bg-[#758DEB]/[0.08]":"border-border")}><Smartphone className="mx-auto mb-2 size-5"/><span className="text-xs">Mobile</span></button></div>
                <label className="block text-xs text-text-2">Viewport width <span className="float-right font-mono text-text-3">{device==="mobile"?Math.min(previewWidth,430):previewWidth}px</span><input type="range" min={device==="mobile"?320:600} max={device==="mobile"?430:1440} step="10" value={previewWidth} onChange={(event)=>setPreviewWidth(Number(event.target.value))} className="mt-2 w-full accent-white" /></label>
                <div className="flex flex-wrap gap-2">{[[320,"Small phone"],[375,"Phone"],[430,"Large phone"],[768,"Tablet"],[1024,"Laptop"],[1440,"Desktop"]].map(([width,label])=><ToolButton key={width} label={label as string} onClick={()=>{setPreviewWidth(width as number);setDevice((width as number)<=430?"mobile":"desktop");}} />)}</div>
                <div className="rounded-lg border border-border p-3"><p className="text-xs font-medium text-foreground">Preview checklist</p><ul className="mt-2 space-y-1.5 text-[11px] text-text-3"><li>{draft.username.trim()?"✓":"○"} Public username</li><li>{draft.displayName.trim()?"✓":"○"} Display name</li><li>{draft.title?.trim()?"✓":"○"} Profile title</li><li>{draft.avatarUrl?"✓":"○"} Profile image</li><li>{draft.bannerUrl?"✓":"○"} Banner artwork</li><li>{draft.bio.trim()?"✓":"○"} About section</li><li>{draft.status?.trim()?"✓":"○"} Current status</li><li>{draft.location?.trim()?"✓":"○"} Location</li><li>{draft.skills.length?"✓":"○"} Skill tags</li><li>{draft.links.some((item)=>item.title.trim()&&item.url.trim())?"✓":"○"} Complete social link</li><li>{draft.projects.some((item)=>item.title.trim())?"✓":"○"} Work showcased</li><li>{draft.customization?.discordWidgetEnabled&&draft.customization.discordServerId?"✓":"○"} Community widget</li><li>{draft.music?.enabled&&draft.music.src?"✓":"○"} Profile soundtrack</li><li>{draft.visibility==="public"?"✓":"○"} Public visibility</li></ul></div>
                <div className="flex flex-wrap gap-2"><ToolButton label="Copy profile URL" onClick={()=>void copyValue("https://ethereums.me/"+draft.username)} /><ToolButton label="Copy preview audit" onClick={()=>void copyValue(["ETH PROFILE PREVIEW", "Username: @"+draft.username, "Layout: "+draft.layout, "Visibility: "+draft.visibility, "Links: "+draft.links.length, "Projects: "+draft.projects.length, "Skills: "+draft.skills.length, "Viewport: "+previewWidth+"px"].join("\n"))} /><ToolButton label="Reset viewport" onClick={()=>{setDevice("desktop");setPreviewWidth(760);}} /></div>
                <Link to="/$username" params={{username:draft.username}} target="_blank" className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border px-3 text-xs text-foreground hover:bg-white/[0.05]">Open live profile <ArrowUpRight className="size-3.5"/></Link>
              </EditorPanel>}

              {activeCategory === "backup" && <EditorPanel title="Backup & profile tools" description="Take your editable profile data with you. Backups exclude private account and moderation metadata.">
                <div className="grid gap-2 sm:grid-cols-2"><button type="button" onClick={exportEditableProfile} className="rounded-lg border border-border p-3 text-left hover:bg-white/[0.04]"><span className="block text-xs font-medium text-foreground">↓ Export backup</span><span className="mt-1 block text-[10px] text-text-3">Download editable JSON</span></button><button type="button" onClick={()=>void copyValue(JSON.stringify(exportableProfile(),null,2))} className="rounded-lg border border-border p-3 text-left hover:bg-white/[0.04]"><span className="block text-xs font-medium text-foreground">Copy profile data</span><span className="mt-1 block text-[10px] text-text-3">Copy a JSON snapshot</span></button></div>
                <label className="block rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-2 hover:bg-white/[0.03]"><input type="file" accept="application/json,.json" className="sr-only" onChange={async (event)=>{const file=event.target.files?.[0];event.currentTarget.value="";if(!file)return;try{const parsed=JSON.parse(await file.text()) as unknown;if(!isValidProfileBackup(parsed))throw new Error("Invalid profile backup. Check that its profile fields and lists are valid.");const keys=["username","displayName","title","bio","status","location","accent","layout","background","avatarUrl","bannerUrl","category","visibility","links","skills","projects","music","customization"] as const;const patch=Object.fromEntries(keys.filter((key)=>key in parsed).map((key)=>[key,parsed[key]])) as Partial<Member>;setDraft((current)=>current?{...current,...patch}:current);setNotice("Backup imported into your draft. Review it, then publish.");setError("");}catch(cause){setError(cause instanceof Error?cause.message:"Could not import that backup.");}}}/><span className="font-medium text-foreground">Import a JSON backup</span><span className="mt-1 block text-[10px] text-text-3">Loads into your draft only. Nothing publishes automatically.</span></label>
                <div className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-medium text-foreground">Version history</p><p className="mt-1 text-[10px] text-text-3">Up to 12 snapshots sync with your account. Restores load into your draft and never publish automatically.</p></div><span className="font-mono text-[10px] text-text-3">{versions.length}/12</span></div>
                  <div className="mt-3 space-y-2">
                    {versions.map(version => <div key={version.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2"><div className="min-w-0 flex-1"><p className="text-[11px] text-foreground">{new Date(version.createdAt).toLocaleString()}</p><p className="text-[10px] text-text-3">{String(version.profile.displayName ?? "Profile")} · {String(version.profile.links?.length ?? 0)} links · {String(version.profile.projects?.length ?? 0)} projects</p></div><button type="button" onClick={() => restoreVersion(version)} className="rounded-md border border-border px-2 py-1 text-[10px] text-text-2 hover:text-foreground">Restore to draft</button><button type="button" onClick={() => removeVersion(version.id)} aria-label="Delete version" className="rounded-md px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-400/10">Delete</button></div>)}
                    {!versions.length && <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[10px] text-text-3">No local versions yet. Publish a profile change to create the first snapshot.</p>}
                  </div>
                </div>
                <div className="rounded-lg border border-border p-3"><p className="text-xs font-medium text-foreground">Profile health</p><div className="mt-3 space-y-2">{[["Username",!!draft.username.trim()],["Display name",!!draft.displayName.trim()],["Bio",!!draft.bio.trim()],["Avatar",!!draft.avatarUrl],["At least one complete link",draft.links.some((item)=>item.title.trim()&&item.url.trim())],["Project showcased",draft.projects.some((item)=>item.title.trim())]].map(([label,ok])=><div key={String(label)} className="flex items-center justify-between text-[11px]"><span className="text-text-2">{label}</span><span className={ok?"text-emerald-300":"text-text-3"}>{ok?"Ready":"Missing"}</span></div>)}</div></div>
                <div className="flex flex-wrap gap-2">
                  <ToolButton label="Copy public profile URL" onClick={()=>void copyValue("https://ethereums.me/"+draft.username)} />
                  <ToolButton label="Copy identity summary" onClick={()=>void copyValue(`${draft.displayName} (@${draft.username})\n${draft.title??""}\n${draft.bio}`)} />
                  <ToolButton label="Copy links JSON" onClick={()=>void copyValue(JSON.stringify(draft.links,null,2))} />
                  <ToolButton label="Copy projects JSON" onClick={()=>void copyValue(JSON.stringify(draft.projects,null,2))} />
                  <ToolButton label="Copy skills" onClick={()=>void copyValue(draft.skills.join(", "))} />
                  <ToolButton label="Copy visual settings" onClick={()=>void copyValue(JSON.stringify(draft.customization??{},null,2))} />
                  <ToolButton label="Export links CSV" onClick={()=>downloadTextFile(`eth-links-${draft.username}.csv`,["platform,title,url",...draft.links.map((item)=>[item.platform,item.title,item.url].map((value)=>'"'+String(value).replaceAll('"','""')+'"').join(","))].join("\n"),"text/csv")} />
                  <ToolButton label="Export projects CSV" onClick={()=>downloadTextFile(`eth-projects-${draft.username}.csv`,["title,slug,status,category,url,repository",...draft.projects.map((item)=>[item.title,item.slug,item.status,item.category,item.url??"",item.repo??""].map((value)=>'"'+String(value).replaceAll('"','""')+'"').join(","))].join("\n"),"text/csv")} />
                  <ToolButton label="Export identity TXT" onClick={()=>downloadTextFile(`eth-identity-${draft.username}.txt`,[`Name: ${draft.displayName}`,`Username: @${draft.username}`,`Title: ${draft.title??""}`,`Status: ${draft.status??""}`,`Bio: ${draft.bio}`].join("\n"))} />
                  <ToolButton label="Export skills TXT" onClick={()=>downloadTextFile(`eth-skills-${draft.username}.txt`,draft.skills.join("\n"))} />
                  <ToolButton label="Validate before publish" onClick={()=>{const issue=validateProfileDraft(draft);setError(issue??"");setNotice(issue?"Fix the issue above before publishing.":"Profile data passed editor validation.");}} />
                  <ToolButton label="Reset visual settings" onClick={()=>updateCustomization({...DEFAULT_PROFILE_CUSTOMIZATION})} />
                  <ToolButton label="Reset music settings" onClick={()=>set("music",{enabled:false,src:null,volume:0.25})} />
                </div>
              </EditorPanel>}
            </div>
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-eth-bg-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3"><div><p className="text-xs font-medium text-foreground">Live preview</p><p className="mt-0.5 text-[10px] text-text-3">Updates as you edit · {device}</p></div><Link to="/$username" params={{username:draft.username}} target="_blank" className="inline-flex items-center gap-1 text-xs text-text-2 hover:text-foreground">Open page <ArrowUpRight className="size-3"/></Link></div>
          <div className="flex justify-center bg-background p-3"><div style={{width:device==="mobile"?Math.min(previewWidth,430):previewWidth,maxWidth:"100%"}} className="relative isolate h-[680px] overflow-y-auto overflow-x-hidden rounded-lg border border-border transition-[width] duration-300" inert><ProfileBackdrop m={draft} contained/><ProfileView key={previewReplayKey} m={draft}/></div></div>
        </section>
      </div>
    </div>
  );
}

function EditorPanel({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <div className="space-y-5"><div className="border-b border-border pb-4"><p className="text-[10px] font-semibold tracking-[0.16em] text-text-3">PROFILE SETTINGS</p><h2 className="mt-1 text-base font-semibold text-foreground">{title}</h2><p className="mt-1 text-xs leading-relaxed text-text-3">{description}</p></div><div className="space-y-4">{children}</div></div>;
}

function moveItem<T>(items: T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function ToolButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-md border border-border bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-text-2 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-foreground">{label}</button>;
}

function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-text-2">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-sm outline-none focus:border-white/20"
      />
    </label>
  );
}
function Choice({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-7 rounded-full border px-2.5 text-xs capitalize transition-colors",
        active
          ? "border-white/20 bg-white/[0.08] text-foreground"
          : "border-border text-text-2 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs text-text-2">
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-white"
      />
    </label>
  );
}
function ChoiceGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs text-text-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([id, name]) => (
          <Choice key={id} active={value === id} onClick={() => onChange(id)}>
            {name}
          </Choice>
        ))}
      </div>
    </fieldset>
  );
}
function previewHoverSound(volume: number) {
  if (typeof window === "undefined" || !window.AudioContext) return;
  const context = new window.AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(720, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.018 * Math.max(0, Math.min(1, volume)), now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.06);
  oscillator.onended = () => { void context.close(); };
}

function previewClickSound(
  preset: ProfileCustomization["clickSound"],
  volume: number,
) {
  if (typeof window === "undefined" || !window.AudioContext || preset === "off")
    return;
  const context = new window.AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  oscillator.type =
    preset === "retro" ? "square" : preset === "pop" ? "sine" : "triangle";
  oscillator.frequency.setValueAtTime(
    preset === "pop"
      ? 390
      : preset === "retro"
        ? 520
        : preset === "soft"
          ? 620
          : 820,
    now,
  );
  if (preset === "pop")
    oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.075);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.055 * volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.12);
  oscillator.onended = () => {
    void context.close();
  };
}
