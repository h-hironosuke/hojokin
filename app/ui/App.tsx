"use client";
import { useEffect, useState } from "react";
import { programs } from "@/lib/catalog";
import type { ChatState } from "@/lib/chat";
import type { Audience } from "@/lib/types";
import { Avatar } from "./Avatar";
import { Chat } from "./Chat";
import { Finder, type Region } from "./Finder";

export default function App() {
  // 地域と対象者は、検索と相談窓口で共有する
  const [audience, setAudience] = useState<Audience>("individual");
  const [region, setRegion] = useState<Region | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "chat") setChatOpen(true);
  }, []);
  const [preset, setPreset] = useState<{ audience?: Audience; purpose?: string; n: number } | null>(null);
  function openAll(state: ChatState) {
    if (state.audience) setAudience(state.audience);
    setPreset({ audience: state.audience, purpose: state.purpose, n: Date.now() });
    setChatOpen(false);
  }
  // 収集データの最終取得日。実際に更新した日だけを表示する。
  const last = programs.reduce((m, p) => (p.fetchedAt && p.fetchedAt > m ? p.fetchedAt : m), "");
  const updated = last ? `${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))}` : "随時";
  const open = programs.filter((p) => p.status !== "ended").length;
  return (
    <>
      <header className="hero">
        <div className="hero-inner">
          <p className="brand">
            <span className="brand-mark" aria-hidden="true">補</span>
            補助金ナビ
          </p>
          <h1>
            もらえるお金を、<br className="sp-only" />
            <em>10秒</em>で見つける。
          </h1>
          <p className="hero-lead">地域と目的を選ぶだけ。国・都道府県・市区町村の補助金、助成金、給付金をまとめて確認できます。</p>
          <ul className="stats">
            <li>
              <strong>{programs.length.toLocaleString()}</strong>件を掲載
            </li>
            <li>
              <strong>{open.toLocaleString()}</strong>件が受付中
            </li>
            <li>
              <strong>{updated}</strong>更新
            </li>
          </ul>
        </div>
      </header>
      <main className="layout">
        <Finder audience={audience} setAudience={setAudience} region={region} setRegion={setRegion} preset={preset} />
      </main>
      <footer className="site-footer">
        <p>掲載内容は公式情報との照合を進めています。申請の前に、必ず所管の窓口で最新の条件を確認してください。</p>
        <p>「PR」と表示した案内は、提携先への紹介を含みます。補助金の並び順は広告の有無で変えていません。</p>
        <p>事業者向け補助金の一部は、Jグランツ（デジタル庁）の公開情報を出典としています。</p>
      </footer>
      {!chatOpen && (
        <button type="button" className="chat-launcher" onClick={() => setChatOpen(true)}>
          <Avatar size={52} />
          <span>
            <b>補助金を相談する</b>
            <small>状況を書くだけで案内します</small>
          </span>
        </button>
      )}
      <div className={`chat-pop${chatOpen ? " open" : ""}`} aria-hidden={!chatOpen}>
        <Chat region={region} setRegion={setRegion} onOpenAll={openAll} onClose={() => setChatOpen(false)} />
      </div>
    </>
  );
}
