import { reply, type ChatState } from "@/lib/chat";
import { save } from "@/lib/store";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown; state?: ChatState } | null;
  const text = typeof body?.text === "string" ? body.text.slice(0, 500) : "";
  if (!text.trim()) return Response.json({ error: "text is required" }, { status: 400 });
  const out = reply(text, body?.state && typeof body.state === "object" ? body.state : {});
  if (out.research) await save("research_requests", { ...out.research, source: "chat" }).catch((e) => console.error(e));
  const { research: _research, ...rest } = out;
  return Response.json(rest);
}
