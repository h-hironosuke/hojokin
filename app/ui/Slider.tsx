"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

// トップの3枚。イラストは public/images/hojokin の透過WebP（ペーパークラフト調）。文字とボタンはHTML。
const SLIDES = [
  { id: "hero-updates", label: "更新情報", title: ["全国の補助金を", "更新順にチェック"], text: "国や自治体の補助金・助成金・給付金を、最近更新されたものから確認できます。", href: "/subsidies?sort=updated", cta: "更新順に見る", color: "#E8F7EE" },
  { id: "hero-search", label: "詳細検索", title: ["地域・業種・金額を", "組み合わせて探せます"], text: "設備投資や省エネなどの利用目的や、公募状況でも絞り込めます。", href: "/subsidies", cta: "条件を指定して探す", color: "#FFF6DC" },
  { id: "hero-chat", label: "相談窓口", title: ["何から探せばいい？", "チャットで相談"], text: "「お店のエアコンを買い替えたい」など、やりたいことをそのまま入力してください。", href: "/?tab=chat", cta: "チャットを始める", color: "#E9F4FB" },
];

const Arrow = ({ d }: { d: "l" | "r" }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={d === "l" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export function Slider() {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  // 表示したことのあるスライドの画像だけ読み込む（3枚の高解像度版を同時に読まない）
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const go = (k: number) => {
    const n = (k + SLIDES.length) % SLIDES.length;
    setSeen((s) => new Set(s).add(n).add((n + 1) % SLIDES.length));
    setI(n);
  };
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setStopped(true);
    const t = setTimeout(() => setSeen((s) => new Set(s).add(1)), 2500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (hover || focused || stopped) return;
    const t = setInterval(() => go(i + 1), 6000);
    return () => clearInterval(t);
  }, [hover, focused, stopped, i]);
  return (
    <section className="sl" aria-roledescription="カルーセル" aria-label="サイトの案内" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <div className="sl-track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((s, k) => (
          <div key={s.id} className="sl-slide" style={{ background: s.color }} role="group" aria-roledescription="スライド" aria-label={`${k + 1} / ${SLIDES.length}: ${s.label}`} aria-hidden={k !== i} inert={k !== i}>
            <div className="sl-text">
              <span className="sl-tag">
                <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z" fill="currentColor" /></svg>
                {s.label}
              </span>
              <h2><span>{s.title[0]}</span><span>{s.title[1]}</span></h2>
              <p>{s.text}</p>
            </div>
            <div className="sl-art">
              {seen.has(k) && (
                <img
                  src={`/images/hojokin/${s.id}-600.webp`}
                  srcSet={`/images/hojokin/${s.id}-600.webp 600w, /images/hojokin/${s.id}-1080.webp 1080w`}
                  sizes="(max-width: 720px) min(66vw, 288px, 100vw - 146px), min(50vw - 106px, 534px)"
                  width={1080}
                  height={720}
                  alt=""
                  decoding="async"
                  fetchPriority={k === 0 ? "high" : "auto"}
                />
              )}
            </div>
            <Link href={s.href} className="sl-cta">
              {s.cta}
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
          </div>
        ))}
      </div>
      <button type="button" className="sl-nav prev" aria-label="前のスライド" onClick={() => go(i - 1)}><Arrow d="l" /></button>
      <button type="button" className="sl-nav next" aria-label="次のスライド" onClick={() => go(i + 1)}><Arrow d="r" /></button>
      <div className="sl-dots">
        {SLIDES.map((s, k) => (
          <button key={s.id} type="button" aria-label={`${k + 1}枚目: ${s.label}`} aria-current={k === i} onClick={() => go(k)}><i /></button>
        ))}
        <button type="button" className="sl-stop" aria-label={stopped ? "自動再生を再開" : "自動再生を停止"} onClick={() => setStopped(!stopped)}>
          {stopped ? <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg> : <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>}
        </button>
      </div>
    </section>
  );
}
