import assert from "node:assert/strict";
import { test } from "node:test";
import { reply } from "../lib/chat.ts";
import { programs } from "../lib/catalog.ts";
import { judge } from "../lib/status.ts";

test("相談例の店舗のエアコンは事業者の省エネ。一般的な『助成金』だけで雇用と決めない", () => {
  const first = reply("お店のエアコンを買い替えたい");
  assert.equal(first.state.purpose, "energy");
  const city = reply("大阪府八尾市", first.state);
  assert.equal(city.state.city, "八尾市");
  assert.equal(city.state.audience, "business");
  assert.equal(city.state.purpose, "energy");
  assert.ok(city.cards.length);
  assert.equal(reply("大阪府八尾市の事業者で使える助成金はありますか").state.purpose, undefined);
  assert.equal(reply("自宅のエアコンを買い替えたい").state.purpose, "reform");
});

test("会話で確定した都道府県で同名の市区町村を絞り、別の県への変更も認識する", () => {
  const tokyo = reply("東京都");
  const fuchu = reply("府中市", tokyo.state);
  assert.equal(fuchu.state.city, "府中市");
  assert.equal(fuchu.state.pref, "東京都");
  assert.equal(reply("八尾市", fuchu.state).state.pref, "大阪府");
  assert.equal(reply("府中市").quick.length, 2);
});

test("すでに伝えた入居先を聞き直さず、対象外と説明した補足給付を除く", () => {
  const r = reply("奈良県で親が有料老人ホームに入る");
  assert.equal(r.state.answers?.care_place, "有料老人ホーム");
  assert.notEqual(r.state.pending, "care_place");
  assert.ok(!r.cards.some((p) => p.id === "hosoku-kyufu"));
  assert.ok(r.cards.some((p) => p.id === "kogaku-kaigo"));
});

test("追加質問の途中でも金額・期限を表示中の制度と同じ順で答える。期限の質問で通知登録は求めない", () => {
  const r = reply("東京都で会社の設備投資");
  assert.ok(r.state.pending);
  assert.ok(r.cards.length);
  for (const q of ["いくら？", "締切は？", "申請期限を教えて"]) {
    const a = reply(q, r.state);
    const text = a.messages.join("\n");
    assert.ok(text.includes(r.cards[0].name), text);
    assert.equal(a.askContact, false);
    assert.equal(a.state.pending, r.state.pending);
    assert.deepEqual(a.quick, r.quick);
  }
});

test("前の目的の回答とフィルターを次の目的に持ち越さない", () => {
  const care = reply("奈良県で介護");
  const selected = reply("有料老人ホーム", care.state);
  const change = reply("ほかの目的で探す", selected.state);
  assert.deepEqual(change.state.answers, {});
  assert.equal(change.state.pending, undefined);
  assert.equal(change.state.requested, undefined);
  assert.equal(change.state.pref, "奈良県");
  const other = reply("引っ越し・移住", selected.state);
  assert.equal(other.state.purpose, "moving");
  assert.equal(other.state.answers?.care_place, undefined);
  assert.equal(other.state.pref, "奈良県");
});

test("従業員数の自由入力で目的を雇用に変えず、15人を5人と取り違えない", () => {
  const r = reply("大阪府八尾市で会社の省エネ");
  assert.equal(r.state.pending, "biz_size");
  const a = reply("従業員は１５名です", r.state);
  assert.equal(a.state.purpose, "energy");
  assert.equal(a.state.answers?.biz_size, "6〜20人");
  assert.notEqual(reply("15人以下", r.state).state.answers?.biz_size, "5人以下");
});

test("受付終了、タイトルに終了を含む制度はチャットの回答に含めない", (t) => {
  const fixture = programs.find((p) => p.id === "monozukuri")!;
  const n = programs.length;
  t.after(() => { programs.splice(n); });
  programs.push(
    { ...fixture, id: "closed", status: "ended", name: "試験用設備投資Ａ" },
    { ...fixture, id: "closed-title", name: "【受付終了】試験用設備投資Ｂ" },
  );
  const a = reply("東京都で会社の設備投資");
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  assert.ok(a.cards.length > 0);
  assert.ok(a.cards.every((p) => judge(p, today).stat !== "ended"));
});

test("通常の質問、通知、見積依頼を区別し、窓口の質問でも目的を維持する", () => {
  const a = reply("大阪府八尾市でお店のエアコンを買い替えたい");
  assert.ok(!a.showOffers && !a.askContact);
  assert.ok(a.cards.every((c) => /空調|エアコン|冷暖房/.test(c.name + c.summary)));
  const b = reply("自分だけです", a.state);
  assert.equal(b.state.answers?.biz_size, "5人以下");
  assert.equal(b.state.purpose, "energy");
  assert.equal(reply("見積もり・紹介を頼みたい", b.state).showOffers, true);
  assert.ok(!reply("見積もりは不要", b.state).showOffers);
  assert.ok(!reply("補助金を紹介して", b.state).showOffers);
  assert.equal(reply("締切前に知らせてほしい", b.state).askContact, true);
  assert.equal(reply("締切通知は不要です", b.state).askContact, false);
  const care = reply("奈良県で介護");
  assert.equal(reply("窓口を教えて", care.state).state.purpose, "care");
});

