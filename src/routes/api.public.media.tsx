import { createFileRoute } from "@tanstack/react-router";

/**
 * Public photo proxy: images uploaded by the admin live in a private storage
 * bucket and are served here so visitors can see them on the public site.
 * Direct bucket reads are owner-only; this route serves single files by path.
 */
export const Route = createFileRoute("/api/public/media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const path = new URL(request.url).searchParams.get("path");
        if (!path || path.startsWith("/") || path.includes("..") || path.includes("\\")) {
          return new Response("Invalid path", { status: 400 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("media").download(path);
        if (error || !data) return new Response("Not found", { status: 404 });

        const headers = new Headers();
        headers.set("content-type", data.type || null ?? "application/octet-stream");
        headers.set("cache-control", "public, max-age=86400, stale-while-revalidate=604800");
        return new Response(data, { status: 200, headers });
      },
    },
  },
});
