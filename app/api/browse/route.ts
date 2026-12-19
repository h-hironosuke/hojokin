import { browse } from "@/lib/catalog";
import { municipalities, prefNames } from "@/lib/region";

const CACHE = { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" };

/** トップの棚（締切間近・新着・地域限定・目的別）を返す。 */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const audience = q.get("who") === "business" ? "business" : "individual";
  const pref = prefNames.find((p) => p === q.get("pref"));
  const city = pref ? municipalities.find((m) => m.pref === pref && m.name === q.get("city"))?.name : undefined;
  return Response.json(browse({ audience, pref, city }), { headers: CACHE });
}
