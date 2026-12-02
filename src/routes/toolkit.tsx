import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft, ArrowUpRight, Clipboard, ExternalLink, RefreshCw,
  ShieldCheck, Sparkles, Wrench,
} from "lucide-react";
import { SiteHeader } from "@/components/eth/site-header";
import { SiteFooter } from "@/components/eth/site-footer";
import type { Member } from "@/lib/fixtures";

export const Route = createFileRoute("/toolkit")({
  head: () => ({ meta: [{ title: "Creator Toolkit · ETH" }] }),
  component: ToolkitPage,
});

type Tool = { title: string; description: string; action: string; run: () => void | Promise<void>; disabled?: boolean };

function contrast(hex: string) {
  const rgb = hex.replace("#", "").match(/.{2}/g)?.map((v) => parseInt(v, 16) / 255) ?? [0, 0, 0];
  const lum = rgb.map((v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bg = 0.0025;
  return (lum + 0.05) / (bg + 0.05);
}
function esc(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
function saveFile(name: string, value: string, type = "text/plain") {
  const blob = new Blob([value], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function ToolkitPage() {
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setMessage("");
    try {
      const response = await fetch("/api/member/profile", { cache: "no-store" });
      const data = await response.json() as { member?: Member; error?: string };
      if (!response.ok || !data.member) throw new Error(data.error || "Sign in to use your creator toolkit.");
      setMember(data.member);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load your profile.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const copy = useCallback(async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label + " copied to clipboard.");
    } catch {
      const field = document.createElement("textarea");
      field.value = value; document.body.appendChild(field); field.select();
      const ok = document.execCommand("copy"); field.remove();
      setMessage(ok ? label + " copied to clipboard." : "Clipboard access was blocked.");
    }
  }, []);

  const save = useCallback(async (patch: Partial<Member>) => {
    if (!member || busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/member/profile", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile: { ...member, ...patch } }),
      });
      const data = await response.json() as { member?: Member; error?: string };
      if (!response.ok || !data.member) throw new Error(data.error || "Could not save changes.");
      setMember(data.member); setMessage("Saved to your ETH profile.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save changes.");
    } finally { setBusy(false); }
  }, [member, busy]);

  const url = member ? "https://ethereums.me/" + member.username : "";
  const links = member?.links ?? [];
  const projects = member?.projects ?? [];
  const completeness = useMemo(() => {
    if (!member) return 0;
    const checks = [
      !!member.avatarUrl, !!member.title, !!member.bio.trim(), links.length > 0,
      projects.length > 0, !!member.bannerUrl || !!member.background,
      member.skills.length > 0, !!member.status,
    ];
    return Math.round(checks.filter(Boolean).length / checks.length * 100);
  }, [member, links.length, projects.length]);

  const contrastScore = member ? contrast(member.accent) : 0;
  const gradient = member ? "linear-gradient(135deg, " + member.accent + " 0%, #101318 55%, #050608 100%)" : "";
  const linkAudit = links.filter((item) => {
    try { const u = new URL(item.url); return !["http:", "https:"].includes(u.protocol) || !!u.username || !!u.password; }
    catch { return true; }
  });
  const projectAudit = projects.filter((p) => !p.slug || !/^[a-z0-9-]{2,60}$/.test(p.slug));
  const tech = [...new Set(projects.flatMap((p) => p.technologies ?? []))].sort();
  const statusIdeas = ["building something new", "available for projects", "heads down coding", "open to collaboration", "shipping soon", "currently exploring ideas"];

  const tools: { heading: string; subtitle: string; items: Tool[] }[] = member ? [
    { heading: "Identity & sharing", subtitle: "Your public identity, ready to copy, share, and back up.", items: [
      { title: "Copy profile URL", description: "Copy your clean ETH profile address.", action: "Copy URL", run: () => void copy(url, "Profile URL") },
      { title: "Open public profile", description: "Preview the live profile in a new tab.", action: "Open profile", run: () => { window.open(url, "_blank", "noopener,noreferrer"); } },
      { title: "Copy username", description: "Copy your exact ETH handle.", action: "Copy handle", run: () => void copy("@" + member.username, "Username") },
      { title: "Copy display name", description: "Copy your public display name.", action: "Copy name", run: () => void copy(member.displayName, "Display name") },
      { title: "Copy title", description: "Copy your profile headline.", action: "Copy title", run: () => void copy(member.title ?? "", "Title") },
      { title: "Copy bio", description: "Copy your bio without formatting changes.", action: "Copy bio", run: () => void copy(member.bio, "Bio") },
      { title: "Markdown profile card", description: "Generate a ready-to-paste Markdown identity card.", action: "Copy Markdown", run: () => void copy("[" + member.displayName + "](" + url + ")\\n@" + member.username + "\\n\\n" + member.bio, "Markdown card") },
      { title: "HTML profile embed", description: "Copy a simple linked profile snippet for another website.", action: "Copy HTML", run: () => void copy('<a href="' + esc(url) + '">' + esc(member.displayName) + " · @" + esc(member.username) + "</a>", "HTML embed") },
      { title: "Export profile backup", description: "Download a JSON backup of your profile content.", action: "Download JSON", run: () => saveFile("eth-" + member.username + "-backup.json", JSON.stringify(member, null, 2), "application/json") },
      { title: "Refresh profile data", description: "Reload the latest saved profile from ETH.", action: "Refresh", run: () => void load() },
      { title: "Open avatar image", description: "Inspect your current avatar asset.", action: "Open image", run: () => { if (member.avatarUrl) window.open(member.avatarUrl, "_blank", "noopener,noreferrer"); else setMessage("No avatar is set yet."); }, disabled: !member.avatarUrl },
      { title: "Open banner image", description: "Inspect your current banner asset.", action: "Open image", run: () => { if (member.bannerUrl) window.open(member.bannerUrl, "_blank", "noopener,noreferrer"); else setMessage("No banner is set yet."); }, disabled: !member.bannerUrl },
      { title: "Open background image", description: "Inspect your current background asset.", action: "Open image", run: () => { if (member.background) window.open(member.background, "_blank", "noopener,noreferrer"); else setMessage("No background is set yet."); }, disabled: !member.background },
      { title: "Export links CSV", description: "Download all social links as a spreadsheet-friendly CSV.", action: "Download CSV", run: () => saveFile("eth-" + member.username + "-links.csv", "platform,title,url\\n" + links.map((l) => [l.platform,l.title,l.url].map((v) => '"' + String(v).replace(/"/g,'""') + '"').join(",")).join("\\n"), "text/csv") },
    ]},
    { heading: "Design lab", subtitle: "Change your look without hunting through editor tabs.", items: [
      ...[
        ["#758DEB","ETH blue"],["#8C9EFF","Soft indigo"],["#7FD1B9","Mint"],["#D79BE8","Violet"],["#E8B86B","Amber"],["#E58C9B","Rose"],["#D9DEE8","Silver"],["#7AA7D9","Steel"],
      ].map(([color,label]) => ({ title: label + " accent", description: "Apply " + color + " as your profile accent.", action: "Apply", run: () => void save({ accent: color }) })),
      { title: "Random accent", description: "Cycle to a different accent color and save it.", action: "Surprise me", run: () => { const palette = ["#758DEB","#8C9EFF","#7FD1B9","#D79BE8","#E8B86B","#E58C9B","#D9DEE8","#7AA7D9"]; const next = palette[(palette.indexOf(member.accent.toUpperCase()) + 1 + palette.length) % palette.length]; void save({ accent: next }); } },
      { title: "Copy accent hex", description: "Copy your current accent color value.", action: "Copy hex", run: () => void copy(member.accent, "Accent color") },
      { title: "Contrast checker", description: "Measure accent contrast against the dark ETH background.", action: "Check contrast", run: () => setMessage("Accent contrast: " + contrastScore.toFixed(2) + ":1 · " + (contrastScore >= 4.5 ? "WCAG AA text target met" : "Use a lighter accent for small text")) },
      { title: "Copy CSS gradient", description: "Generate a reusable gradient from your accent.", action: "Copy CSS", run: () => void copy("background: " + gradient + ";", "CSS gradient") },
      { title: "Preview gradient", description: "Open a full-screen preview of your current accent gradient.", action: "Preview", run: () => { const w = window.open("", "_blank"); if (w) { w.document.write("<title>ETH gradient preview</title><body style='margin:0;background:" + gradient + "'></body>"); w.document.close(); } } },
      { title: "Default layout", description: "Use the centered identity layout.", action: "Apply layout", run: () => void save({ layout: "default" }) },
      { title: "Portfolio layout", description: "Put projects and work first.", action: "Apply layout", run: () => void save({ layout: "portfolio" }) },
      { title: "Minimal layout", description: "Use a quieter, compact profile layout.", action: "Apply layout", run: () => void save({ layout: "minimal" }) },
      { title: "Public visibility", description: "Make your profile discoverable.", action: "Set public", run: () => void save({ visibility: "public" }) },
      { title: "Unlisted visibility", description: "Keep the profile accessible by direct link.", action: "Set unlisted", run: () => void save({ visibility: "unlisted" }) },
      { title: "Hidden visibility", description: "Hide your profile from public listings.", action: "Set hidden", run: () => void save({ visibility: "hidden" }) },
    ]},
    { heading: "Content diagnostics", subtitle: "Catch empty sections, broken URLs, and unfinished project details.", items: [
      { title: "Profile completeness", description: "Check avatar, headline, bio, links, projects, cover, skills, and status.", action: "View score", run: () => setMessage("Profile completeness: " + completeness + "% · " + (8 - Math.round(completeness / 100 * 8)) + " suggested improvements remaining.") },
      { title: "Bio character count", description: "Check your bio against the 280-character limit.", action: "Count", run: () => setMessage("Bio: " + member.bio.length + "/280 characters.") },
      { title: "Bio word count", description: "See how many words your bio contains.", action: "Count", run: () => setMessage("Bio: " + (member.bio.trim() ? member.bio.trim().split(/\\s+/).length : 0) + " words.") },
      { title: "Headline length", description: "Check the length of your profile title.", action: "Count", run: () => setMessage("Headline: " + (member.title ?? "").length + " characters.") },
      { title: "Username validator", description: "Validate your public handle format.", action: "Validate", run: () => setMessage(/^[a-z0-9_]{2,20}$/.test(member.username) ? "@" + member.username + " is a valid ETH handle." : "Your username needs attention.") },
      { title: "Social link audit", description: "Find links that are malformed or use unsafe protocols.", action: "Audit links", run: () => setMessage(linkAudit.length ? linkAudit.length + " link(s) need attention: " + linkAudit.map((l) => l.title).join(", ") : "All " + links.length + " social links passed the URL check.") },
      { title: "Copy social links", description: "Copy every social link as a Markdown list.", action: "Copy links", run: () => void copy(links.map((l) => "- [" + l.title + "](" + l.url + ")").join("\\n"), "Social links") },
      { title: "Project inventory", description: "Count projects and show how many are featured.", action: "View inventory", run: () => setMessage(projects.length + " projects · " + projects.filter((p) => p.featured).length + " featured.") },
      { title: "Missing project images", description: "Find projects without a cover image.", action: "Audit images", run: () => { const missing = projects.filter((p) => !p.image); setMessage(missing.length ? "Missing images: " + missing.map((p) => p.title).join(", ") : "Every project has an image set.") } },
      { title: "Missing project URLs", description: "Find projects without a destination URL.", action: "Audit URLs", run: () => { const missing = projects.filter((p) => !p.url && !p.repo); setMessage(missing.length ? "Missing destinations: " + missing.map((p) => p.title).join(", ") : "Every project has a destination or repository.") } },
      { title: "Project slug audit", description: "Check project slugs for clean URL-safe formatting.", action: "Audit slugs", run: () => setMessage(projectAudit.length ? "Review project slugs: " + projectAudit.map((p) => p.title).join(", ") : "All project slugs look good.") },
      { title: "Copy project portfolio", description: "Copy a compact Markdown list of your projects.", action: "Copy projects", run: () => void copy(projects.map((p) => "### " + p.title + "\\n" + p.summary + (p.url ? "\\n" + p.url : "")).join("\\n\\n"), "Project portfolio") },
      { title: "Technology inventory", description: "Collect unique technologies used across your projects.", action: "View stack", run: () => setMessage(tech.length ? tech.join(" · ") : "No project technologies have been added yet.") },
      { title: "Project status breakdown", description: "Count active, completed, in-development, and archived work.", action: "View breakdown", run: () => setMessage(["In development","Active","Completed","Archived"].map((s) => s + ": " + projects.filter((p) => p.status === s).length).join(" · ")) },
      { title: "Portfolio summary", description: "Generate a quick overview of your work.", action: "Generate", run: () => void copy(member.displayName + " — " + projects.length + " projects, " + tech.length + " technologies, " + links.length + " links. " + projects.map((p) => p.title).join(", "), "Portfolio summary") },
    ]},
    { heading: "SEO, embeds & integrations", subtitle: "Make your profile easier to share and connect.", items: [
      { title: "SEO description preview", description: "Preview the description search engines could use.", action: "Preview", run: () => setMessage((member.bio || member.title || member.displayName).slice(0, 160)) },
      { title: "Copy SEO description", description: "Copy a concise profile meta description.", action: "Copy SEO", run: () => void copy((member.displayName + " — " + (member.title || member.bio)).slice(0, 160), "SEO description") },
      { title: "Generate status idea", description: "Suggest a short status prompt to customize.", action: "Surprise me", run: () => setMessage("Status idea: " + statusIdeas[member.username.length % statusIdeas.length]) },
      { title: "Discord server ID check", description: "Validate the configured server widget ID.", action: "Validate", run: () => { const id = member.customization?.discordServerId ?? ""; setMessage(/^[0-9]{17,20}$/.test(id) ? "Discord server ID format is valid." : "No valid Discord server ID is configured.") } },
      { title: "Copy ETH Discord invite", description: "Copy the official ETH community invite.", action: "Copy invite", run: () => void copy("https://discord.gg/Zgfnu3j4h", "Discord invite") },
      { title: "Open Discord widget", description: "Preview your configured public server widget.", action: "Open widget", run: () => { const id = member.customization?.discordServerId ?? ""; if (/^[0-9]{17,20}$/.test(id)) window.open("https://discord.com/widget?id=" + id + "&theme=dark", "_blank", "noopener,noreferrer"); else setMessage("Add a valid server ID and enable the widget in the editor first.") } },
      { title: "Music source check", description: "Check whether a soundtrack URL is configured.", action: "Check", run: () => setMessage(member.music?.src ? "Soundtrack source is configured · " + (member.music.enabled ? "enabled" : "currently disabled") : "No soundtrack source is configured.") },
      { title: "Open soundtrack", description: "Open your current music file in a new tab.", action: "Open audio", run: () => { if (member.music?.src) window.open(member.music.src, "_blank", "noopener,noreferrer"); else setMessage("No soundtrack has been uploaded yet."); }, disabled: !member.music?.src },
      { title: "Download profile SVG card", description: "Create a clean, portable identity card image.", action: "Download SVG", run: () => { const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g"><stop stop-color="' + esc(member.accent) + '"/><stop offset="1" stop-color="#08090b"/></linearGradient></defs><rect width="1200" height="630" fill="#08090b"/><rect x="0" y="0" width="14" height="630" fill="url(#g)"/><text x="80" y="250" fill="#fff" font-family="Arial" font-size="72" font-weight="700">' + esc(member.displayName) + '</text><text x="84" y="315" fill="#9ca3af" font-family="monospace" font-size="32">@' + esc(member.username) + '</text><text x="84" y="390" fill="#d1d5db" font-family="Arial" font-size="25">' + esc(member.bio.slice(0, 90)) + '</text><text x="84" y="560" fill="#6b7280" font-family="monospace" font-size="22">ETHEREUMS.ME</text></svg>'; saveFile("eth-" + member.username + "-card.svg", svg, "image/svg+xml") } },
      { title: "Profile backup import", description: "Restore a previous ETH JSON backup safely.", action: importing ? "Choose backup…" : "Import JSON", run: () => document.getElementById("eth-backup-input")?.click() },
    ]},
  ] : [];

  async function importBackup(file?: File) {
    if (!file || !member) return;
    try {
      const parsed = JSON.parse(await file.text()) as Partial<Member>;
      if (!parsed || typeof parsed !== "object" || typeof parsed.username !== "string" || typeof parsed.displayName !== "string") throw new Error("This file does not look like an ETH profile backup.");
      const allowed: (keyof Member)[] = ["username","displayName","title","bio","status","accent","layout","background","avatarUrl","bannerUrl","visibility","links","skills","projects","music","customization","category"];
      const patch: Partial<Member> = {};
      for (const key of allowed) if (parsed[key] !== undefined) Object.assign(patch, { [key]: parsed[key] });
      await save(patch);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not import backup."); }
    finally { setImporting(false); }
  }

  return (
    <div className="min-h-svh bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/editor" className="inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-foreground"><ArrowLeft className="size-3.5" /> Back to editor</Link>
            <p className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.22em] text-text-3"><Wrench className="size-3.5" /> ETH / Creator tools</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Creator toolkit<span className="text-text-3">.</span></h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-2">A control desk for your identity, content, design, and integrations. Changes made here save directly to your ETH profile.</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-white/[.025] px-4 py-3">
            <Sparkles className="size-4 text-text-2" />
            <div><p className="font-mono text-xl tabular-nums">{tools.reduce((n, group) => n + group.items.length, 0)}</p><p className="text-[10px] uppercase tracking-wider text-text-3">Creator tools</p></div>
          </div>
        </div>

        {loading && <div className="rounded-xl border border-border p-8 text-sm text-text-3">Loading your toolkit…</div>}
        {!loading && !member && <div className="rounded-xl border border-border bg-white/[.02] p-8"><p className="text-sm text-text-2">{message || "Sign in to use your creator toolkit."}</p><Link to="/login" className="mt-4 inline-flex rounded-lg bg-white px-4 py-2 text-xs font-medium text-black">Sign in <ArrowUpRight className="ml-2 size-3.5" /></Link></div>}
        {member && <>
          <section className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-border bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-text-3">Profile health</p><p className="mt-2 text-3xl font-semibold tabular-nums">{completeness}%</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#758DEB]" style={{ width: completeness + "%" }} /></div></div>
            <div className="rounded-xl border border-border bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-text-3">Social links</p><p className="mt-2 text-3xl font-semibold tabular-nums">{links.length}</p><p className="mt-1 text-xs text-text-3">{linkAudit.length ? linkAudit.length + " need attention" : "No URL issues found"}</p></div>
            <div className="rounded-xl border border-border bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-text-3">Projects</p><p className="mt-2 text-3xl font-semibold tabular-nums">{projects.length}</p><p className="mt-1 text-xs text-text-3">{projects.filter((p) => p.featured).length} featured · {tech.length} technologies</p></div>
            <div className="rounded-xl border border-border bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-text-3">Current profile</p><p className="mt-2 truncate text-lg font-semibold">@{member.username}</p><p className="mt-1 text-xs text-text-3">{member.visibility} · {member.layout} layout</p></div>
          </section>
          {message && <div role="status" className="mb-6 flex items-start justify-between gap-3 rounded-lg border border-[#758DEB]/25 bg-[#758DEB]/[.06] px-4 py-3 text-xs text-text-2"><span>{message}</span><button type="button" onClick={() => setMessage("")} className="text-text-3 hover:text-foreground">Dismiss</button></div>}
          <input id="eth-backup-input" type="file" accept="application/json,.json" className="hidden" onChange={(event) => { setImporting(true); void importBackup(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          <div className="space-y-9">
            {tools.map((group) => <section key={group.heading}>
              <div className="mb-3 flex items-end justify-between gap-4 border-b border-border pb-3"><div><h2 className="text-base font-semibold">{group.heading}</h2><p className="mt-1 text-xs text-text-3">{group.subtitle}</p></div><span className="font-mono text-[10px] text-text-3">{group.items.length.toString().padStart(2,"0")} tools</span></div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {group.items.map((tool) => <article key={tool.title} className="flex min-h-[142px] flex-col rounded-xl border border-border bg-white/[.018] p-4 transition-colors hover:bg-white/[.035]">
                  <div className="flex items-start justify-between gap-3"><h3 className="text-sm font-medium">{tool.title}</h3><span className="text-text-3"><Wrench className="size-3.5" /></span></div>
                  <p className="mt-2 flex-1 text-xs leading-5 text-text-3">{tool.description}</p>
                  <button type="button" disabled={busy || tool.disabled} onClick={() => void tool.run()} className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-md border border-border bg-white/[.035] px-3 py-1.5 text-[11px] font-medium text-text-2 transition hover:border-white/20 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40">
                    {busy && tool.action.startsWith("Apply") ? <RefreshCw className="size-3 animate-spin" /> : <Clipboard className="size-3" />}{tool.action}
                  </button>
                </article>)}
              </div>
            </section>)}
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs text-text-3">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-3.5" /> Changes save through the existing profile API.</span>
            <Link to="/editor" className="inline-flex items-center gap-1.5 text-text-2 hover:text-foreground">Open full editor <ExternalLink className="size-3.5" /></Link>
          </div>
        </>}
      </main>
      <SiteFooter />
    </div>
  );
}
