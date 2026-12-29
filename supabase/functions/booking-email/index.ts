import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Casablanca" })
    .format(new Date(value + "T12:00:00Z"));

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
  const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || publishableKeys.default;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || secretKeys.default;
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");

  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Email service is not configured on the server." }, 503);
  if (!resendKey || !from) return json({ error: "Transactional email is awaiting RESEND_API_KEY and EMAIL_FROM configuration." }, 503);

  const caller = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  let payload: { bookingId?: string };
  try { payload = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  if (!payload.bookingId || !/^[0-9a-f-]{36}$/i.test(payload.bookingId)) {
    return json({ error: "A valid bookingId is required" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id,guest_id,host_id,check_in,check_out,guests,total_price,currency,status,rooms_count,room_type_id,listings(title,city,country,check_in_time),hotel_room_types(name)")
    .eq("id", payload.bookingId)
    .maybeSingle();

  if (bookingError || !booking) return json({ error: "Reservation not found" }, 404);
  if (![booking.guest_id, booking.host_id].includes(authData.user.id)) {
    return json({ error: "You are not allowed to access this reservation" }, 403);
  }

  const eventType = ({
    pending: "requested",
    accepted: "accepted",
    rejected: "rejected",
    cancelled: "cancelled",
  } as Record<string, string>)[booking.status];
  if (!eventType) return json({ skipped: true, reason: "No customer email for this status" });

  const { data: authUser, error: guestError } = await admin.auth.admin.getUserById(booking.guest_id);
  if (guestError || !authUser.user?.email) return json({ error: "Customer email address is unavailable" }, 422);
  const recipient = authUser.user.email;

  const { data: existing } = await admin
    .from("booking_email_deliveries")
    .select("id,delivery_status")
    .eq("booking_id", booking.id)
    .eq("event_type", eventType)
    .maybeSingle();
  if (existing?.delivery_status === "sent") return json({ sent: true, alreadySent: true });

  let deliveryId = existing?.id;
  if (deliveryId) {
    await admin.from("booking_email_deliveries").update({
      delivery_status: "processing", recipient_email: recipient, error_message: null,
    }).eq("id", deliveryId);
  } else {
    const { data: inserted, error: insertError } = await admin
      .from("booking_email_deliveries")
      .insert({ booking_id: booking.id, event_type: eventType, recipient_email: recipient, delivery_status: "processing" })
      .select("id")
      .single();
    if (insertError) {
      const { data: raced } = await admin.from("booking_email_deliveries")
        .select("id,delivery_status").eq("booking_id", booking.id).eq("event_type", eventType).maybeSingle();
      if (raced?.delivery_status === "sent") return json({ sent: true, alreadySent: true });
      return json({ error: "Could not reserve email delivery", detail: insertError.message }, 500);
    }
    deliveryId = inserted.id;
  }

  const guestName = authData.user.id === booking.guest_id
    ? (await admin.from("profiles").select("full_name").eq("id", booking.guest_id).maybeSingle()).data?.full_name
    : (await admin.from("profiles").select("full_name").eq("id", booking.guest_id).maybeSingle()).data?.full_name;
  const listing = Array.isArray(booking.listings) ? booking.listings[0] : booking.listings;
  const roomType = Array.isArray(booking.hotel_room_types) ? booking.hotel_room_types[0] : booking.hotel_room_types;
  const reservationNumber = "LH-" + booking.id.slice(0, 8).toUpperCase();
  const statusCopy: Record<string, { subject: string; heading: string; message: string }> = {
    requested: { subject: "Demande de réservation reçue", heading: "Votre demande est bien reçue", message: "Votre demande a été transmise à l’hôte. La réservation reste en attente de sa réponse." },
    accepted: { subject: "Votre réservation est acceptée", heading: "Bonne nouvelle ! Votre réservation est acceptée", message: "L’hôte a accepté votre réservation. Retrouvez les informations de votre séjour ci-dessous." },
    rejected: { subject: "Mise à jour de votre réservation", heading: "Votre demande n’a pas été acceptée", message: "L’hôte n’a pas pu accepter cette demande. Vous pouvez consulter d’autres logements sur LocaHome." },
    cancelled: { subject: "Votre réservation a été annulée", heading: "Votre réservation est annulée", message: "Le statut de votre réservation a été mis à jour : elle est annulée." },
  };
  const copy = statusCopy[eventType];
  const details = [
    ["Numéro de réservation", reservationNumber],
    ["Hébergement", listing?.title || "LocaHome"],
    ["Ville", [listing?.city, listing?.country].filter(Boolean).join(", ") || "—"],
    ["Arrivée", dateLabel(booking.check_in)],
    ["Départ", dateLabel(booking.check_out)],
    ["Voyageurs", String(booking.guests)],
    ...(roomType ? [["Type de chambre", roomType.name], ["Nombre de chambres", String(booking.rooms_count || 1)]] : []),
    ["Montant estimé", Number(booking.total_price || 0).toLocaleString("fr-FR") + " " + (booking.currency || "MAD")],
    ...(eventType === "accepted" && listing?.check_in_time ? [["Heure d’arrivée", String(listing.check_in_time).slice(0, 5)]] : []),
  ];
  const rows = details.map(([label, value]) =>
    '<tr><td style="padding:10px;border-bottom:1px solid #eee;color:#666">' + escapeHtml(label) +
    '</td><td style="padding:10px;border-bottom:1px solid #eee;font-weight:600">' + escapeHtml(value) + "</td></tr>"
  ).join("");
  const html = '<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#171717">' +
    '<div style="background:#7C3AED;color:white;padding:22px 26px;border-radius:14px 14px 0 0"><h1 style="margin:0;font-size:23px">LocaHome</h1></div>' +
    '<div style="padding:24px;border:1px solid #eee;border-top:0;border-radius:0 0 14px 14px">' +
    '<p>Bonjour ' + escapeHtml(guestName || "cher voyageur") + ',</p><h2>' + escapeHtml(copy.heading) + '</h2><p>' + escapeHtml(copy.message) + '</p>' +
    '<table style="width:100%;border-collapse:collapse;margin:20px 0">' + rows + '</table>' +
    '<p style="color:#666;font-size:13px">Conservez ce numéro pour retrouver facilement votre réservation : <b>' + reservationNumber + '</b>.</p>' +
    '<p>Merci d’avoir choisi LocaHome.</p></div></div>';

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [recipient], subject: copy.subject + " · " + reservationNumber, html }),
  });
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    await admin.from("booking_email_deliveries").update({
      delivery_status: "failed", error_message: String(responseBody.message || response.status).slice(0, 1000),
    }).eq("id", deliveryId);
    return json({ error: "Email provider rejected the message", detail: responseBody.message || response.status }, 502);
  }

  await admin.from("booking_email_deliveries").update({
    delivery_status: "sent", provider_message_id: responseBody.id || null, sent_at: new Date().toISOString(), error_message: null,
  }).eq("id", deliveryId);
  return json({ sent: true, reservationNumber, recipient });
});
