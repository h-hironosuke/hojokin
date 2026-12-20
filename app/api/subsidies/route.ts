import { NextResponse } from "next/server";
import { search } from "@/lib/index";
import { parseQuery } from "@/lib/taxonomy";

/** 一覧検索。count=1 なら件数だけ返す（検索パネルの件数表示用）。 */
export function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = search(parseQuery(sp));
  const body = sp.get("count") ? { total: r.total, all: r.all } : r;
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } });
}
