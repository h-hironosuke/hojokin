import { save } from "@/lib/store";

const str = (v: unknown, max = 100) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const contact = str(b?.contact, 200);
  if (!contact || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
    return Response.json({ error: "メールアドレスの形式を確認してください。" }, { status: 400 });
  }
  const kind = b?.kind === "offer" ? "offer" : "notify";
  try {
    await save("leads", { contact, kind, offer_id: str(b?.offerId), audience: str(b?.audience), pref: str(b?.pref), city: str(b?.city), purpose: str(b?.purpose) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "保存に失敗しました。時間をおいて試してください。" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
