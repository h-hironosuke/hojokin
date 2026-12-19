"use client";
import { useEffect, useMemo, useState } from "react";
import { offersFor, programs, purposeById, purposesFor, searchPrograms } from "@/lib/catalog";
import { municipalities, prefNames, suggestRegions } from "@/lib/region";
import type { Audience } from "@/lib/types";
import { Icon } from "./Icon";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard } from "./ProgramCard";

const PAGE = 10;
const SAVED = "hojokin.region";

// 都道府県は地方→県の2回のタップで選ぶ。47個を一度に並べない。
const AREAS: [string, string[]][] = [
  ["北海道・東北", ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"]],
  ["関東", ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"]],
  ["中部", ["愛知県", "静岡県", "新潟県", "長野県", "岐阜県", "石川県", "富山県", "福井県", "山梨県"]],
  ["近畿", ["大阪府", "兵庫県", "京都府", "奈良県", "滋賀県", "和歌山県", "三重県"]],
  ["中国・四国", ["広島県", "岡山県", "山口県", "鳥取県", "島根県", "愛媛県", "香川県", "徳島県", "高知県"]],
  ["九州・沖縄", ["福岡県", "熊本県", "鹿児島県", "長崎県", "大分県", "宮崎県", "佐賀県", "沖縄県"]],
];

type Region = { pref: string; city?: string; label: string };

type Preset = { audience?: Audience; pref?: string; city?: string; purpose?: string; n: number } | null;

export function Finder({ preset }: { preset: Preset }) {
  const [audience, setAudience] = useState<Audience>("individual");
  const [input, setInput] = useState("");
  const [region, setRegion] = useState<Region | null>(null);
  const [purpose, setPurpose] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // 地域を決めずに全国の制度だけを見る場合
  const [skipRegion, setSkipRegion] = useState(false);
  const toRegion = (pref: string, city?: string): Region => ({ pref, city, label: city ? `${pref} ${city}` : pref });

  // URLから状態を復元する（例: /?who=business&pref=東京都&purpose=equipment）。共有と動作確認に使う。
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const who: Audience = q.get("who") === "business" ? "business" : "individual";
    setAudience(who);
    const pref = q.get("pref");
    if (pref && prefNames.includes(pref)) {
      const city = municipalities.find((m) => m.pref === pref && m.name === q.get("city"))?.name;
      setRegion(toRegion(pref, city));
    } else {
      // 前回選んだ地域を復元する。2回目からは選び直さなくてよい。
      try {
        const saved = JSON.parse(window.localStorage.getItem(SAVED) ?? "null");
        if (saved && prefNames.includes(saved.pref)) {
          const city = municipalities.find((m) => m.pref === saved.pref && m.name === saved.city)?.name;
          setRegion(toRegion(saved.pref, city));
        }
      } catch {}
    }
    const pid = q.get("purpose");
    if (pid && purposeById(pid)?.audience === who) {
      setPurpose(pid);
      if (!pref) setSkipRegion(true);
    }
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
    try {
      if (region) window.localStorage.setItem(SAVED, JSON.stringify({ pref: region.pref, city: region.city }));
    } catch {}
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [restored, audience, region, purpose]);

  // チャットの「全件を一覧で見る」から条件を受け取る
  useEffect(() => {
    if (!preset?.purpose) return;
    setAudience(preset.audience ?? "individual");
    if (preset.pref) setRegion(toRegion(preset.pref, preset.city));
    else setSkipRegion(true);
    setPurpose(preset.purpose);
    requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [preset]);

  const suggestions = useMemo(() => (region ? [] : suggestRegions(input)), [input, region]);
  const ready = !!region || skipRegion;
  const cities = useMemo(() => (region ? municipalities.filter((m) => m.pref === region.pref) : []), [region]);
  const result = useMemo(() => (purpose && ready ? searchPrograms({ audience, purpose, pref: region?.pref, city: region?.city }) : null), [audience, purpose, region, ready]);
  // トップに出す一覧。目的を選ぶ前でも中身が見えるようにする。
  const feed = useMemo(() => {
    const now = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const pool = programs.filter(
      (p) =>
        p.audience === audience &&
        p.status !== "ended" &&
        !(p.deadline && p.deadline < now) &&
        (p.level === "national" || !region || (p.prefs?.includes(region.pref) && (!region.city || !p.cities?.length || p.cities.some((c) => c.startsWith(region.city!) || region.city!.startsWith(c))))),
    );
    const added = (p: (typeof pool)[number]) => p.startAt ?? p.collectedAt ?? "";
    return {
      latest: pool.filter((p) => added(p) && added(p) <= now).sort((a, b) => added(b).localeCompare(added(a))).slice(0, 6),
      closing: pool.filter((p) => p.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 4),
    };
  }, [audience, region]);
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
          </h2>
          {region ? (
            <div className="chosen-box">
              <p className="chosen">
                <Icon name="pin" size={20} />
                <span>{region.label}</span>
                <button type="button" className="link" onClick={() => { setRegion(null); setInput(""); setArea(null); try { window.localStorage.removeItem(SAVED); } catch {} }}>
                  変更する
                </button>
              </p>
              <label className="city-select">
                <span>市区町村{region.city ? "" : "を選ぶと、その市の補助金も出ます"}</span>
                <select value={region.city ?? ""} onChange={(e) => setRegion(toRegion(region.pref, e.target.value || undefined))}>
                  <option value="">決めない（{region.pref}全体）</option>
                  {cities.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <>
              <div className="pref-picker">
                <div className="area-row" role="group" aria-label="地方">
                  {AREAS.map(([name]) => (
                    <button key={name} type="button" aria-pressed={area === name} onClick={() => setArea(name)}>
                      {name}
                    </button>
                  ))}
                </div>
                {area && (
                  <div className="pref-row" role="group" aria-label="都道府県">
                    {AREAS.find(([name]) => name === area)![1].map((pref) => (
                      <button key={pref} type="button" onClick={() => { setRegion(toRegion(pref)); setSkipRegion(false); }}>
                        {pref}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="region-box">
                <Icon name="search" size={20} />
                <input
                  className="region-input"
                  type="text"
                  placeholder="市区町村名で探す（例: 新宿区、世田谷区、tokyo）"
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  aria-label="都道府県または市区町村"
                  autoComplete="off"
                />
                {focused && suggestions.length > 0 && (
                  <ul className="suggest" onMouseDown={(e) => e.preventDefault()}>
                    {suggestions.map((s) => (
                      <li key={s.label}>
                        <button type="button" onClick={() => { setRegion(s); setSkipRegion(false); }}>
                          {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
          {!region && input.trim() && suggestions.length === 0 && <p className="hint">候補がありません。上のボタンから都道府県を選んでください。</p>}
        </div>

        <div className="step">
          <h2>
            <span className="step-no">STEP 2</span>何に使いますか
          </h2>
          {!ready && (
            <p className="hint">
              先に地域を選んでください。
              <button type="button" className="link" onClick={() => setSkipRegion(true)}>
                地域を決めずに全国共通の補助金だけ見る
              </button>
            </p>
          )}
          <div className="tiles" aria-disabled={!ready}>
            {purposesFor(audience).map((p) => (
              <button key={p.id} type="button" className="tile" disabled={!ready} aria-pressed={purpose === p.id} onClick={() => choosePurpose(p.id)}>
                <Icon name={p.id} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {!(result && purpose) && (feed.latest.length > 0 || feed.closing.length > 0) && (
        <div className="results feed">
          {feed.closing.length > 0 && (
            <>
              <h2 className="feed-title">
                <span className="results-where">{region ? region.label : "全国"}</span>締切が近い補助金
              </h2>
              <div className="cards">
                {feed.closing.map((p) => (
                  <ProgramCard key={p.id} p={p} />
                ))}
              </div>
            </>
          )}
          {feed.latest.length > 0 && (
            <>
              <h2 className="feed-title">
                <span className="results-where">{region ? region.label : "全国"}</span>新着の補助金
              </h2>
              <div className="cards">
                {feed.latest.map((p) => (
                  <ProgramCard key={p.id} p={p} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {result && purpose && (
        <div className="results" id="results" aria-live="polite">
          <div className="results-head">
            <h2>
              <span className="results-where">{region ? region.label : "全国"}</span>
              「{purposeById(purpose)!.label}」に使える補助金・給付金
              <strong>{result.all.length}</strong>件
            </h2>
            {result.local.length > 0 && (
              <div className="chips" role="group" aria-label="絞り込み">
                {([["all", `すべて ${result.all.length}`], ["local", `地域限定 ${result.local.length}`], ["national", `全国共通 ${result.national.length}`]] as const).map(([k, label]) => (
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
                <b>{region.label}だけで使える補助金は調査中です。</b>
                下は全国どこでも使える補助金・給付金です。連絡先を残すと、地域限定の補助金が見つかった時点で知らせます。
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
