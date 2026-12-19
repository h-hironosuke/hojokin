import { offersFor, purposeById, purposes, purposesFor, searchPrograms } from "./catalog.ts";
import { detectCities, detectPref } from "./region.ts";
import type { Audience, Offer, Program } from "./types.ts";

export type ChatState = {
  audience?: Audience;
  pref?: string;
  city?: string;
  purpose?: string;
  answers?: Record<string, string>;
  pending?: string; // 直前に聞いた質問のID
  requested?: string; // 調査依頼を登録済みの「地域×目的」
};

export type ChatReply = {
  state: ChatState;
  messages: string[];
  cards: Program[];
  quick: string[];
  offers: Offer[];
  askContact: boolean;
  research?: { audience: Audience; pref: string; city?: string; purpose: string };
};

type Followup = { id: string; purposes: string[] | "business" | "individual"; question: string; options: string[]; note: (answer: string) => string };

const FOLLOWUPS: Followup[] = [
  {
    id: "care_place",
    purposes: ["care"],
    question: "入居先・介護の形はどれに近いですか。",
    options: ["特別養護老人ホーム", "介護老人保健施設", "有料老人ホーム", "自宅で介護", "まだ決めていない"],
    note: (a) =>
      a === "有料老人ホーム"
        ? "有料老人ホームは、食費・居住費の軽減（補足給付）の対象外です。介護サービス費の自己負担には高額介護サービス費を使えます。"
        : a === "自宅で介護"
          ? "自宅の改修は、介護保険の住宅改修費を使えます。着工前の申請が条件です。"
          : a === "まだ決めていない"
            ? "施設の種類で使える軽減制度が変わります。特養・老健は食費と居住費の軽減があり、有料老人ホームにはありません。"
            : `${a}は、食費・居住費の軽減（補足給付）の対象施設です。所得と預貯金の要件を市区町村で確認してください。`,
  },
  {
    id: "biz_size",
    purposes: "business",
    question: "従業員数はどれに近いですか。",
    options: ["5人以下", "6〜20人", "21人以上"],
    note: (a) =>
      a === "5人以下"
        ? "小規模事業者向けの制度（持続化補助金など）の対象になる規模です。"
        : a === "6〜20人"
          ? "持続化補助金は、製造業などは20人以下、商業・サービス業は5人以下が対象です。業種で判定が分かれます。"
          : "小規模事業者向けの制度は対象外になる規模です。中小企業向けの設備投資・雇用系の制度が中心になります。",
  },
  {
    id: "timing",
    purposes: "individual",
    question: "予定の時期はいつ頃ですか。",
    options: ["3か月以内", "半年以内", "1年以内", "未定"],
    note: (a) =>
      a === "未定"
        ? "多くの制度は、契約・着工・購入の前に申請が必要です。動く前に条件を確認してください。"
        : `${a}なら、今の時点で申請の順序を確認する必要があります。多くの制度は、契約・着工・購入の前に申請が必要です。`,
  },
];

function detectAudience(text: string): Audience | undefined {
  if (/事業者|法人|会社|経営|店舗|自営|個人事業|社長|弊社|うちの店/.test(text)) return "business";
  if (/個人|家庭|家族|自分/.test(text)) return "individual";
  return undefined;
}

function detectPurpose(text: string, audience?: Audience): string | undefined {
  const pool = audience ? [...purposesFor(audience), ...purposes.filter((p) => p.audience !== audience)] : purposes;
  let best: { id: string; score: number } | undefined;
  for (const p of pool) {
    let score = text.includes(p.label) ? 3 : 0;
    for (const part of p.label.split("・")) if (text.includes(part)) score += 2;
    for (const k of p.keywords) if (text.includes(k)) score += 1;
    if (score > 0 && (!best || score > best.score)) best = { id: p.id, score };
  }
  return best?.id;
}

const nextFollowup = (s: ChatState) =>
  FOLLOWUPS.find(
    (f) =>
      !(s.answers && f.id in s.answers) &&
      (Array.isArray(f.purposes) ? f.purposes.includes(s.purpose!) : f.purposes === s.audience),
  );

