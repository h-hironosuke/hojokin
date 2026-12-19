import type { Program } from "./types.ts";

/** 金額の文字列が無いとき、何が支給されるかを言い表す。「不明」とは書かない。 */
export function amountFallback(p: Program): string {
  const t = `${p.name} ${p.summary ?? ""}`;
  if (/医療費|医療助成|マル障|マル乳|マル子/.test(t)) return "医療費の自己負担分";
  if (/家賃/.test(t)) return "家賃の一部";
  if (/祝金|祝い金|お祝い|応援金|給付金|手当/.test(t)) return "定額を支給";
  if (/利子補給|利子/.test(t)) return "借入の利子の一部";
  if (/検診|検査|予防接種|ワクチン/.test(t)) return "検査・接種の費用";
  if (/融資|貸付/.test(t)) return "低利の融資";
  if (p.source === "mhlw" || (p.agency === "厚生労働省" && /助成金|奨励金/.test(p.name))) return "対象者1人ごとに支給";
  if (/奨学金/.test(t)) return "返還額の一部";
  return "費用の一部を補助";
}

export const amountLabel = (p: Program) => p.amountText ?? amountFallback(p);
