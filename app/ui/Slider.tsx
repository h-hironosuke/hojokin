"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

// 自作のバナー3枚（画像は SVG で描く。写真素材は使わない）
const SLIDES = [
  { tag: "毎朝更新", title: ["全国の自治体サイトを", "毎日巡回して集めています"], text: "国・都道府県・市区町村の補助金・助成金・給付金を、毎朝5時に更新。", href: "/subsidies?sort=updated", cta: "更新順に見る", color: "#e8f6f0", art: "map" },
  { tag: "詳細検索", title: ["地域・業種・金額を", "組み合わせて探せます"], text: "利用目的33項目、業種26項目、公募ステータス、上限金額で絞り込み。", href: "/subsidies", cta: "条件を指定して探す", color: "#fff6dc", art: "search" },
  { tag: "相談窓口", title: ["状況を書くだけで", "使える補助金を案内"], text: "地域と目的を聞きながら、候補を絞り込みます。", href: "/?tab=chat", cta: "相談してみる", color: "#e9f1fb", art: "chat" },
];

function Art({ kind }: { kind: string }) {
  return (
    <svg viewBox="0 0 220 160" className="sl-art" aria-hidden="true">
      <rect x="18" y="22" width="184" height="118" rx="14" fill="#fff" stroke="#cfe3da" strokeWidth="2" />
      {kind === "map" && (
        <>
          <path d="M60 110c10-30 30-40 40-60 8 14 30 20 40 38s30 18 28 32H60z" fill="#0a8a68" opacity=".18" />
          <circle cx="100" cy="62" r="10" fill="#0a8a68" />
          <circle cx="146" cy="92" r="7" fill="#f2a900" />
          <circle cx="76" cy="100" r="6" fill="#2a6fdb" />
        </>
      )}
      {kind === "search" && (
        <>
          {[44, 66, 88].map((y, i) => (
            <rect key={y} x="38" y={y} width={[120, 96, 132][i]} height="12" rx="6" fill={["#0a8a68", "#f2a900", "#cfe3da"][i]} opacity=".85" />
          ))}
          <circle cx="160" cy="104" r="18" fill="none" stroke="#0b3d2e" strokeWidth="6" />
          <path d="m173 117 14 14" stroke="#0b3d2e" strokeWidth="7" strokeLinecap="round" />
        </>
      )}
      {kind === "chat" && (
        <>
          <rect x="38" y="40" width="104" height="30" rx="15" fill="#e8f6f0" />
          <rect x="82" y="80" width="104" height="30" rx="15" fill="#0a8a68" />
          <circle cx="56" cy="55" r="6" fill="#0a8a68" />
          <rect x="96" y="92" width="60" height="6" rx="3" fill="#fff" />
        </>
      )}
    </svg>
  );
}

export function Slider() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 6000);
    return () => clearInterval(t);
  }, [paused]);
  return (
    <section className="sl" aria-roledescription="カルーセル" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="sl-track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((s, k) => (
          <div key={s.tag} className="sl-slide" style={{ background: s.color }} aria-hidden={k !== i}>
            <div className="sl-text">
              <span className="sl-tag">★ {s.tag}</span>
              <h2>
                {s.title[0]}
                <br />
                {s.title[1]}
              </h2>
              <p>{s.text}</p>
              <Link href={s.href} className="sl-cta" tabIndex={k === i ? 0 : -1}>
                {s.cta} →
              </Link>
            </div>
            <Art kind={s.art} />
          </div>
        ))}
      </div>
      <button type="button" className="sl-nav prev" aria-label="前へ" onClick={() => setI((i + SLIDES.length - 1) % SLIDES.length)}>
        ‹
      </button>
      <button type="button" className="sl-nav next" aria-label="次へ" onClick={() => setI((i + 1) % SLIDES.length)}>
        ›
      </button>
      <div className="sl-dots">
        {SLIDES.map((s, k) => (
          <button key={s.tag} type="button" aria-label={`${k + 1}枚目`} aria-pressed={k === i} onClick={() => setI(k)} />
        ))}
      </div>
    </section>
  );
}
