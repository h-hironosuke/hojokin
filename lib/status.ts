// 受付状況の判定。根拠がなければ「受付状況不明」にする。締切が分からない制度を公募中や随時と扱わない。
import type { Program } from "./types.ts";

export type Stat = "open" | "upcoming" | "ended" | "unknown" | "standing";

export type Judgement = {
  stat: Stat;
  /** 判定の根拠（画面にそのまま出す） */
  basis: string;
  /** 人ごとの申請期限 */
  rolling?: string;
};

/** 法令に基づく常設の給付。年度ごとの募集期間がない（期限は個人ごとの申請期限）。 */
export const STANDING_IDS = new Set([
  "kaigo-jutaku-kaishu",
  "kogaku-kaigo",
  "hosoku-kyufu",
  "kogaku-gassan",
  "kogaku-ryoyo",
  "shussan-ichijikin",
  "jido-teate",
  "ikukyu-kyufu",
  "jutaku-loan-genzei",
  "kyoiku-kunren",
  "jukyo-kakuho",
]);

const ENDED_NAME = /受付終了|募集終了|受付を終了|終了しました|締め切りました|予算.{0,6}(上限|達し)/;
const UPCOMING_NAME = /申請開始は|受付開始は|から受付|受付予定|募集予定/;

// 締切に見えて締切ではない日付の文脈（巡回処理の NOT_DEADLINE と同じ）。公式照合で見つかった誤りへの対策
const NOT_DEADLINE = /歳|満[0-9０-９]|達する|生まれ|出生|有効期限|有効期間|利用可能|使用でき|閉庁|休庁|年末年始|休業|更新|改正|変更|施行|適用|以降|保険証|受給者証|資格|治療|受診|診療|対象期間|事業期間|毎年|頃|ごろ/;
const STRONG_APP = /申請|受付|募集|申込|申し込|提出|締切|締め切|〆切|期限/;

/** 自動巡回の締切が、申請の締切として読める根拠を持っているか。 */
function deadlineTrusted(p: Program): boolean {
  if (p.checkedAt || p.source !== "crawl") return true;
  const b = p.basis ?? "";
  return STRONG_APP.test(b) && !NOT_DEADLINE.test(b);
}

const ymd = (d: string) => d.replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, (_, y, m, dd) => `${y}年${Number(m)}月${Number(dd)}日`);

function origin(p: Program): string {
  if (p.checkedAt) return `公式ページで確認（${ymd(p.checkedAt)}）`;
  if (p.source === "jgrants") return `Jグランツの受付期間（${p.fetchedAt ? ymd(p.fetchedAt) : "取得日不明"}取得）`;
  if (p.source === "crawl" || p.source === "mhlw") return `${p.agency}の公式ページから自動取得（${p.fetchedAt ? ymd(p.fetchedAt) : "取得日不明"}）`;
  return "手入力の情報";
}

// 条件付きの終了予告（「予算がなくなり次第終了」「終了する場合があります」）。終了の告知ではない
const COND_END = /次第|しましたら|したら|場合|可能性|ときは|時点で|際は|予定数|見込み/;
const EXAMPLE = /例[:：]|例えば|〈例〉|（例）/;
const END_NOTICE = /(受付|募集|申請|申込)[^。]{0,8}(終了しました|終了いたしました|締め切りました|締切りました|終了しています)|予算[^。]{0,8}(達しました|達したため)|受付を停止|募集を停止|をもって(受付|募集)?を?終了/;
const PERIOD_LABEL = /申請期間|受付期間|募集期間|申込期間|申請期限|受付期限|募集期限|提出期限|締切|締め切/;
const auto = (p: Program) => !p.checkedAt && p.source === "crawl";

// 人ごとに期限が決まる申請（「購入日の翌日から1年以内に申請」「治療終了日から60日以内」）
const N = "[0-9０-９一二三四五六七八九十]+\\s*(?:か月|ヶ月|ケ月|カ月|箇月|ヵ月|年|日)以内";
const ROLLING = new RegExp(`[^。、\\s]{1,24}?(?:日|月)(?:の翌日|の翌月|の属する月の翌月)?(?:から|より|以後)(?:起算して)?[、]?${N}(?:に|で)?[、]?(?:申請|提出|請求|申し込|申込)|(?:申請|提出|請求)(?:期限|期間)[^。]{0,30}?(?:日|月)(?:の翌日|の翌月)?(?:から|より|以後)(?:起算して)?[、]?${N}`);
const OLD_FY = /(?:令和\s*([0-9０-９]+|元)|平成[0-9０-９]+)\s*年度/g;

