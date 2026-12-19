"use client";
import { useEffect, useState } from "react";
import { programs } from "@/lib/catalog";
import { municipalities } from "@/lib/region";
import type { ChatState } from "@/lib/chat";
import { Chat } from "./Chat";
import { Finder } from "./Finder";
import { Icon } from "./Icon";

export default function App() {
  const [tab, setTab] = useState<"finder" | "chat">("finder");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "chat") setTab("chat");
  }, []);
  const [preset, setPreset] = useState<(ChatState & { n: number }) | null>(null);
  function openAll(state: ChatState) {
    setPreset({ ...state, n: Date.now() });
    setTab("finder");
  }
  // 収集データの最終取得日。実際に更新した日だけを表示する。
  const last = programs.reduce((m, p) => (p.fetchedAt && p.fetchedAt > m ? p.fetchedAt : m), "");
  const updated = last ? `${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))}` : "随時";
  return (
    <>
      <header className={`hero show-${tab}`}>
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
              <strong>{programs.length}</strong>件の補助金・給付金
            </li>
            <li>
              <strong>47</strong>都道府県に対応
            </li>
            <li>
              <strong>{updated}</strong>更新
            </li>
          </ul>
        </div>
      </header>
      <main className={`layout show-${tab}`}>
        <Finder preset={preset} />
        <Chat onOpenAll={openAll} />
      </main>
      <footer className="site-footer">
        <p>掲載内容は公式情報との照合を進めています。申請の前に、必ず所管の窓口で最新の条件を確認してください。</p>
        <p>「PR」と表示した案内は、提携先への紹介を含みます。補助金の並び順は広告の有無で変えていません。</p>
        <p>事業者向け補助金の一部は、Jグランツ（デジタル庁）の公開情報を出典としています。</p>
      </footer>
      <nav className="bottom-nav" role="tablist" aria-label="探し方">
        <button role="tab" aria-selected={tab === "finder"} onClick={() => setTab("finder")}>
          <Icon name="search" size={20} />
          選んで探す
        </button>
        <button role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>
          <Icon name="chat" size={20} />
          相談して探す
        </button>
      </nav>
    </>
  );
}
