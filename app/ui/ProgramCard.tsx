import { judge, STAT_LABEL } from "@/lib/status";
import { amountFallback } from "@/lib/amount";
import Link from "next/link";
import { purposeById } from "@/lib/defs";
import type { Program } from "@/lib/types";

const LEVEL = { national: "全国", prefecture: "都道府県", municipality: "市区町村" } as const;

/** 締切日までの日数。日本時間の日付どうしの差で数える（当日は0）。 */
function daysLeft(deadline: string) {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  return Math.max(0, Math.round((Date.parse(deadline) - Date.parse(today)) / 86400000));
}

export function areaLabel(p: Program) {
  const city = p.cities?.length ? p.cities[0].replace(/^.+郡(?=.+[町村]$)/, "") + (p.cities.length > 1 ? "ほか" : "") : "";
  return p.level === "national" ? LEVEL.national : city || (p.prefs?.length === 1 ? p.prefs[0] : p.prefs?.length ? `${p.prefs[0]}ほか` : LEVEL[p.level]);
}

export function amountParts(p: Program) {
  const [main, rate] = (p.amountText ?? amountFallback(p)).replace(/^補助率 /, "、補助率 ").split("、補助率 ");
  return { main: main || "費用の一部を補助", rate: rate ?? "" };
}

/** 一覧用の横長カード。押すとサイト内の詳細ページへ進む。 */
export function ProgramCard({ p, compact }: { p: Program; compact?: boolean }) {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const { stat } = judge(p, today);
  const ended = stat === "ended";
  const left = p.deadline && p.deadline >= today && stat === "open" ? daysLeft(p.deadline) : null;
  const { main, rate } = amountParts(p);
  return (
    <article className={`card level-${p.level}${compact ? " compact" : ""}${ended ? " ended" : ""}`}>
      <div className="card-main">
        <div className="card-tags">
          <span className="tag area">{areaLabel(p)}</span>
          {ended && <span className="tag closed">受付終了</span>}
          {!ended && compact && <span className={stat === "unknown" ? "tag checking" : "tag"}>{STAT_LABEL[stat]}</span>}
          {!compact && !p.verifiedAt && !p.source && !ended && <span className="tag checking">内容確認中</span>}
          {(p.source === "crawl" || p.source === "mhlw") && <span className="tag checking">自動収集</span>}
        </div>
        <h3>{p.name}</h3>
        {!compact && p.summary && <p className="summary">{p.summary}</p>}
        {!p.source && !compact && <p className="caution">{p.caution}</p>}
        {!compact && (
          <p className="meta">
            {p.employees && <span>従業員数: {p.employees}</span>}
            {p.startAt && <span>受付開始: {p.startAt.replaceAll("-", "/")}</span>}
            {p.lastDeadline && <span>前回の締切: {p.lastDeadline.replaceAll("-", "/")}</span>}
            <span>{p.source === "jgrants" ? "出典: Jグランツ" : (p.source === "crawl" || p.source === "mhlw") ? `出典: ${p.agency}公式サイト（自動収集）` : `所管: ${p.agency}`}</span>
          </p>
        )}
      </div>
      <div className="card-side">
        <p className="amount">
          <span className="amount-label">支給・補助</span>
          <strong>{compact && !p.amountText ? "金額未確認" : main}</strong>
          {rate && <small>補助率 {rate}</small>}
        </p>
        {left !== null && (
          <p className={`deadline${left <= 14 ? " soon" : ""}`}>
            締切 {p.deadline!.slice(5).replace("-", "/")}
            <b>あと{left}日</b>
          </p>
        )}
        <Link className="card-link" target={compact ? "_blank" : undefined} rel={compact ? "noopener" : undefined} href={`/p/${p.id}`}>
          {compact ? "詳細を別タブで開く" : "詳しく見る"}
        </Link>
      </div>
    </article>
  );
}

/** 横スクロールの棚に並べる縦長カード。fixed を付けると残り日数を出さない（事前生成のページ用）。 */
export function ProgramTile({ p, fixed }: { p: Program; fixed?: boolean }) {
  const left = p.deadline && !fixed ? daysLeft(p.deadline) : null;
  const ended = judge(p, new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)).stat === "ended";
  const { main, rate } = amountParts(p);
  return (
    <Link className={`ptile level-${p.level}${ended ? " ended" : ""}`} href={`/p/${p.id}`}>
      <span className="ptile-top">
        <span className="ptile-area">{areaLabel(p)}</span>
        {ended ? <span className="ptile-badge closed">受付終了</span> : left !== null ? <span className={`ptile-badge${left <= 14 ? " soon" : ""}`}>あと{left}日</span> : p.deadline ? <span className="ptile-badge">締切 {p.deadline.slice(5).replace("-", "/")}</span> : <span className="ptile-badge unknown">締切不明</span>}
        <span className="ptile-name">{p.name}</span>
        <span className="ptile-tags">
          <span>{p.audience === "business" ? "事業者・法人" : "個人・家庭"}</span>
          {p.purposes.slice(0, 2).map((id) => (
            <span key={id}>{purposeById(id)?.label}</span>
          ))}
        </span>
      </span>
      <span className="ptile-body">
        <span className="ptile-amount">
          <small>支給・補助</small>
          {main}
          {rate && <em>補助率 {rate}</em>}
        </span>
        <span className="ptile-summary">{p.summary}</span>
        <span className="ptile-meta">{p.source === "jgrants" ? "出典: Jグランツ" : (p.source === "crawl" || p.source === "mhlw") ? `出典: ${p.agency}公式サイト` : p.agency}</span>
      </span>
    </Link>
  );
}
