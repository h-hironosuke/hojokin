import { offersFor, purposeById, purposes, purposesFor, REGION_QUICK, searchPrograms } from "./catalog.ts";
import { detectCities, detectPref, municipalities, prefNames } from "./region.ts";
import type { Audience, Offer, Program } from "./types.ts";
import { amountLabel } from "./amount.ts";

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

/** filter は答えに合う補助金だけを残す。全部落ちるときは絞らない。 */
type Followup = { id: string; purposes: string[] | "business"; question: string; options: string[]; note: (answer: string) => string; filter?: (answer: string, p: Program) => boolean };

const text = (p: Program) => `${p.name} ${p.summary ?? ""}`;
// 「やりたいこと」ごとに、名前と要約で照合する語
const GOALS: Record<string, Record<string, RegExp>> = {
  employment: {
    "正社員を新しく採用したい": /採用|雇入|雇い入|トライアル|中途|特定求職者|地域雇用|就職困難|若者|UIJ/,
    "パート・有期を正社員にしたい": /キャリアアップ|正社員化|正規雇用|無期/,
    "賃上げしたい": /賃上げ|賃金|業務改善|最低賃金|処遇改善/,
    "社員に研修を受けさせたい": /研修|人材開発|教育訓練|リスキリング|スキルアップ|育成|人材育成/,
    "休み・働き方を整えたい": /働き方|労働時間|年休|インターバル|テレワーク|雇用管理|雇用環境|受動喫煙/,
    "育児・介護と両立させたい": /両立|育児|介護離職|出生時|育休/,
    "高年齢者・障害者を雇いたい": /65歳|高年齢|障害|難病|発達障害/,
  },
  equipment: {
    "機械・設備を入れたい": /設備|機械|機器|導入|省力化|ものづくり/,
    "店舗・建物を改装したい": /店舗|改装|改修|空き店舗|リフォーム|施設/,
    "省エネ・脱炭素の設備": /省エネ|脱炭素|太陽光|蓄電|LED|高効率|再エネ/,
  },
  it: {
    "会計・受発注などのソフト": /IT導入|ソフト|クラウド|会計|受発注|インボイス/,
    "キャッシュレス・EC": /キャッシュレス|EC|ネット販売|通販|オンライン/,
    "DX・業務のデジタル化": /DX|デジタル|システム|IoT|AI/,
  },
  sales: {
    "展示会・商談会に出る": /展示会|商談|見本市/,
    "海外に売りたい": /海外|輸出|インバウンド|外国/,
    "広告・チラシ・HP": /広告|チラシ|ホームページ|HP|販路開拓|持続化/,
  },
  startup: {
    "これから創業する": /創業|起業|開業|スタートアップ/,
    "事業を引き継ぐ": /事業承継|引継|M&A|後継/,
  },
};
const GOAL_LABEL: Record<string, string> = { employment: "人について、やりたいことはどれですか。", equipment: "何に使いたいですか。", it: "どんなITを入れたいですか。", sales: "販路の広げ方はどれですか。", startup: "どちらに近いですか。" };
const goalFollowups: Followup[] = Object.entries(GOALS).map(([pid, g]) => ({
  id: `goal_${pid}`,
  purposes: [pid],
  question: GOAL_LABEL[pid],
  options: [...Object.keys(g), "まだ決めていない"],
  note: (a) => (a === "まだ決めていない" ? "目的に合う補助金をすべて出します。" : `「${a}」に合う補助金に絞ります。`),
  filter: (a, p) => (g[a] ? g[a].test(text(p)) : true),
}));

