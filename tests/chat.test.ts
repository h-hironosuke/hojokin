import assert from "node:assert/strict";
import { test } from "node:test";
import { programs, purposes, searchPrograms } from "../lib/catalog.ts";
import { reply } from "../lib/chat.ts";
import { detectCities, detectPref, suggestRegions } from "../lib/region.ts";

test("都道府県をローマ字・かな・漢字から読み取る", () => {
  assert.equal(detectPref("narakenn"), "奈良県");
  assert.equal(detectPref("toukyou"), "東京都");
  assert.equal(detectPref("Hyogo"), "兵庫県");
  assert.equal(detectPref("おおさか"), "大阪府");
  assert.equal(detectPref("京都で開業"), "京都府");
  assert.equal(detectPref("東京都北区"), "東京都");
  assert.equal(detectPref("介護の相談"), undefined);
});

test("市区町村を読み取る", () => {
  assert.deepEqual(detectCities("橿原市に住んでいます").map((c) => c.pref + c.name), ["奈良県橿原市"]);
  assert.deepEqual(detectCities("大和郡山市").map((c) => c.name), ["大和郡山市"]);
  assert.ok(detectCities("府中市").length === 2);
  assert.ok(suggestRegions("nara")[0].pref === "奈良県");
});

test("すべての目的で制度が1件以上ある（0件率0%）", () => {
  for (const p of purposes) {
    assert.ok(searchPrograms({ audience: p.audience, purpose: p.id }).all.length > 0, p.label);
  }
  for (const p of programs) assert.ok(p.officialUrl.startsWith("https://"), p.id);
});

test("スクリーンショットの失敗例: 老人ホームへの転居 → narakenn", () => {
  const a = reply("老人ホームへの転居で使える給付金はありますか");
  assert.equal(a.state.purpose, "care");
  assert.ok(a.cards.length > 0);
  const b = reply("narakenn", a.state);
  assert.equal(b.state.pref, "奈良県");
  assert.ok(b.cards.length > 0, "0件でも手ぶらで返さない");
  assert.ok(b.askContact, "連絡先を取る");
  assert.ok(b.research, "調査依頼を記録する");
  assert.ok(b.quick.includes("有料老人ホーム"), "聞き返して絞る");
  assert.ok(b.offers.length > 0, "次の行動を出す");
  const c = reply("有料老人ホーム", b.state);
  assert.ok(c.messages[0].includes("対象外"));
  assert.ok(c.cards.length > 0);
  assert.equal(c.research, undefined, "調査依頼を二重登録しない");
});

test("事業者の流れ", () => {
  const a = reply("会社でIT導入したい");
  assert.equal(a.state.audience, "business");
  assert.equal(a.state.purpose, "it");
  const b = reply("大阪府", a.state);
  assert.ok(b.quick.includes("5人以下"));
});

test("何も分からない入力でも選択肢を返す", () => {
  const a = reply("こんにちは");
  assert.deepEqual(a.quick, ["個人", "事業者"]);
  const b = reply("個人", a.state);
  assert.ok(b.quick.includes("介護"));
});

test("Jグランツの収集データが地域で絞れる", () => {
  const jg = programs.filter((p) => p.source === "jgrants");
  assert.ok(jg.length > 50);
  const tokyo = searchPrograms({ audience: "business", purpose: "equipment", pref: "東京都" });
  assert.ok(tokyo.local.length > 0);
  assert.ok(tokyo.local.every((p) => p.prefs!.includes("東京都")));
  const nara = searchPrograms({ audience: "business", purpose: "equipment", pref: "奈良県" });
  assert.ok(nara.all.length > 0, "地域の制度が0件でも国の制度を返す");
  assert.ok(nara.local.every((p) => p.prefs!.includes("奈良県")));
});
