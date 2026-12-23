// 人ごとに期限が決まる制度の判定。
import test from "node:test";
import assert from "node:assert/strict";
import { judge } from "../lib/status.ts";
import type { Program } from "../lib/types.ts";

const base = { id: "x", name: "テスト", source: "crawl", agency: "テスト市", fetchedAt: "2026-12-20" } as unknown as Program;
const T = "2026-12-20";

test("人ごとの期限は公募中にする", () => {
  const j = judge({ ...base, status: "unknown", basis: "ウイッグ購入日の翌日から起算して1年以内に申請してください。" }, T);
  assert.equal(j.stat, "open");
  assert.match(j.rolling ?? "", /1年以内/);
});

test("固定の締切・古い年度・終了の告知があれば公募中にしない", () => {
  for (const b of ["治療の終了日から1年以内で 令和8年2月20日までに申請", "令和5年度 購入日から1年以内に申請", "転入から1年以内の方が対象"]) {
    assert.notEqual(judge({ ...base, status: "unknown", basis: b }, T).stat, "open", b);
  }
  assert.notEqual(judge({ ...base, status: "ended", basis: "購入日から1年以内に申請。受付を終了しました" }, T).stat, "open");
});
