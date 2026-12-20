import jgrantsJson from "../data/jgrants.json" with { type: "json" };
import crawledJson from "../data/crawled.json" with { type: "json" };
import mhlwJson from "../data/mhlw.json" with { type: "json" };
import localJson from "../data/local.json" with { type: "json" };
import programsJson from "../data/programs.json" with { type: "json" };
import linksJson from "../data/verify/links.json" with { type: "json" };
import overridesJson from "../data/overrides.json" with { type: "json" };
import { purposesFor } from "./defs.ts";
import type { Audience, Program } from "./types.ts";

export * from "./defs.ts";

/** 手入力の国の制度 + 手で集めた地域制度 + 自治体サイトの巡回 + Jグランツ */
// 公式ページが消えている（HTTP 404・410）制度は使わない
const gone = new Set((linksJson as { broken_items: { id: string; reason: string }[] }).broken_items.filter((b) => /http_(404|410)/.test(b.reason)).map((b) => b.id));
export const programs = [...(programsJson as Program[]), ...(localJson as Program[]), ...(crawledJson as Program[]), ...(mhlwJson as Program[]), ...(jgrantsJson as Program[])]
  .filter((p) => !gone.has(p.id))
  .flatMap((p) => {
    // 公式ページとの照合で直した内容を上書きする（data/overrides.json）
    const o = (overridesJson as Record<string, Partial<Program> & { remove?: boolean; reason?: string }>)[p.id];
    if (!o) return [p];
    if (o.remove) return [];
    const { remove: _r, reason: _x, ...rest } = o;
    const q: Program = { ...p, ...rest };
    if (rest.status === "ended" && p.deadline && !rest.deadline) q.lastDeadline = p.deadline;
    if (rest.status && rest.status !== "open" && rest.status !== "upcoming") q.deadline = rest.deadline ?? null;
    if (rest.status === "unknown" || rest.status === "open") q.startAt = rest.startAt ?? null;
    return [q];
  });

/** 日本時間の今日（YYYY-MM-DD） */
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** 「千葉市」と「千葉市中央区」のように、市とその区を同じ地域として扱う。 */
const sameCity = (a: string, b: string) => a === b || a.startsWith(b) || b.startsWith(a);

/**
 * 地域と目的から制度を返す。
 * 国の制度は全地域に適用する。地域の制度は、都道府県が一致するものを返す。
 * 市区町村を指定した場合は、別の市区町村に限定された制度と、その市を除外した制度を除く。
 */
export function searchPrograms(q: { audience: Audience; purpose: string; pref?: string; city?: string }) {
  const now = today();
  // 通常の申請期間が終わっていても、対象世帯により延長される制度は残す。
  const pool = programs.filter((p) => p.audience === q.audience && p.purposes.includes(q.purpose) &&
    (!p.deadline || p.deadline >= now || p.conditionalDeadlines?.some((c) => c.deadline >= now)));
  const national = pool.filter((p) => p.level === "national");
  const local = !q.pref
    ? []
    : pool.filter((p) => {
        if (p.level === "national" || !p.prefs?.includes(q.pref!)) return false;
        if (!q.city) return true;
        if (p.excludeCities?.some((c) => sameCity(c, q.city!))) return false;
        return !p.cities?.length || p.cities.some((c) => sameCity(c, q.city!));
      });
  // 受付終了は末尾。それ以外は締切の近い順で、締切のない恒常制度を先頭に置く。
  const byDeadline = (a: Program, b: Program) => Number(a.status === "ended") - Number(b.status === "ended") || (a.deadline ?? "").localeCompare(b.deadline ?? "");
  // 市区町村を指定したらその市の制度を先に、指定がなければ県全域の制度を先に置く。
  const rank = (p: Program) => (p.level === "municipality" ? (q.city ? 0 : 1) : q.city ? 1 : 0);
  local.sort((a, b) => rank(a) - rank(b) || byDeadline(a, b));
  national.sort(byDeadline);
  return { national, local, all: [...local, ...national] };
}

/** 掲載件数と最終取得日 */
export function stats() {
  const last = programs.reduce((m, p) => (p.fetchedAt && p.fetchedAt > m ? p.fetchedAt : m), "");
  return { total: programs.length, open: programs.filter((p) => p.status !== "ended").length, updated: last };
}

/** トップの棚に並べる一覧を返す。 */
export function browse(q: { audience: Audience; pref?: string; city?: string }, size = 14) {
  const now = today();
  const pool = programs.filter(
    (p) =>
      p.audience === q.audience &&
      p.status !== "ended" &&
      !(p.deadline && p.deadline < now) &&
      (p.level === "national" || !q.pref || (p.prefs?.includes(q.pref) && (!q.city || !p.cities?.length || p.cities.some((c) => sameCity(c, q.city!))))),
  );
  const added = (p: Program) => p.startAt ?? p.collectedAt ?? (p.source === "crawl" ? "" : (p.fetchedAt ?? ""));
  return {
    closing: pool.filter((p) => p.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, size),
    latest: pool.filter((p) => added(p) && added(p) <= now).sort((a, b) => added(b).localeCompare(added(a))).slice(0, size),
    local: q.pref ? pool.filter((p) => p.level !== "national").sort((a, b) => Number(b.level === "municipality") - Number(a.level === "municipality")).slice(0, size) : [],
    byPurpose: purposesFor(q.audience).map((pu) => {
      const all = searchPrograms({ audience: q.audience, purpose: pu.id, pref: q.pref, city: q.city }).all;
      return { id: pu.id, count: all.length, items: all.slice(0, size) };
    }),
  };
}
