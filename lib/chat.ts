import { offersFor, purposeById, purposes, purposesFor, REGION_QUICK, searchPrograms } from "./catalog.ts";
import { detectCities, detectPref, municipalities, prefNames } from "./region.ts";
import type { Audience, Offer, Program } from "./types.ts";
import { judge, STAT_LABEL } from "./status.ts";
import { isProgramPage } from "./index.ts";
import { GOAL_LABEL, GOALS, SIZE_OPTIONS, sizeFits, text } from "./goals.ts";

export type ChatState = {
  audience?: Audience;
  pref?: string;
  city?: string;
  purpose?: string;
  answers?: Record<string, string>;
  topic?: string; // 自由入力で指定された設備など。許可した語だけを保持する
  pending?: string; // 直前に聞いた質問のID
  requested?: string; // 調査依頼を登録済みの「地域×目的」
};

export type ChatReply = {
  state: ChatState;
  messages: string[];
  cards: Program[];
  quick: string[];
  referenceOnly?: boolean;
  quickLabel?: string;
  offers: Offer[];
  showOffers?: boolean;
  askContact: boolean;
  research?: { audience: Audience; pref: string; city?: string; purpose: string };
};

/** filter は答えに合う補助金だけを残す。 */
type Followup = { id: string; purposes: string[] | "business"; question: string; options: string[]; note: (answer: string) => string; filter?: (answer: string, p: Program) => boolean };

const goalFollowups: Followup[] = Object.entries(GOALS).map(([pid, g]) => ({
  id: `goal_${pid}`,
  purposes: [pid],
  question: GOAL_LABEL[pid],
  options: [...Object.keys(g), "まだ決めていない"],
  note: (a) => (a === "まだ決めていない" ? "目的に合う補助金をすべて出します。" : `「${a}」に合う補助金に絞ります。`),
  filter: (a, p) => (g[a] ? g[a].test(text(p)) : true),
}));

const FOLLOWUPS: Followup[] = [
  {
    id: "care_place",
    purposes: ["care"],
    question: "入居先・介護の形はどれに近いですか。",
    options: ["特別養護老人ホーム", "介護老人保健施設", "有料老人ホーム", "自宅で介護", "まだ決めていない"],
    note: (a) =>
      a === "有料老人ホーム"
        ? "有料老人ホームは、食費・居住費の軽減（補足給付）の対象外です。高額介護サービス費の対象になるかは、介護サービスの自己負担額などで変わります。"
        : a === "自宅で介護"
          ? "自宅の改修は、介護保険の住宅改修費を使えます。着工前の申請が条件です。"
          : a === "まだ決めていない"
            ? "施設の種類で使える軽減のしくみが変わります。特養・老健は食費と居住費の軽減があり、有料老人ホームにはありません。"
            : `${a}は、食費・居住費の軽減（補足給付）の対象施設です。所得と預貯金の要件を市区町村で確認してください。`,
  },
  ...goalFollowups,
  {
    id: "biz_size",
    purposes: "business",
    question: "従業員数はどれに近いですか。",
    options: [...SIZE_OPTIONS, "わからない"],
    note: (a) => a === "わからない" ? "従業員数を指定せずに探します。" : `従業員数は「${a}」ですね。制度によって対象の業種や規模が異なります。`,
    filter: sizeFits,
  },
  {
    id: "timing",
    // 契約や着工の時期が受給を左右する目的にだけ聞く。
    purposes: ["moving", "housing_new", "reform"],
    question: "予定の時期はいつ頃ですか。",
    options: ["3か月以内", "半年以内", "1年以内", "未定"],
    note: (a) =>
      a === "未定"
        ? "多くの補助金は、契約・着工・購入の前に申請が必要です。動く前に条件を確認してください。"
        : `${a}なら、今の時点で申請の順序を確認する必要があります。多くの補助金は、契約・着工・購入の前に申請が必要です。`,
  },
];

const NEXT = { steps: "申請の順番を知りたい", notify: "締切前に知らせてほしい", quote: "見積もり・紹介を頼みたい", other: "ほかの目的で探す" } as const;

