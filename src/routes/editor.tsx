import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Monitor,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import { ProfileBackdrop, ProfileView } from "@/components/eth/profile";
import {
  DEFAULT_PROFILE_CUSTOMIZATION,
  type Member,
  type ProfileCustomization,
  type ProfileLayout,
  type Visibility,
} from "@/lib/fixtures";
import { cdn } from "@/lib/img";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/editor")({ component: Editor });

const tabs = [
  "General",
  "Appearance",
  "Content",
  "Music",
  "Sounds",
  "Cursor",
  "Effects",
  "Entrance",
] as const;
const layouts: { id: ProfileLayout; label: string; hint: string }[] = [
  { id: "default", label: "Default", hint: "Centered identity" },
  { id: "portfolio", label: "Portfolio", hint: "Work up front" },
  { id: "minimal", label: "Minimal", hint: "Quiet and compact" },
];
const accents = [
  "#758DEB",
  "#94A6F4",
  "#7FD1B9",
  "#E8B86B",
  "#D79BE8",
  "#A0A2A9",
];
const backgrounds = [
  undefined,
  "/img/profile-1.png",
  "/img/profile-2.png",
  "/img/profile-3.png",
  "/img/hero.png",
];
const visibilities: Visibility[] = ["public", "unlisted", "hidden"];
const linkPlatforms = [
  ["website", "Website"], ["discord", "Discord"], ["github", "GitHub"],
  ["youtube", "YouTube"], ["twitch", "Twitch"], ["roblox", "Roblox"],
  ["x", "X"], ["instagram", "Instagram"], ["tiktok", "TikTok"],
  ["spotify", "Spotify"], ["soundcloud", "SoundCloud"],
] as const;

