import { judge } from "../lib/status.ts";
// 掲載品質の指標を数える（報告用）。node --experimental-strip-types scripts/metrics.ts
import { items } from "../lib/index.ts";
import { programs } from "../lib/catalog.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
const a = items();
const c: Record<string, number> = {};
for (const p of a) c[p.stat] = (c[p.stat] ?? 0) + 1;
const live = a.filter((p) => p.stat !== "ended");
const pct = (n: number, d: number) => `${((n / d) * 100).toFixed(1)}%`;
const links = existsSync("data/verify/links.json") ? JSON.parse(readFileSync("data/verify/links.json", "utf8")) : null;
const rows = [
  ["収集した制度（統合前）", programs.length],
  ["総掲載件数（重複統合後）", a.length],
  ["重複として統合した件数", programs.length - a.length],
  ["公募中（締切などの根拠あり）", c.open ?? 0],
  ["公募予定", c.upcoming ?? 0],
  ["常設の制度", c.standing ?? 0],
  ["受付状況不明", c.unknown ?? 0],
  ["公募終了", c.ended ?? 0],
  ["締切取得率（終了を除く）", pct(live.filter((p) => p.deadline).length, live.length)],
  ["金額取得率（全件）", pct(a.filter((p) => p.amountText).length, a.length)],
  ["公式と照合済み", a.filter((p) => p.checkedAt).length],
  ["公式リンク切れ", links ? `${links.broken}（${links.date}）` : "未計測"],
];
// 公式照合の証拠に対する、自動判定だけの成績（上書き・照合済みの印を外して判定し直す）
{
  const raw = new Map<string, any>();
  for (const f of ["crawled", "local"]) { const d = JSON.parse(readFileSync(`data/${f}.json`, "utf8")); for (const p of Array.isArray(d) ? d : d.programs) raw.set(p.id, p); }
  const ev = readdirSync("docs/verify").filter((f) => /^judged.*\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(`docs/verify/${f}`, "utf8")));
  let n = 0, ok = 0, openAsEnded = 0, officialOpen = 0, endedAsOpen = 0, officialEnded = 0;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  for (const r of ev) {
    const p = raw.get(r.id);
    if (!p || !["open", "ended", "upcoming"].includes(r.official_status)) continue;
    const s = judge({ ...p, checkedAt: undefined }, today).stat;
    n++; if (s === r.official_status) ok++;
    if (r.official_status !== "ended") { officialOpen++; if (s === "ended") openAsEnded++; }
    else { officialEnded++; if (s === "open") endedAsOpen++; }
  }
  rows.push(
    ["自動判定（上書きなし）と公式の一致（受付状況が公式で分かる制度）", `${pct(ok, n)}（${ok}/${n}）`],
    ["重大: 受付中・予定を公募終了と判定", `${pct(openAsEnded, officialOpen)}（${openAsEnded}/${officialOpen}）`],
    ["重大: 終了を公募中と判定", `${pct(endedAsOpen, officialEnded)}（${endedAsOpen}/${officialEnded}）`],
  );
}
for (const [k, v] of rows) console.log(`${k}\t${v}`);