// 大分類まで戻すと、店舗の空調を探す人に鉄道・航空の補助金を提案してしまう。
const TOPIC_PURPOSES = ["energy", "equipment", "reform"];
const TOPICS = [
  { label: "エアコン", rx: /エアコン|空調|冷暖房/ },
  { label: "太陽光", rx: /太陽光/ },
  { label: "蓄電池", rx: /蓄電池/ },
  { label: "給湯器", rx: /給湯器|エコキュート/ },
];

function applies(f: Followup, s: ChatState) {
  return !!s.purpose && (Array.isArray(f.purposes) ? f.purposes.includes(s.purpose) : f.purposes === s.audience);
}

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
  if (s.purpose && TOPIC_PURPOSES.includes(s.purpose) && typeof r.topic === "string" && TOPICS.some((item) => item.label === r.topic)) s.topic = r.topic;
  s.answers = {};
  if (r.answers && typeof r.answers === "object") {
    for (const f of FOLLOWUPS) {
      const a = (r.answers as Record<string, unknown>)[f.id];
      const relevant = f.id === "biz_size" ? s.audience === "business" : applies(f, s);
      if (relevant && typeof a === "string" && f.options.includes(a)) s.answers[f.id] = a;
    }
  }
  if (typeof r.pending === "string" && FOLLOWUPS.some((f) => f.id === r.pending && applies(f, s))) s.pending = r.pending;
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
  // 「窓口を教えて」を窓の改修に誤分類しない。
  text = text.replaceAll("窓口", "");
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

/** 受付判定は検索一覧と共通。終了分を外し、状況が不明な候補は後ろに回す。 */
function narrow(res: ReturnType<typeof searchPrograms>, s: ChatState, msgs: string[], today: string, answered?: string) {
  const names = new Set<string>();
  const unknown = new Set<string>();
  let all = res.all.filter((p) => {
    const { stat } = judge(p, today);
    if (stat === "ended" || !isProgramPage(p)) return false;
    if (s.answers?.care_place === "有料老人ホーム" && (p.id === "hosoku-kyufu" || /補足給付|特定入所者介護サービス費/.test(p.name))) return false;
    if (stat === "unknown") unknown.add(p.id);
    return true;
  }).sort((a, b) => Number(unknown.has(a.id)) - Number(unknown.has(b.id)))
    .filter((p) => !names.has(p.name) && names.add(p.name));

  const topic = TOPICS.find((item) => item.label === s.topic);
  if (topic) all = all.filter((p) => topic.rx.test(text(p)));
  for (const f of FOLLOWUPS) {
    const a = s.answers?.[f.id];
    if (!a || !f.filter || !applies(f, s)) continue;
    const before = all.length;
    all = all.filter((p) => f.filter!(a, p));
    if (f.id === answered && all.length && all.length < before) msgs.push(`${before}件から${all.length}件に絞りました。`);
  }
  return rankByAnswers(all, s.answers);
}

const nextFollowup = (s: ChatState) => FOLLOWUPS.find((f) => !s.answers?.[f.id] && applies(f, s));

function followupAnswer(f: Followup, value: string) {
  // ボタンの値は全角括弧などを含む正式な選択肢を保持する。
  if (f.options.includes(value)) return value;
  const normalized = value.normalize("NFKC").replace(/[~～]/g, "〜").replace(/[ヶカ箇]月/g, "か月");
  if (f.id === "biz_size") {
    // 「15人以下」に「5人以下」が含まれても、5人以下とは判断しない。
    if (f.options.includes(normalized)) return normalized;
    if (/^(自分だけ|一人|ひとり|従業員なし|いません)(です)?[。.]?$/.test(normalized)) return SIZE_OPTIONS[0];
    const count = normalized.match(/^(?:従業員(?:数)?(?:は|が)?)?\s*(\d{1,6})\s*(?:人|名)?(?:です|います)?[。.]?$/);
    if (!count) return;
    return SIZE_OPTIONS[Number(count[1]) <= 5 ? 0 : Number(count[1]) <= 20 ? 1 : 2];
  }
  if (/^(?:未定|まだ決めていない|わからない)$/.test(normalized)) return f.options.at(-1);
  return f.options.find((o) => normalized.includes(o.normalize("NFKC")));
}

