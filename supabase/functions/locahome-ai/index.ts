import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const geminiKey = Deno.env.get("GEMINI_API_KEY") ?? "";
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return json({ error: "LocaHome AI is not fully configured" }, 503);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return json({ error: "Authentication required" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid or expired session" }, 401);

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (!Array.isArray(payload?.messages) || payload.messages.length < 1 || payload.messages.length > 12) {
    return json({ error: "A conversation of 1 to 12 messages is required" }, 400);
  }
  const messages = payload.messages.map((item: any) => ({
    role: item?.role === "assistant" ? "model" : "user",
    text: String(item?.text ?? "").trim().slice(0, 2000),
  })).filter((item: { role: string; text: string }) => item.text);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "A user message is required" }, 400);
  }

  const contents = messages.map((item: { role: string; text: string }) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: [
                "You are LocaHome AI, the assistant for LocaHome, a rental-only accommodation marketplace.",
                "Help with finding apartments, houses, villas, studios, hotels and riads, understanding booking requests, contacting hosts, creating listings, and using the platform.",
                "Reply in the same language as the user. For Moroccan Darija, use simple Moroccan Darija in Arabic or Latin script matching the user.",
                "Be concise, practical, friendly, and ask one question at a time when information is missing.",
                "You cannot access the user's private account, live listing availability, bookings, payments, or identity documents. Never claim to have checked or changed them.",
                "Never invent prices, availability, addresses, policies, or booking confirmations. Direct users to the listing and host to confirm details.",
                "Never request passwords, API keys, payment card details, or identity document images. For account actions, guide the user to the secure LocaHome website.",
                "For unrelated questions, briefly explain that you mainly help with LocaHome."
              ].join(" "),
            }],
          },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 550 },
        }),
        signal: AbortSignal.timeout(25000),
      },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("LocaHome AI provider error", response.status);
      return json({ error: "AI response unavailable" }, 502);
    }
    const reply = data?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("").trim();
    if (!reply) return json({ error: "AI returned an empty response" }, 502);
    return json({ reply: reply.slice(0, 4000) });
  } catch (error) {
    console.error("LocaHome AI request failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: "LocaHome AI is temporarily unavailable. Please try again." }, 502);
  }
});