const FOLLOWUPS: Followup[] = [
  ...goalFollowups,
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
            ? "施設の種類で使える軽減のしくみが変わります。特養・老健は食費と居住費の軽減があり、有料老人ホームにはありません。"
            : `${a}は、食費・居住費の軽減（補足給付）の対象施設です。所得と預貯金の要件を市区町村で確認してください。`,
  },
  {
    id: "biz_size",
    purposes: "business",
    question: "従業員数はどれに近いですか。",
    options: ["5人以下", "6〜20人", "21人以上"],
    note: (a) =>
      a === "5人以下"
        ? "小規模事業者向けの補助金（持続化補助金など）の対象になる規模です。"
        : a === "6〜20人"
          ? "持続化補助金は、製造業などは20人以下、商業・サービス業は5人以下が対象です。業種で判定が分かれます。"
          : "小規模事業者向けの補助金は対象外になる規模です。中小企業向けの設備投資・雇用系の補助金が中心になります。",
    filter: (a, p) => a !== "21人以上" || !/小規模事業者|持続化/.test(text(p)),
  },
  {
    id: "timing",
    // 契約や着工の時期が受給を左右する目的にだけ聞く。出産や医療には聞かない。
    purposes: ["care", "moving", "housing_new", "reform"],
    question: "予定の時期はいつ頃ですか。",
    options: ["3か月以内", "半年以内", "1年以内", "未定"],
    note: (a) =>
      a === "未定"
        ? "多くの補助金は、契約・着工・購入の前に申請が必要です。動く前に条件を確認してください。"
        : `${a}なら、今の時点で申請の順序を確認する必要があります。多くの補助金は、契約・着工・購入の前に申請が必要です。`,
  },
];

const NEXT = { steps: "申請の順番を知りたい", notify: "締切前に知らせてほしい", quote: "見積もり・紹介を頼みたい", other: "ほかの目的で探す" } as const;

/** 外から届いた状態を、定義済みの値だけに正規化する。 */
export function sanitizeState(raw: unknown): ChatState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s: ChatState = {};
  if (r.audience === "individual" || r.audience === "business") s.audience = r.audience;
  if (typeof r.pref === "string" && prefNames.includes(r.pref)) s.pref = r.pref;
  if (s.pref && typeof r.city === "string" && municipalities.some((m) => m.pref === s.pref && m.name === r.city)) s.city = r.city;
  const p = typeof r.purpose === "string" ? purposeById(r.purpose) : undefined;
  if (p && (!s.audience || p.audience === s.audience)) {
    s.purpose = p.id;
    s.audience = p.audience;
  }
  s.answers = {};
  if (r.answers && typeof r.answers === "object") {
    for (const f of FOLLOWUPS) {
      const a = (r.answers as Record<string, unknown>)[f.id];
      if (typeof a === "string" && f.options.includes(a)) s.answers[f.id] = a;
    }
  }
  if (typeof r.pending === "string" && FOLLOWUPS.some((f) => f.id === r.pending)) s.pending = r.pending;
  if (typeof r.requested === "string" && r.requested.length <= 60) s.requested = r.requested;
  return s;
}

function detectAudience(text: string): Audience | undefined {
  if (/事業者|法人|会社|経営|店|自営|個人事業|社長|弊社|開業|起業|創業|従業員/.test(text)) return "business";
  if (/個人|家庭|家族|自分|自宅|親|子ども|こども/.test(text)) return "individual";
  return undefined;
}

/**
 * 目的を読み取る。対象者が分かっていれば、その対象者の目的を優先する。
 * 対象者がこの発言で明示された場合は、別の対象者の目的に切り替えない。
 */
function detectPurpose(text: string, audience: Audience | undefined, explicit: boolean): string | undefined {
  const score = (pool: typeof purposes) => {
    let best: { id: string; score: number } | undefined;
    for (const p of pool) {
      let n = text.includes(p.label) ? 3 : 0;
      for (const part of p.label.split("・")) if (text.includes(part)) n += 2;
      for (const k of p.keywords) if (text.includes(k)) n += 1;
      if (n > 0 && (!best || n > best.score)) best = { id: p.id, score: n };
    }
    return best?.id;
  };
  if (!audience) return score(purposes);
  return score(purposesFor(audience)) ?? (explicit ? undefined : score(purposes));
}

