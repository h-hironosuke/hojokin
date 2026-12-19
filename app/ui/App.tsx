"use client";
import { useEffect, useState } from "react";
import { Chat } from "./Chat";
import { Finder } from "./Finder";

export default function App() {
  const [tab, setTab] = useState<"finder" | "chat">("finder");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "chat") setTab("chat");
  }, []);
  return (
    <>
      <header className="site-header">
        <p className="brand">補助金ナビ</p>
        <h1>地域と目的を選ぶだけ。使える補助金・助成金が分かる。</h1>
        <p className="lead-text">個人も事業者も。国・都道府県・市区町村の制度をまとめて確認できます。</p>
      </header>
      <nav className="tabs" role="tablist" aria-label="探し方">
        <button role="tab" aria-selected={tab === "finder"} onClick={() => setTab("finder")}>
          選んで探す
        </button>
        <button role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>
          相談して探す
        </button>
      </nav>
      <main className={`layout show-${tab}`}>
        <Finder />
        <Chat />
      </main>
      <footer className="site-footer">
        <p>掲載内容は公式情報との照合を進めています。申請の前に、必ず所管の窓口で最新の条件を確認してください。</p>
        <p>「PR」と表示した案内は、提携先への紹介を含みます。制度の並び順は広告の有無で変えていません。</p>
      </footer>
    </>
  );
}
