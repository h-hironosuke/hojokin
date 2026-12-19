"use client";
import { useEffect, useMemo, useState } from "react";
import { offersFor, purposeById, purposesFor, searchPrograms } from "@/lib/catalog";
import { municipalities, prefNames, suggestRegions } from "@/lib/region";
import type { Audience } from "@/lib/types";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

type Region = { pref: string; city?: string; label: string };

export function Finder() {
  const [audience, setAudience] = useState<Audience>("individual");
  const [input, setInput] = useState("");
  const [region, setRegion] = useState<Region | null>(null);
  const [purpose, setPurpose] = useState<string | null>(null);

  // URLから状態を復元する（例: /?who=business&pref=東京都&purpose=equipment）。共有と動作確認に使う。
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const who: Audience = q.get("who") === "business" ? "business" : "individual";
    setAudience(who);
    const pref = q.get("pref");
    if (pref && prefNames.includes(pref)) {
      const city = municipalities.find((m) => m.pref === pref && m.name === q.get("city"))?.name;
      setRegion({ pref, city, label: city ? `${pref} ${city}` : pref });
    }
    const pid = q.get("purpose");
    if (pid && purposeById(pid)?.audience === who) setPurpose(pid);
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    const q = new URLSearchParams(window.location.search);
    const set = (k: string, v?: string | null) => (v ? q.set(k, v) : q.delete(k));
    set("who", audience === "business" ? "business" : null);
    set("pref", region?.pref);
    set("city", region?.city);
    set("purpose", purpose);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [restored, audience, region, purpose]);

  const suggestions = useMemo(() => (region ? [] : suggestRegions(input)), [input, region]);
  const result = useMemo(() => (purpose ? searchPrograms({ audience, purpose, pref: region?.pref, city: region?.city }) : null), [audience, purpose, region]);
  const ctx = { audience, pref: region?.pref, city: region?.city, purpose: purpose ?? undefined };

  function switchAudience(a: Audience) {
    setAudience(a);
    setPurpose(null);
  }

  return (
    <section className="finder" aria-label="選んで探す">
      <div className="segmented" role="tablist" aria-label="対象者">
        {(["individual", "business"] as const).map((a) => (
          <button key={a} role="tab" aria-selected={audience === a} onClick={() => switchAudience(a)}>
            {a === "individual" ? "個人" : "事業者"}
          </button>
        ))}
      </div>

      <div className="step">
        <h2>
          <span className="num">1</span>
          {audience === "individual" ? "どこに住んでいますか" : "事業所はどこですか"}
        </h2>
        {region ? (
          <p className="chosen">
            {region.label}
            <button type="button" className="link" onClick={() => { setRegion(null); setInput(""); }}>
              変更
            </button>
          </p>
        ) : (
          <>
            <input
              className="region-input"
              type="text"
              inputMode="text"
              placeholder="例: 奈良県 / 橿原市 / nara"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="都道府県または市区町村"
              autoComplete="off"
            />
            {suggestions.length > 0 && (
              <ul className="suggest">
                {suggestions.map((s) => (
                  <li key={s.label}>
                    <button type="button" onClick={() => setRegion(s)}>
                      {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {input.trim() && suggestions.length === 0 && <p className="hint">候補がありません。都道府県名から入力してください。</p>}
            <p className="hint">地域を選ばなくても、全国共通の制度は表示できます。</p>
          </>
        )}
      </div>

      <div className="step">
        <h2>
          <span className="num">2</span>何に使いますか
        </h2>
        <div className="tiles">
          {purposesFor(audience).map((p) => (
            <button key={p.id} type="button" className="tile" aria-pressed={purpose === p.id} onClick={() => setPurpose(p.id)}>
              <span aria-hidden="true">{p.icon}</span>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {result && purpose && (
        <div className="step results" aria-live="polite">
          <h2>
            <span className="num">3</span>
            {region ? `${region.label}で` : "全国で"}「{purposeById(purpose)!.label}」に使える制度 {result.all.length}件
          </h2>
          {region && result.local.length === 0 && (
            <div className="notice">
              <p>
                <b>{region.label}独自の制度は調査中です。</b>下は全国どこでも使える制度です。連絡先を残すと、地域の制度が見つかった時点で知らせます。
              </p>
              <LeadForm kind="notify" ctx={ctx} label="通知を受け取るメールアドレス" />
            </div>
          )}
          <div className="cards">
            {result.all.map((p) => (
              <ProgramCard key={p.id} p={p} />
            ))}
          </div>
          <Offers offers={offersFor(purpose)} ctx={ctx} />
        </div>
      )}
    </section>
  );
}
