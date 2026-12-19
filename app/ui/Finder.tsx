"use client";
import { useEffect, useMemo, useState } from "react";
import { offersFor, purposeById, purposesFor, searchPrograms } from "@/lib/catalog";
import { municipalities, prefNames, suggestRegions } from "@/lib/region";
import type { Audience } from "@/lib/types";
import { Icon } from "./Icon";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

const PAGE = 10;

type Region = { pref: string; city?: string; label: string };

type Preset = { audience?: Audience; pref?: string; city?: string; purpose?: string; n: number } | null;

export function Finder({ preset }: { preset: Preset }) {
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

  // チャットの「全件を一覧で見る」から条件を受け取る
  useEffect(() => {
    if (!preset?.purpose) return;
    setAudience(preset.audience ?? "individual");
    setRegion(preset.pref ? { pref: preset.pref, city: preset.city, label: preset.city ? `${preset.pref} ${preset.city}` : preset.pref } : null);
    setPurpose(preset.purpose);
    requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [preset]);

  const suggestions = useMemo(() => (region ? [] : suggestRegions(input)), [input, region]);
  const result = useMemo(() => (purpose ? searchPrograms({ audience, purpose, pref: region?.pref, city: region?.city }) : null), [audience, purpose, region]);
  const ctx = { audience, pref: region?.pref, city: region?.city, purpose: purpose ?? undefined };

  function switchAudience(a: Audience) {
    setAudience(a);
    setPurpose(null);
  }

  const [scope, setScope] = useState<"all" | "local" | "national">("all");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    setScope("all");
    setShown(PAGE);
  }, [audience, region, purpose]);
  const list = result ? (scope === "local" ? result.local : scope === "national" ? result.national : result.all) : [];

  function choosePurpose(id: string) {
    setPurpose(id);
    // 選んだ直後に結果へ移動する。スマホではタイルの下に結果が隠れるため。
    requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <section className="finder" aria-label="選んで探す">
      <div className="search-panel">
        <div className="segmented" role="tablist" aria-label="対象者">
          {(["individual", "business"] as const).map((a) => (
            <button key={a} role="tab" aria-selected={audience === a} onClick={() => switchAudience(a)}>
              {a === "individual" ? "個人・家庭" : "事業者・法人"}
            </button>
          ))}
        </div>

        <div className="step">
          <h2>
            <span className="step-no">STEP 1</span>
            {audience === "individual" ? "お住まいの地域" : "事業所の地域"}
            <span className="optional">任意</span>
          </h2>
          {region ? (
            <p className="chosen">
              <Icon name="pin" size={20} />
              <span>{region.label}</span>
              <button type="button" className="link" onClick={() => { setRegion(null); setInput(""); }}>
                変更する
              </button>
            </p>
          ) : (
            <div className="region-box">
              <Icon name="search" size={20} />
              <input
                className="region-input"
                type="text"
                placeholder="都道府県・市区町村（例: 奈良県、橿原市、nara）"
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
            </div>
          )}
          {!region && input.trim() && suggestions.length === 0 && <p className="hint">候補がありません。都道府県名から入力してください。</p>}
        </div>

        <div className="step">
          <h2>
            <span className="step-no">STEP 2</span>何に使いますか
          </h2>
          <div className="tiles">
            {purposesFor(audience).map((p) => (
              <button key={p.id} type="button" className="tile" aria-pressed={purpose === p.id} onClick={() => choosePurpose(p.id)}>
                <Icon name={p.id} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {result && purpose && (
        <div className="results" id="results" aria-live="polite">
          <div className="results-head">
            <h2>
              <span className="results-where">{region ? region.label : "全国"}</span>
              「{purposeById(purpose)!.label}」に使える制度
              <strong>{result.all.length}</strong>件
            </h2>
            {result.local.length > 0 && (
              <div className="chips" role="group" aria-label="絞り込み">
                {([["all", `すべて ${result.all.length}`], ["local", `地域の制度 ${result.local.length}`], ["national", `全国の制度 ${result.national.length}`]] as const).map(([k, label]) => (
                  <button key={k} type="button" aria-pressed={scope === k} onClick={() => { setScope(k); setShown(PAGE); }}>
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {region && result.local.length === 0 && (
            <div className="notice">
              <p>
                <b>{region.label}独自の制度は調査中です。</b>
                下は全国どこでも使える制度です。連絡先を残すと、地域の制度が見つかった時点で知らせます。
              </p>
              <LeadForm kind="notify" ctx={ctx} label="通知を受け取るメールアドレス" />
            </div>
          )}
          <div className="cards">
            {list.slice(0, shown).map((p) => (
              <ProgramCard key={p.id} p={p} />
            ))}
          </div>
          {list.length > shown && (
            <button type="button" className="more" onClick={() => setShown(shown + PAGE)}>
              さらに{Math.min(PAGE, list.length - shown)}件を表示（残り{list.length - shown}件）
            </button>
          )}
          <Offers offers={offersFor(purpose)} ctx={ctx} />
        </div>
      )}
    </section>
  );
}
