import Link from "next/link";
import { AREAS, MAJOR_PREFS } from "@/lib/areas";
import { INDUSTRIES, toSearch, USE_GROUPS } from "@/lib/taxonomy";

/** 業種・利用目的・都道府県から探すリンク集（トップと一覧の下部） */
export function BrowseLinks({ counts }: { counts: Record<string, number> }) {
  return (
    <>
      <section className="bl">
        <h2 className="bl-h">業種・対象事業者から補助金・助成金・給付金を探す</h2>
        <div className="bl-tags">
          {INDUSTRIES.map((x) => (
            <Link key={x.id} href={`/subsidies?${toSearch({ industries: [x.id] })}`}>
              {x.label}
            </Link>
          ))}
        </div>
      </section>
      <section className="bl">
        <h2 className="bl-h">利用目的から補助金・助成金・給付金を探す</h2>
        {USE_GROUPS.map((g) => (
          <div key={g.label}>
            <h3 className="bl-sub">{g.label}</h3>
            <div className="bl-tags hash">
              {g.items.map((x) => (
                <Link key={x.id} href={`/subsidies?${toSearch({ uses: [x.id] })}`}>
                  #{x.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="bl" id="prefs">
        <h2 className="bl-h">都道府県別の補助金・助成金・給付金</h2>
        <div className="bl-major">
          {MAJOR_PREFS.map((p) => (
            <Link key={p} href={`/subsidies?${toSearch({ pref: p })}`}>
              {p.replace(/[都府県]$/, "")}
              <small>{(counts[p] ?? 0).toLocaleString()}件</small>
            </Link>
          ))}
        </div>
        {AREAS.map(([area, prefs]) => (
          <div key={area}>
            <h3 className="bl-sub">{area}</h3>
            <div className="bl-prefs">
              {prefs.map((p) => (
                <Link key={p} href={`/subsidies?${toSearch({ pref: p })}`}>
                  {p} 補助金<span>{(counts[p] ?? 0).toLocaleString()}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
