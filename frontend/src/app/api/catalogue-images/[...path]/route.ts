import { chooseImageSlot, imageForSlot, isCatalogueAlias, loadCatalogueImageIndex, publicCatalogueImageUrl } from "@/lib/catalogue-images";
import { CATALOGUE_IMAGE_SLOTS } from "@/lib/catalogue-image-slots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

function placeholder(): Response {
  return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#f1f1f1"/><g fill="none" stroke="#aaa" stroke-width="5"><rect x="260" y="160" width="120" height="90" rx="8"/><circle cx="292" cy="185" r="10"/><path d="M265 240l35-35 25 22 20-18 30 31"/></g><text x="320" y="290" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#666">Image temporarily unavailable</text></svg>', {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(request: Request, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  const alias = path.join("/");
  if (!isCatalogueAlias(alias)) return new Response("Image not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  if (query.get("local") === "1") return placeholder();

  const slot = chooseImageSlot(alias, query.get("entity"), query.get("sku"), query.get("size"));
  const index = await loadCatalogueImageIndex();
  const row =
    slot &&
    index &&
    (imageForSlot(index.rows, slot) ??
      CATALOGUE_IMAGE_SLOTS[alias]
        .map((candidate) => imageForSlot(index.rows, candidate))
        .find((found) => Boolean(found)));
  if (!row || !index) return placeholder();

  // The browser follows the public Storage URL; the app never transfers image bytes.
  return new Response(null, {
    status: 307,
    headers: {
      Location: publicCatalogueImageUrl(index.base, row),
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=60",
    },
  });
}
