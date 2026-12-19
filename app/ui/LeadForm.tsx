"use client";
import { useState } from "react";

export type LeadContext = { audience?: string; pref?: string; city?: string; purpose?: string };

export function LeadForm({ kind, offerId, ctx, label }: { kind: "notify" | "offer"; offerId?: string; ctx: LeadContext; label: string }) {
  const [contact, setContact] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [website, setWebsite] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact, kind, offerId, website, audience: ctx.audience, pref: ctx.pref, city: ctx.city, purpose: ctx.purpose }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "送信に失敗しました。");
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "送信に失敗しました。");
      setStatus("idle");
    }
  }

  if (status === "done") return <p className="lead-done">登録しました。{kind === "notify" ? "補助金が見つかった時点でメールを送ります。" : "案内の準備ができ次第、メールを送ります。"}</p>;
  return (
    <form className="lead" onSubmit={submit}>
      <label>
        <span>{label}</span>
        <span className="lead-row">
          <input type="email" required placeholder="mail@example.com" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" />
          <button type="submit" disabled={status === "sending"}>
            {status === "sending" ? "送信中" : "登録する"}
          </button>
        </span>
      </label>
      <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <p className="fine">メールアドレスは、この案内の連絡にだけ使います。</p>
    </form>
  );
}
