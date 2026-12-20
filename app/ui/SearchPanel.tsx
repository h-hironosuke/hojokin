"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AREAS } from "@/lib/areas";
import { municipalities } from "@/lib/region";
import { DEFAULT_STATUSES, INDUSTRIES, STATUSES, toSearch, USE_GROUPS, USES, type Query, type Status } from "@/lib/taxonomy";

type Modal = null | "region" | "use" | "industry";
const EMPTY: Query = { q: "", pref: "", city: "", uses: [], industries: [], statuses: DEFAULT_STATUSES, min: "", max: "", sort: "new", page: 1, who: "" };

/** 詳細検索パネル。条件を変えるたびに該当件数を数え直す。「検索する」で一覧ページへ。 */
export function SearchPanel({ initial, compact }: { initial?: Partial<Query>; compact?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState<Query>({ ...EMPTY, ...initial, page: 1 });
  const [modal, setModal] = useState<Modal>(null);
  const [count, setCount] = useState<{ total: number; all: number } | null>(null);
  const [area, setArea] = useState(AREAS.find(([, ps]) => ps.includes(q.pref))?.[0] ?? AREAS[1][0]);
  const set = (patch: Partial<Query>) => setQ((x) => ({ ...x, ...patch }));
  const search = toSearch({ ...q, sort: undefined, page: 1 });

  useEffect(() => {
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/subsidies?count=1&${search}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then(setCount)
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [search]);

  const cities = useMemo(() => (q.pref ? municipalities.filter((m) => m.pref === q.pref) : []), [q.pref]);
  const toggle = (k: "uses" | "industries", id: string) => set({ [k]: q[k].includes(id) ? q[k].filter((x) => x !== id) : [...q[k], id] } as Partial<Query>);
  const labels = (ids: string[], pool: { id: string; label: string }[]) => ids.map((i) => pool.find((x) => x.id === i)?.label).filter(Boolean).join("、");
  const go = () => router.push(`/subsidies?${toSearch({ ...q, page: 1 })}`);

  return (
    <div className={`sp${compact ? " compact" : ""}`}>
      <form
        className="sp-form"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <div className="sp-row sp-who" role="group" aria-label="対象">
          {([["", "すべて"], ["business", "事業者・法人"], ["individual", "個人・家庭"]] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={q.who === v} onClick={() => set({ who: v })}>
              {l}
            </button>
          ))}
        </div>
        <label className="sp-row">
          <span className="sp-label">キーワード</span>
          <span className="sp-input">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            <input value={q.q} onChange={(e) => set({ q: e.target.value })} placeholder="例: 省エネ、八尾市、エアコン" maxLength={60} />
          </span>
        </label>
        <div className="sp-row sp-pick">
          <span className="sp-label">地域を選択</span>
          <button type="button" onClick={() => setModal("region")}>
            <span className={q.pref ? "" : "ph"}>{q.pref ? `${q.pref}${q.city ? ` ${q.city}` : ""}` : "選択してください"}</span>
            <i>選択する</i>
          </button>
        </div>
        <div className="sp-row sp-pick">
          <span className="sp-label">利用目的を選択</span>
          <button type="button" onClick={() => setModal("use")}>
            <span className={q.uses.length ? "" : "ph"}>{q.uses.length ? labels(q.uses, USES) : "選択してください"}</span>
            <i>選択する</i>
          </button>
        </div>
        <div className="sp-row sp-pick">
          <span className="sp-label">業種を選択</span>
          <button type="button" onClick={() => setModal("industry")}>
            <span className={q.industries.length ? "" : "ph"}>{q.industries.length ? labels(q.industries, INDUSTRIES) : "選択してください"}</span>
            <i>選択する</i>
          </button>
        </div>
        <fieldset className="sp-row">
          <legend className="sp-label">公募ステータス</legend>
          <div className="sp-checks">
            {STATUSES.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={q.statuses.includes(s.id)}
                  onChange={() => {
                    const next = q.statuses.includes(s.id) ? q.statuses.filter((x) => x !== s.id) : [...q.statuses, s.id];
                    set({ statuses: (next.length ? next : DEFAULT_STATUSES) as Status[] });
                  }}
                />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="sp-row">
          <span className="sp-label">上限金額・助成額</span>
          <div className="sp-range">
            <input inputMode="numeric" aria-label="下限（万円）" value={q.min} onChange={(e) => set({ min: e.target.value.replace(/\D/g, "").slice(0, 7) })} placeholder="下限" />
            <span>〜</span>
            <input inputMode="numeric" aria-label="上限（万円）" value={q.max} onChange={(e) => set({ max: e.target.value.replace(/\D/g, "").slice(0, 7) })} placeholder="上限" />
            <span>万円</span>
          </div>
        </div>
        <p className="sp-count" aria-live="polite">
          <b>{count ? count.total.toLocaleString() : "—"}</b>件 / <b>{count ? count.all.toLocaleString() : "—"}</b>件中
        </p>
        <div className="sp-buttons">
          <button type="submit" className="sp-submit">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            検索する
          </button>
          <button type="button" className="sp-clear" onClick={() => setQ(EMPTY)}>
            条件をすべて解除
          </button>
        </div>
      </form>

      {modal && (
        <div className="md-back" role="dialog" aria-modal="true" onClick={() => setModal(null)}>
          <div className="md" onClick={(e) => e.stopPropagation()}>
            <div className="md-head">
              <h3>{modal === "region" ? "地域を選択" : modal === "use" ? "利用目的を選択（複数可）" : "業種を選択（複数可）"}</h3>
              <button type="button" className="md-x" aria-label="閉じる" onClick={() => setModal(null)}>
                ×
              </button>
            </div>
            <div className="md-body">
              {modal === "region" && (
                <>
                  <div className="md-areas">
                    {AREAS.map(([name]) => (
                      <button key={name} type="button" aria-pressed={area === name} onClick={() => setArea(name)}>
                        {name}
                      </button>
                    ))}
                  </div>
                  <div className="md-grid">
                    <button type="button" aria-pressed={!q.pref} onClick={() => set({ pref: "", city: "" })}>
                      全国
                    </button>
                    {AREAS.find(([n]) => n === area)![1].map((p) => (
                      <button key={p} type="button" aria-pressed={q.pref === p} onClick={() => set({ pref: p, city: "" })}>
                        {p}
                      </button>
                    ))}
                  </div>
                  {q.pref && (
                    <label className="md-city">
                      市区町村（任意）
                      <select value={q.city} onChange={(e) => set({ city: e.target.value })}>
                        <option value="">{q.pref}全体</option>
                        {cities.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {modal === "use" &&
                USE_GROUPS.map((g) => (
                  <section key={g.label} className="md-group">
                    <h4>{g.label}</h4>
                    <div className="md-checks">
                      {g.items.map((u) => (
                        <label key={u.id}>
                          <input type="checkbox" checked={q.uses.includes(u.id)} onChange={() => toggle("uses", u.id)} />
                          {u.label}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              {modal === "industry" && (
                <div className="md-checks">
                  {INDUSTRIES.map((u) => (
                    <label key={u.id}>
                      <input type="checkbox" checked={q.industries.includes(u.id)} onChange={() => toggle("industries", u.id)} />
                      {u.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="md-foot">
              <span>
                <b>{count ? count.total.toLocaleString() : "—"}</b>件が該当
              </span>
              <button type="button" className="md-clear" onClick={() => (modal === "region" ? set({ pref: "", city: "" }) : set({ [modal === "use" ? "uses" : "industries"]: [] } as Partial<Query>))}>
                クリア
              </button>
              <button type="button" className="md-ok" onClick={() => setModal(null)}>
                決定する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
