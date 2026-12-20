"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { Chat } from "./Chat";

export function ChatWidget() {
  return <Suspense fallback={null}><ChatDialog /></Suspense>;
}

function ChatDialog() {
  // トップ内の Link 遷移では再マウントされないため、URL の変化を購読する。
  const fromLink = useSearchParams().get("tab") === "chat";
  const [manual, setManual] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = fromLink || manual;

  useEffect(() => {
    const el = dialog.current!;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const close = () => {
    setManual(false);
    if (fromLink) {
      const url = new URL(window.location.href);
      url.searchParams.delete("tab");
      // 同じリンクで次回も開けるようにする。検索条件と位置は変えない。
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  };

  return (
    <>
      <button type="button" className="chat-launcher" aria-haspopup="dialog" aria-label="補助金を相談する" onClick={() => setManual(true)}>
        <Avatar size={38} />
        <span>補助金を相談する</span>
      </button>
      <dialog
        ref={dialog}
        aria-label="補助金の相談窓口"
        className="chat-pop"
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      >
        <Chat onClose={close} />
      </dialog>
    </>
  );
}
