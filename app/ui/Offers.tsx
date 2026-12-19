"use client";
import { useState } from "react";
import type { Offer } from "@/lib/types";
import { LeadForm, type LeadContext } from "./LeadForm";

export function Offers({ offers, ctx }: { offers: Offer[]; ctx: LeadContext }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!offers.length) return null;
  return (
    <div className="offers">
      <p className="offers-title">
        次の一歩 <span className="tag pr">PR</span>
      </p>
      {offers.map((o) => (
        <div key={o.id}>
          <button type="button" className="offer" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
            {o.label}
          </button>
          {open === o.id && <LeadForm kind="offer" offerId={o.id} ctx={ctx} label="提携先を準備中です。案内を受け取るメールアドレス" />}
        </div>
      ))}
    </div>
  );
}