function Editor() {
  const [member, setMember] = useState<Member | null>(null);
  const [draft, setDraft] = useState<Member | null>(null);
  const [tab, setTab] = useState<(typeof tabs)[number]>("General");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState("");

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

  async function copyValue(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Copied to clipboard.");
    } catch {
      setError("Clipboard access was blocked by this browser.");
    }
  }

  function exportableProfile() {
    if (!draft) return {};
    const { id, email, stats, discord, invitedBy, account, badges, badgeDetails, joined, featured, ...editable } = draft;
    void id; void email; void stats; void discord; void invitedBy; void account; void badges; void badgeDetails; void joined; void featured;
    return editable;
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
      setMember(body.member);
      setDraft(body.member);
      setNotice("Profile changes saved to the database.");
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> ETH
          </Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">
            {draft.displayName}{" "}
            <span className="font-mono text-sm font-normal text-text-3">
              @{draft.username}
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn("text-xs", dirty ? "text-[#e3b98a]" : "text-text-3")}
            aria-live="polite"
          >
            {dirty ? "Unsaved changes" : "Saved"}
          </span>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => setDraft(member)}
            className="h-8 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground disabled:opacity-40"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => void save()}
            className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}

      <details className="group rounded-xl border border-border bg-eth-bg-2">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
          <div>
            <span className="text-sm font-medium text-foreground">Editor command center</span>
            <p className="mt-1 text-[11px] text-text-3">56+ quick actions for profile data, content, appearance and preview. Changes remain unsaved until you save.</p>
          </div>
          <span className="rounded-md border border-border px-2 py-1 text-[10px] text-text-3 group-open:hidden">Open tools</span>
          <span className="hidden rounded-md border border-border px-2 py-1 text-[10px] text-text-3 group-open:inline">Close tools</span>
        </summary>
        <div className="grid gap-4 border-t border-border p-4">
          <section className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-text-3">Profile utilities</h3>
            <div className="flex flex-wrap gap-2">
              {([
                ["Copy profile URL", () => void copyValue(`https://ethereums.me/${draft.username}`)],
                ["Copy username", () => void copyValue(draft.username)],
                ["Copy display name", () => void copyValue(draft.displayName)],
                ["Copy bio", () => void copyValue(draft.bio)],
                ["Copy title", () => void copyValue(draft.title ?? "")],
                ["Copy status", () => void copyValue(draft.status ?? "")],
                ["Copy accent", () => void copyValue(draft.accent)],
                ["Export editable JSON", exportEditableProfile],
                ["Copy editable JSON", () => void copyValue(JSON.stringify(exportableProfile(), null, 2))],
                ["Clear bio", () => set("bio", "")],
                ["Trim bio whitespace", () => set("bio", draft.bio.trim().replace(/\s+/g, " "))],
                ["Clear title", () => set("title", undefined)],
                ["Clear status", () => set("status", undefined)],
                ["Clear location", () => set("location", undefined)],
                ["Clear category", () => set("category", "")],
                ["Clear avatar", () => set("avatarUrl", undefined)],
                ["Clear banner", () => set("bannerUrl", undefined)],
                ["Clear background", () => set("background", undefined)],
              ] as [string, () => void][]).map(([label, action]) => <ToolButton key={label} label={label} onClick={action} />)}
            </div>
          </section>
          <section className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-text-3">Appearance presets</h3>
            <div className="flex flex-wrap gap-2">
              {[
                ["Slate", "#758DEB"], ["Ice", "#94A6F4"], ["Mint", "#7FD1B9"],
                ["Gold", "#E8B86B"], ["Lilac", "#D79BE8"], ["Silver", "#A0A2A9"],
                ["Rose", "#E69AAE"], ["Cyan", "#75C9DE"], ["Lime", "#A9CF82"],
                ["White", "#F2F2F2"], ["Red", "#D87979"], ["Violet", "#9C83E8"],
              ].map(([name, color]) => <button key={name} type="button" onClick={() => set("accent", color)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[11px] text-text-2 hover:text-foreground" aria-label={`Use ${name} accent`}><span className="size-3 rounded-full" style={{ background: color }} />{name}</button>)}
            </div>
            <div className="flex flex-wrap gap-2">
              <ToolButton label="Random accent" onClick={() => set("accent", ["#758DEB", "#94A6F4", "#7FD1B9", "#E8B86B", "#D79BE8", "#A0A2A9", "#E69AAE", "#75C9DE", "#A9CF82", "#F2F2F2", "#D87979", "#9C83E8"][Math.floor(Math.random() * 12)])} />
              <ToolButton label="Default layout" onClick={() => set("layout", "default")} />
              <ToolButton label="Portfolio layout" onClick={() => set("layout", "portfolio")} />
              <ToolButton label="Minimal layout" onClick={() => set("layout", "minimal")} />
              <ToolButton label="Public visibility" onClick={() => set("visibility", "public")} />
              <ToolButton label="Unlisted visibility" onClick={() => set("visibility", "unlisted")} />
              <ToolButton label="Hidden visibility" onClick={() => set("visibility", "hidden")} />
              <ToolButton label="Reset appearance" onClick={() => { set("accent", "#758DEB"); set("layout", "default"); set("background", undefined); set("bannerUrl", undefined); }} />
              <ToolButton label="Reset all effects" onClick={() => updateCustomization({ cursor: "default", cursorTrail: false, effect: "none", entrance: "fade" })} />
            </div>
          </section>
          <section className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-text-3">Social link manager</h3>
            <div className="flex flex-wrap gap-2">
              <ToolButton label="Sort links A–Z" onClick={() => set("links", [...draft.links].sort((a, b) => a.title.localeCompare(b.title)))} />
              <ToolButton label="Reverse link order" onClick={() => set("links", [...draft.links].reverse())} />
              <ToolButton label="Remove empty links" onClick={() => set("links", draft.links.filter((item) => item.title.trim() || item.url.trim()))} />
              <ToolButton label="Duplicate first link" onClick={() => { const first = draft.links[0]; if (first) set("links", [...draft.links, { ...first, id: crypto.randomUUID(), title: first.title ? `${first.title} copy` : "" }]); }} />
              <ToolButton label="Add website link" onClick={() => addLink("website", "Website")} />
              <ToolButton label="Add Discord link" onClick={() => addLink("discord", "Discord")} />
              <ToolButton label="Add GitHub link" onClick={() => addLink("github", "GitHub")} />
              <ToolButton label="Add Roblox link" onClick={() => addLink("roblox", "Roblox")} />
              <ToolButton label="Copy links list" onClick={() => void copyValue(draft.links.map((item) => `${item.title}: ${item.url}`).join("\n"))} />
            </div>
            <p className="text-[10px] text-text-3">{draft.links.length}/30 links · {draft.links.filter((item) => item.title.trim() && item.url.trim()).length} complete</p>
          </section>
          <section className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-text-3">Project manager</h3>
            <div className="flex flex-wrap gap-2">
              <ToolButton label="Sort projects A–Z" onClick={() => set("projects", [...draft.projects].sort((a, b) => a.title.localeCompare(b.title)))} />
              <ToolButton label="Reverse project order" onClick={() => set("projects", [...draft.projects].reverse())} />
              <ToolButton label="Remove empty projects" onClick={() => set("projects", draft.projects.filter((item) => item.title.trim()))} />
              <ToolButton label="Duplicate first project" onClick={() => { const first = draft.projects[0]; if (first) set("projects", [...draft.projects, { ...first, id: crypto.randomUUID(), slug: `${first.slug}-copy`, title: first.title ? `${first.title} copy` : "" }]); }} />
              <ToolButton label="Add starter project" onClick={() => set("projects", [...draft.projects, { id: crypto.randomUUID(), slug: `project-${draft.projects.length + 1}`, title: "New project", summary: "A short description of what I built.", category: "Other", status: "Active", technologies: [], image: "" }])} />
              <ToolButton label="Copy project titles" onClick={() => void copyValue(draft.projects.map((item) => item.title).join("\n"))} />
            </div>
            <p className="text-[10px] text-text-3">{draft.projects.length} projects · {draft.projects.filter((item) => item.title.trim()).length} with titles</p>
          </section>
          <section className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-text-3">Music, sounds and preview</h3>
            <div className="flex flex-wrap gap-2">
              <ToolButton label="Disable music" onClick={() => set("music", { enabled: false, src: draft.music?.src ?? null, volume: draft.music?.volume ?? 0.25 })} />
              <ToolButton label="Music volume 0%" onClick={() => set("music", { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: 0 })} />
              <ToolButton label="Music volume 25%" onClick={() => set("music", { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: 0.25 })} />
              <ToolButton label="Music volume 50%" onClick={() => set("music", { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: 0.5 })} />
              <ToolButton label="Music volume 75%" onClick={() => set("music", { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: 0.75 })} />
              <ToolButton label="Music volume 100%" onClick={() => set("music", { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: 1 })} />
              <ToolButton label="Disable click sounds" onClick={() => updateCustomization({ clickSound: "off", hoverSound: false })} />
              <ToolButton label="Default cursor" onClick={() => updateCustomization({ cursor: "default", cursorTrail: false })} />
              <ToolButton label="No visual effect" onClick={() => updateCustomization({ effect: "none" })} />
              <ToolButton label="No entrance animation" onClick={() => updateCustomization({ entrance: "none" })} />
              <ToolButton label="Desktop preview" onClick={() => setDevice("desktop")} />
              <ToolButton label="Mobile preview" onClick={() => setDevice("mobile")} />
              <ToolButton label="Reset music settings" onClick={() => set("music", { enabled: false, src: null, volume: 0.25 })} />
              <ToolButton label="Reset customization" onClick={() => set("customization", { ...DEFAULT_PROFILE_CUSTOMIZATION })} />
            </div>
          </section>
        </div>
      </details>

      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="rounded-xl border border-border bg-eth-bg-2">
          <div
            role="tablist"
            className="flex flex-wrap gap-4 border-b border-border px-4 text-xs"
          >
            {tabs.map((value) => (
              <button
                key={value}
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  "-mb-px border-b py-3 transition-colors",
                  tab === value
                    ? "border-foreground text-foreground"
                    : "border-transparent text-text-3 hover:text-text-2",
                )}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="space-y-5 p-4">
            {tab === "General" && (
              <>
                <TextField
                  label="Username / profile URL"
                  value={draft.username}
                  onChange={(value) => set("username", value)}
                />
                <p className="-mt-3 text-[10px] leading-relaxed text-text-3">
                  2–20 lowercase letters, numbers or underscores. Usernames are
                  case-insensitive, unique and cannot use reserved route names.
                </p>
                <TextField
                  label="Display name"
                  value={draft.displayName}
                  onChange={(value) => set("displayName", value)}
                />

                <section className="space-y-3 rounded-lg border border-border p-3">
                  <h3 className="text-xs font-medium text-text-2">
                    Profile picture
                  </h3>
                  <div className="flex items-center gap-3">
                    {draft.avatarUrl ? (
                      <img
                        src={draft.avatarUrl}
                        alt="Profile picture preview"
                        className="size-16 rounded-full border border-border object-cover"
                      />
                    ) : (
                      <div className="grid size-16 place-items-center rounded-full border border-dashed border-border text-[10px] text-text-3">
                        No image
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        disabled={!!uploading}
                        onChange={(event) => {
                          void uploadImage("avatar", event.target.files?.[0]);
                          event.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-text-3 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-foreground"
                      />
                      <TextField
                        label="Or use an image URL"
                        value={draft.avatarUrl ?? ""}
                        onChange={(value) =>
                          set("avatarUrl", value || undefined)
                        }
                      />
                      {draft.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => set("avatarUrl", undefined)}
                          className="text-xs text-rose-300"
                        >
                          Remove profile picture
                        </button>
                      )}
                    </div>
                  </div>
                  {uploading === "avatar" && (
                    <p className="text-[11px] text-text-3">Uploading…</p>
                  )}
                </section>

                <section className="space-y-3 rounded-lg border border-border p-3">
                  <h3 className="text-xs font-medium text-text-2">
                    Profile banner
                  </h3>
                  {draft.bannerUrl && (
                    <img
                      src={draft.bannerUrl}
                      alt="Banner preview"
                      className="h-24 w-full rounded-md border border-border object-cover"
                    />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    disabled={!!uploading}
                    onChange={(event) => {
                      void uploadImage("banner", event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    className="block w-full text-xs text-text-3 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-foreground"
                  />
                  <TextField
                    label="Or use a banner URL"
                    value={draft.bannerUrl ?? ""}
                    onChange={(value) => set("bannerUrl", value || undefined)}
                  />
                  {draft.bannerUrl && (
                    <button
                      type="button"
                      onClick={() => set("bannerUrl", undefined)}
                      className="text-xs text-rose-300"
                    >
                      Remove banner
                    </button>
                  )}
                  {uploading === "banner" && (
                    <p className="text-[11px] text-text-3">Uploading…</p>
                  )}
                </section>
                <TextField
                  label="Title"
                  value={draft.title ?? ""}
                  onChange={(value) => set("title", value || undefined)}
                />
                <TextField
                  label="Status"
                  value={draft.status ?? ""}
                  onChange={(value) => set("status", value || undefined)}
                />
                <TextField
                  label="Location"
                  value={draft.location ?? ""}
                  onChange={(value) => set("location", value || undefined)}
                />
                <TextField
                  label="Category"
                  value={draft.category}
                  onChange={(value) => set("category", value)}
                />
                <label className="block">
                  <span className="mb-1.5 block text-xs text-text-2">Bio</span>
                  <textarea
                    value={draft.bio}
                    onChange={(event) => set("bio", event.target.value)}
                    rows={4}
                    maxLength={280}
                    className="w-full resize-none rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-white/20"
                  />
                  <span className="mt-1 block text-right font-mono text-[10px] text-text-3">
                    {draft.bio.length}/280
                  </span>
                </label>
                <TextField
                  label="Skills (comma separated)"
                  value={draft.skills.join(", ")}
                  onChange={(value) =>
                    set(
                      "skills",
                      value
                        .split(",")
                        .map((item) => item.trim())
                        .filter(Boolean)
                        .slice(0, 40),
                    )
                  }
                />
                <fieldset>
                  <legend className="mb-1.5 text-xs text-text-2">
                    Visibility
                  </legend>
                  <div className="flex flex-wrap gap-1">
                    {visibilities.map((value) => (
                      <Choice
                        key={value}
                        active={draft.visibility === value}
                        onClick={() => set("visibility", value)}
                      >
                        {value}
                      </Choice>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            {tab === "Appearance" && (
              <>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">Layout</legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {layouts.map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        aria-pressed={draft.layout === layout.id}
                        onClick={() => set("layout", layout.id)}
                        className={cn(
                          "rounded-lg border p-2.5 text-left transition-colors",
                          draft.layout === layout.id
                            ? "border-white/20 bg-white/[0.06]"
                            : "border-border hover:border-white/12",
                        )}
                      >
                        <span className="block text-xs text-foreground">
                          {layout.label}
                        </span>
                        <span className="block text-[10px] text-text-3">
                          {layout.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">
                    Accent color
                  </legend>
                  <div className="flex flex-wrap items-center gap-2">
                    {accents.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Accent ${color}`}
                        aria-pressed={draft.accent === color}
                        onClick={() => set("accent", color)}
                        className={cn(
                          "size-7 rounded-full transition-transform",
                          draft.accent === color &&
                            "ring-2 ring-foreground ring-offset-2 ring-offset-eth-bg-2",
                        )}
                        style={{ background: color }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom accent color"
                      value={draft.accent}
                      onChange={(event) => set("accent", event.target.value)}
                      className="size-8 cursor-pointer rounded border border-border bg-transparent"
                    />
                    <span className="font-mono text-[10px] text-text-3">
                      {draft.accent}
                    </span>
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">
                    Background
                  </legend>
                  <div className="grid grid-cols-5 gap-1.5">
                    {backgrounds.map((background) => (
                      <button
                        key={background ?? "none"}
                        type="button"
                        aria-label={
                          background
                            ? "Use image background"
                            : "No background image"
                        }
                        aria-pressed={draft.background === background}
                        onClick={() => set("background", background)}
                        className={cn(
                          "aspect-square overflow-hidden rounded-md border transition-colors",
                          draft.background === background
                            ? "border-foreground"
                            : "border-border hover:border-white/20",
                        )}
                      >
                        {background ? (
                          <img
                            src={cdn(background, 120)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="grid h-full place-items-center text-[10px] text-text-3">
                            None
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <section className="space-y-3 rounded-lg border border-border p-3">
                  <h3 className="text-xs font-medium text-text-2">
                    Custom background image
                  </h3>
                  {draft.background && (
                    <img
                      src={draft.background}
                      alt="Background preview"
                      className="h-24 w-full rounded-md border border-border object-cover"
                    />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    disabled={!!uploading}
                    onChange={(event) => {
                      void uploadImage("background", event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    className="block w-full text-xs text-text-3 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-foreground"
                  />
                  <TextField
                    label="Or use a background URL"
                    value={draft.background ?? ""}
                    onChange={(value) => set("background", value || undefined)}
                  />
                  {draft.background && (
                    <button
                      type="button"
                      onClick={() => set("background", undefined)}
                      className="text-xs text-rose-300"
                    >
                      Remove background
                    </button>
                  )}
                  {uploading === "background" && (
                    <p className="text-[11px] text-text-3">Uploading…</p>
                  )}
                </section>
              </>
            )}
            {tab === "Content" && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium text-text-2">
                    Social links
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      set("links", [
                        ...draft.links,
                        {
                          id: crypto.randomUUID(),
                          platform: "website",
                          title: "",
                          url: "",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs text-text-2"
                  >
                    <Plus className="size-3" /> Add link
                  </button>
                </div>
                {draft.links.map((link, index) => (
                  <div
                    key={link.id}
                    className="space-y-2 rounded-lg border border-border p-3"
                  >
                    <div className="flex justify-end">
                      <button
                        type="button"
                        aria-label="Remove link"
                        onClick={() =>
                          set(
                            "links",
                            draft.links.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          )
                        }
                      >
                        <Trash2 className="size-3.5 text-text-3" />
                      </button>
                    </div>
                    <label className="block space-y-1.5">
                      <span className="block text-xs text-text-2">Platform</span>
                      <select
                        value={link.platform}
                        onChange={(event) => set("links", draft.links.map((item, itemIndex) =>
                          itemIndex === index ? {
                            ...item,
                            platform: event.target.value,
                            title: item.title || (linkPlatforms.find(([id]) => id === event.target.value)?.[1] ?? "Link"),
                          } : item,
                        ))}
                        className="h-9 w-full rounded-md border border-border bg-black/30 px-3 text-xs text-foreground outline-none focus:border-white/30"
                      >
                        {linkPlatforms.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                    </label>
                    <TextField
                      label="Label"
                      value={link.title}
                      onChange={(value) =>
                        set(
                          "links",
                          draft.links.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, title: value }
                              : item,
                          ),
                        )
                      }
                    />
                    <TextField
                      label="URL, username or invite code"
                      value={link.url}
                      onChange={(value) =>
                        set(
                          "links",
                          draft.links.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, url: value }
                              : item,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
                <section className="space-y-3 rounded-lg border border-border p-3">
                  <div>
                    <h2 className="text-xs font-medium text-text-2">Discord server widget</h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-3">Embed your community server on your public profile. Enable Server Widget in Discord → Server Settings → Widget first.</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-text-2">
                    <input
                      type="checkbox"
                      checked={draft.customization?.discordWidgetEnabled === true}
                      onChange={(event) => updateCustomization({ discordWidgetEnabled: event.target.checked })}
                      className="accent-[#758DEB]"
                    />
                    Show server widget on my profile
                  </label>
                  <TextField
                    label="Discord server ID"
                    value={draft.customization?.discordServerId ?? ""}
                    onChange={(value) => updateCustomization({ discordServerId: value.replace(/\D/g, "").slice(0, 20) })}
                  />
                  <p className="text-[10px] text-text-3">Find it by enabling Developer Mode, then right-clicking your server and choosing Copy Server ID. The widget must be publicly enabled by a server admin.</p>
                </section>
                <div className="flex items-center justify-between pt-3">
                  <h2 className="text-xs font-medium text-text-2">Projects</h2>
                  <button
                    type="button"
                    onClick={() =>
                      set("projects", [
                        ...draft.projects,
                        {
                          id: crypto.randomUUID(),
                          slug: `project-${draft.projects.length + 1}`,
                          title: "",
                          summary: "",
                          category: "Other",
                          status: "Active",
                          technologies: [],
                          image: "",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs text-text-2"
                  >
                    <Plus className="size-3" /> Add project
                  </button>
                </div>
                {draft.projects.map((project, index) => (
                  <div
                    key={project.id}
                    className="space-y-2 rounded-lg border border-border p-3"
                  >
                    <div className="flex justify-end">
                      <button
                        type="button"
                        aria-label="Remove project"
                        onClick={() =>
                          set(
                            "projects",
                            draft.projects.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          )
                        }
                      >
                        <Trash2 className="size-3.5 text-text-3" />
                      </button>
                    </div>
                    <div className="space-y-2">
                      <label className="block text-xs text-text-2">
                        Project artwork
                      </label>
                      {project.image && (
                        <img
                          src={project.image}
                          alt="Project artwork preview"
                          className="h-28 w-full rounded-lg border border-border object-cover"
                        />
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        disabled={!!uploading}
                        onChange={(event) => {
                          void uploadImage(
                            "project",
                            event.target.files?.[0],
                            index,
                          );
                          event.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-text-3 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-foreground"
                      />
                      {uploading === `project-${index}` && (
                        <p className="text-[11px] text-text-3">
                          Uploading artwork…
                        </p>
                      )}
                    </div>
                    <TextField
                      label="Title"
                      value={project.title}
                      onChange={(value) =>
                        set(
                          "projects",
                          draft.projects.map((item, itemIndex) =>
                            itemIndex === index
                              ? {
                                  ...item,
                                  title: value,
                                  slug:
                                    value
                                      .toLowerCase()
                                      .trim()
                                      .replace(/[^a-z0-9]+/g, "-")
                                      .replace(/^-|-$/g, "") || item.slug,
                                }
                              : item,
                          ),
                        )
                      }
                    />
                    <TextField
                      label="Summary"
                      value={project.summary}
                      onChange={(value) =>
                        set(
                          "projects",
                          draft.projects.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, summary: value }
                              : item,
                          ),
                        )
                      }
                    />
                    <TextField
                      label="Category"
                      value={project.category}
                      onChange={(value) =>
                        set(
                          "projects",
                          draft.projects.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, category: value }
                              : item,
                          ),
                        )
                      }
                    />
                    <TextField
                      label="Technologies (comma separated)"
                      value={project.technologies.join(", ")}
                      onChange={(value) =>
                        set(
                          "projects",
                          draft.projects.map((item, itemIndex) =>
                            itemIndex === index
                              ? {
                                  ...item,
                                  technologies: value
                                    .split(",")
                                    .map((part) => part.trim())
                                    .filter(Boolean),
                                }
                              : item,
                          ),
                        )
                      }
                    />
                    <TextField
                      label="Project URL"
                      value={project.url ?? ""}
                      onChange={(value) =>
                        set(
                          "projects",
                          draft.projects.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, url: value || undefined }
                              : item,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </>
            )}
            {tab === "Music" && (
              <div className="space-y-5">
                <div className="overflow-hidden rounded-xl border border-border bg-background/40">
                  <div className="flex items-center justify-between gap-4 p-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-lg text-text-2">
                        ♫
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">Profile soundtrack</p>
                        <p className="mt-0.5 text-xs text-text-3">
                          Play music on your public profile
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={draft.music?.enabled ?? false}
                        onChange={(event) =>
                          set("music", {
                            enabled: event.target.checked,
                            src: draft.music?.src ?? null,
                            volume: draft.music?.volume ?? 0.25,
                          })
                        }
                      />
                      <span className="h-6 w-11 rounded-full border border-white/[0.08] bg-white/[0.08] transition-colors peer-checked:border-[#758DEB]/50 peer-checked:bg-[#758DEB] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#758DEB]" />
                      <span className="pointer-events-none absolute left-1 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
                    </label>
                  </div>
                  <div className="flex items-center justify-between border-t border-border bg-white/[0.02] px-4 py-2.5">
                    <span className="text-[11px] text-text-3">
                      {draft.music?.enabled ? "Music enabled" : "Music disabled"}
                    </span>
                    <span className="text-[11px] text-text-3">
                      {draft.music?.src ? "Audio source added" : "No audio source"}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-medium text-foreground">Audio source</p>
                    <p className="mt-1 text-[11px] text-text-3">
                      Upload a track or provide a direct audio URL.
                    </p>
                  </div>

                  <label className={cn(
                    "relative flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.14] bg-white/[0.025] px-4 py-5 text-center transition-colors hover:border-white/[0.28] hover:bg-white/[0.045]",
                    uploading === "music" && "pointer-events-none opacity-60"
                  )}>
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/aac,audio/flac,audio/webm,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm"
                      disabled={!!uploading}
                      onChange={(event) => {
                        void uploadImage("music", event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                      className="sr-only"
                    />
                    <span className="mb-2 flex size-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.05] text-lg text-text-2">
                      ↑
                    </span>
                    <span className="text-xs font-medium text-foreground">
                      {uploading === "music" ? "Uploading audio…" : "Choose an audio file"}
                    </span>
                    <span className="mt-1 text-[11px] text-text-3">
                      Click to browse your files · Maximum 15 MB
                    </span>
                  </label>

                  <p className="text-[11px] leading-relaxed text-text-3">
                    Supported formats: MP3, M4A, AAC, WAV, OGG, FLAC, and WebM.
                  </p>
                </div>

                <div className="space-y-2">
                  <TextField
                    label="Audio URL"
                    value={draft.music?.src ?? ""}
                    onChange={(value) =>
                      set("music", {
                        enabled: draft.music?.enabled ?? false,
                        src: value || null,
                        volume: draft.music?.volume ?? 0.25,
                      })
                    }
                  />
                  <p className="text-[11px] text-text-3">
                    Use a direct link to an audio file.
                  </p>
                </div>

                {draft.music?.src && (
                  <div className="space-y-2 rounded-xl border border-border bg-background/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">Track preview</span>
                      <span className="text-[10px] text-text-3">Unsaved changes included</span>
                    </div>
                    <audio
                      controls
                      preload="none"
                      src={draft.music.src}
                      className="h-9 w-full"
                    />
                  </div>
                )}

                <div className="rounded-xl border border-border bg-background/40 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">Playback volume</p>
                      <p className="mt-1 text-[11px] text-text-3">
                        Set the default profile music volume.
                      </p>
                    </div>
                    <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 font-mono text-xs tabular-nums text-foreground">
                      {Math.round((draft.music?.volume ?? 0.25) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((draft.music?.volume ?? 0.25) * 100)}
                    onChange={(event) =>
                      set("music", {
                        enabled: draft.music?.enabled ?? false,
                        src: draft.music?.src ?? null,
                        volume: Number(event.target.value) / 100,
                      })
                    }
                    className="mt-4 block w-full cursor-pointer accent-[#758DEB]"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-text-3">
                    <span>Silent</span>
                    <span>Maximum</span>
                  </div>
                </div>
              </div>
            )}
            {tab === "Sounds" && (
              <CustomizationSection
                title="Interface sounds"
                description="Small synthesized sounds on profile links and buttons. Audio starts only after a visitor interacts with the page."
              >
                <label className="block text-xs text-text-2">
                  Click sound
                  <select
                    value={draft.customization?.clickSound ?? "off"}
                    onChange={(event) =>
                      updateCustomization({
                        clickSound: event.target
                          .value as ProfileCustomization["clickSound"],
                      })
                    }
                    className="mt-1.5 h-9 w-full rounded-lg border border-border bg-black px-3 text-sm text-white"
                  >
                    <option value="off">Off</option>
                    <option value="soft">Soft tap</option>
                    <option value="click">Clean click</option>
                    <option value="pop">Pop</option>
                    <option value="retro">Retro</option>
                  </select>
                </label>
                <label className="block text-xs text-text-2">
                  Sound volume{" "}
                  <span className="ml-2 font-mono text-text-3">
                    {Math.round(
                      (draft.customization?.soundVolume ?? 0.35) * 100,
                    )}
                    %
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(
                      (draft.customization?.soundVolume ?? 0.35) * 100,
                    )}
                    onChange={(event) =>
                      updateCustomization({
                        soundVolume: Number(event.target.value) / 100,
                      })
                    }
                    className="mt-3 block w-full accent-white"
                  />
                </label>
                <ToggleRow
                  label="Hover sounds"
                  checked={draft.customization?.hoverSound ?? false}
                  onChange={(checked) =>
                    updateCustomization({ hoverSound: checked })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    previewClickSound(
                      draft.customization?.clickSound ?? "soft",
                      draft.customization?.soundVolume ?? 0.35,
                    )
                  }
                  className="h-8 rounded-md border border-border px-3 text-xs text-white hover:bg-white/5"
                >
                  Preview sound
                </button>
              </CustomizationSection>
            )}
            {tab === "Cursor" && (
              <CustomizationSection
                title="Cursor"
                description="Keep the pointer clean or add a subtle custom treatment."
              >
                <ChoiceGroup
                  label="Cursor style"
                  value={draft.customization?.cursor ?? "default"}
                  options={[
                    ["default", "Default"],
                    ["crosshair", "Crosshair"],
                    ["glow", "Glow"],
                  ]}
                  onChange={(value) =>
                    updateCustomization({
                      cursor: value as ProfileCustomization["cursor"],
                    })
                  }
                />
                <ToggleRow
                  label="Cursor trail"
                  checked={draft.customization?.cursorTrail ?? false}
                  onChange={(checked) =>
                    updateCustomization({ cursorTrail: checked })
                  }
                />
              </CustomizationSection>
            )}
            {tab === "Effects" && (
              <CustomizationSection
                title="Visual treatment"
                description="One restrained layer at a time. Effects stay behind content and never block interaction."
              >
                <ChoiceGroup
                  label="Profile effect"
                  value={draft.customization?.effect ?? "none"}
                  options={[
                    ["none", "None"],
                    ["glow", "Soft glow"],
                    ["scanlines", "Scanlines"],
                    ["grain", "Film grain"],
                  ]}
                  onChange={(value) =>
                    updateCustomization({
                      effect: value as ProfileCustomization["effect"],
                    })
                  }
                />
              </CustomizationSection>
            )}
            {tab === "Entrance" && (
              <CustomizationSection
                title="Entrance animation"
                description="Choose how the profile content appears when a visitor opens the page."
              >
                <ChoiceGroup
                  label="Animation"
                  value={draft.customization?.entrance ?? "fade"}
                  options={[
                    ["none", "None"],
                    ["fade", "Fade"],
                    ["rise", "Rise"],
                    ["glitch", "Glitch"],
                  ]}
                  onChange={(value) =>
                    updateCustomization({
                      entrance: value as ProfileCustomization["entrance"],
                    })
                  }
                />
              </CustomizationSection>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-border bg-eth-bg-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-xs text-text-3">
              Live preview · unsaved changes included
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Desktop preview"
                aria-pressed={device === "desktop"}
                onClick={() => setDevice("desktop")}
                className={cn(
                  "rounded p-1.5",
                  device === "desktop"
                    ? "bg-white/[0.08] text-foreground"
                    : "text-text-3",
                )}
              >
                <Monitor className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Mobile preview"
                aria-pressed={device === "mobile"}
                onClick={() => setDevice("mobile")}
                className={cn(
                  "rounded p-1.5",
                  device === "mobile"
                    ? "bg-white/[0.08] text-foreground"
                    : "text-text-3",
                )}
              >
                <Smartphone className="size-3.5" />
              </button>
              <Link
                to="/$username"
                params={{ username: draft.username }}
                target="_blank"
                className="ml-2 inline-flex items-center gap-1 text-xs text-text-2 hover:text-foreground"
              >
                Live page <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>
          <div className="flex justify-center bg-background p-3">
            <div
              className={cn(
                "relative isolate h-[640px] overflow-y-auto overflow-x-hidden rounded-lg border border-border transition-[width] duration-300",
                device === "mobile" ? "w-[380px] max-w-full" : "w-full",
              )}
              inert
            >
              <ProfileBackdrop m={draft} contained />
              <ProfileView m={draft} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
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

function CustomizationSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-sm font-medium text-white">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-text-3">
          {description}
        </p>
      </div>
      {children}
    </section>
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
