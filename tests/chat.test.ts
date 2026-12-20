import assert from "node:assert/strict";
import { test } from "node:test";
import { programs, purposes, searchPrograms } from "../lib/catalog.ts";
import { reply, sanitizeState } from "../lib/chat.ts";
import { detectCities, detectPref, suggestRegions } from "../lib/region.ts";

test("都道府県をローマ字・かな・漢字から読み取る", () => {
  assert.equal(detectPref("narakenn"), "奈良県");
  assert.equal(detectPref("toukyou"), "東京都");
  assert.equal(detectPref("Hyogo"), "兵庫県");
  assert.equal(detectPref("おおさか"), "大阪府");
  assert.equal(detectPref("京都で開業"), "京都府");
  assert.equal(detectPref("京都府"), "京都府");
  assert.equal(detectPref("東京都北区"), "東京都");
  assert.equal(detectPref("福島"), "福島県");
  assert.equal(detectPref("東京から大阪に引っ越す"), "大阪府");
});

test("地名ではない語を都道府県にしない", () => {
  for (const t of ["介護の相談", "補助金をさがしています", "リフォームするなら何がある", "みえない", "しがない自営業です", "大分前に家を買った"]) {
    assert.equal(detectPref(t), undefined, t);
  }
});

test("市区町村を読み取る", () => {
  assert.deepEqual(detectCities("橿原市に住んでいます").map((c) => c.pref + c.name), ["奈良県橿原市"]);
  assert.deepEqual(detectCities("大和郡山市").map((c) => c.name), ["大和郡山市"]);
  assert.equal(detectCities("府中市").length, 2);
  assert.deepEqual(detectCities("千葉市で子どもが生まれた").map((c) => c.name), ["千葉市"]);
  assert.deepEqual(detectCities("千葉市中央区").map((c) => c.name), ["千葉市中央区"]);
  assert.ok(detectCities("北区").length > 5, "同名の区は候補を並べる");
  for (const c of ["大阪市", "横浜市", "名古屋市", "札幌市"]) assert.equal(detectCities(c).length, 1, c);
  assert.equal(suggestRegions("nara")[0].pref, "奈良県");
});

test("すべての目的で制度が1件以上ある（0件率0%）", () => {
  for (const p of purposes) assert.ok(searchPrograms({ audience: p.audience, purpose: p.id }).all.length > 0, p.label);
  // 自治体サイトには https に対応していないものがあるため、巡回分だけ http を許す
  for (const p of programs) assert.ok(p.officialUrl.startsWith("https://") || (p.source === "crawl" && p.officialUrl.startsWith("http://")), p.id);
});

test("スクリーンショットの失敗例: 老人ホームへの転居 → narakenn", () => {
  const a = reply("老人ホームへの転居で使える給付金はありますか");
  assert.equal(a.state.purpose, "care");
  assert.ok(a.cards.length > 0);
  const b = reply("narakenn", a.state);
  assert.equal(b.state.pref, "奈良県");
  assert.ok(b.cards.length > 0, "0件でも手ぶらで返さない");
  assert.equal(b.askContact, false, "調査依頼の記録と通知希望は区別する");
  if (b.cards.every((c) => c.level === "national")) assert.ok(b.research, "地域の補助金が無いときは調査依頼を記録する");
  assert.ok(b.quick.includes("有料老人ホーム"), "聞き返して絞る");
  assert.ok(b.offers.length > 0, "次の行動を出す");
  const c = reply("有料老人ホーム", b.state);
  assert.ok(c.messages[0].includes("対象外"));
  assert.equal(c.research, undefined, "調査依頼を二重登録しない");
});

test("絞り込みの後は次の行動を出し、同じ文を繰り返さない", () => {
  let r = reply("奈良県で親が老人ホームに入る");
  r = reply("有料老人ホーム", r.state);
  if (r.quick.includes("まだ決めていない") && !r.quick.includes("3か月以内")) r = reply("まだ決めていない", r.state);
  r = reply("3か月以内", r.state);
  assert.ok(r.quick.includes("申請の順番を知りたい"));
  const steps = reply("申請の順番を知りたい", r.state);
  assert.match(steps.messages.join(""), /入居先|サービス/);
  assert.doesNotMatch(steps.messages.join(""), /契約・着工|工事や購入/);
  const money = reply("もらえる金額は？", r.state);
  assert.ok(money.messages.join("").includes("高額介護"), "施設に入る人には施設の負担軽減を先に出す");
  assert.ok(!money.messages.join("").includes("補聴器"), "回答と関係ない補助金を先に出さない");
  const thanks = reply("ありがとう", r.state);
  assert.ok(thanks.messages.join("").includes("いま分かっていること"));
  assert.notDeepEqual(steps.messages, thanks.messages);
  assert.ok(reply("締切前に知らせてほしい", r.state).askContact);
});

