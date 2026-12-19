import municipalitiesJson from "../data/municipalities.json" with { type: "json" };
import type { Municipality } from "./types.ts";

export const municipalities = municipalitiesJson as Municipality[];

// [漢字, ローマ字, ひらがな]
const PREFS: [string, string, string][] = [
  ["北海道", "hokkaido", "ほっかいどう"], ["青森県", "aomori", "あおもり"], ["岩手県", "iwate", "いわて"], ["宮城県", "miyagi", "みやぎ"],
  ["秋田県", "akita", "あきた"], ["山形県", "yamagata", "やまがた"], ["福島県", "fukushima", "ふくしま"], ["茨城県", "ibaraki", "いばらき"],
  ["栃木県", "tochigi", "とちぎ"], ["群馬県", "gunma", "ぐんま"], ["埼玉県", "saitama", "さいたま"], ["千葉県", "chiba", "ちば"],
  ["東京都", "tokyo", "とうきょう"], ["神奈川県", "kanagawa", "かながわ"], ["新潟県", "niigata", "にいがた"], ["富山県", "toyama", "とやま"],
  ["石川県", "ishikawa", "いしかわ"], ["福井県", "fukui", "ふくい"], ["山梨県", "yamanashi", "やまなし"], ["長野県", "nagano", "ながの"],
  ["岐阜県", "gifu", "ぎふ"], ["静岡県", "shizuoka", "しずおか"], ["愛知県", "aichi", "あいち"], ["三重県", "mie", "みえ"],
  ["滋賀県", "shiga", "しが"], ["京都府", "kyoto", "きょうと"], ["大阪府", "osaka", "おおさか"], ["兵庫県", "hyogo", "ひょうご"],
  ["奈良県", "nara", "なら"], ["和歌山県", "wakayama", "わかやま"], ["鳥取県", "tottori", "とっとり"], ["島根県", "shimane", "しまね"],
  ["岡山県", "okayama", "おかやま"], ["広島県", "hiroshima", "ひろしま"], ["山口県", "yamaguchi", "やまぐち"], ["徳島県", "tokushima", "とくしま"],
  ["香川県", "kagawa", "かがわ"], ["愛媛県", "ehime", "えひめ"], ["高知県", "kochi", "こうち"], ["福岡県", "fukuoka", "ふくおか"],
  ["佐賀県", "saga", "さが"], ["長崎県", "nagasaki", "ながさき"], ["熊本県", "kumamoto", "くまもと"], ["大分県", "oita", "おおいた"],
  ["宮崎県", "miyazaki", "みやざき"], ["鹿児島県", "kagoshima", "かごしま"], ["沖縄県", "okinawa", "おきなわ"],
];
export const prefNames = PREFS.map((p) => p[0]);
const stem = (pref: string) => (pref === "北海道" ? pref : pref.slice(0, -1));

