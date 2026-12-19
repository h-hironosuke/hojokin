import type { Program } from "@/lib/types";

const LEVEL = { national: "国", prefecture: "都道府県", municipality: "市区町村" } as const;

export function ProgramCard({ p, compact }: { p: Program; compact?: boolean }) {
  return (
    <article className={`card${compact ? " compact" : ""}`}>
      <div className="card-head">
        <span className={`tag level-${p.level}`}>{LEVEL[p.level]}</span>
        {!p.verifiedAt && <span className="tag warn" title="公式情報との照合が済んでいません">内容は確認中</span>}
      </div>
      <h3>{p.name}</h3>
      <p className="amount">{p.amountText ?? "金額は所得・年度・枠で変わる"}</p>
      {!compact && <p className="summary">{p.summary}</p>}
      <p className="caution">
        <b>注意</b>
        {p.caution}
      </p>
      <p className="meta">
        窓口: {p.window}
        <br />
        所管: {p.agency}{" "}
        <a href={p.officialUrl} target="_blank" rel="noopener noreferrer">
          公式サイト
        </a>
      </p>
    </article>
  );
}
