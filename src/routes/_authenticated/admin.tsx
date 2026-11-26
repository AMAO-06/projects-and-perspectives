import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, GripVertical, Play, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { isVideoPath, mediaUrl, siteContentQueryOptions, type SectionName, type SiteContent } from "@/lib/site-content";
import { saveSiteSection } from "@/lib/site-content.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: ({ context }) => context.queryClient.ensureQueryData(siteContentQueryOptions),
  head: () => ({
    meta: [
      { title: "Admin — Alaran Mashkur" },
      { name: "description", content: "Manage Alaran Mashkur's portfolio, projects, research and certifications." },
      { property: "og:title", content: "Admin — Alaran Mashkur" },
      { property: "og:description", content: "Private portfolio editing for the site owner." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

async function uploadPhoto(file: File): Promise<string | null> {
  const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await supabase.storage.from("media").upload(path, file);
  if (error) {
    toast.error(error.message);
    return null;
  }
  return path;
}

/** Move one item inside a list (used by drag-and-drop and the arrow buttons). */
function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const item = list[from];
  if (item === undefined) return list;
  const next = [...list];
  next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

let dragging: { section: string; index: number } | null = null;

function EntryShell({
  section,
  index,
  count,
  label,
  onMove,
  onRemove,
  removeLabel = "Remove",
  children,
}: {
  section: string;
  index: number;
  count: number;
  label: string;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  removeLabel?: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={cn("space-y-3 rounded-lg border p-4 transition-colors", over && "border-primary bg-primary/5")}
      onDragOver={(e) => {
        if (dragging?.section === section) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const d = dragging;
        dragging = null;
        if (d && d.section === section) onMove(d.index, index);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            draggable
            onDragStart={(e) => {
              dragging = { section, index };
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", `${section}:${index}`);
            }}
            onDragEnd={() => {
              dragging = null;
              setOver(false);
            }}
            className="cursor-grab rounded p-1 text-muted-foreground hover:text-primary active:cursor-grabbing"
            aria-label={`Drag to reorder ${label}`}
            title="Drag to reorder"
          >
            <GripVertical className="h-5 w-5" />
          </button>
          <span className="font-mono text-xs text-muted-foreground">{label}</span>
        </div>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label="Move up">
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={index === count - 1} onClick={() => onMove(index, index + 1)} aria-label="Move down">
            <ArrowDown className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {children}
      <Button variant="outline" size="sm" onClick={onRemove}>
        {removeLabel}
      </Button>
    </div>
  );
}

function AdminPage() {
  const { data } = useSuspenseQuery(siteContentQueryOptions);
  const [draft, setDraft] = useState<SiteContent>(() => data);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [saving, setSaving] = useState<SectionName | null>(null);
  const queryClient = useQueryClient();
  const saveFn = useServerFn(saveSiteSection);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setAdmin(false);
        return;
      }
      const { data: role } = await supabase.rpc("has_role", {
        _user_id: userData.user.id,
        _role: "admin",
      });
      setAdmin(Boolean(role));
    })();
  }, []);

  const setProfile = (patch: Partial<SiteContent["profile"]>) =>
    setDraft((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  const setProjects = (list: SiteContent["projects"]) => setDraft((d) => ({ ...d, projects: list }));
  const setResearch = (list: SiteContent["research"]) => setDraft((d) => ({ ...d, research: list }));
  const setCertifications = (list: SiteContent["certifications"]) =>
    setDraft((d) => ({ ...d, certifications: list }));

  function updateList<K extends "projects" | "research" | "certifications">(
    section: K,
    index: number,
    patch: Partial<SiteContent[K][number]>,
  ) {
    setDraft((d) => ({
      ...d,
      [section]: (d[section] as SiteContent[K]).map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    }));
  }

  async function save(section: SectionName) {
    setSaving(section);
    try {
      await saveFn({ data: { section, data: draft[section] } });
      toast.success("Saved — your site is updated.");
      await queryClient.invalidateQueries({ queryKey: ["site-content"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(null);
    }
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { redirect: undefined }, replace: true });
  }

  if (admin === null) {
    return <section className="mx-auto max-w-4xl px-6 py-16" aria-live="polite">Checking owner access…</section>;
  }

  if (admin === false) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="text-3xl font-bold">No admin access</h1>
        <p className="mt-4 text-muted-foreground">
          This account isn't the site owner, so it can't edit content.
        </p>
        <Button variant="outline" className="mt-8" onClick={signOut}>
          Sign out
        </Button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-6 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold">Edit your site</h1>
        <Button variant="outline" onClick={signOut}>
          Sign out
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Changes go live on the public site as soon as you press Save. Drag the grip handle (or use the arrows) to reorder entries, then press Save.
      </p>

      <div className="mt-10 space-y-8">
        <SectionCard title="Profile & photos" section="profile" onSave={save} saving={saving}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" value={draft.profile.name} onChange={(v) => setProfile({ name: v })} />
            <Field label="Title" value={draft.profile.title} onChange={(v) => setProfile({ title: v })} />
            <Field label="Location" value={draft.profile.location} onChange={(v) => setProfile({ location: v })} />
            <Field label="Email" value={draft.profile.email} onChange={(v) => setProfile({ email: v })} />
            {CONTACT_FIELDS.map(([k, label]) => (
              <Field key={k} label={label} value={draft.profile[k] ?? ""} onChange={(v) => setProfile({ [k]: v })} />
            ))}
          </div>
          <AreaField
            label="Tagline (shown on the home page)"
            value={draft.profile.tagline}
            onChange={(v) => setProfile({ tagline: v })}
          />
          <Field
            label="Skills (comma-separated)"
            value={draft.profile.skills.join(", ")}
            onChange={(v) => setProfile({ skills: v.split(",").map((s) => s.trim()).filter(Boolean) })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <PhotoPicker
              label="Your photo (About page)"
              path={draft.profile.photo}
              onPicked={(p) => setProfile({ photo: p })}
            />
            <PhotoPicker
              label="Home page hero image"
              path={draft.profile.heroImage}
              onPicked={(p) => setProfile({ heroImage: p })}
            />
          </div>
        </SectionCard>

        <SectionCard title="Projects" section="projects" onSave={save} saving={saving}>
          {draft.projects.map((p, i) => (
            <EntryShell
              key={i}
              section="projects"
              index={i}
              count={draft.projects.length}
              label={`PRJ-${String(i + 1).padStart(2, "0")}`}
              onMove={(from, to) => setProjects(move(draft.projects, from, to))}
              onRemove={() => setProjects(draft.projects.filter((_, j) => j !== i))}
              removeLabel="Remove project"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title" value={p.title} onChange={(v) => updateList("projects", i, { title: v })} />
                <Field label="Year" value={p.year} onChange={(v) => updateList("projects", i, { year: v })} />
              </div>
              <AreaField label="Summary" value={p.summary} onChange={(v) => updateList("projects", i, { summary: v })} />
              <Field
                label="Tags (comma-separated)"
                value={p.tags.join(", ")}
                onChange={(v) =>
                  updateList("projects", i, { tags: v.split(",").map((s) => s.trim()).filter(Boolean) })
                }
              />
              <PhotoPicker
                label="Project photo (card cover)"
                path={p.image}
                onPicked={(path) => updateList("projects", i, { image: path })}
              />
              <GalleryPicker
                label="Gallery photos and videos (shown on the project's page)"
                paths={p.gallery ?? []}
                onChange={(gallery) => updateList("projects", i, { gallery })}
                allowVideo
              />
            </EntryShell>
          ))}
          <Button size="sm" onClick={() => setProjects([...draft.projects, { title: "", summary: "", tags: [], year: "" }])}>
            + Add project
          </Button>
        </SectionCard>

        <SectionCard title="Research" section="research" onSave={save} saving={saving}>
          {draft.research.map((r, i) => (
            <EntryShell
              key={i}
              section="research"
              index={i}
              count={draft.research.length}
              label={`RSH-${String(i + 1).padStart(2, "0")}`}
              onMove={(from, to) => setResearch(move(draft.research, from, to))}
              onRemove={() => setResearch(draft.research.filter((_, j) => j !== i))}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title" value={r.title} onChange={(v) => updateList("research", i, { title: v })} />
                <Field label="Venue" value={r.venue} onChange={(v) => updateList("research", i, { venue: v })} />
              </div>
              <Field label="Year" value={r.year} onChange={(v) => updateList("research", i, { year: v })} />
              <AreaField label="Abstract" value={r.abstract} onChange={(v) => updateList("research", i, { abstract: v })} />
              <Field
                label="Publication link (where it's published)"
                value={r.link ?? ""}
                onChange={(v) => updateList("research", i, { link: v })}
                placeholder="https://ieeexplore.ieee.org/document/1234567"
              />
              <PhotoPicker
                label="Cover photo (optional)"
                path={r.image}
                onPicked={(path) => updateList("research", i, { image: path })}
              />
              <GalleryPicker
                label="Gallery photos (figures, setup, results)"
                paths={r.gallery ?? []}
                onChange={(gallery) => updateList("research", i, { gallery })}
              />
            </EntryShell>
          ))}
          <Button
            size="sm"
            onClick={() => setResearch([...draft.research, { title: "", venue: "", year: "", abstract: "" }])}
          >
            + Add research item
          </Button>
        </SectionCard>

        <SectionCard title="Certifications" section="certifications" onSave={save} saving={saving}>
          {draft.certifications.map((c, i) => (
            <EntryShell
              key={i}
              section="certifications"
              index={i}
              count={draft.certifications.length}
              label={`CRT-${String(i + 1).padStart(2, "0")}`}
              onMove={(from, to) => setCertifications(move(draft.certifications, from, to))}
              onRemove={() => setCertifications(draft.certifications.filter((_, j) => j !== i))}
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Title" value={c.title} onChange={(v) => updateList("certifications", i, { title: v })} />
                <Field label="Issuer" value={c.issuer} onChange={(v) => updateList("certifications", i, { issuer: v })} />
                <Field label="Year" value={c.year} onChange={(v) => updateList("certifications", i, { year: v })} />
              </div>
              <PhotoPicker
                label="Certificate image (optional)"
                path={c.image}
                onPicked={(path) => updateList("certifications", i, { image: path })}
              />
              <GalleryPicker
                label="More photos (badge, transcript, project work)"
                paths={c.gallery ?? []}
                onChange={(gallery) => updateList("certifications", i, { gallery })}
              />
            </EntryShell>
          ))}
          <Button
            size="sm"
            onClick={() => setCertifications([...draft.certifications, { title: "", issuer: "", year: "" }])}
          >
            + Add certification
          </Button>
        </SectionCard>
      </div>
    </section>
  );
}

function SectionCard({
  title,
  section,
  onSave,
  saving,
  children,
}: {
  title: string;
  section: SectionName;
  onSave: (s: SectionName) => void;
  saving: SectionName | null;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        <Button onClick={() => onSave(section)} disabled={saving !== null}>
          {saving === section ? "Saving…" : "Save"}
        </Button>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string | undefined;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} {...(placeholder ? { placeholder } : {})} />
    </div>
  );
}

function AreaField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function PhotoPicker({
  label,
  path,
  onPicked,
}: {
  label: string;
  path?: string | undefined;
  onPicked: (path: string | undefined) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        {path && (
          <>
            <img src={mediaUrl(path)} alt="" className="h-12 w-12 rounded-lg border object-cover" />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => onPicked(undefined)}
              aria-label={`Remove ${label.toLowerCase()}`}
              title={`Remove ${label.toLowerCase()}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        )}
        <Input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const newPath = await uploadPhoto(file);
            if (newPath) onPicked(newPath);
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">Uploading saves it to your media library — press Save to apply.</p>
    </div>
  );
}

function GalleryPicker({
  label,
  paths,
  onChange,
  allowVideo = false,
}: {
  label: string;
  paths: string[];
  onChange: (paths: string[]) => void;
  allowVideo?: boolean;
}) {
  const [uploading, setUploading] = useState(false);

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    const added: string[] = [];
    for (const file of Array.from(files)) {
      const path = await uploadPhoto(file);
      if (path) added.push(path);
    }
    setUploading(false);
    if (added.length > 0) onChange([...paths, ...added]);
  }

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {paths.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {paths.map((path, i) => (
            <div key={path} className="relative">
              {isVideoPath(path) ? (
                <div className="relative">
                  <video src={mediaUrl(path)} muted playsInline preload="metadata" className="h-20 w-full rounded-lg border object-cover" />
                  <span className="absolute inset-0 grid place-items-center bg-background/20" aria-hidden="true">
                    <Play className="h-5 w-5 fill-current text-primary" />
                  </span>
                </div>
              ) : (
                <img src={mediaUrl(path)} alt="" className="h-20 w-full rounded-lg border object-cover" />
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="absolute right-1 top-1 h-7 w-7"
                onClick={() => onChange(paths.filter((_, j) => j !== i))}
                aria-label={isVideoPath(path) ? "Remove video from gallery" : "Remove photo from gallery"}
                title={isVideoPath(path) ? "Remove video" : "Remove photo"}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Input
        type="file"
        accept={allowVideo ? "image/*,video/mp4,video/webm,video/quicktime,video/ogg" : "image/*"}
        multiple
        disabled={uploading}
        onChange={(e) => {
          void addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="text-xs text-muted-foreground">
        {uploading
          ? "Uploading…"
          : allowVideo
            ? "Pick several photos and videos at once — press Save to apply."
            : "Pick several photos at once — press Save to apply."}
      </p>
    </div>
  );
}

const CONTACT_FIELDS = [
  ["phone", "Phone number"],
  ["whatsapp", "WhatsApp number"],
  ["linkedin", "LinkedIn link"],
  ["github", "GitHub link"],
  ["twitter", "X / Twitter link"],
  ["instagram", "Instagram link"],
  ["facebook", "Facebook link"],
] as const;