test("通常期限を過ぎていても条件付きの申請期限を答える", (t) => {
  const item = programs.find((p) => p.id === "shoene-setsubi")!;
  const n = programs.length;
  t.after(() => { programs.splice(n); });
  programs.push({
    ...item, id: "extension", name: "試験用の空調補助", level: "municipality", prefs: ["大阪府"], cities: ["八尾市"],
    deadline: "2000-01-31", conditionalDeadlines: [{ condition: "申請済みの事業者", deadline: "2099-12-31" }],
  });
  const a = reply("大阪府八尾市でお店のエアコンを買い替えたい");
  const b = reply("いつまで？", a.state);
  assert.match(b.messages.join(""), /申請済みの事業者は2099-12-31まで/);
  assert.doesNotMatch(b.messages.join(""), /2000-01-31/);
});

test("選んだ介護の追加質問の文言を保持し、ボタン内の『エアコン』で住宅改修に切り替えない", () => {
  const care = reply("東京都で介護");
  const goals = reply("まだ決めていない", care.state);
  for (const option of goals.quick) {
    const result = reply(option, goals.state);
    assert.equal(result.state.purpose, "care", option);
    assert.equal(result.state.answers?.[goals.state.pending!], option);
  }
});

test("設備投資の絞り込み中でも人数を先に受け付け、不明な自由入力は選び方を案内する", () => {
  const a = reply("大阪府八尾市で製造業をしています。設備投資したい。");
  const inline = reply("八尾市で従業員10人の製造業です。設備投資したい。");
  assert.equal(inline.state.answers?.biz_size, "6〜20人");
  const b = reply("10人です", a.state);
  assert.equal(b.state.answers?.biz_size, "6〜20人");
  assert.equal(b.state.pending, "goal_equipment");
  const c = reply("具体的には何がありますか", b.state);
  assert.match(c.messages.join(""), /ボタン/);
  const d = reply("機械・設備を入れたい", c.state);
  assert.ok(!d.quick.includes("5人以下"));
  assert.equal(d.state.answers?.biz_size, "6〜20人");
  assert.match(reply("申請の順番を知りたい", d.state).messages.join(""), /交付決定/);
});

test("相談文に人数と機器名と金額の質問が同居しても、機器名に合う候補で回答する", () => {
  const a = reply("八尾市で従業員10人のお店のエアコンを買い替えたい。いくら？");
  assert.equal(a.state.topic, "エアコン");
  assert.equal(a.state.answers?.biz_size, "6〜20人");
  assert.ok(a.cards.length > 0);
  assert.ok(a.cards.every((c) => /空調|エアコン|冷暖房/.test(c.name + c.summary)));
  assert.ok(a.messages.join("").includes(a.cards[0].name));
});

test("業種と従業員数を先に答えた場合、目的を選んでも人数を聞き返さない", () => {
  const a = reply("八尾市で製造業、従業員10人です");
  const b = reply("省エネ", a.state);
  assert.equal(b.state.answers?.biz_size, "6〜20人");
  assert.notEqual(b.state.pending, "biz_size");
});

test("同じ都道府県の全域を指定し直したときは市の絞り込みだけ外す", () => {
  const a = reply("大阪府八尾市で子育て");
  const expected = reply("大阪府で子育て");
  assert.equal(a.state.city, "八尾市");
  for (const message of ["大阪府全体で探して", "府内全域で探して", "大阪府"]) {
    const b = reply(message, a.state);
    assert.equal(b.state.city, undefined);
    assert.equal(b.state.pref, "大阪府");
    assert.equal(b.state.purpose, a.state.purpose);
    assert.deepEqual(b.cards.map((p) => p.id), expected.cards.map((p) => p.id));
  }
  assert.equal(reply("締切は？", a.state).state.city, "八尾市");
});

test("金額と締切をまとめて聞ける。直前の質問を繰り返さず、回答の選択肢は保持する", () => {
  const first = reply("八尾市で会社の省エネ");
  assert.equal(first.state.pending, "biz_size");
  const answer = reply("金額と締切は？", first.state);
  const text = answer.messages.join("");
  assert.doesNotMatch(text, /従業員数はどれ/);
  assert.ok(text.includes(first.cards[0].name));
  assert.ok(text.includes(first.cards[0].amountText || "金額は確認できていません"));
  assert.match(text, /まで|期限|締切/);
  assert.deepEqual(answer.quick, first.quick);
  assert.equal(reply("10人", answer.state).state.answers?.biz_size, "6〜20人");
});

test("個別の公募ページがない未確認の一般案内しかない場合、参考情報と明示する", (t) => {
  const item = programs.find((p) => p.id === "shoene-setsubi")!;
  const original = programs.splice(0, programs.length, item);
  t.after(() => { programs.splice(0, programs.length, ...original); });
  const r = reply("八尾市のお店のエアコンを買い替えたい");
  assert.equal(r.referenceOnly, true);
  assert.match(r.messages.join(""), /参考情報/);
  assert.equal(r.state.pending, undefined);
  assert.doesNotMatch(r.messages.join(""), /従業員数/);
  assert.equal(reply("自分だけです", r.state).state.answers?.biz_size, "5人以下");
  assert.equal(reply("いくら？", r.state).askContact, false);
});
