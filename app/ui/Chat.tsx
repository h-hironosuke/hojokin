"use client";
import { useEffect, useRef, useState } from "react";
import type { ChatReply } from "@/lib/chat";
import { REGION_QUICK } from "@/lib/defs";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

type Answer = Omit<ChatReply, "research">;
type Turn = { question: string; messages: string[] };
const INTRO: Answer = {
  state: {},
  messages: ["お住まいか事業所の地域を教えてください。探したい内容も一緒に入力できます。"],
  quick: REGION_QUICK,
  cards: [],
  offers: [],
  askContact: false,
};
const PAGE_SIZE = 3;

export function Chat({ onClose }: { onClose: () => void }) {
  // 過去の発言は確定時の文面を保持。選択肢・申込欄・候補は最新の回答だけに付ける。
  const [history, setHistory] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState<Answer>(INTRO);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const lastQuestion = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const remaining = answer.cards.length - visible;
  const busy = Boolean(pending);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const q = lastQuestion.current;
    if (error) el.scrollTop = el.scrollHeight;
    else if (q) el.scrollTop += q.getBoundingClientRect().top - el.getBoundingClientRect().top - 12;
    else el.scrollTop = 0;
  }, [history, pending, error]);

  function reset() {
    request.current?.abort();
    request.current = null;
    setHistory([]);
    setAnswer(INTRO);
    setVisible(PAGE_SIZE);
    setError("");
    setText("");
    setPending("");
    input.current?.focus();
  }

  async function send(message: string) {
    const question = message.trim();
    if (!question || request.current) return;
    const ctl = new AbortController();
    request.current = ctl;
    const timer = window.setTimeout(() => ctl.abort(), 20000);
    setPending(question);
    setError("");
    setText("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctl.signal,
        body: JSON.stringify({ text: question, state: answer.state }),
      });
      if (!res.ok) throw new Error(res.status === 429 ? "limit" : "network");
      const reply = (await res.json()) as Answer;
      if (request.current !== ctl) return;
      setHistory((h) => [...h, { question, messages: reply.messages }]);
      setAnswer(reply);
      setVisible(PAGE_SIZE);
    } catch (err) {
      if (request.current !== ctl) return;
      setError(err instanceof Error && err.message === "limit"
        ? "送信回数が上限に達しました。少し待ってから再送してください。"
        : "送信できませんでした。入力内容を確認して再送してください。");
      setText(question);
    } finally {
      window.clearTimeout(timer);
      if (request.current === ctl) {
        request.current = null;
        setPending("");
      }
    }
  }

  return (
    <section className="chat" aria-label="相談して探す">
      <header className="chat-head">
        <Avatar size={38} />
        <div>
          <p className="chat-title">補助金の相談窓口</p>
          <p className="chat-sub">自動応答</p>
        </div>
        {(history.length > 0 || busy || error) && <button type="button" className="chat-reset" onClick={reset}>最初から</button>}
        <button type="button" className="chat-close" aria-label="相談窓口を閉じる" onClick={onClose}>×</button>
      </header>
      <div className="chat-log" ref={log}>
        <p className="bubble">{INTRO.messages[0]}</p>
        <div role="log" aria-label="相談履歴" aria-live="polite" className="chat-history">
          {history.map(({ question, messages }, i) => (
            <div className="chat-turn" key={i}>
              <p className="bubble user" ref={!busy && i === history.length - 1 ? lastQuestion : null}>{question}</p>
              {messages.map((m, j) => <p key={j} className="bubble">{m}</p>)}
            </div>
          ))}
          {busy && (
            <div className="chat-turn">
              <p className="bubble user" ref={lastQuestion}>{pending}</p>
              <p className="bubble">確認しています…</p>
            </div>
          )}
        </div>
        {!busy && (
          <div className="bot" key={history.length}>
            {error && <p className="error" role="alert">{error}</p>}
            {answer.askContact && <LeadForm kind="notify" ctx={answer.state} label="通知を受け取るメールアドレス" />}
            {answer.showOffers && <Offers offers={answer.offers} ctx={answer.state} />}
            {answer.quickLabel && <p className="chat-count">{answer.quickLabel}</p>}
            {answer.quick.length > 0 && (
              <div className="quick">
                {answer.quick.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}
              </div>
            )}
            {answer.cards.length > 0 && (
              <>
                <p className="chat-count">
                  {answer.referenceOnly ? "参考情報" : "候補"} {answer.cards.length <= PAGE_SIZE
                    ? `${answer.cards.length}件`
                    : `${Math.min(visible, answer.cards.length)}件 / 全${answer.cards.length}件`}
                </p>
                <div className="chat-cards">
                  {answer.cards.slice(0, visible).map((p) => <ProgramCard key={p.id} p={p} compact />)}
                </div>
                {remaining > 0 && (
                  <button type="button" className="open-all" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    次の{Math.min(PAGE_SIZE, remaining)}件を見る
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input
          ref={input} type="text" value={text} readOnly={busy} onChange={(e) => setText(e.target.value)}
          placeholder={history.length ? "回答や質問を入力" : "例：八尾市でお店のエアコンを交換"}
          aria-label="メッセージ" maxLength={300}
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="送信"><Icon name="send" size={20} /></button>
      </form>
    </section>
  );
}
