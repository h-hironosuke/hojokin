"use client";
import { useRouter } from "next/navigation";
import { SORTS, toSearch, type Query } from "@/lib/taxonomy";

export function SortSelect({ q }: { q: Query }) {
  const router = useRouter();
  return (
    <select className="sort" aria-label="並び替え" value={q.sort} onChange={(e) => router.push(`/subsidies?${toSearch({ ...q, sort: e.target.value as Query["sort"], page: 1 })}`)}>
      {SORTS.map((s) => (
        <option key={s.id} value={s.id}>
          {s.label}
        </option>
      ))}
    </select>
  );
}
