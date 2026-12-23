import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header } from "../../ui/Site";
import { notFound } from "next/navigation";
import { offersFor, programs, purposeById } from "@/lib/catalog";
import { LeadForm } from "../../ui/LeadForm";
import { Offers } from "../../ui/Offers";
import { amountParts } from "../../ui/ProgramCard";
import { amountView, areaOf, SubsidyCard } from "../../ui/SubsidyCard";
import { items, type Item } from "@/lib/index";

import { STAT_LABEL as STAT, judge } from "@/lib/status";
const key = (n: string) => n.replace(/【[^】]*】|\s/g, "");
// items() は同名をまとめているので、id で無ければ同じ名前・地域のものを使う
const itemOf = (p: { id: string; name: string; level: string; prefs?: string[] }): Item | undefined =>
  items().find((q) => q.id === p.id) ?? items().find((q) => q.level === p.level && q.prefs?.[0] === p.prefs?.[0] && key(q.name) === key(p.name));

// 自治体サイトの巡回で集めた分は件数が多いので、最初に開かれた時に作る
export const dynamicParams = true;
export const generateStaticParams = () => programs.filter((p) => p.source !== "crawl").map((p) => ({ id: p.id }));

const find = (id: string) => programs.find((p) => p.id === decodeURIComponent(id));
const date = (d?: string | null) => (d ? d.replaceAll("-", "/") : "");

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = find((await params).id);
  if (!p) return {};
  return { title: `${p.name}｜金額・締切・申請の流れ｜補助金ナビ`, description: p.summary?.slice(0, 110) };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const p = find((await params).id);
  if (!p) notFound();
  const ended = p.status === "ended";
  const { main, rate } = amountParts(p);
  const purpose = p.purposes[0];
  const ctx = { audience: p.audience, pref: p.prefs?.length === 1 ? p.prefs[0] : undefined, city: p.cities?.length === 1 ? p.cities[0] : undefined, purpose };
  const area = p.level === "national" ? "全国" : [p.prefs?.join("・"), p.cities?.join("・")].filter(Boolean).join(" ");
  const it = itemOf(p);
  const j = it ? { stat: it.stat, basis: it.basis, rolling: it.rollingDeadline ?? undefined } : judge(p, new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10));
  const stat = j.stat;
  const av = it ? amountView(it) : { num: "", unit: main };
  // 同じ都道府県か同じ利用目的で、受付中・受付予定のもの
  const related = it
    ? items()
        .filter((q) => q.id !== it.id && q.audience === it.audience && q.stat !== "ended" && ((q.level !== "national" && q.prefs?.some((x) => it.prefs?.includes(x))) || q.uses.some((u) => u !== "individual" && it.uses.includes(u))))
        .slice(0, 6)
    : [];
  return (
    <>
      <Header />
      <main className="detail">
        <nav className="crumb" aria-label="パンくず">
          <Link href="/">補助金ナビTOP</Link> <span>›</span> <Link href="/subsidies">補助金・助成金・給付金を探す</Link> <span>›</span> <b>{p.name}</b>
        </nav>
        <article className="detail-main">
          <header className="d-head">
            <div className="d-title-row">
              <span className={`s-stat st-${stat}`}>{STAT[stat]}</span>
              <h1>{p.name}</h1>
            </div>
            <div className="s-meta">
              <span className="s-area">{it ? areaOf(it) : area}</span>
              <span>{p.audience === "business" ? "事業者・法人向け" : "個人・家庭向け"}</span>
              {!p.checkedAt && <span className="d-flag">公式と未照合</span>}
            </div>
          </header>
          <div className="s-amount d-amount">
            <span className="s-amount-label">上限金額</span>
            <span className="s-amount-value">{av.num ? (<><b>{av.num}</b>{av.unit}</>) : <em>{av.unit}</em>}</span>
          </div>
          {p.summary && <p className="detail-summary">{p.summary}</p>}
          <div className="s-tags d-tags">
            {(it?.tags ?? []).map((t) => (<span key={t}>#{t}</span>))}
            {p.purposes.map((id) => (<span key={id}>#{purposeById(id)?.label}</span>))}
            {(p.source === "crawl" || p.source === "mhlw") && <span className="auto">#自動収集</span>}
          </div>

          <div className="detail-key">
            <p>
              <span>支給・補助</span>
              <strong>{main}</strong>
              {rate && <small>補助率 {rate}</small>}
            </p>
            <p>
              <span>{stat === "ended" ? "前回の締切" : "申請の締切"}</span>
              <strong>{stat === "ended" ? date(p.lastDeadline ?? p.deadline) || "受付終了" : date(p.deadline) || (stat === "open" && j.rolling ? `人ごとに決まる（${j.rolling}）` : "") || (stat === "standing" ? "常設（募集期間なし）" : "締切不明")}</strong>
              {stat === "ended" && <small>次回の公募は公式サイトで確認</small>}
              {stat === "unknown" && <small>締切を確認できていません。申請前に公式ページで必ず確認してください。</small>}
            </p>
          </div>

          <div className={`d-basis st-${stat}`}>
            <p><b>受付状況: {STAT[stat]}</b>　根拠: {j.basis}</p>
            {p.conditionalDeadlines?.map((c) => (<p key={c.condition}>条件別の締切: {c.condition} → {date(c.deadline)}</p>))}
            {p.completionDeadline && <p>工事・事業の完了期限: {date(p.completionDeadline)}（申請の締切とは別）</p>}
            <p>公式情報との照合: {p.checkedAt ? `${date(p.checkedAt)}に照合済み` : "未実施"}{p.fetchedAt ? `／情報の取得日: ${date(p.fetchedAt)}` : p.collectedAt ? `／情報の取得日: ${date(p.collectedAt)}` : ""}</p>
          </div>

          {p.caution && (
            <p className="caution">{p.caution}</p>
          )}

          <h2>基本情報</h2>
          <dl className="facts">
            <dt>対象地域</dt>
            <dd>{area}{p.excludeCities?.length ? `（${p.excludeCities.join("・")}を除く）` : ""}</dd>
            {p.employees && (<><dt>従業員数</dt><dd>{p.employees}</dd></>)}
            {p.startAt && (<><dt>受付開始</dt><dd>{date(p.startAt)}</dd></>)}
            <dt>窓口</dt>
            <dd>{p.window}</dd>
            <dt>所管</dt>
            <dd>{p.agency}</dd>
            <dt>出典</dt>
            <dd>{p.source === "jgrants" ? `Jグランツ（${date(p.fetchedAt)}取得）` : (p.source === "crawl" || p.source === "mhlw") ? `${p.agency}公式サイト（${date(p.fetchedAt)}に自動収集）` : "公式ページ（手入力）"}</dd>
          </dl>

          <h2>申請の流れ</h2>
          <ol className="flow">
            <li><b>対象になるか確認する</b>窓口か公式サイトで、要件と受付状況を確かめます。</li>
            <li><b>見積もりと書類をそろえる</b>多くの補助金は、申請の時点で見積書が必要です。</li>
            <li><b>申請する</b>受付期間と予算の残りに注意します。先着順のものは早く締め切ります。</li>
            <li><b>交付決定を待つ</b>決定の前に契約・着工・購入をすると、対象外になるものが大半です。</li>
            <li><b>完了を報告して受け取る</b>工事や購入の後に実績を報告し、入金を受けます。</li>
          </ol>

          <Offers offers={offersFor(purpose)} ctx={ctx} />

          <div className="detail-lead">
            <LeadForm kind="notify" ctx={ctx} label={ended ? "次回の公募が始まったら知らせます（メールアドレス）" : "締切が近づいたら知らせます（メールアドレス）"} />
          </div>

          <div className="official">
            <p>申請の受付と最新の条件は、公式サイトで確認してください。</p>
            <a className="official-link" href={p.officialUrl} target="_blank" rel="noopener noreferrer">
              {p.source === "jgrants" ? "公募ページ（Jグランツ）を開く" : "公式サイトを開く"}
            </a>
          </div>
        </article>

        {related.length > 0 && (
          <section className="d-related">
            <h2 className="bl-h">関連する補助金</h2>
            <div className="s-grid three">
              {related.map((q) => (<SubsidyCard key={q.id} p={q} />))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
