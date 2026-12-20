"use client";
import { useEffect, useRef, useState } from "react";
import type { ChatReply, ChatState } from "@/lib/chat";
import { REGION_QUICK } from "@/lib/defs";
import { Avatar } from "./Avatar";
import { toRegion, type Region } from "@/lib/areas";
import { Icon } from "./Icon";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

type Turn = { from: "user"; text: string } | { from: "bot"; reply: Omit<ChatReply, "research"> };

const MAX_CARDS = 6;

type Props = {
  region: Region | null;
  setRegion: (r: Region | null) => void;
  onOpenAll: (s: ChatState) => void;
  onClose: () => void;
};

export function Chat({ region, setRegion, onOpenAll, onClose }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<ChatState>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    const lastUser = log?.querySelector<HTMLElement>(".bubble.user:last-of-type");
    // 新しい返信の先頭（直前の自分の発言）を上端に合わせる。最下部へ送ると質問文が画面外に流れる。
    if (log && lastUser) log.scrollTo({ top: lastUser.offsetTop - log.offsetTop - 8, behavior: "smooth" });
  }, [turns]);

  async function send(message: string) {
    const m = message.trim();
    if (!m || busy) return;
    setText("");
    setError("");
    setBusy(true);
    setTurns((t) => [...t, { from: "user", text: m }]);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: m, state: { ...state, pref: region?.pref, city: region?.city } }) });
      if (!res.ok) throw new Error();
      const reply = (await res.json()) as Omit<ChatReply, "research">;
      setState(reply.state);
      // 相談で地域が決まったら、検索側にも反映する
      if (reply.state.pref && (reply.state.pref !== region?.pref || reply.state.city !== region?.city)) setRegion(toRegion(reply.state.pref, reply.state.city));
      setTurns((t) => [...t, { from: "bot", reply }]);
    } catch {
      setError("送信に失敗しました。もう一度送ってください。");
    } finally {
      setBusy(false);
    }
  }

  // 最初の一言。地域が決まっていなければ地域から聞く。検索側で選んだ地域はそのまま使う。
  const intro: Turn = {
    from: "bot",
    reply: {
      state: {},
      messages: region ? [`${region.label}の補助金・給付金を探します。`, "どちらの立場で探しますか。"] : ["こんにちは。使える補助金・給付金を一緒に探します。", "まず、お住まいの都道府県か市区町村を教えてください。"],
      cards: [],
      quick: region ? ["個人", "事業者"] : REGION_QUICK,
      offers: [],
      askContact: false,
    },
  };
  const all = [intro, ...turns];
  const last = all.length - 1;
  return (
    <section className="chat" aria-label="相談して探す">
      <header className="chat-head">
        <Avatar size={42} />
        <div>
          <p className="chat-title">補助金の相談窓口</p>
          <p className="chat-sub">状況を書くだけで、使える補助金・給付金を案内します</p>
        </div>
        <button type="button" className="chat-close" aria-label="相談窓口を閉じる" onClick={onClose}>
          ×
        </button>
      </header>
      <div className="chat-log" ref={logRef}>
        {all.map((t, i) =>
          t.from === "user" ? (
            <p key={i} className="bubble user">
              {t.text}
            </p>
          ) : (
            <div key={i} className="bot">
              {(t.reply.quick.length > 0 && t.reply.cards.length > 0 ? t.reply.messages.slice(0, -1) : t.reply.messages).map((m, j) => (
                <p key={j} className="bubble">
                  {m}
                </p>
              ))}
              {/* 質問と選択肢を先に置く。カードの下に置くと、スマホで質問が画面外に落ちる。 */}
              {t.reply.quick.length > 0 && t.reply.cards.length > 0 && <p className="bubble question">{t.reply.messages[t.reply.messages.length - 1]}</p>}
              {i === last && t.reply.quick.length > 0 && (
                <div className="quick">
                  {t.reply.quick.map((q) => (
                    <button key={q} type="button" disabled={busy} onClick={() => send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}
              {t.reply.cards.length > 0 && (
                <div className="chat-cards">
                  {t.reply.cards.slice(0, MAX_CARDS).map((p) => (
                    <ProgramCard key={p.id} p={p} compact />
                  ))}
                </div>
              )}
              {t.reply.cards.length > 1 && (
                <button type="button" className="open-all" onClick={() => onOpenAll(t.reply.state)}>
                  全{t.reply.cards.length}件を一覧で見る
                </button>
              )}
              {t.reply.askContact && <LeadForm kind="notify" ctx={t.reply.state} label="通知を受け取るメールアドレス" />}
              {i === last && <Offers offers={t.reply.offers} ctx={t.reply.state} />}
            </div>
          ),
        )}
        {error && <p className="error">{error}</p>}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="例: 東京都で親が老人ホームに入る" aria-label="メッセージ" maxLength={500} />
        <button type="submit" disabled={busy || !text.trim()} aria-label="送信">
          <Icon name="send" size={20} />
        </button>
      </form>
    </section>
  );
}
