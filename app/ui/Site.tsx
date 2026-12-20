import Link from "next/link";
import { ChatWidget } from "./ChatWidget";

/** 全ページ共通のヘッダー。PCはグローバルナビ、スマホは「補助金を探す」「相談する」の2つのボタン。 */
export function Header() {
  return (
    <header className="g-header">
      <div className="g-header-in">
        <Link href="/" className="g-logo" aria-label="補助金ナビ トップへ">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="9" fill="#0a8a68" />
            <path d="M9 22.5 15 16l4 4 6.5-7.5" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="25.5" cy="12.5" r="2.6" fill="#ffd23f" />
          </svg>
          <span>
            <b>補助金ナビ</b>
            <small>国・自治体の補助金・助成金・給付金を検索</small>
          </span>
        </Link>
        <nav className="g-nav" aria-label="メインメニュー">
          <Link href="/subsidies">補助金・助成金を探す</Link>
          <Link href="/subsidies?who=business">事業者向け</Link>
          <Link href="/subsidies?who=individual">個人向け</Link>
          <Link href="/#prefs">都道府県から探す</Link>
          <Link href="/#news">お知らせ</Link>
        </nav>
        <div className="g-actions">
          <Link href="/?tab=chat" className="g-btn ghost">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
            相談窓口
          </Link>
          <Link href="/subsidies" className="g-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            補助金を探す
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <>
      <footer className="g-footer">
        <div className="g-footer-links">
          <Link href="/">トップページ</Link>
          <Link href="/subsidies">補助金・助成金・給付金を探す</Link>
          <Link href="/subsidies?who=business">事業者向けの補助金</Link>
          <Link href="/subsidies?who=individual">個人向けの給付金</Link>
          <Link href="/?tab=chat">補助金の相談窓口</Link>
          <Link href="/#news">お知らせ</Link>
        </div>
        <div className="g-footer-base">
          <p>掲載内容は国・自治体の公開情報をもとに自動で集めています。申請の前に、必ず所管の窓口で最新の条件を確認してください。</p>
          <p>事業者向け補助金の一部は Jグランツ（デジタル庁）、助成金の一部は厚生労働省の公開情報を出典としています。</p>
          <p className="copy">© 2026 補助金ナビ</p>
        </div>
      </footer>
      <ChatWidget />
    </>
  );
}
