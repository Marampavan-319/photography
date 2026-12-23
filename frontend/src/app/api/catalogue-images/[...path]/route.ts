import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chooseImageSlot, imageForSlot, isCatalogueAlias, loadCatalogueImageIndex, publicCatalogueImageUrl } from "@/lib/catalogue-images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

async function localImage(alias: string): Promise<Response> {
  try {
    const data = await readFile(join(process.cwd(), "public", "images", alias));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=15" },
    });
  } catch {
    return new Response("Image unavailable", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: Request, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  const alias = path.join("/");
  if (!isCatalogueAlias(alias)) return new Response("Image not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  if (query.get("local") === "1") return localImage(alias);

  const slot = chooseImageSlot(alias, query.get("entity"), query.get("sku"), query.get("size"));
  const index = await loadCatalogueImageIndex();
  const row = slot && index && imageForSlot(index.rows, slot);
  if (!row || !index) return localImage(alias);

  // Keep the response short-lived so metadata replacements become visible after refresh.
  // Browser downloads the actual public image directly from Supabase Storage.
  return new Response(null, {
    status: 307,
    headers: {
      Location: publicCatalogueImageUrl(index.base, row),
      "Cache-Control": "public, max-age=60",
    },
  });
}
