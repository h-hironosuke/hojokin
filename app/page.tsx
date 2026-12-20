import Link from "next/link";
import { items, latest, prefCounts } from "@/lib/index";
import { BrowseLinks } from "./ui/Browse";
import { SearchPanel } from "./ui/SearchPanel";
import { Footer, Header } from "./ui/Site";
import { Slider } from "./ui/Slider";
import { SubsidyCard } from "./ui/SubsidyCard";

export const revalidate = 3600;

const NEWS = [
  { date: "2026.12.20", kind: "機能追加", text: "詳細検索（キーワード・地域・利用目的・業種・公募ステータス・上限金額）に対応しました。" },
  { date: "2026.12.20", kind: "データ", text: "厚生労働省の雇用関係助成金と、全国の自治体サイトの巡回データを追加しました。" },
  { date: "2026.12.19", kind: "お知らせ", text: "掲載内容は自動で収集しています。申請の前に、所管の窓口で最新の条件を確認してください。" },
];

export default function Home() {
  const all = items();
  const open = all.filter((p) => p.stat === "open").length;
  const counts = prefCounts();
  const news = latest(9);
  const week = new Date(Date.now() + 9 * 3600e3 - 14 * 864e5).toISOString().slice(0, 10);
  return (
    <>
      <Header />
      <main className="top">
        <div className="top-hero">
          <div className="top-hero-main">
            <Slider />
            <div className="notice-list">
              <p className="notice-item important">
                <span>重要なお知らせ</span>
                掲載情報は国・自治体の公開情報から自動で集めています。金額・締切は公式ページで必ず確認してください。
              </p>
            </div>
          </div>
          <aside className="top-search" aria-label="補助金を探す">
            <div className="tabs">
              <span className="tab on">補助金を探す</span>
              <Link href="/?tab=chat" className="tab">
                相談窓口に聞く
              </Link>
            </div>
            <SearchPanel />
          </aside>
        </div>

        <section className="sec">
          <div className="sec-h">
            <h2>✦ 最新の補助金一覧 ✦</h2>
            <Link href="/subsidies" className="pill">
              補助金を探す
            </Link>
          </div>
          <p className="sec-lead">
            掲載 {all.length.toLocaleString()}件のうち、公募中 {open.toLocaleString()}件
          </p>
          <div className="s-grid three">
            {news.map((p) => (
              <SubsidyCard key={p.id} p={p} isNew={p.posted >= week} />
            ))}
          </div>
          <Link href="/subsidies" className="more-btn">
            もっと見る
          </Link>
        </section>

        <section className="sec consult">
          <div className="sec-h">
            <h2>✦ 補助金の相談窓口 ✦</h2>
          </div>
          <div className="consult-box">
            <p>
              地域と目的を聞きながら、使える補助金を一緒に探します。<b>専門家（社労士・行政書士・中小企業診断士）の検索は準備中です。</b>
            </p>
            <Link href="/?tab=chat" className="pill big">
              相談窓口を開く →
            </Link>
          </div>
        </section>

        <section className="sec" id="news">
          <div className="sec-h">
            <h2>✦ NEWS ✦</h2>
          </div>
          <ul className="news">
            {NEWS.map((n) => (
              <li key={n.text}>
                <time>{n.date}</time>
                <span className="news-kind">{n.kind}</span>
                <p>{n.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <BrowseLinks counts={counts} />
      </main>
      <Footer />
    </>
  );
}
