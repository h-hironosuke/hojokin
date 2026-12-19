import type { Program } from "@/lib/types";

const LEVEL = { national: "全国", prefecture: "都道府県", municipality: "市区町村" } as const;

/** 締切日までの日数。日本時間の日付どうしの差で数える（当日は0）。 */
function daysLeft(deadline: string) {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  return Math.max(0, Math.round((Date.parse(deadline) - Date.parse(today)) / 86400000));
}

export function ProgramCard({ p, compact }: { p: Program; compact?: boolean }) {
  const city = p.cities?.length ? p.cities[0].replace(/^.+郡(?=.+[町村]$)/, "") + (p.cities.length > 1 ? "ほか" : "") : "";
  const area = p.level === "national" ? LEVEL.national : city || (p.prefs?.length === 1 ? p.prefs[0] : p.prefs?.length ? `${p.prefs[0]}ほか` : LEVEL[p.level]);
  const left = p.deadline ? daysLeft(p.deadline) : null;
  const ended = p.status === "ended";
  const [main, rate] = (p.amountText ?? "条件により変動").replace(/^補助率 /, "、補助率 ").split("、補助率 ").map((x) => x || "条件により変動");
  return (
    <article className={`card level-${p.level}${compact ? " compact" : ""}${ended ? " ended" : ""}`}>
      <div className="card-main">
        <div className="card-tags">
          <span className="tag area">{area}</span>
          {ended && <span className="tag closed">受付終了</span>}
          {!p.verifiedAt && !p.source && !ended && <span className="tag checking">内容確認中</span>}
        </div>
        <h3>{p.name}</h3>
        {!compact && p.summary && <p className="summary">{p.summary}</p>}
        {!p.source && !compact && <p className="caution">{p.caution}</p>}
        {!compact && (
          <p className="meta">
            {p.employees && <span>従業員数: {p.employees}</span>}
            {p.startAt && <span>受付開始: {p.startAt.replaceAll("-", "/")}</span>}
            <span>窓口: {p.window}</span>
            <span>{p.source === "jgrants" ? `出典: Jグランツ（${p.fetchedAt}取得）` : `所管: ${p.agency}`}</span>
          </p>
        )}
      </div>
      <div className="card-side">
        <p className="amount">
          <span className="amount-label">支給・補助</span>
          <strong>{main}</strong>
          {rate && <small>補助率 {rate}</small>}
        </p>
        {left !== null && (
          <p className={`deadline${left <= 14 ? " soon" : ""}`}>
            締切 {p.deadline!.slice(5).replace("-", "/")}
            <b>あと{left}日</b>
          </p>
        )}
        <a className="card-link" href={p.officialUrl} target="_blank" rel="noopener noreferrer">
          {p.source === "jgrants" ? "公募ページを見る" : "公式サイトを見る"}
        </a>
      </div>
    </article>
  );
}
