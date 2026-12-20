// 公式ページとの照合（2026-12-20）で重大な食い違いがあった制度を、公式の記載どおりに表示し続けるか確かめる。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { items } from "../lib/index.ts";

const rows = ["docs/verify/judged_2026-12-20.json", "docs/verify/judged2_2026-12-20.json"].flatMap((f) => JSON.parse(readFileSync(f, "utf8"))) as { id: string; name: string; severity: string; official_status: string; official_deadline: string | null }[];
const by = new Map(items().map((p) => [p.id, p]));

test("公式照合で重大な食い違いがあった制度は、公式の記載どおりに表示する", () => {
  for (const r of rows.filter((r) => r.severity === "high" && !/not_listed|掲載なし/.test((r as any).listed_status ?? ""))) {
    const p = by.get(r.id);
    if (r.official_status === "not_program") { assert.equal(p, undefined, `${r.name} は制度のページではない`); continue; }
    assert.ok(p, `${r.name} が掲載から消えている`);
    if (r.official_status === "unknown") assert.notEqual(p.stat, "open", `${r.name}: 公式に申請期間の記載がないのに公募中`);
    else assert.equal(p.stat, r.official_status, `${r.name}`);
    if (r.official_status === "open" && r.official_deadline) assert.equal(p.deadline, r.official_deadline, `${r.name} の締切`);
  }
});
