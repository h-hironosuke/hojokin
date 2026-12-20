"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { offersFor, purposeById, purposesFor } from "@/lib/defs";
import { municipalities, prefNames, suggestRegions } from "@/lib/region";
import type { Audience, Program } from "@/lib/types";
import { Icon } from "./Icon";
import { LeadForm } from "./LeadForm";
import { Offers } from "./Offers";
import { ProgramCard, ProgramTile } from "./ProgramCard";
import { GOAL_LABEL, GOALS, goalFits, SIZE_OPTIONS, sizeFits } from "@/lib/goals";

const PAGE = 10;
const SHELF = 14;
const SAVED = "hojokin.region";

export type Region = { pref: string; city?: string; label: string };
export const toRegion = (pref: string, city?: string): Region => ({ pref, city, label: city ? `${pref} ${city}` : pref });

// 都道府県は地方→県の2回のタップで選ぶ。47個を一度に並べない。
const AREAS: [string, string[]][] = [
  ["北海道・東北", ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"]],
  ["関東", ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"]],
  ["中部", ["愛知県", "静岡県", "新潟県", "長野県", "岐阜県", "石川県", "富山県", "福井県", "山梨県"]],
  ["近畿", ["大阪府", "兵庫県", "京都府", "奈良県", "滋賀県", "和歌山県", "三重県"]],
  ["中国・四国", ["広島県", "岡山県", "山口県", "鳥取県", "島根県", "愛媛県", "香川県", "徳島県", "高知県"]],
  ["九州・沖縄", ["福岡県", "熊本県", "鹿児島県", "長崎県", "大分県", "宮崎県", "佐賀県", "沖縄県"]],
];

type Result = { all: Program[]; local: number; national: number };
type Browse = { closing: Program[]; latest: Program[]; local: Program[]; byPurpose: { id: string; count: number; items: Program[] }[] };
type Preset = { audience?: Audience; purpose?: string; n: number } | null;
type Props = {
  audience: Audience;
  setAudience: (a: Audience) => void;
  region: Region | null;
  setRegion: (r: Region | null) => void;
  preset: Preset;
};

/** 横スクロールの棚。PCでは左右のボタンで送る。 */
function Shelf({ icon, title, count, onAll, items }: { icon?: string; title: string; count?: number; onAll?: () => void; items: Program[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  if (!items.length) return null;
  return (
    <section className="shelf">
      <header className="shelf-head">
        <h2>
          {icon && <Icon name={icon} size={20} />}
          {title}
          {count !== undefined && <span className="shelf-count">{count}件</span>}
        </h2>
        {onAll && (
          <button type="button" className="link" onClick={onAll}>
            すべて見る
          </button>
        )}
        <span className="shelf-nav">
          <button type="button" aria-label="前へ" onClick={() => move(-1)}>‹</button>
          <button type="button" aria-label="次へ" onClick={() => move(1)}>›</button>
        </span>
      </header>
      <div className="shelf-row" ref={ref}>
        {items.map((p) => (
          <ProgramTile key={p.id} p={p} />
        ))}
        {onAll && count !== undefined && count > items.length && (
          <button type="button" className="ptile more-tile" onClick={onAll}>
            残り{count - items.length}件を見る
          </button>
        )}
      </div>
    </section>
  );
}

export function Finder({ audience, setAudience, region, setRegion, preset }: Props) {
  const [input, setInput] = useState("");
  const [purpose, setPurpose] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // 地域を決めずに全国共通の補助金だけを見る場合
  const [skipRegion, setSkipRegion] = useState(false);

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
    // 初回だけ実行する
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const toResults = () => requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));

  // 相談窓口の「一覧で見る」から目的を受け取る。地域と対象者は共有の状態で届く。
  useEffect(() => {
    if (!preset?.purpose) return;
    setPurpose(preset.purpose);
    if (!region) setSkipRegion(true);
    toResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const ready = !!region || skipRegion;
  const suggestions = useMemo(() => (region ? [] : suggestRegions(input)), [input, region]);
  const cities = useMemo(() => (region ? municipalities.filter((m) => m.pref === region.pref) : []), [region]);
  // 補助金のデータはサーバーから取る。件数が増えても画面の読み込みを重くしない。
  const query = (extra: Record<string, string | undefined | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ who: audience, pref: region?.pref, city: region?.city, ...extra })) if (v) q.set(k, v);
    return q.toString();
  };
  const [result, setResult] = useState<Result | null>(null);
  const [shelves, setShelves] = useState<Browse | null>(null);
  useEffect(() => {
    if (!restored) return;
    if (!purpose || !ready) return setResult(null);
    let live = true;
    fetch(`/api/search?${query({ purpose })}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Result | null) => live && setResult(d))
      .catch(() => live && setResult({ all: [], local: 0, national: 0 }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, audience, purpose, region, ready]);
  useEffect(() => {
    if (!restored) return;
    let live = true;
    fetch(`/api/browse?${query({})}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Browse | null) => live && setShelves(d))
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, audience, region]);
  const ctx = { audience, pref: region?.pref, city: region?.city, purpose: purpose ?? undefined };

  function switchAudience(a: Audience) {
    setAudience(a);
    setPurpose(null);
  }

  const [scope, setScope] = useState<"all" | "local" | "national">("all");
  const [shown, setShown] = useState(PAGE);
  const [goal, setGoal] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  useEffect(() => {
    setScope("all");
    setShown(PAGE);
    setGoal(null);
  }, [audience, region, purpose]);
  // 同じ名前の補助金は1件にまとめ、やりたいこと・従業員数で絞る
  const base = useMemo(() => {
    if (!result) return [];
    const names = new Set<string>();
    return result.all.filter((p) => !names.has(p.name) && names.add(p.name));
  }, [result]);
  const fits = (p: Program, g = goal, z = size) => (!g || !purpose || goalFits(purpose, g, p)) && (!z || audience !== "business" || sizeFits(z, p));
  const narrowed = base.filter((p) => fits(p));
  const list = scope === "all" ? narrowed : narrowed.filter((p) => (p.level === "national") === (scope === "national"));
  const goals = purpose && audience === "business" ? Object.keys(GOALS[purpose] ?? {}).map((g) => [g, base.filter((p) => fits(p, g)).length] as const).filter(([, n]) => n > 0) : [];
  const sizes = audience === "business" ? SIZE_OPTIONS.map((z) => [z, base.filter((p) => fits(p, goal, z)).length] as const) : [];
  const openCount = narrowed.filter((p) => p.status !== "ended").length;

  function choosePurpose(id: string) {
    setPurpose(id);
    if (!region) setSkipRegion(true);
    // 選んだ直後に結果へ移動する。スマホではタイルの下に結果が隠れるため。
    toResults();
  }
  const where = region ? region.label : "全国";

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

        <div className="steps">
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
      </div>

      {result && purpose ? (
        <div className="results" id="results" aria-live="polite">
          <div className="results-head">
            <h2>
              <span className="results-where">{where}</span>
              「{purposeById(purpose)!.label}」に使える補助金・給付金
              <strong>{openCount}</strong>件{narrowed.length > openCount && <small>（ほか受付終了 {narrowed.length - openCount}件）</small>}
            </h2>
            <div className="chips" role="group" aria-label="絞り込み">
              {result.local > 0 &&
                ([["all", `すべて ${narrowed.length}`], ["local", `地域限定 ${narrowed.filter((p) => p.level !== "national").length}`], ["national", `全国共通 ${narrowed.filter((p) => p.level === "national").length}`]] as const).map(([k, label]) => (
                  <button key={k} type="button" aria-pressed={scope === k} onClick={() => { setScope(k); setShown(PAGE); }}>
                    {label}
                  </button>
                ))}
              <button type="button" className="back-top" onClick={() => setPurpose(null)}>
                カテゴリ一覧に戻る
              </button>
            </div>
          </div>
          {(goals.length > 0 || sizes.length > 0) && (
            <div className="narrow" role="group" aria-label="条件で絞り込む">
              {goals.length > 0 && (
                <div className="narrow-row">
                  <p className="narrow-q">{GOAL_LABEL[purpose]}</p>
                  <div className="chips">
                    {goals.map(([g, n]) => (
                      <button key={g} type="button" aria-pressed={goal === g} onClick={() => { setGoal(goal === g ? null : g); setShown(PAGE); }}>
                        {g} <span className="chip-n">{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {sizes.length > 0 && (
                <div className="narrow-row">
                  <p className="narrow-q">従業員数はどれに近いですか。</p>
                  <div className="chips">
                    {sizes.map(([z, n]) => (
                      <button key={z} type="button" aria-pressed={size === z} onClick={() => { setSize(size === z ? null : z); setShown(PAGE); }}>
                        {z} <span className="chip-n">{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(goal || size) && (
                <p className="narrow-result">
                  {base.length}件から<b>{narrowed.length}件</b>に絞りました。
                  <button type="button" className="linkish" onClick={() => { setGoal(null); setSize(null); }}>条件を外す</button>
                </p>
              )}
            </div>
          )}
          {!region && (
            <div className="notice">
              <p>
                <b>地域を選ぶと、都道府県・市区町村だけの補助金も出ます。</b>上の STEP 1 で選んでください。
              </p>
            </div>
          )}
          {region && result.local === 0 && (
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
      ) : (
        <div className="shelves">
          {!shelves && <p className="hint">読み込んでいます…</p>}
          {shelves && (
            <>
              <Shelf title={`${where}で締切が近い補助金`} items={shelves.closing} />
              {region && <Shelf title={`${region.label}だけの補助金`} items={shelves.local} />}
              <Shelf title="新着の補助金" items={shelves.latest} />
              {shelves.byPurpose.map((s) => (
                <Shelf key={s.id} icon={s.id} title={purposeById(s.id)!.label} count={s.count} items={s.items} onAll={() => choosePurpose(s.id)} />
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
