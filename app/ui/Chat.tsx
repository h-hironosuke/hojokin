"use client";
import { useEffect, useRef, useState } from "react";
import type { ChatReply, ChatState } from "@/lib/chat";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

type Turn = { from: "user"; text: string } | { from: "bot"; reply: Omit<ChatReply, "research"> };

const MAX_CARDS = 4;

const FIRST: Turn = {
  from: "bot",
  reply: {
    state: {},
    messages: ["使える補助金・助成金を一緒に探します。状況をそのまま書いてください。", "例: 「奈良県で親が老人ホームに入る」「大阪で飲食店を開業する」"],
    cards: [],
    quick: ["個人", "事業者"],
    offers: [],
    askContact: false,
  },
};

export function Chat() {
  const [turns, setTurns] = useState<Turn[]>([FIRST]);
  const [state, setState] = useState<ChatState>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  async function send(message: string) {
    const m = message.trim();
    if (!m || busy) return;
    setText("");
    setError("");
    setBusy(true);
    setTurns((t) => [...t, { from: "user", text: m }]);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: m, state }) });
      if (!res.ok) throw new Error();
      const reply = (await res.json()) as Omit<ChatReply, "research">;
      setState(reply.state);
      setTurns((t) => [...t, { from: "bot", reply }]);
    } catch {
      setError("送信に失敗しました。もう一度送ってください。");
    } finally {
      setBusy(false);
    }
  }

  const last = turns.length - 1;
  return (
    <section className="chat" aria-label="相談して探す">
      <div className="chat-log" ref={logRef}>
        {turns.map((t, i) =>
          t.from === "user" ? (
            <p key={i} className="bubble user">
              {t.text}
            </p>
          ) : (
            <div key={i} className="bot">
              {t.reply.messages.map((m, j) => (
                <p key={j} className="bubble">
                  {m}
                </p>
              ))}
              {t.reply.cards.length > 0 && (
                <div className="chat-cards">
                  {t.reply.cards.slice(0, MAX_CARDS).map((p) => (
                    <ProgramCard key={p.id} p={p} compact />
                  ))}
                  {t.reply.cards.length > MAX_CARDS && <p className="hint">ほか{t.reply.cards.length - MAX_CARDS}件。「選んで探す」で全件を確認できます。</p>}
                </div>
              )}
              {t.reply.askContact && <LeadForm kind="notify" ctx={t.reply.state} label="通知を受け取るメールアドレス" />}
              {i === last && <Offers offers={t.reply.offers} ctx={t.reply.state} />}
              {i === last && t.reply.quick.length > 0 && (
                <div className="quick">
                  {t.reply.quick.map((q) => (
                    <button key={q} type="button" disabled={busy} onClick={() => send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}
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
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="状況を入力（ローマ字でも可）" aria-label="メッセージ" maxLength={500} />
        <button type="submit" disabled={busy || !text.trim()}>
          送信
        </button>
      </form>
    </section>
  );
}
