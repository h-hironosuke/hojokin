import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * 連絡先と調査依頼を保存する。
 * SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY があれば Supabase に、なければ .data/ にJSON Linesで書く。
 */
export async function save(table: "leads" | "research_requests", row: Record<string, unknown>) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    const res = await fetch(`${url}/rest/v1/${table}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`Supabase ${table}: ${res.status} ${await res.text()}`);
    return;
  }
  const dir = path.join(process.cwd(), ".data");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, `${table}.jsonl`), JSON.stringify({ ...row, created_at: new Date().toISOString() }) + "\n");
}
