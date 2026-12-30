import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-hub-signature-256",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyMetaSignature(rawBody: string, signature: string, appSecret: string) {
  if (!signature.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = "sha256=" + hex(digest);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GRAPH_VERSION = "v27.0";

async function dbRequest(path: string, init: RequestInit = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Supabase server credentials are unavailable");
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

async function sendWhatsApp(to: string, body: string, phoneNumberId: string, token: string) {
  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: body.slice(0, 4000) },
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("WhatsApp send failed", response.status, JSON.stringify(data).slice(0, 1000));
    throw new Error("WhatsApp message could not be sent");
  }
  return data?.messages?.[0]?.id as string | undefined;
}

async function hashWhatsAppLinkCode(code: string) {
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

async function generateLocaHomeReply(
  history: Array<{ direction: string; body: string }>,
  apiKey: string,
) {
  const contents = history
    .filter((item) => item.body.trim())
    .map((item) => ({
      role: item.direction === "outbound" ? "model" : "user",
      parts: [{ text: item.body.slice(0, 3000) }],
    }));

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: [
              "You are LocaHome AI, the WhatsApp assistant for LocaHome, a Morocco-focused and international rental-only accommodation marketplace.",
              "Help users understand how to find rental homes, apartments, villas, studios, hotels and riads, contact hosts, create rental listings, and use the platform.",
              "Reply in the same language as the user. If they write Moroccan Darija in Latin letters or Arabic, reply in simple Moroccan Darija. If French, reply in French. If English, reply in English.",
              "Be concise, warm, and practical. Ask one clear question at a time when needed.",
              "Never claim you have accessed a user's account, listings, bookings, live availability, payments, or private data. You cannot perform account actions from WhatsApp; explain how they can do them on LocaHome.",
              "Never invent prices, availability, addresses, policies, or booking confirmations. Do not request passwords, API keys, payment card details, or national ID images in WhatsApp.",
              "If a question is outside LocaHome, say briefly that you mainly assist with LocaHome rentals."
            ].join(" "),
          }],
        },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 500 },
      }),
      signal: AbortSignal.timeout(25000),
    },
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Gemini request failed", response.status, JSON.stringify(data).slice(0, 1000));
    throw new Error("AI response unavailable");
  }
  const answer = data?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text ?? "")
    .join("")
    .trim();
  if (!answer) throw new Error("AI returned an empty response");
  return answer.slice(0, 4000);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method === "GET") {
    const url = new URL(req.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    const expectedToken = Deno.env.get("WHATSAPP_WEBHOOK_VERIFY_TOKEN");
    if (!expectedToken) return json({ error: "Webhook verify token is not configured" }, 500);
    if (mode === "subscribe" && token === expectedToken && challenge) {
      return new Response(challenge, { status: 200, headers: corsHeaders });
    }
    return json({ error: "Webhook verification failed" }, 403);
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const appSecret = Deno.env.get("META_APP_SECRET");
  if (!appSecret) return json({ error: "Meta app secret is not configured" }, 500);

  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256") ?? "";
  if (!await verifyMetaSignature(rawBody, signature, appSecret)) {
    return json({ error: "Invalid webhook signature" }, 401);
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, 400);
  }

  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const whatsappToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!phoneNumberId || !whatsappToken || !geminiKey) {
    console.error("One or more WhatsApp/Gemini secrets are missing");
    return json({ error: "Messaging service is not fully configured" }, 500);
  }

  let processed = 0;
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value;
      for (const message of value?.messages ?? []) {
        const wamid = message?.id;
        const from = message?.from;
        if (!wamid || !from) continue;

        const messageType = String(message?.type ?? "unknown");
        const incomingText = messageType === "text"
          ? String(message?.text?.body ?? "").trim()
          : "";

        // Insert first; duplicate webhook deliveries are ignored before any AI call.
        const insertResponse = await dbRequest(
          "whatsapp_ai_messages?on_conflict=wa_message_id",
          {
            method: "POST",
            headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
            body: JSON.stringify({
              wa_message_id: wamid,
              wa_id: from,
              direction: "inbound",
              message_type: messageType,
              body: incomingText || (messageType === "text" ? "" : `[${messageType} message]`),
              status: "processing",
            }),
          },
        );
        if (!insertResponse.ok) {
          console.error("Could not record inbound WhatsApp message", insertResponse.status);
          continue;
        }
        const inserted = await insertResponse.json().catch(() => []);
        if (!Array.isArray(inserted) || inserted.length === 0) continue;

        let reply = "";
        let finalStatus = "sent";
        try {
          const linkCommand = incomingText.match(/^LOCAHOME\\s+LINK\\s+(\\d{6})$/i);
          if (messageType === "text" && linkCommand) {
            const rateResponse = await dbRequest("rpc/allow_whatsapp_link_attempt", {
              method: "POST",
              body: JSON.stringify({ p_wa_id: from }),
            });
            if (!rateResponse.ok) throw new Error("WhatsApp link rate check failed");
            const allowed = await rateResponse.json();
            if (allowed !== true) {
              reply = "وصلتي للحد ديال المحاولات. عاود جرّب من بعد 15 دقيقة.";
            } else {
              const codeHash = await hashWhatsAppLinkCode(linkCommand[1]);
              const consumeResponse = await dbRequest("rpc/consume_whatsapp_link_code", {
                method: "POST",
                body: JSON.stringify({ p_code_hash: codeHash, p_wa_id: from }),
              });
              if (!consumeResponse.ok) throw new Error("WhatsApp account link verification failed");
              const result = await consumeResponse.json();
              if (result === "linked") {
                reply = "تم ربط رقم WhatsApp بحساب LocaHome بنجاح. تقدر ترجع للموقع وتكمل استعمال حسابك بأمان.";
              } else if (result === "already_linked") {
                reply = "هاد الحساب أو الرقم مربوط من قبل بحساب آخر. تواصل مع دعم LocaHome إلا كنت محتاج المساعدة.";
              } else {
                reply = "الكود غير صالح أو سالات صلاحيته. طلب كود جديد من صفحة «Mon profil» فـ LocaHome.";
              }
            }
          } else if (messageType !== "text" || !incomingText) {
            reply = "شكراً على رسالتك! حالياً كنقدر نفهم الرسائل النصية فقط. كتب ليا سؤالك على LocaHome وغادي نعاونك.";
          } else {
            const historyUrl = new URLSearchParams({
              select: "direction,body",
              wa_id: `eq.${from}`,
              order: "created_at.desc",
              limit: "8",
            });
            const historyResponse = await dbRequest(`whatsapp_ai_messages?${historyUrl.toString()}`);
            if (!historyResponse.ok) throw new Error("Could not load conversation context");
            const history = await historyResponse.json();
            history.reverse();

            const searchIntent = /bghit|bghina|n9elleb|qelleb|cherche|recherche|search|find|looking for|appartement|apartment|studio|villa|maison|house|شقة|قلب|بغيت|كنقلب/i.test(incomingText);
            const cityMatch = incomingText.match(/\b(?:f|in|at)\s+([A-Za-zÀ-ÿ-]{2,30})/i);
            if (searchIntent && cityMatch) {
              const city = cityMatch[1].trim();
              const normalized = incomingText.toLowerCase();
              let type = "";
              if (/appartement|apartment|شقة/.test(normalized)) type = "apartment";
              else if (/studio/.test(normalized)) type = "studio";
              else if (/villa/.test(normalized)) type = "villa";
              else if (/maison|house/.test(normalized)) type = "house";
              const params = new URLSearchParams({
                select: "id,title,listing_type,city,price_per_night,price_per_month,currency,bedrooms,bathrooms,max_guests",
                status: "eq.published",
                city: "ilike.*" + city + "*",
                order: "created_at.desc",
                limit: "5",
              });
              if (type) params.set("listing_type", "eq." + type);
              const listingsResponse = await dbRequest("listings?" + params.toString());
              if (!listingsResponse.ok) throw new Error("Could not search published listings");
              const found = await listingsResponse.json();
              if (!Array.isArray(found) || found.length === 0) {
                reply = "قلبت ليك فالإعلانات المنشورة فـ " + city + "، ولكن ما لقيتش دابا إعلان مطابق. واش بغيتي نوسع البحث لمدن قريبة؟";
              } else {
                const lines = found.map((item: any, index: number) => {
                  const price = item.price_per_month != null
                    ? item.price_per_month + " " + (item.currency || "MAD") + "/الشهر"
                    : item.price_per_night != null
                      ? item.price_per_night + " " + (item.currency || "MAD") + "/الليلة"
                      : "الثمن غير محدد";
                  const rooms = item.bedrooms != null ? " | " + item.bedrooms + " غرف" : "";
                  return (index + 1) + ". " + item.title + " — " + item.city + " — " + price + rooms;
                });
                reply = "لقيت ليك " + found.length + " إعلان منشور فـ " + city + ":\n\n" + lines.join("\n") + "\n\nهاد النتائج من إعلانات LocaHome المنشورة. التوفر النهائي خاصو يتأكد مع المضيف قبل الحجز. واش بغيتي تفاصيل شي إعلان؟";
              }
            } else {
              reply = await generateLocaHomeReply(history, geminiKey);
            }
          }

          const outgoingWamid = await sendWhatsApp(from, reply, phoneNumberId, whatsappToken);
          if (outgoingWamid) {
            const outResponse = await dbRequest("whatsapp_ai_messages", {
              method: "POST",
              body: JSON.stringify({
                wa_message_id: outgoingWamid,
                wa_id: from,
                direction: "outbound",
                message_type: "text",
                body: reply,
                status: "sent",
                reply_to_message_id: wamid,
              }),
            });
            if (!outResponse.ok) console.error("Could not save outbound message", outResponse.status);
          }
        } catch (error) {
          finalStatus = "failed";
          console.error("WhatsApp AI processing failed", error instanceof Error ? error.message : "unknown error");
        }

        const updateResponse = await dbRequest(`whatsapp_ai_messages?wa_message_id=eq.${encodeURIComponent(wamid)}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: finalStatus }),
        });
        if (!updateResponse.ok) console.error("Could not update inbound message status", updateResponse.status);
        processed++;
      }
    }
  }

  return json({ received: true, processed });
});