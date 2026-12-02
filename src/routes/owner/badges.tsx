import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Award, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/owner/badges")({
  component: BadgeStudio,
});

type Badge = {
  id: string;
  name: string;
  description: string;
  color: string;
  variant: string;
  image_url: string | null;
  visible: number;
  created_at: string;
  updated_at: string;
  assigned_count: number;
};

const variants = [
  "checkmark",
  "boxed-checkmark",
  "circle-checkmark",
  "shield",
  "star",
  "crown",
  "developer",
  "founder",
  "supporter",
  "custom",
];

const emptyForm = {
  name: "",
  description: "",
  color: "#94A6F4",
  variant: "checkmark",
  imageUrl: "",
};

type BadgeForm = typeof emptyForm;

async function requestBadges(body?: Record<string, unknown>) {
  const response = await fetch("/api/badges", {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = (await response.json()) as {
    badges?: Badge[];
    error?: string;
  };

  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function BadgeStudio() {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [form, setForm] = useState<BadgeForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [imageUploading, setImageUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestBadges();
      setBadges(data.badges ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load badges.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void requestBadges()
      .then((data) => {
        if (!active) return;
        setBadges(data.badges ?? []);
        setError("");
      })
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Could not load badges.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof BadgeForm>(key: K, value: BadgeForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditing(null);
  }

  function beginEdit(badge: Badge) {
    setEditing(badge.id);
    setForm({
      name: badge.name,
      description: badge.description,
      color: badge.color,
      variant: badge.variant,
      imageUrl: badge.image_url ?? "",
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function uploadBadgeImage(file?: File) {
    if (!file) return;
    setImageUploading(true);
    setError("");
    try {
      const data = new FormData();
      data.set("file", file);
      data.set("category", "badge");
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
        throw new Error(result.error || "Badge image upload failed.");
      update("imageUrl", result.url);
      setMessage("Image uploaded. Save the badge to apply it.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Badge image upload failed.",
      );
    } finally {
      setImageUploading(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await requestBadges({
        action: editing ? "update" : "create",
        ...(editing ? { id: editing } : {}),
        ...form,
      });

      setMessage(editing ? "Badge updated." : "Badge created.");
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save badge.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleVisibility(badge: Badge) {
    setError("");
    setMessage("");

    try {
      await requestBadges({
        action: "visibility",
        id: badge.id,
        visible: !badge.visible,
      });
      setMessage(
        `${badge.name} is now ${badge.visible ? "hidden" : "visible"}.`,
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update visibility.",
      );
    }
  }

  async function remove(badge: Badge) {
    if (!window.confirm(`Delete "${badge.name}"? This cannot be undone.`))
      return;

    setError("");
    setMessage("");

    try {
      await requestBadges({ action: "delete", id: badge.id });
      setMessage("Badge deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete badge.");
    }
  }

  return (
    <div className="space-y-7">
      <header className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-white/[0.035]">
          <Award className="size-5 text-text-2" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Badge studio
          </h1>
          <p className="mt-1 text-sm text-text-2">
            Create and manage the badges available across ETH profiles.
          </p>
        </div>
      </header>

      <section className="rounded-xl border border-border bg-eth-bg-2 p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium">
              {editing ? "Edit badge" : "Create badge"}
            </h2>
            <p className="mt-1 text-xs text-text-3">
              Badge definitions are saved to the ETH database.
            </p>
          </div>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-text-2 underline"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-text-2">
            Badge name
            <input
              required
              maxLength={60}
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="e.g. Early Supporter"
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-white/30"
            />
          </label>

          <label className="block text-xs text-text-2">
            Description
            <input
              maxLength={300}
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="What this badge represents"
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-white/30"
            />
          </label>

          <label className="block text-xs text-text-2">
            Badge color
            <div className="mt-1.5 flex h-10 items-center gap-3 rounded-lg border border-border bg-background px-3">
              <input
                type="color"
                value={form.color}
                onChange={(event) => update("color", event.target.value)}
                className="size-7 cursor-pointer rounded border-0 bg-transparent"
              />
              <span className="font-mono text-xs text-text-2">
                {form.color}
              </span>
            </div>
          </label>

          <label className="block text-xs text-text-2">
            Variant
            <select
              value={form.variant}
              onChange={(event) => update("variant", event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none"
            >
              {variants.map((variant) => (
                <option key={variant} value={variant}>
                  {variant}
                </option>
              ))}
            </select>
          </label>

          <section className="space-y-3 rounded-lg border border-border p-3 sm:col-span-2">
            <h3 className="text-xs font-medium text-text-2">Badge artwork</h3>
            <div className="flex items-center gap-3">
              {form.imageUrl ? (
                <img
                  src={form.imageUrl}
                  alt="Badge artwork preview"
                  className="size-14 rounded-lg border border-border bg-black/20 object-contain p-1"
                />
              ) : (
                <div className="grid size-14 place-items-center rounded-lg border border-dashed border-border text-[10px] text-text-3">
                  No image
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  disabled={imageUploading || busy}
                  onChange={(event) => {
                    void uploadBadgeImage(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                  className="block w-full text-xs text-text-3 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-foreground"
                />
                <input
                  value={form.imageUrl}
                  onChange={(event) => update("imageUrl", event.target.value)}
                  placeholder="Or paste an HTTPS image URL"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-white/30"
                />
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() => update("imageUrl", "")}
                    className="text-xs text-rose-300"
                  >
                    Remove image
                  </button>
                )}
                {imageUploading && (
                  <p className="text-[11px] text-text-3">
                    Uploading badge image…
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button
              disabled={busy}
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
            >
              <Plus className="size-4" />
              {busy ? "Saving…" : editing ? "Save changes" : "Create badge"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="h-10 rounded-lg border border-border px-4 text-sm text-text-2"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {message && (
        <p
          role="status"
          className="rounded-lg border border-border bg-white/[0.025] p-3 text-sm text-text-2"
        >
          {message}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium">Badge definitions</h2>
            <p className="mt-1 text-xs text-text-3">{badges.length} total</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs text-text-2 underline"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="rounded-xl border border-border p-8 text-center text-sm text-text-3">
            Loading badges…
          </p>
        ) : badges.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center">
            <Award className="mx-auto size-7 text-text-3" />
            <p className="mt-3 text-sm text-text-2">
              No badge definitions yet.
            </p>
            <p className="mt-1 text-xs text-text-3">
              Create your first badge above.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {badges.map((badge) => (
              <li
                key={badge.id}
                className="rounded-xl border border-border bg-eth-bg-2 p-4"
              >
                <div className="flex items-center gap-3">
                  {badge.image_url ? (
                    <img
                      src={badge.image_url}
                      alt=""
                      className="size-9 shrink-0 rounded-md border border-border object-contain p-1"
                    />
                  ) : (
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: badge.color,
                        boxShadow: `0 0 12px ${badge.color}66`,
                      }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{badge.name}</p>
                    <p className="mt-0.5 truncate text-xs text-text-3">
                      {badge.description || "No description"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-1 text-[10px] ${badge.visible ? "border-emerald-400/20 text-emerald-300" : "border-border text-text-3"}`}
                  >
                    {badge.visible ? "Visible" : "Hidden"}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <div className="text-[11px] text-text-3">
                    <span className="font-mono">{badge.assigned_count}</span>{" "}
                    assigned
                    <span className="mx-2">·</span>
                    {badge.variant}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void toggleVisibility(badge)}
                      title={badge.visible ? "Hide badge" : "Show badge"}
                      className="text-text-2 hover:text-foreground"
                    >
                      {badge.visible ? (
                        <Eye className="size-4" />
                      ) : (
                        <EyeOff className="size-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => beginEdit(badge)}
                      title="Edit badge"
                      className="text-text-2 hover:text-foreground"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(badge)}
                      title="Delete badge"
                      className="text-text-2 hover:text-red-300"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
