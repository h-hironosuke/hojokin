import { purposeById, searchPrograms } from "@/lib/catalog";
import { municipalities, prefNames } from "@/lib/region";

const CACHE = { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" };

/** 地域と目的で補助金を返す。値は定義済みのものだけ受け付ける。 */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const audience = q.get("who") === "business" ? "business" : "individual";
  const purpose = purposeById(q.get("purpose") ?? "");
  if (!purpose || purpose.audience !== audience) return Response.json({ error: "purpose is invalid" }, { status: 400 });
  const pref = prefNames.find((p) => p === q.get("pref"));
  const city = pref ? municipalities.find((m) => m.pref === pref && m.name === q.get("city"))?.name : undefined;
  const r = searchPrograms({ audience, purpose: purpose.id, pref, city });
  return Response.json({ all: r.all, local: r.local.length, national: r.national.length }, { headers: CACHE });
}
