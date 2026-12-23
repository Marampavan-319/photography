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

  // Fetch the public object here so storage failures can use the local fallback.
  // Only registered public buckets and validated metadata paths reach this request.
  try {
    const remote = await fetch(publicCatalogueImageUrl(index.base, row), {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    const type = remote.headers.get("content-type") || "";
    if (!remote.ok || !/^image\/(jpeg|png|webp|gif|avif)(?:;|$)/i.test(type)) {
      await remote.body?.cancel();
      return localImage(alias);
    }
    // Buffer before responding so interrupted upstream transfers also fall back.
    const data = await remote.arrayBuffer();
    if (!data.byteLength) return localImage(alias);
    return new Response(data, {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=60, stale-while-revalidate=120", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return localImage(alias);
  }
}