/** 答えた追加質問で候補を絞る。1件も残らない質問は使わず、そう伝える。 */
function narrow(res: ReturnType<typeof searchPrograms>, s: ChatState, msgs: string[], answered?: string) {
  const names = new Set<string>();
  // 同じ名前の補助金（手入力と自動収集の重複）は1件にまとめる
  let all = res.all.filter((p) => !names.has(p.name) && names.add(p.name));
  const before = all.length;
  for (const f of FOLLOWUPS) {
    const a = s.answers?.[f.id];
    if (!a || !f.filter) continue;
    const kept = all.filter((p) => f.filter!(a, p));
    if (kept.length) all = kept;
    else msgs.push(`「${a}」に合う補助金は、この条件ではまだ見つかっていません。目的に合う補助金をすべて出します。`);
  }
  if (answered && all.length < before) msgs.push(`${before}件から${all.length}件に絞りました。`);
  const ids = new Set(all.map((p) => p.id));
  return { ...res, all, local: res.local.filter((p) => ids.has(p.id)), national: res.national.filter((p) => ids.has(p.id)) };
}

const nextFollowup = (s: ChatState) =>
  FOLLOWUPS.find((f) => !(s.answers && f.id in s.answers) && (Array.isArray(f.purposes) ? f.purposes.includes(s.purpose!) : f.purposes === s.audience));