test("解釈", () => {
  const cases: [string, string, string | undefined][] = [
    ["うちの会社で人を雇いたい", "business", "employment"],
    ["太陽光を会社の屋根に載せたい", "business", "energy"],
    ["自分の店を出したい", "business", "startup"],
    ["失業した。家賃が払えない", "individual", "medical_life"],
    ["会社でIT導入したい", "business", "it"],
    ["東京で引っ越し", "individual", "moving"],
    ["エアコンを買い替えたい", "individual", "reform"],
  ];
  for (const [text, aud, purpose] of cases) {
    const r = reply(text);
    assert.equal(r.state.audience, aud, text);
    assert.equal(r.state.purpose, purpose, text);
  }
  // 個人として会話中の「省エネ」は個人のリフォームとして扱う
  assert.equal(reply("省エネ", { audience: "individual" }).state.purpose, "reform");
  // 出産には時期を聞かない
  const birth = reply("千葉市で子どもが生まれた");
  assert.equal(birth.state.city, "千葉市");
  assert.ok(!birth.messages.join("").includes("予定の時期"));
  // 同名の区は聞き返す
  assert.ok(reply("北区").quick.length > 5);
  // 通知の希望がない段階では連絡先を聞かない
  assert.equal(reply("東京都で会社の設備投資").askContact, false);
});

test("何も分からない入力でも選択肢を返す", () => {
  const a = reply("こんにちは");
  assert.ok(a.quick.includes("東京都"), "地域を最初に聞く");
  const b = reply("東京都", a.state);
  assert.deepEqual(b.quick, ["個人", "事業者"]);
  assert.ok(reply("個人", b.state).quick.includes("介護"));
});

test("不正な状態を受け取っても落ちない", () => {
  const bad = { audience: "x", pref: "あ".repeat(100000), city: "<b>", purpose: "nope", answers: { timing: "x" }, pending: 1, requested: {} };
  assert.deepEqual(sanitizeState(bad), { answers: {} });
  assert.ok(reply("介護", bad).cards.length > 0);
  assert.ok(reply("こんにちは", null).quick.length > 0);
  assert.ok(reply("北区").quick.length > 5);
});

test("収集データ: 地域で絞れる。市の制度は別の市に出さない", () => {
  const jg = programs.filter((p) => p.source === "jgrants");
  assert.ok(jg.length > 50);
  assert.ok(jg.every((p) => !/練習|交付申請|報告/.test(p.name)));
  const tokyo = searchPrograms({ audience: "business", purpose: "equipment", pref: "東京都" });
  assert.ok(tokyo.local.length > 0 && tokyo.local.every((p) => p.prefs!.includes("東京都")));
  assert.ok(searchPrograms({ audience: "business", purpose: "equipment", pref: "奈良県" }).all.length > 0);
  for (const p of jg.filter((x) => x.cities?.length)) {
    const other = searchPrograms({ audience: p.audience, purpose: p.purposes[0], pref: p.prefs![0], city: "存在しない市" });
    assert.ok(!other.local.includes(p), p.name);
  }
});

test("個人向けの地域制度: 政令市で出る。別の市には出さない", () => {
  const y = searchPrograms({ audience: "individual", purpose: "reform", pref: "神奈川県", city: "横浜市" });
  assert.ok(y.local.some((p) => p.cities?.includes("横浜市")));
  assert.ok(y.local.every((p) => !p.cities?.includes("川崎市")));
  // 区を指定しても市の制度が出る
  assert.ok(searchPrograms({ audience: "individual", purpose: "moving", pref: "福岡県", city: "福岡市博多区" }).local.length > 0);
  const r = reply("福岡市に引っ越す");
  assert.ok(r.cards.some((p) => p.cities?.includes("福岡市")));
});

test("事業者の絞り込み質問: やりたいことと従業員数で候補が減る", () => {
  let st = reply("事業者").state;
  st = reply("東京都", st).state;
  const a = reply("雇用・人材育成", st);
  assert.ok(a.quick.includes("パート・有期を正社員にしたい"), "やりたいことを聞く");
  const b = reply("パート・有期を正社員にしたい", a.state);
  assert.ok(b.cards.length > 0 && b.cards.length < a.cards.length, "候補が減る");
  assert.ok(b.cards.every((p) => /キャリアアップ|正社員化|正規雇用|無期/.test(`${p.name} ${p.summary ?? ""}`)), "答えに合うものだけ残る");
  assert.equal(new Set(b.cards.map((p) => p.name)).size, b.cards.length, "同じ名前は1件にまとめる");
  assert.ok(b.quick.includes("21人以上"), "次に従業員数を聞く");
  const c = reply("21人以上", b.state);
  assert.ok(c.cards.every((p) => !/持続化/.test(p.name)), "21人以上には持続化補助金を出さない");
});

test("個人の絞り込み質問: 答えで候補が減り、0件の選択肢は出さない", () => {
  let st = reply("個人").state;
  st = reply("東京都", st).state;
  const a = reply("子育て", st);
  assert.ok(a.quick.includes("子どもの医療費"), "使い道を聞く");
  const b = reply("子どもの医療費", a.state);
  assert.ok(b.cards.length > 0 && b.cards.length < a.cards.length, "候補が減る");
  assert.ok(b.cards.every((p) => /医療費|医療助成/.test(`${p.name} ${p.summary ?? ""}`)));
  const c = reply("介護", reply("奈良県", reply("個人").state).state);
  for (const o of c.quick.filter((o) => o !== "まだ決めていない"))
    assert.ok(reply(o, c.state).messages.every((m) => !m.includes("まだ見つかっていません")), `0件の選択肢を出さない: ${o}`);
});
