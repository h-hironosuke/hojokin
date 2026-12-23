// 自動取得の「公募終了」は独立した根拠が2つそろったときだけにする（Codex 指摘の P0）。
import test from "node:test";
import assert from "node:assert/strict";
import { judge } from "../lib/status.ts";
import type { Program } from "../lib/types.ts";

const base = { id: "x", name: "テスト補助金", source: "crawl", agency: "テスト市", fetchedAt: "2026-12-20" } as unknown as Program;
const T = "2026-12-20";

test("根拠が1つだけなら公募終了にしない", () => {
  for (const p of [
    { ...base, status: "ended", basis: "予算に達しましたので受付を終了しました。" },
    { ...base, status: "open", deadline: "2025-09-30", basis: "申請期間 令和7年6月1日から令和7年9月30日まで" },
    { ...base, name: "【受付終了】テスト補助金", status: "unknown" },
  ] as Program[]) assert.equal(judge(p, T).stat, "unknown", JSON.stringify(p));
});

test("根拠が2つそろえば公募終了にする", () => {
  const p = { ...base, status: "ended", deadline: "2026-09-30", basis: "申請期間 令和8年6月1日から令和8年9月30日まで。受付は終了しました。" } as Program;
  assert.equal(judge(p, T).stat, "ended");
  assert.equal(judge({ ...base, name: "【受付終了】テスト補助金", status: "ended", basis: "受付は終了しました" } as Program, T).stat, "ended");
});

test("公式と照合済みの制度とJグランツは対象外", () => {
  assert.equal(judge({ ...base, checkedAt: "2026-12-20", status: "ended", basis: "公式の記載" } as Program, T).stat, "ended");
  assert.equal(judge({ ...base, source: "jgrants", deadline: "2026-09-30" } as Program, T).stat, "ended");
});

test("今年度の締切を過ぎ、申請期間の記載があれば公募終了（根拠2つ）", () => {
  assert.equal(judge({ ...base, status: "open", deadline: "2026-09-30", basis: "申請期間 令和8年6月1日から令和8年9月30日まで" } as Program, T).stat, "ended");
});