/** 営業型の応答を作る。目的が分かった時点から、毎ターン必ず制度カードを返す。 */
export function reply(text: string, prev: ChatState = {}): ChatReply {
  const s: ChatState = { ...prev, answers: { ...prev.answers } };
  const msgs: string[] = [];
  const t = text.trim();

  // 1. 直前の質問への回答
  const pending = FOLLOWUPS.find((f) => f.id === s.pending);
  s.pending = undefined;
  if (pending) {
    const a = pending.options.find((o) => t === o || t.includes(o));
    if (a) {
      s.answers![pending.id] = a;
      msgs.push(pending.note(a));
    }
  }

  // 2. 入力の解釈（地域・対象者・目的）
  const aud = detectAudience(t);
  if (aud && aud !== s.audience) {
    s.audience = aud;
    if (s.purpose && purposeById(s.purpose)?.audience !== aud) s.purpose = undefined;
  }
  const pref = detectPref(t);
  if (pref && pref !== s.pref) {
    s.pref = pref;
    s.city = undefined;
  }
  const cities = detectCities(t, s.pref);
  let cityChoices: string[] = [];
  if (cities.length === 1) {
    s.pref = cities[0].pref;
    s.city = cities[0].name;
  } else if (cities.length > 1) {
    cityChoices = cities.slice(0, 6).map((c) => `${c.pref}${c.name}`);
  }
  const purpose = detectPurpose(t, s.audience);
  if (purpose) {
    s.purpose = purpose;
    s.audience = purposeById(purpose)!.audience;
  }

  const place = s.city ? `${s.pref}${s.city}` : s.pref;

  // 3. 目的が未定: 選択肢を出す
  if (!s.purpose) {
    if (!s.audience) {
      msgs.push(place ? `${place}ですね。` : "使える補助金・助成金を一緒に探します。");
      msgs.push("どちらの立場で探しますか。");
      return { state: s, messages: msgs, cards: [], quick: ["個人", "事業者"], offers: [], askContact: false };
    }
    msgs.push(place ? `${place}ですね。何に使う制度を探しますか。` : "何に使う制度を探しますか。近いものを選んでください。");
    return { state: s, messages: msgs, cards: [], quick: purposesFor(s.audience).map((p) => p.label), offers: [], askContact: false };
  }

  // 4. 目的が確定: 必ず制度カードを返す
  const label = purposeById(s.purpose)!.label;
  const res = searchPrograms({ audience: s.audience!, purpose: s.purpose, pref: s.pref, city: s.city });
  const out: ChatReply = { state: s, messages: msgs, cards: res.all, quick: [], offers: offersFor(s.purpose), askContact: false };

  if (cityChoices.length) {
    msgs.push("同じ名前の市区町村が複数あります。どちらですか。");
    out.quick = cityChoices;
    return out;
  }

  if (!place) {
    msgs.push(`「${label}」で、全国どこでも使える制度が${res.national.length}件あります。`);
    msgs.push("お住まい（事業者は所在地）の都道府県か市区町村を教えてください。地域独自の制度も調べます。");
    return out;
  }

  const key = `${place}|${s.purpose}`;
  if (res.local.length === 0) {
    if (s.requested !== key) {
      s.requested = key;
      out.research = { audience: s.audience!, pref: s.pref!, city: s.city, purpose: s.purpose };
      msgs.push(`${place}で「${label}」に使える制度です。まず全国共通の${res.national.length}件を出します。`);
      msgs.push(`${place}独自の制度は、まだ調査が済んでいません。調査リストに登録しました。連絡先を残すと、見つかった時点で知らせます。`);
      out.askContact = true;
    }
  } else if (s.requested !== key) {
    s.requested = key;
    msgs.push(`${place}で「${label}」に使える制度が${res.all.length}件あります。`);
  }

  const f = nextFollowup(s);
  if (f) {
    s.pending = f.id;
    msgs.push(f.question);
    out.quick = f.options;
  } else {
    msgs.push(`窓口では次のように聞くと早く進みます。「${place}で${label}に使える補助金・助成金はありますか。申請は契約や着工の前に必要ですか。」`);
    msgs.push("ほかの目的でも探せます。");
    out.quick = purposesFor(s.audience!).filter((p) => p.id !== s.purpose).slice(0, 4).map((p) => p.label);
  }
  return out;
}
