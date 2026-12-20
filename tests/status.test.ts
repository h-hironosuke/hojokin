// 受付状況の判定。公式情報と照合した制度を正解として固定する。
import test from "node:test";
import assert from "node:assert/strict";
import { items } from "../lib/index.ts";
import { judge } from "../lib/status.ts";
import { readFileSync } from "node:fs";

const TODAY = "2026-12-20";
const byId = (id: string) => items().find((p) => p.id === id)!;

test("札幌市の木造住宅耐震改修は 2026-09-11 で受付終了（公式と照合）", () => {
  const p = byId("local-sapporo-taishin");
  assert.equal(judge(p, TODAY).stat, "ended");
  assert.equal(p.lastDeadline, "2026-09-11");
});

test("横浜市の既存住宅断熱改修は 2027-01-31 締切で公募中（公式と照合）", () => {
  const p = byId("local-yokohama-dannetsu");
  assert.equal(judge(p, TODAY).stat, "open");
  assert.equal(p.deadline, "2027-01-31");
  assert.equal(judge(p, "2027-02-01").stat, "ended", "締切の翌日は受付終了");
});

test("仙台市の結婚新生活支援は 2026-12-31 締切、12月婚姻は 2027-01-31（公式と照合）", () => {
  const p = byId("local-sendai-kekkon");
  assert.equal(judge(p, TODAY).stat, "open");
  assert.equal(p.deadline, "2026-12-31");
  assert.deepEqual(p.conditionalDeadlines, [{ condition: "2026年12月に婚姻した世帯", deadline: "2027-01-31" }]);
});

test("根拠のない制度を公募中にしない", () => {
  const bad = items().filter((p) => p.stat === "open" && !p.deadline && !p.basis?.includes("公式"));
  assert.deepEqual(bad.map((p) => p.id), []);
  for (const p of items()) assert.ok(p.basis, `${p.id} に判定の根拠がない`);
});

test("締切が分からない制度に「随時」「通年」と表示しない", () => {
  for (const f of ["app/ui/SubsidyCard.tsx", "app/p/[id]/page.tsx", "app/ui/ProgramCard.tsx"]) {
    const src = readFileSync(f, "utf8").replace(/\/\*\*?[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.ok(!/随時|通年/.test(src), `${f} に随時・通年の表示が残っている`);
  }
});
