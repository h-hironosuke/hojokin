"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Region } from "@/lib/areas";
import type { ChatState } from "@/lib/chat";
import { toSearch } from "@/lib/taxonomy";
import { Avatar } from "./Avatar";
import { Chat } from "./Chat";

/** 右下の相談窓口。?tab=chat で開いた状態で表示する。 */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [region, setRegion] = useState<Region | null>(null);
  const router = useRouter();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "chat") setOpen(true);
  }, []);
  const openAll = (s: ChatState) => {
    setOpen(false);
    router.push(`/subsidies?${toSearch({ who: s.audience ?? "", pref: s.pref, city: s.city })}`);
  };
  return (
    <>
      {!open && (
        <button type="button" className="chat-launcher" onClick={() => setOpen(true)}>
          <Avatar size={52} />
          <span>
            <b>補助金を相談する</b>
            <small>状況を書くだけで案内します</small>
          </span>
        </button>
      )}
      <div className={`chat-pop${open ? " open" : ""}`} aria-hidden={!open}>
        <Chat region={region} setRegion={setRegion} onOpenAll={openAll} onClose={() => setOpen(false)} />
      </div>
    </>
  );
}