/** 営業型の応答を作る。目的が分かった時点から、毎ターン必ず補助金カードを返す。 */
export function reply(text: string, prev: unknown = {}): ChatReply {
  const s = sanitizeState(prev);
  const msgs: string[] = [];
  const t = text.trim();

  // 1. 直前の質問への回答
  const pending = FOLLOWUPS.find((f) => f.id === s.pending);
  let answeredId: string | undefined;
  s.pending = undefined;
  let answered = false;
  if (pending) {
    const a = pending.options.find((o) => t === o || t.includes(o));
    if (a) {
      s.answers![pending.id] = a;
      answeredId = pending.id;
      msgs.push(pending.note(a));
      answered = true;
    }
  }
  if (t === NEXT.other) s.purpose = undefined;

  // 2. 入力の解釈（対象者・地域・目的）
  const aud = answered ? undefined : detectAudience(t);
  if (aud && aud !== s.audience) {
    s.audience = aud;
    if (s.purpose && purposeById(s.purpose)?.audience !== aud) s.purpose = undefined;
  }
  const pref = detectPref(t);
  if (pref && pref !== s.pref) {
    s.pref = pref;
    s.city = undefined;
  }
  const cities = answered ? [] : detectCities(t, pref ?? (detectCities(t).length ? undefined : s.pref));
  let cityChoices: string[] = [];
  if (cities.length === 1) {
    s.pref = cities[0].pref;
    s.city = cities[0].name;
  } else if (cities.length > 1) {
    cityChoices = cities.slice(0, 12).map((c) => `${c.pref}${c.name}`);
  }
  const purpose = answered ? undefined : detectPurpose(t, s.audience, !!aud);
  if (purpose && purpose !== s.purpose) {
    s.purpose = purpose;
    s.audience = purposeById(purpose)!.audience;
    s.requested = undefined;
  }

  const place = s.city ? `${s.pref}${s.city}` : s.pref;

  // 3. 目的が未定: 選択肢を出す
  if (!s.purpose) {
    if (cityChoices.length) {
      msgs.push("同じ名前の市区町村が複数あります。どちらですか。");
      return { state: s, messages: msgs, cards: [], quick: cityChoices, offers: [], askContact: false };
    }
    if (!place) {
      // 地域を最初に聞く。地域で出せる補助金が変わるため。
      msgs.push("まず、お住まい（事業者の方は事業所）の都道府県か市区町村を教えてください。");
      return { state: s, messages: msgs, cards: [], quick: REGION_QUICK, offers: [], askContact: false };
    }
    if (!s.audience) {
      msgs.push(`${place}ですね。どちらの立場で探しますか。`);
      return { state: s, messages: msgs, cards: [], quick: ["個人", "事業者"], offers: [], askContact: false };
    }
    msgs.push(place ? `${place}ですね。何に使う補助金を探しますか。` : "何に使う補助金を探しますか。近いものを選んでください。");
    return { state: s, messages: msgs, cards: [], quick: purposesFor(s.audience).map((p) => p.label), offers: [], askContact: false };
  }

  // 4. 目的が確定: 必ず制度カードを返す
  const label = purposeById(s.purpose)!.label;
  const res = narrow(searchPrograms({ audience: s.audience!, purpose: s.purpose, pref: s.pref, city: s.city }), s, msgs, answeredId);
  const out: ChatReply = { state: s, messages: msgs, cards: res.all, quick: [], offers: offersFor(s.purpose), askContact: false };

  if (cityChoices.length) {
    msgs.push("同じ名前の市区町村が複数あります。どちらですか。");
    out.quick = cityChoices;
    return out;
  }
  if (!place) {
    msgs.push(`「${label}」で、全国どこでも使える補助金が${res.national.length}件あります。`);
    msgs.push(s.audience === "business" ? "事業所の都道府県か市区町村を教えてください。地域独自の補助金も調べます。" : "お住まいの都道府県か市区町村を教えてください。地域独自の補助金も調べます。");
    return out;
  }

  // 地域と目的がそろった最初のターン: 件数を伝え、連絡先を聞く
  const key = `${place}|${s.purpose}`;
  const first = s.requested !== key;
  if (first) {
    s.requested = key;
    out.askContact = true;
    if (res.local.length === 0) {
      out.research = { audience: s.audience!, pref: s.pref!, city: s.city, purpose: s.purpose };
      msgs.push(`${place}で「${label}」に使える補助金です。まず全国共通の${res.national.length}件を出します。`);
      msgs.push(`${place}独自の補助金は、まだ調査が済んでいません。調査リストに登録しました。連絡先を残すと、見つかった時点で知らせます。`);
    } else {
      msgs.push(`${place}で「${label}」に使える補助金が${res.all.length}件あります。うち${res.local.length}件は地域の補助金です。`);
      msgs.push("連絡先を残すと、締切が近づいた補助金を知らせます。");
    }
  }

  const f = nextFollowup(s);
  if (f) {
    s.pending = f.id;
    msgs.push(f.question);
    out.quick = f.options;
    return out;
  }

  // 5. 絞り込みが済んだ後: 次の行動を選ばせる。同じ文を繰り返さない。
  const top = res.all.filter((p) => p.status !== "ended").slice(0, 3);
  if (/順番|手順|流れ|どうやって|申請/.test(t)) {
    msgs.push("申請は次の順で進めます。①対象になるか窓口で確認 ②見積もりや必要書類をそろえる ③申請 ④交付決定の後に契約・着工・購入 ⑤完了の報告と受け取り。多くの補助金は、決定の前に契約すると対象外になります。");
    msgs.push(top.map((p) => `「${p.name}」の窓口: ${p.window}`).join("\n"));
  } else if (/締切|知らせ|通知|メール|連絡/.test(t)) {
    msgs.push("下の欄にメールアドレスを入れてください。締切が近づいた補助金と、この地域で新しく見つかった補助金を知らせます。");
    out.askContact = true;
  } else if (/見積|紹介|業者|費用|相場/.test(t)) {
    msgs.push(out.offers.length ? "下の「費用を確認する」から希望を選んでください。補助金の多くは、申請の時点で見積書が必要です。" : "この目的は、紹介できる提携先がまだありません。窓口への相談を先に進めてください。");
  } else if (/金額|いくら|もらえる|上限/.test(t)) {
    msgs.push(top.map((p) => `「${p.name}」: ${amountLabel(p)}`).join("\n"));
    msgs.push("実際の金額は、所得・工事内容・事業規模で変わります。窓口で条件を確認してください。");
  } else if (!first && !answered) {
    const known = [`地域: ${place}`, `目的: ${label}`, ...Object.values(s.answers ?? {})].join(" / ");
    msgs.push(`いま分かっていること: ${known}。該当する補助金は${res.all.length}件です。次にやることを選んでください。`);
  } else {
    msgs.push("ここまでの条件で絞り込みました。次にやることを選んでください。");
  }
  out.quick = [NEXT.steps, NEXT.notify, ...(out.offers.length ? [NEXT.quote] : []), NEXT.other];
  return out;
}
