import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUSINESS_WA_LINK = "https://wa.me/212723223495";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function dbRequest(path: string, init: RequestInit = {}) {
  return await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function getAuthenticatedUser(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  const apiKey = req.headers.get("apikey") ?? "";
  if (!authorization.startsWith("Bearer ") || !apiKey) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: apiKey, Authorization: authorization },
  });
  if (!response.ok) return null;
  return await response.json();
}

async function hashCode(code: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SERVICE_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function generateCode() {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1_000_000).padStart(6, "0");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "Server configuration error" }, 500);

  const user = await getAuthenticatedUser(req);
  if (!user?.id) return json({ error: "Session expirée. Reconnectez-vous." }, 401);

  let body: { action?: string };
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  if (body.action === "status") {
    const response = await dbRequest(
      `whatsapp_account_links?select=wa_id,verified_at&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
    );
    if (!response.ok) return json({ error: "Impossible de vérifier le statut WhatsApp" }, 500);
    const rows = await response.json();
    const link = Array.isArray(rows) ? rows[0] : null;
    return json({ linked: !!link, wa_id: link?.wa_id ?? null, verified_at: link?.verified_at ?? null });
  }

  if (body.action !== "start") return json({ error: "Action inconnue" }, 400);

  const existingResponse = await dbRequest(
    `whatsapp_account_links?select=wa_id,verified_at&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
  );
  if (!existingResponse.ok) return json({ error: "Impossible de vérifier le statut WhatsApp" }, 500);
  const existingRows = await existingResponse.json();
  if (Array.isArray(existingRows) && existingRows[0]) {
    return json({ linked: true, wa_id: existingRows[0].wa_id, verified_at: existingRows[0].verified_at });
  }

  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const recentResponse = await dbRequest(
    `whatsapp_account_link_codes?select=code_hash&user_id=eq.${encodeURIComponent(user.id)}&created_at=gte.${encodeURIComponent(since)}`,
  );
  if (!recentResponse.ok) return json({ error: "Impossible de créer le code" }, 500);
  const recent = await recentResponse.json();
  if (Array.isArray(recent) && recent.length >= 3) {
    return json({ error: "Vous avez demandé plusieurs codes. Réessayez dans 15 minutes." }, 429);
  }

  const code = generateCode();
  const codeHash = await hashCode(code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const insertResponse = await dbRequest("whatsapp_account_link_codes", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ code_hash: codeHash, user_id: user.id, expires_at: expiresAt }),
  });
  if (!insertResponse.ok) {
    console.error("Could not create WhatsApp link code", insertResponse.status);
    return json({ error: "Impossible de créer le code. Réessayez." }, 500);
  }

  const message = `LOCAHOME LINK ${code}`;
  return json({
    linked: false,
    code,
    expires_at: expiresAt,
    wa_link: `${BUSINESS_WA_LINK}?text=${encodeURIComponent(message)}`,
  });
});
