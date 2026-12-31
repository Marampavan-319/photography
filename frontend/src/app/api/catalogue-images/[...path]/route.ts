import { CATALOGUE_IMAGE_SLOTS } from "@/lib/catalogue-image-slots";
import { catalogueStorageUrl } from "@/lib/catalogue-image-src";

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
  if (!Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias)) return new Response("Image not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  if (query.get("local") === "1") return placeholder();

  // Historical orders and DB catalogue metadata may retain the old API alias.
  // Redirect historical aliases directly to public Storage without loading its index.
  const destination = catalogueStorageUrl("/images/" + alias);
  if (!destination) return placeholder();
  return new Response(null, {
    status: 307,
    headers: { Location: destination, "Cache-Control": "public, max-age=300" },
  });
}