/** 人ごとの申請期限の記載。前の年度の記載だけのページは対象にしない。 */
export function rollingTerm(p: Pick<Program, "basis" | "rollingDeadline">, fyNow = 8): string | null {
  if (p.rollingDeadline) return p.rollingDeadline;
  const b = (p.basis ?? "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const m = ROLLING.exec(b);
  if (!m) return null;
  // 「令和8年2月20日までに申請」のように固定の日付が同じ文にあれば、人ごとの期限とは言えない
  const sentence = b.slice(Math.max(0, b.lastIndexOf("。", m.index) + 1), (b.indexOf("。", m.index + m[0].length) + 1 || b.length + 1) - 1);
  if (/(?:令和|平成)?\s*[0-9元]+\s*年\s*[0-9]+\s*月\s*[0-9]+\s*日/.test(sentence)) return null;
  const years = [...b.matchAll(OLD_FY)].map((x) => (x[1] === undefined ? 0 : x[1] === "元" ? 1 : Number(x[1])));
  if (years.length && Math.max(...years) < fyNow - 1) return null;
  return m[0].replace(/^[\s/|・、:：(（]*(?:は、|は)?/, "").replace(/^(?:申請期限|申請期間|提出期限)[は、：:\s]*/, "").trim();
}

export function judge(p: Program, today: string): Judgement {
  const src = origin(p);
  const fyNow = Number(today.slice(0, 4)) - (today.slice(5) >= "04-01" ? 2018 : 2019);
  const rolled = () => { const r = rollingTerm(p, fyNow); return r ? { stat: "open" as const, basis: `申請期限は人ごとに決まる: 「${r}」（${src}）`, rolling: r } : null; };
  if (p.status === "ended" && auto(p) && COND_END.test(p.basis ?? "") && !/終了しました|締め切りました|終了いたしました/.test(p.basis ?? ""))
    return rolled() ?? { stat: "unknown", basis: `終了の予告はあるが、終了したとは確認できない（${src}）` };
  if (p.deadline && p.deadline < today && auto(p) && (EXAMPLE.test(p.basis ?? "") || !deadlineTrusted(p)))
    return rolled() ?? { stat: "unknown", basis: `過去の日付はあるが、申請の締切と確認できない（${src}）` };
  // 自動取得の「公募終了」は、独立した根拠が2つそろったときだけ（受付中を終了と出す誤りを防ぐ）
  if (auto(p)) {
    const cond0 = (p.conditionalDeadlines ?? []).some((c) => c.deadline >= today);
    const b = p.basis ?? "";
    const last = p.deadline && p.deadline < today ? p.deadline : p.status === "ended" ? p.lastDeadline ?? p.deadline ?? null : null;
    const sig: string[] = [];
    if (END_NOTICE.test(b)) sig.push("終了の告知");
    if (last && last < today && deadlineTrusted(p) && PERIOD_LABEL.test(b)) sig.push(`申請の締切 ${ymd(last)} を過ぎている`);
    if (ENDED_NAME.test(p.name)) sig.push("題名に終了の表示");
    // 2つ目の根拠: 今年度の募集の話であること（年度の記載、または締切が今年度内）
    const fyStart = `${2018 + fyNow}-04-01`;
    const fyText = new RegExp(`令和\\s*(${fyNow}|${String.fromCharCode(0xff10 + fyNow)})\\s*年度|今年度|本年度`);
    if (sig.length && (p.fiscalYear === 2018 + fyNow || fyText.test(`${p.name} ${b}`) || (last != null && last >= fyStart))) sig.push("今年度の募集");
    if (!cond0 && (p.status === "ended" || last || sig.length)) {
      if (sig.length >= 2) return { stat: "ended", basis: `${sig.join("、")}（${src}）` };
      return (sig.includes("終了の告知") ? null : rolled()) ?? { stat: "unknown", basis: `終了の根拠が${sig.length ? `1つ（${sig[0]}）` : "確認できず"}で、終了と確定できない（${src}）` };
    }
  }
  if (p.status === "ended") return { stat: "ended", basis: p.basis ?? `受付終了と判定（${src}${p.lastDeadline ? `、締切 ${ymd(p.lastDeadline)}` : ""}）` };
  const cond = (p.conditionalDeadlines ?? []).filter((c) => c.deadline >= today);
  if (p.deadline && p.deadline < today && cond.length) return { stat: "open", basis: `${cond.map((c) => `${c.condition}は ${ymd(c.deadline)} まで`).join("、")}（${src}）` };
  if (p.deadline && p.deadline < today) return { stat: "ended", basis: `締切 ${ymd(p.deadline)} を過ぎている（${src}）` };
  if (ENDED_NAME.test(p.name)) return { stat: "ended", basis: `題名に受付終了の表示がある（${src}）` };
  if (p.startAt && p.startAt > today) return { stat: "upcoming", basis: `受付開始 ${ymd(p.startAt)}（${src}）` };
  if (UPCOMING_NAME.test(p.name)) return { stat: "upcoming", basis: `題名に受付開始前の表示がある（${src}）` };
  if (!p.deadline && p.status !== "upcoming") { const r = rolled(); if (r) return r; }
  if (p.status === "unknown") return { stat: "unknown", basis: p.basis ? `受付状況を判定できない: ${p.basis}（${src}）` : `締切・受付期間を確認できていない（${src}）` };
  if (p.deadline && !deadlineTrusted(p)) return { stat: "unknown", basis: `締切らしい日付はあるが、申請の締切と確認できない（${src}）` };
  if (p.deadline) return { stat: "open", basis: `締切 ${ymd(p.deadline)}（${src}）` };
  if (STANDING_IDS.has(p.id)) return { stat: "standing", basis: "法令に基づく常設の制度（募集期間なし。申請期限は個人ごとに異なる）" };
  if (p.status === "open" && p.basis) return { stat: "open", basis: `${p.basis}（${src}）` };
  return { stat: "unknown", basis: `締切・受付期間を確認できていない（${src}）` };
}

export const STAT_LABEL: Record<Stat, string> = {
  open: "公募中",
  upcoming: "公募予定",
  ended: "公募終了",
  unknown: "受付状況不明",
  standing: "常設の制度",
};
