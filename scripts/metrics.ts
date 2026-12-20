// 掲載品質の指標を数える（報告用）。node --experimental-strip-types scripts/metrics.ts
import { items } from "../lib/index.ts";
import { programs } from "../lib/catalog.ts";
import { existsSync, readFileSync } from "node:fs";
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
for (const [k, v] of rows) console.log(`${k}\t${v}`);