function deadlineLabel(p: Program, today: string) {
  const { stat } = judge(p, today);
  if (stat === "standing") return "常設の制度です。個別の申請期限は窓口で確認してください。";
  if (stat === "unknown") return "受付状況と申請期限を確認できていません。";
  const dates = (p.conditionalDeadlines ?? []).filter((c) => c.deadline >= today).map((c) => `${c.condition}は${c.deadline}まで`);
  if (p.deadline && p.deadline >= today) dates.unshift(`${p.deadline}まで`);
  return `${STAT_LABEL[stat]}（${dates.join("、") || "締切は公式ページで確認してください"}）`;
}

/** 絞り込みの途中でも、表示中の候補についての質問を先に受け付ける。 */
function answerQuestion(t: string, out: ChatReply, today: string): boolean {
  const top = out.cards.slice(0, 3);
  const describe = (getValue: (p: Program) => string) => top.map((p) => `「${p.name}」${getValue(p)}`).join("\n");
  const declined = /不要|いらない|要らない|しない|やめ|必要ない|希望しません/.test(t);
  const amount = /金額|いくら|上限|何円/.test(t);
  const deadline = /締め?切り?|期限|いつまで|申請期間|受付期間/.test(t);
  if (!declined && /知らせて|通知して|通知を希望|通知を受け取りたい|メールで教えて/.test(t)) {
    out.askContact = true;
    out.messages.push("通知を希望する場合はメールアドレスを登録してください。");
  } else if (amount || deadline) {
    out.messages.push(describe((p) =>
      (amount ? `\n${p.amountText || "金額は確認できていません。"}` : "") +
      (deadline ? `\n${deadlineLabel(p, today)}` : "")));
  } else if (/順番|手順|流れ|どうやって|申請方法|申請したい|窓口/.test(t)) {
    const steps = out.state.purpose === "care"
      ? "利用中のサービスや入居先を窓口に伝え、対象要件と必要書類を確認して申請してください。"
      : "対象要件と必要書類を確認して、各窓口に申請してください。";
    const beforeWork = ["equipment", "energy", "housing_new", "reform", "it"].includes(out.state.purpose ?? "")
      ? "工事や購入では交付決定前の契約が対象外になる場合があります。" : "";
    out.messages.push(steps + beforeWork, describe((p) => `の窓口は${p.window || p.agency}です。`));
  } else if (!declined && (t === NEXT.quote || /見積(?:もり|り)?(?:を)?(?:頼|取|依頼|お願|希望|ほし|欲し)|(?:業者|専門家|施設)を?紹介して/.test(t))) {
    out.showOffers = out.offers.length > 0;
    out.messages.push(out.offers.length ? "「費用を確認する」から希望を選んでください。" : "この目的で紹介できる提携先はまだありません。");
  } else {
    return false;
  }
  return true;
}

