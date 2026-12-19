import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { offersFor, programs, purposeById } from "@/lib/catalog";
import { LeadForm } from "../../ui/LeadForm";
import { Offers } from "../../ui/Offers";
import { amountParts, areaLabel, ProgramTile } from "../../ui/ProgramCard";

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
  // 同じ目的で、同じ地域か全国共通のものを並べる
  const related = programs
    .filter((q) => q.id !== p.id && q.audience === p.audience && q.status !== "ended" && q.purposes.includes(purpose) && (q.level === "national" || q.prefs?.some((x) => p.prefs?.includes(x))))
    .slice(0, 8);
  return (
    <>
      <header className="hero slim">
        <div className="hero-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true">補</span>
            補助金ナビ
          </Link>
        </div>
      </header>
      <main className="detail">
        <Link href="/" className="back">← 一覧に戻る</Link>
        <article className="detail-main">
          <div className="card-tags">
            <span className="tag area">{areaLabel(p)}</span>
            <span className="tag">{p.audience === "business" ? "事業者・法人向け" : "個人・家庭向け"}</span>
            {p.purposes.map((id) => (
              <span key={id} className="tag">{purposeById(id)?.label}</span>
            ))}
            {ended && <span className="tag closed">受付終了</span>}
            {!p.verifiedAt && !p.source && !ended && <span className="tag checking">内容確認中</span>}
            {(p.source === "crawl" || p.source === "mhlw") && <span className="tag checking">自動収集</span>}
          </div>
          <h1>{p.name}</h1>
          {p.summary && <p className="detail-summary">{p.summary}</p>}

          <div className="detail-key">
            <p>
              <span>支給・補助</span>
              <strong>{main}</strong>
              {rate && <small>補助率 {rate}</small>}
            </p>
            <p>
              <span>{ended ? "前回の締切" : "締切"}</span>
              <strong>{ended ? date(p.lastDeadline) || "受付終了" : date(p.deadline) || "随時・通年"}</strong>
              {ended && <small>次回の公募は公式サイトで確認</small>}
            </p>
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
            <dd>{p.source === "jgrants" ? `Jグランツ（${date(p.fetchedAt)}取得）` : (p.source === "crawl" || p.source === "mhlw") ? `${p.agency}公式サイト（${date(p.fetchedAt)}に自動収集。内容の照合は未実施）` : `公式ページ${p.collectedAt ? `（${date(p.collectedAt)}時点の情報。公式との照合は未実施）` : "（公式との照合は未実施）"}`}</dd>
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
          <section className="shelf">
            <header className="shelf-head">
              <h2>同じ目的で使える補助金</h2>
            </header>
            <div className="shelf-row">
              {related.map((q) => (
                <ProgramTile key={q.id} p={q} fixed />
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
