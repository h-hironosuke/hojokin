import { offers, purposeById } from "@/lib/catalog";
import { allow, readJson } from "@/lib/guard";
import { municipalities, prefNames } from "@/lib/region";
import { save } from "@/lib/store";

export async function POST(req: Request) {
  if (!allow(req, "lead", 5)) return Response.json({ error: "送信が多すぎます。少し待ってから送ってください。" }, { status: 429 });
  const b = await readJson(req, 2048);
  // 人には見えない欄。自動投稿はここを埋めるので、保存せずに成功を返す。
  if (typeof b?.website === "string" && b.website) return Response.json({ ok: true });
  const contact = typeof b?.contact === "string" ? b.contact.trim() : "";
  if (contact.length > 200 || !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(contact)) {
    return Response.json({ error: "メールアドレスの形式を確認してください。" }, { status: 400 });
  }
  // 定義済みの値だけを保存する
  const pref = typeof b?.pref === "string" && prefNames.includes(b.pref) ? b.pref : null;
  const city = pref && municipalities.some((m) => m.pref === pref && m.name === b?.city) ? (b!.city as string) : null;
  const purpose = typeof b?.purpose === "string" && purposeById(b.purpose) ? b.purpose : null;
  const offer_id = offers.some((o) => o.id === b?.offerId) ? (b!.offerId as string) : null;
  const audience = b?.audience === "business" || b?.audience === "individual" ? b.audience : null;
  try {
    await save("leads", { contact, kind: offer_id ? "offer" : "notify", offer_id, audience, pref, city, purpose });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "保存に失敗しました。時間をおいて試してください。" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
