"use client";
import Link from "next/link";

/** 検索結果0件の表示。条件を消さずに検索フォームへ戻す。 */
export function EmptySearch({ hint, dropHref, dropLabel }: { hint: string; dropHref?: string; dropLabel?: string }) {
  const review = () => {
    const d = document.querySelector<HTMLDetailsElement>("details.cond");
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => d.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true }), 300);
  };
  return (
    <section className="empty-search" aria-live="polite">
      <img src="/images/hojokin/empty-search-360.webp" width={360} height={240} alt="" decoding="async" />
      <div>
        <h2>条件に合う制度が見つかりませんでした</h2>
        <p>{hint}</p>
        <div className="es-actions">
          <button type="button" className="es-btn" onClick={review}>
            検索条件を見直す
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {dropHref && dropLabel && <Link href={dropHref} className="es-drop">{dropLabel}</Link>}
        </div>
      </div>
    </section>
  );
}
