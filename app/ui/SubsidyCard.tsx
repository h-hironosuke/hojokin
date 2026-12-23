import Link from "next/link";
import { amountFallback } from "@/lib/amount";
import type { Item } from "@/lib/index";

const ymd = (d?: string | null) => (d ? `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : "");
import { STAT_LABEL as STAT } from "@/lib/status";

export function areaOf(p: Item) {
  if (p.level === "national") return "全国";
  const city = p.cities?.length === 1 ? p.cities[0] : "";
  return city ? `${p.prefs?.[0] ?? ""} ${city}` : (p.prefs?.[0] ?? "") + ((p.prefs?.length ?? 0) > 1 ? "ほか" : "");
}

/** 上限額を「300万円」の形で返す。読めないときは支給の形を言う。 */
export function amountView(p: Item) {
  if (p.amountMax) {
    const n = p.amountMax;
    return n >= 1e8 ? { num: `${+(n / 1e8).toFixed(2)}`, unit: "億円" } : n >= 1e4 ? { num: `${+(n / 1e4).toFixed(1)}`, unit: "万円" } : { num: n.toLocaleString(), unit: "円" };
  }
  return { num: "", unit: p.amountText?.replace(/^補助率\s*/, "補助率 ") ?? amountFallback(p) };
}

/** 一覧のカード。見出し帯（状態・名称・地域・申請期間）→ 上限金額 → 概要 → タグ。 */
export function SubsidyCard({ p, isNew }: { p: Item; isNew?: boolean }) {
  const a = amountView(p);
  const period = periodText(p);
  return (
    <article className={`s-card st-${p.stat}`}>
      <Link href={`/p/${encodeURIComponent(p.id)}`} className="s-card-link">
        <div className="s-card-head">
          {isNew && <span className="s-new">NEW</span>}
          <div className="s-title-row">
            <span className={`s-stat st-${p.stat}`}>{STAT[p.stat]}</span>
            <h3>{p.name}</h3>
          </div>
          <div className="s-meta">
            <span className="s-area">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="9.5" r="2.5" fill="currentColor" /></svg>
              {areaOf(p)}
            </span>
            <span className="s-period">申請期間 {period}</span>
          </div>
        </div>
        <div className="s-card-body">
          <div className="s-amount">
            <span className="s-amount-label">上限金額</span>
            <span className="s-amount-value">
              {a.num ? (
                <>
                  <b>{a.num}</b>
                  {a.unit}
                </>
              ) : (
                <em>{a.unit}</em>
              )}
            </span>
          </div>
          {p.summary && <p className="s-summary">{p.summary}</p>}
          <div className="s-tags">
            {p.tags.map((t) => (
              <span key={t}>#{t}</span>
            ))}
            {(p.source === "crawl" || p.source === "mhlw") && <span className="auto">#自動収集</span>}
          </div>
        </div>
      </Link>
    </article>
  );
}

/** 申請期間の表示。締切が分からないときに「随時」と書かない。 */
export function periodText(p: Item) {
  if (p.startAt || p.deadline) return `${ymd(p.startAt)}〜${ymd(p.deadline)}`;
  if (p.stat === "open" && p.rollingDeadline) return `申請期限は人ごと（${p.rollingDeadline}）`;
  if (p.stat === "ended") return p.lastDeadline ? `〜${ymd(p.lastDeadline)}（終了）` : "受付終了";
  if (p.stat === "standing") return "常設（募集期間なし）";
  return "締切不明・公式で確認";
}
