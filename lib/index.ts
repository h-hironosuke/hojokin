// 全補助金に検索用の項目（公募ステータス・上限額・利用目的・業種）を付け、複数条件で検索する。サーバー側だけで使う。
import { AREAS } from "./areas.ts";
import { programs } from "./catalog.ts";
import { INDUSTRIES, USES, type Query, type Status } from "./taxonomy.ts";
import type { Program } from "./types.ts";
import { judge } from "./status.ts";


export type Item = Program & { stat: Status; basis: string; amountMax: number | null; uses: string[]; industries: string[]; posted: string; tags: string[] };

const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** 「上限1.6億円」「上限500万円」「10万円を支給」から上限額（円）を読む。読めなければ null。 */
export function amountMaxOf(text?: string | null): number | null {
  if (!text) return null;
  const t = text.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/,/g, "");
  const m = t.match(/([0-9]+(?:\.[0-9]+)?)\s*(億|万|千)?円/);
  if (!m) return null;
  const n = Number(m[1]) * ({ 億: 1e8, 万: 1e4, 千: 1e3 }[m[2] as "億" | "万" | "千"] ?? 1);
  return n >= 1000 ? n : null;
}

const dedupeKey = (p: Program) => p.name.replace(/【[^】]*】|\s/g, "");

// 名前に出る「受付終了」「申請開始は…から」と、制度でないページ（様式・お知らせ）を扱う
const NOT_PROGRAM = /届出書|申請書$|様式|方法が変わ|変更について|のお知らせ$|Q&A|よくある質問/;
const SITE_SUFFIX = /\s*[：:|｜\-－]\s*[^：:|｜]*(公式ウェブサイト|公式ホームページ|ホームページ|公式サイト)\s*$/;

export function isProgramPage(p: Program): boolean {
  return !NOT_PROGRAM.test(p.name);
}

function enrich(raw: Program, now: string): Item {
  const p = { ...raw, name: raw.name.replace(SITE_SUFFIX, "") };
  const text = `${p.name} ${p.summary ?? ""}`;
  const { stat, basis, rolling } = judge(p, now);
  const uses = USES.filter((u) => u.rx.test(text)).map((u) => u.id);
  if (p.audience === "individual") uses.push("individual");
  const industries = p.audience === "business" ? INDUSTRIES.filter((u) => u.rx.test(text)).map((u) => u.id) : [];
  const label = (id: string) => USES.find((u) => u.id === id)?.label ?? INDUSTRIES.find((u) => u.id === id)?.label ?? id;
  return {
    ...p,
    stat,
    basis,
    rollingDeadline: rolling ?? null,
    amountMax: amountMaxOf(p.amountText),
    uses,
    industries,
    // 新着の日付は受付開始日。自動収集分は取得日が毎日変わるため使わない
    posted: p.startAt ?? p.collectedAt ?? "",
    tags: [...uses.filter((u) => u !== "individual"), ...industries].slice(0, 3).map(label).concat(p.audience === "individual" ? ["個人"] : []),
  };
}

let cache: { day: string; items: Item[] } | null = null;
/** 1日1回だけ作り直す（日付で公募ステータスが変わるため）。同じ名前の補助金は1件にまとめる。 */
export function items(): Item[] {
  const now = today();
  if (cache?.day === now) return cache.items;
  const seen = new Set<string>();
  const out: Item[] = [];
  for (const p of programs) {
    if (!isProgramPage(p)) continue;
    const k = `${p.level}|${p.prefs?.[0] ?? ""}|${dedupeKey(p)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(enrich(p, now));
  }
  cache = { day: now, items: out };
  return out;
}

const sameCity = (a: string, b: string) => a === b || a.startsWith(b) || b.startsWith(a);

function inRegion(p: Item, pref: string, city: string) {
  if (!pref) return true;
  if (p.level === "national") return true;
  if (!p.prefs?.includes(pref)) return false;
  if (!city) return true;
  if (p.excludeCities?.some((c) => sameCity(c, city))) return false;
  return !p.cities?.length || p.cities.some((c) => sameCity(c, city));
}

export const PER_PAGE = 20;

/** 複数条件の AND 検索。利用目的・業種は、選んだもののどれかに当たれば残す。 */
export function search(q: Query) {
  const words = q.q.split(/[\s　]+/).filter(Boolean);
  const min = q.min ? Number(q.min) * 1e4 : 0;
  const max = q.max ? Number(q.max) * 1e4 : Infinity;
  const hit = items().filter(
    (p) =>
      (!q.who || p.audience === q.who) &&
      q.statuses.includes(p.stat) &&
      inRegion(p, q.pref, q.city) &&
      (!q.uses.length || q.uses.some((u) => p.uses.includes(u))) &&
      // 業種の記載がない事業者向け補助金は、業種を問わないものとして残す
      (!q.industries.length || (p.audience === "business" && (!p.industries.length || q.industries.some((u) => p.industries.includes(u))))) &&
      (!(min || max < Infinity) || (p.amountMax !== null && p.amountMax >= min && p.amountMax <= max)) &&
      words.every((w) => `${p.name} ${p.summary ?? ""} ${p.agency} ${(p.cities ?? []).join(" ")}`.includes(w)),
  );
  const local = (p: Item) => (p.level === "national" ? 1 : 0);
  const cmp: Record<Query["sort"], (a: Item, b: Item) => number> = {
    new: (a, b) => b.posted.localeCompare(a.posted),
    deadline: (a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"),
    amount: (a, b) => (b.amountMax ?? -1) - (a.amountMax ?? -1),
    updated: (a, b) => (b.fetchedAt ?? b.collectedAt ?? "").localeCompare(a.fetchedAt ?? a.collectedAt ?? ""),
  };
  // 地域を選んだときは、その地域の補助金を先に並べる
  // 根拠のある制度（公募中・予定・常設）を、受付状況不明より先に並べる
  const sure = (p: Item) => (p.stat === "unknown" || p.stat === "ended" ? 1 : 0);
  hit.sort((a, b) => sure(a) - sure(b) || (q.pref ? local(a) - local(b) : 0) || cmp[q.sort](a, b));
  return { total: hit.length, all: items().length, page: q.page, pages: Math.max(1, Math.ceil(hit.length / PER_PAGE)), items: hit.slice((q.page - 1) * PER_PAGE, q.page * PER_PAGE) };
}

export const latest = (n: number) => items().filter((p) => p.stat === "open").sort((a, b) => b.posted.localeCompare(a.posted)).slice(0, n);

/** 都道府県ごとの受付中・予定の件数（その県の地域補助金 + 全国の補助金）。 */
export function prefCounts(): Record<string, number> {
  const live = items().filter((p) => p.stat === "open" || p.stat === "upcoming" || p.stat === "standing");
  const national = live.filter((p) => p.level === "national").length;
  const out: Record<string, number> = {};
  for (const p of live) if (p.level !== "national") for (const pref of p.prefs ?? []) out[pref] = (out[pref] ?? 0) + 1;
  for (const [, prefs] of AREAS) for (const k of prefs) out[k] = (out[k] ?? 0) + national;
  return out;
}
