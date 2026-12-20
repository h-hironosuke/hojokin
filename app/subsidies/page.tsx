import { EmptySearch } from "@/app/ui/EmptySearch";
import type { Metadata } from "next";
import Link from "next/link";
import { prefCounts, search } from "@/lib/index";
import { INDUSTRIES, parseQuery, toSearch, USES, type Query } from "@/lib/taxonomy";
import { BrowseLinks } from "../ui/Browse";
import { SearchPanel } from "../ui/SearchPanel";
import { Footer, Header } from "../ui/Site";
import { SortSelect } from "../ui/SortSelect";
import { SubsidyCard } from "../ui/SubsidyCard";

type SP = Promise<Record<string, string | string[] | undefined>>;

const titleOf = (q: ReturnType<typeof parseQuery>) => {
  const where = q.city ? `${q.pref}${q.city}` : q.pref || "全国";
  const who = q.who === "business" ? "事業者向けの" : q.who === "individual" ? "個人向けの" : "";
  return `${where}の${who}補助金・助成金・給付金一覧`;
};

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  return { title: `${titleOf(parseQuery(await searchParams))}｜補助金ナビ` };
}

export default async function List({ searchParams }: { searchParams: SP }) {
  const q = parseQuery(await searchParams);
  const r = search(q);
  const chips = [
    q.q && `「${q.q}」`,
    q.city ? `${q.pref} ${q.city}` : q.pref,
    ...q.uses.map((u) => USES.find((x) => x.id === u)?.label),
    ...q.industries.map((u) => INDUSTRIES.find((x) => x.id === u)?.label),
    (q.min || q.max) && `${q.min || 0}〜${q.max || ""}万円`,
  ].filter(Boolean) as string[];
  const pageHref = (n: number) => `/subsidies?${toSearch({ ...q, page: n })}`;
  const pages = Array.from({ length: r.pages }, (_, i) => i + 1).filter((n) => n === 1 || n === r.pages || Math.abs(n - r.page) <= 2);
  return (
    <>
      <Header />
      <main className="list">
        <nav className="crumb" aria-label="パンくず">
          <Link href="/">補助金ナビTOP</Link> <span>›</span> <Link href="/subsidies">補助金・助成金・給付金を探す</Link> <span>›</span> <b>{titleOf(q)}</b>
        </nav>
        <h1 className="list-h1">{titleOf(q)}</h1>
        <div className="list-cols">
          <div className="list-main">
            <details className="cond">
              <summary>
                <span className="cond-ttl">検索条件</span>
                <span className="cond-chips">{chips.length ? chips.map((c) => <em key={c}>{c}</em>) : <em className="none">指定なし</em>}</span>
              </summary>
              <SearchPanel initial={q} compact />
            </details>
            <div className="list-bar">
              <p>
                該当する補助金・助成金・給付金 <b>{r.total.toLocaleString()}</b>件
                {!q.statuses.includes("ended") && <small>（公募終了は除いています）</small>}
              </p>
              <SortSelect q={q} />
            </div>
            {r.items.length ? (
              <div className="s-grid two">
                {r.items.map((p) => (
                  <SubsidyCard key={p.id} p={p} />
                ))}
              </div>
            ) : (
              <EmptySearch {...emptyHint(q)} />
            )}
            {r.pages > 1 && (
              <nav className="pager" aria-label="ページ送り">
                <p>
                  {r.total.toLocaleString()}件中 {((r.page - 1) * 20 + 1).toLocaleString()}-{Math.min(r.page * 20, r.total).toLocaleString()}件を表示
                </p>
                <div>
                  {r.page > 1 && <Link href={pageHref(r.page - 1)} aria-label="前のページ">‹</Link>}
                  {pages.map((n, i) => (
                    <span key={n}>
                      {i > 0 && n - pages[i - 1] > 1 && <i>…</i>}
                      <Link href={pageHref(n)} aria-current={n === r.page ? "page" : undefined}>
                        {n}
                      </Link>
                    </span>
                  ))}
                  {r.page < r.pages && <Link href={pageHref(r.page + 1)} aria-label="次のページ">›</Link>}
                </div>
              </nav>
            )}
          </div>
          <aside className="list-side">
            <BrowseLinks counts={prefCounts()} />
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

/** 0件のとき、実際に選ばれている条件から外す候補を1つ選ぶ。 */
function emptyHint(q: Query) {
  const keep = { ...q, page: 1 };
  const href = (x: Query) => `/subsidies?${toSearch(x)}`;
  if (q.min || q.max) return { hint: "地域や目的はそのままで、金額の指定を外してみてください。", dropHref: href({ ...keep, min: "", max: "" }), dropLabel: "金額の指定を外して探す" };
  if (q.industries.length) return { hint: "地域や目的はそのままで、業種の指定を外してみてください。", dropHref: href({ ...keep, industries: [] }), dropLabel: "業種の指定を外して探す" };
  if (q.q) return { hint: `キーワード「${q.q}」を外すか、短い言葉にしてみてください。`, dropHref: href({ ...keep, q: "" }), dropLabel: "キーワードを外して探す" };
  if (q.uses.length > 0) return { hint: "地域はそのままで、利用目的の指定を外してみてください。", dropHref: href({ ...keep, uses: [] }), dropLabel: "利用目的の指定を外して探す" };
  if (q.city) return { hint: `${q.city}だけでなく、${q.pref}全体で探してみてください。`, dropHref: href({ ...keep, city: "" }), dropLabel: `${q.pref}全体で探す` };
  return { hint: "条件をひとつ減らして、もう一度検索してみてください。" };
}