/** ローマ字の表記ゆれを吸収する（narakenn → naraken, toukyou → tokyo, hyougo → hyogo, gumma → gunma）。 */
function normRomaji(s: string) {
  return s
    .toLowerCase()
    .replace(/[ａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[^a-z]/g, "")
    .replace(/nn/g, "n").replace(/mm/g, "nm").replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u")
    .replace(/si/g, "shi").replace(/ti/g, "chi").replace(/hu/g, "fu");
}
const ROMAJI = PREFS.map(([k, r]) => [k, normRomaji(r)] as const).sort((a, b) => b[1].length - a[1].length);
const SUFFIX = ["", "ken", "fu", "to", "do"];

// 県名の語幹やひらがなは、後ろが助詞・区切り・行政単位のときだけ地名とみなす（「さがしています」を佐賀にしない）。
const AFTER = "(?:$|[\\s、。,.!！?？・]|県|府|都|市|内|で|に|の|へ|は|が|を|と|から|まで|在住|出身)";
const STEM_RX = PREFS.filter(([k]) => k !== "北海道").map(([k, , h]) => [k, new RegExp(`${stem(k)}${AFTER}`), new RegExp(`(?:^|[^ぁ-ん])${h}(?:けん|ふ|と)?${AFTER}`)] as const);

/** 文中の都道府県を、出現位置つきですべて返す。 */
function findPrefs(text: string): { pref: string; index: number; end: number }[] {
  const out: { pref: string; index: number; end: number }[] = [];
  for (const [k, , h] of PREFS) {
    const i = text.indexOf(k);
    if (i >= 0) out.push({ pref: k, index: i, end: i + k.length });
    else if (k === "北海道" && new RegExp(`(?:^|[^ぁ-ん])${h}${AFTER}`).test(text)) out.push({ pref: k, index: text.indexOf(h), end: text.indexOf(h) + h.length });
  }
  for (const [k, kanji, kana] of STEM_RX) {
    if (out.some((o) => o.pref === k)) continue;
    const m = kanji.exec(text);
    // 「東京都」の中の「京都」は数えない
    if (m && !(k === "京都府" && text.slice(m.index - 1, m.index + 2) === "東京都")) {
      out.push({ pref: k, index: m.index, end: m.index + stem(k).length });
      continue;
    }
    const n = kana.exec(text);
    if (n) out.push({ pref: k, index: n.index, end: n.index + n[0].length });
  }
  if (!out.length) {
    for (const word of text.split(/[\s、,。]+/)) {
      const r = normRomaji(word);
      if (!r) continue;
      for (const [k, rom] of ROMAJI) if (r.startsWith(rom) && SUFFIX.includes(r.slice(rom.length))) return [{ pref: k, index: text.indexOf(word), end: text.indexOf(word) + word.length }];
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** 文中から都道府県を1つ読み取る。漢字・ひらがな・ローマ字に対応。「AからBに」は転入先のBを採る。 */
export function detectPref(text: string): string | undefined {
  const found = findPrefs(text);
  const dest = found.find((f) => !text.slice(f.end).replace(/^[都府県]/, "").startsWith("から"));
  return (dest ?? found[0])?.pref;
}

const wardOf = (name: string) => (/市.+区$/.test(name) ? name.slice(name.indexOf("市") + 1) : undefined);

/**
 * 文中から市区町村を読み取る。同名が複数ある場合は候補をすべて返す。
 * 「北区」のような区名だけの入力は、全国の同名の区を候補にする。
 */
export function detectCities(text: string, pref?: string): Municipality[] {
  const pool = pref ? municipalities.filter((m) => m.pref === pref) : municipalities;
  const scored = pool
    .map((m) => {
      if (text.includes(m.name)) return { m, len: m.name.length };
      if (m.short !== m.name && m.short.length >= (pref ? 2 : 3) && text.includes(m.short)) return { m, len: m.short.length };
      const ward = wardOf(m.name) ?? (m.name.endsWith("区") ? m.name : undefined);
      if (ward && text.includes(ward)) return { m, len: ward.length };
      if (m.name.length <= 2 && pref && text.includes(m.name)) return { m, len: m.name.length };
      return undefined;
    })
    .filter((x) => x !== undefined);
  // 「郡山市」より「大和郡山市」、「千葉市」より「千葉市中央区」を採る
  const max = Math.max(0, ...scored.map((x) => x.len));
  return scored.filter((x) => x.len === max).map((x) => x.m);
}

/** 入力補完。都道府県と市区町村を返す。 */
export function suggestRegions(input: string, limit = 8): { pref: string; city?: string; label: string }[] {
  const q = input.trim();
  if (!q) return [];
  const out: { pref: string; city?: string; label: string }[] = [];
  const pref = detectPref(q);
  if (pref) out.push({ pref, label: pref });
  for (const m of municipalities) {
    if (out.length >= limit) break;
    if (m.name.startsWith(q) || m.short.startsWith(q) || (pref && m.pref === pref && q.length > stem(pref).length && q.includes(m.short))) {
      out.push({ pref: m.pref, city: m.name, label: `${m.pref} ${m.name}` });
    }
  }
  if (pref && out.length < limit) {
    for (const m of municipalities) {
      if (out.length >= limit) break;
      if (m.pref === pref && !out.some((o) => o.city === m.name)) out.push({ pref, city: m.name, label: `${pref} ${m.name}` });
    }
  }
  return out;
}
