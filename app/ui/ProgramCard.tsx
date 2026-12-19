import type { Program } from "@/lib/types";

const LEVEL = { national: "国・全国", prefecture: "都道府県", municipality: "市区町村" } as const;

export function ProgramCard({ p, compact }: { p: Program; compact?: boolean }) {
  const area = p.level === "national" ? LEVEL.national : [p.prefs?.join("・"), p.areaDetail].filter(Boolean).join(" ") || LEVEL[p.level];
  return (
    <article className={`card${compact ? " compact" : ""}`}>
      <div className="card-head">
        <span className={`tag level-${p.level}`}>{area.length > 24 ? LEVEL[p.level] : area}</span>
        {p.deadline && <span className="tag deadline">締切 {p.deadline.replaceAll("-", "/")}</span>}
        {!p.verifiedAt && <span className="tag warn" title="公式情報との照合が済んでいません">内容は確認中</span>}
      </div>
      <h3>{p.name}</h3>
      <p className="amount">{p.amountText ?? "金額は所得・年度・枠で変わる"}</p>
      {!compact && p.summary && <p className="summary">{p.summary}</p>}
      {!p.source && (
        <p className="caution">
          <b>注意</b>
          {p.caution}
        </p>
      )}
      <p className="meta">
        {p.employees && (
          <>
            従業員数: {p.employees}
            <br />
          </>
        )}
        窓口: {p.window}
        <br />
        {p.source === "jgrants" ? `出典: Jグランツ（${p.verifiedAt} 取得）` : `所管: ${p.agency}`}{" "}
        <a href={p.officialUrl} target="_blank" rel="noopener noreferrer">
          {p.source === "jgrants" ? "公募ページ" : "公式サイト"}
        </a>
      </p>
    </article>
  );
}