export function reply(text: string, prev: unknown = {}): ChatReply {
  const s = sanitizeState(prev);
  const msgs: string[] = [];
  const t = text.trim();
  const previousPurpose = s.purpose;

  // 1. 直前の質問への回答
  const sizeQuestion = FOLLOWUPS.find((f) => f.id === "biz_size")!;
  const pending = FOLLOWUPS.find((f) => f.id === s.pending);
  // 質問を省いた場合でも、従業員数だけを後から伝えられる。
  const directSize = !pending && s.audience === "business" && /人|名|自分だけ|ひとり|従業員なし/.test(t)
    ? followupAnswer(sizeQuestion, t) : undefined;
  let answeredId: string | undefined;
  s.pending = undefined;
  let answered = false;
  if (pending || directSize) {
    const field = pending ?? sizeQuestion;
    const a = directSize ?? followupAnswer(field, t);
    if (a) {
      s.answers![field.id] = a;
      answeredId = field.id;
      msgs.push(field.note(a));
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
  if (pref && (pref !== s.pref || t === pref)) {
    s.pref = pref;
    s.city = undefined;
  }
  if (s.pref && /[都道府県](?:内)?(?:の)?(?:全域|全体)/.test(t)) s.city = undefined;
  let cities = detectCities(t, pref);
  if (!pref && s.pref && cities.length !== 1) {
    const local = detectCities(t, s.pref);
    if (local.length) cities = local;
  }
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
  }
  if (previousPurpose !== s.purpose) {
    // 目的を初めて選ぶ前に聞いた人数は有効。別目的への切り替えでは回答を破棄する。
    const size = !previousPurpose && s.audience === "business" && s.answers?.biz_size;
    s.answers = size ? { biz_size: size } : {};
    s.requested = undefined;
    s.topic = undefined;
  }
  // 事業の説明に人数が含まれる場合や、別の質問の途中で人数を答えた場合も拾う。
  if (s.audience === "business" && answeredId !== "biz_size") {
    const size = sizeQuestion;
    const inline = t.match(/従業員(?:数)?(?:は|が)?\s*[0-9０-９]+\s*(?:人|名)(?!以下|以上|未満)/);
    const answer = inline || /人|名/.test(t) ? followupAnswer(size, inline?.[0] ?? t) : undefined;
    if (answer) {
      s.answers!.biz_size = answer;
      answeredId = size.id;
      msgs.push(size.note(answer));
      answered = true;
    }
  }
  if (s.purpose === "care" && !answered) {
    const care = FOLLOWUPS.find((f) => f.id === "care_place")!;
    const answer = care.options.find((o) => o !== "まだ決めていない" && t.includes(o));
    if (answer && answer !== s.answers!.care_place) {
      s.answers!.care_place = answer;
      msgs.push(care.note(answer));
    }
  }
  if (s.purpose && TOPIC_PURPOSES.includes(s.purpose) && (!answered || answeredId === "biz_size")) {
    const topics = TOPICS.filter((item) => item.rx.test(t));
    if (topics.length === 1) s.topic = topics[0].label;
    else if (purpose) s.topic = undefined;
  }

  const place = s.city ? `${s.pref}${s.city}` : s.pref;

  // 3. 地域や目的が未定なら選択肢を出す
  if (cityChoices.length) {
    msgs.push("同じ名前の市区町村が複数あります。どちらですか。");
    return { state: s, messages: msgs, cards: [], quick: cityChoices, offers: [], askContact: false };
  }
  if (!s.purpose) {
    if (!place) {
      // 地域を最初に聞く。地域で出せる補助金が変わるため。
      msgs.push("まず、お住まい（事業者の方は事業所）の都道府県か市区町村を教えてください。");
      return { state: s, messages: msgs, cards: [], quick: REGION_QUICK, offers: [], askContact: false };
    }
    if (!s.audience) {
      msgs.push(`${place}ですね。どちらの立場で探しますか。`);
      return { state: s, messages: msgs, cards: [], quick: ["個人", "事業者"], offers: [], askContact: false };
    }
    msgs.push(`${place}ですね。何に使う補助金を探しますか。`);
    return { state: s, messages: msgs, cards: [], quick: purposesFor(s.audience).map((p) => p.label), offers: [], askContact: false };
  }

  // 4. 検索結果・件数・質問への回答に同じ候補を使う。
  const label = s.topic ?? purposeById(s.purpose)!.label;
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const cards = narrow(searchPrograms({ audience: s.audience!, purpose: s.purpose, pref: s.pref, city: s.city }), s, msgs, today, answeredId);
  const out: ChatReply = { state: s, messages: msgs, cards, quick: [], offers: offersFor(s.purpose), askContact: false };
  const referenceOnly = cards.length > 0 && cards.every((p) => judge(p, today).stat === "unknown");
  if (referenceOnly) out.referenceOnly = true;

  if (!place) {
    if (cards.length) answerQuestion(t, out, today);
    if (referenceOnly) msgs.push(`「${label}」に関連する全国の参考情報が${cards.length}件あります。受付状況は未確認です。`);
    else if (cards.length) msgs.push(`「${label}」に関連する全国の制度は${cards.length}件です。`);
    msgs.push(s.audience === "business" ? "事業所の都道府県か市区町村を教えてください。" : "お住まいの都道府県か市区町村を教えてください。");
    out.quick = REGION_QUICK;
    return out;
  }

  const key = [place, s.purpose, s.topic].filter(Boolean).join("|");
  const first = s.requested !== key;
  if (first) {
    s.requested = key;
    const local = cards.filter((p) => p.level !== "national").length;
    if (!local) out.research = { audience: s.audience!, pref: s.pref!, city: s.city, purpose: s.purpose };
    if (referenceOnly) {
      msgs.push(`${place}で「${label}」の申請を現在受け付けている制度は確認できませんでした。${local ? "" : "全国の"}参考情報が${cards.length}件あります。`);
    } else if (cards.length) {
      const detail = local ? `うち地域の制度は${local}件です。` : "地域独自の制度が見つからないため、全国の候補を表示します。";
      msgs.push(`${place}で「${label}」に関連する候補は${cards.length}件です。${detail}`);
    }
  }
  if (!cards.length) {
    msgs.push(`${place}で「${label}」の条件に合う候補が見つかりません。地域や目的を変えて探せます。`);
    out.quick = [NEXT.other];
    out.offers = [];
    return out;
  }
  const responded = answerQuestion(t, out, today);

  // 該当が0件の選択肢は出さない。選べる答えが1つ以下の質問は飛ばす。
  let f = nextFollowup(s);
  while (f?.id.startsWith("goal_")) {
    const opts = f.options.filter((o) => o === "まだ決めていない" || cards.some((p) => f!.filter!(o, p)));
    if (opts.length > 2) {
      out.quick = opts;
      break;
    }
    s.answers![f.id] = "まだ決めていない";
    f = nextFollowup(s);
  }
  if (f?.id === "biz_size" && referenceOnly && cards.every((p) => !p.source && !p.verifiedAt && /^https?:\/\/[^/]+\/?$/.test(p.officialUrl))) {
    // 所管サイトのトップにしかリンクしていない一般案内だけなら、人数は聞かない。
    f = undefined;
  }
  if (f) {
    s.pending = f.id;
    if (!answered && !responded && !first && pending?.id === f.id && !msgs.length) {
      msgs.push("入力を選択肢に結び付けられませんでした。下のボタンから近い回答を選んでください。別の目的で探す場合は「ほかの目的で探す」と入力できます。");
    }
    if (pending?.id === f.id && !first) {
      out.quickLabel = f.id === "biz_size" ? "従業員数で絞り込む" : "条件を選んで絞り込む";
    } else {
      msgs.push(f.question);
    }
    if (!f.id.startsWith("goal_")) out.quick = f.options;
    return out;
  }

  // 5. 絞り込みが済んだ後の次の行動
  if (referenceOnly) {
    if (!msgs.length) msgs.push("受付状況は未確認です。別の地域や目的を入力して探せます。");
    out.quick = [NEXT.steps, NEXT.other];
    return out;
  }
  if (!responded && !first && !answered) {
    const known = [`地域: ${place}`, `目的: ${label}`, ...Object.values(s.answers ?? {})].join(" / ");
    msgs.push(`いま分かっていること: ${known}。候補は${cards.length}件です。次にやることを選んでください。`);
  } else if (!responded) {
    msgs.push("次にやることを選んでください。");
  }
  out.quick = [NEXT.steps, NEXT.notify, ...(out.offers.length ? [NEXT.quote] : []), NEXT.other];
  return out;
}

// 回答に合う補助金を先に並べる（例: 施設に入る人に補聴器の助成を先に出さない）
const ANSWER_RX: Record<string, RegExp> = {
  特別養護老人ホーム: /施設|入所|介護サービス費|補足給付|高額介護|合算/,
  介護老人保健施設: /施設|入所|介護サービス費|補足給付|高額介護|合算/,
  有料老人ホーム: /介護サービス費|高額介護|合算|入居|施設/,
  自宅で介護: /住宅改修|改修|介護用品|おむつ|在宅|手すり/,
};
function rankByAnswers(list: Program[], answers?: Record<string, string>): Program[] {
  const rxs = Object.values(answers ?? {}).map((a) => ANSWER_RX[a]).filter(Boolean);
  if (!rxs.length) return list;
  const hit = (p: Program) => rxs.some((rx) => rx.test(text(p)));
  // 入居先が確定している場合に自宅の改修や補聴器の給付額を案内しない。
  if (answers?.care_place === "有料老人ホーム") return list.filter(hit);
  return [...list.filter(hit), ...list.filter((p) => !hit(p))];
}
