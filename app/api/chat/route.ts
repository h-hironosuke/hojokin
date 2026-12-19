import { reply } from "@/lib/chat";
import { allow, readJson } from "@/lib/guard";
import { save } from "@/lib/store";

export async function POST(req: Request) {
  if (!allow(req, "chat", 30)) return Response.json({ error: "送信が多すぎます。少し待ってから送ってください。" }, { status: 429 });
  const body = await readJson(req);
  const text = typeof body?.text === "string" ? body.text.slice(0, 300) : "";
  if (!text.trim()) return Response.json({ error: "text is required" }, { status: 400 });
  const out = reply(text, body?.state);
  if (out.research) await save("research_requests", { ...out.research, source: "chat" }).catch((e) => console.error(e));
  const { research: _research, ...rest } = out;
  return Response.json(rest);
}
