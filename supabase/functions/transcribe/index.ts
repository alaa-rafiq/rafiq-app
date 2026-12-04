// RAFIQ: turns a short voice clip into text with Groq Whisper. The audio is forwarded and never stored or logged.
// Needs the secret GROQ_API_KEY (Supabase > Edge Functions > Secrets). Only signed-in users can call it.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX_BYTES = 1_500_000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const groq = Deno.env.get("GROQ_API_KEY");
  if (!groq) return json({ error: "not_configured" }, 503);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "auth" }, 401);
  const base = Deno.env.get("SUPABASE_URL");
  const who = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (!who?.id) return json({ error: "auth" }, 401);
  const inc = await req.formData().catch(() => null);
  const file = inc?.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) return json({ error: "file" }, 400);
  const lang = inc?.get("lang") === "en" ? "en" : "ar";
  const out = new FormData();
  out.append("file", file, file.name || "clip.webm");
  out.append("model", "whisper-large-v3-turbo");
  out.append("language", lang);
  out.append("temperature", "0");
  out.append("response_format", "json");
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${groq}` }, body: out });
  if (r.status === 429) return json({ error: "busy" }, 429);
  if (!r.ok) return json({ error: "upstream" }, 502);
  const t = await r.json();
  return json({ text: String(t.text ?? "").slice(0, 300) });
});
