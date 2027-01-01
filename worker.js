const SUPABASE_URL = "https://jiedaiymjjyumjxwldao.supabase.co";
const SUPABASE_KEY = "sb_publishable_4i0t2PmZldsM-9grZW8_MQ_1ycQJIZU";
const SITE = "https://www.locahome.app";
const headers = { apikey: SUPABASE_KEY };

function withSecurityHeaders(response, request) {
  const responseHeaders = new Headers(response.headers);
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  responseHeaders.set("X-Frame-Options", "SAMEORIGIN");
  responseHeaders.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  if (new URL(request.url).protocol === "https:") {
    responseHeaders.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders
  });
}

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const slug = value => String(value || "logement").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "logement";
const listingPath = item => "/annonce/" + slug(item.title) + "-" + item.id;

async function publicListing(id) {
  const fields = "id,title,description,city,country,listing_type,price_per_night,price_per_month,currency,bedrooms,bathrooms,max_guests,status,updated_at";
  const url = SUPABASE_URL + "/rest/v1/listings?id=eq." + encodeURIComponent(id)
    + "&status=eq.published&select=" + fields + "&limit=1";
  const response = await fetch(url, { headers });
  if (!response.ok) return null;
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] || null : null;
}
function setMeta(html, pattern, tag) {
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", tag + "</head>");
}
function seoHtml(html, item) {
  const city = [item.city, item.country].filter(Boolean).join(", ");
  const typeNames = { apartment: "Appartement", house: "Maison", villa: "Villa", studio: "Studio", hotel: "Hôtel", riad: "Riad", student: "Logement étudiant", holiday: "Location de vacances", office: "Bureau" };
  const kind = typeNames[item.listing_type] || "Logement";
  const title = (item.title || kind) + (city ? " à " + city : "") + " | LocaHome";
  const raw = String(item.description || ("Découvrez " + (item.title || "ce logement") + (city ? " à " + city : "") + " sur LocaHome. Consultez les informations et envoyez une demande de réservation à l’hôte."));
  const description = raw.replace(/\s+/g, " ").trim().slice(0, 300);
  const canonical = SITE + listingPath(item);
  const image = SITE + "/og/listing/" + item.id;
  const price = Number(item.price_per_night || item.price_per_month || 0);
  const schema = {
    "@context": "https://schema.org",
    "@type": "Accommodation",
    "name": item.title || kind,
    "description": description,
    "url": canonical,
    "image": image,
    "address": { "@type": "PostalAddress", "addressLocality": item.city || undefined, "addressCountry": item.country || "MA" },
    "occupancy": item.max_guests ? { "@type": "QuantitativeValue", "maxValue": item.max_guests } : undefined,
    "numberOfBedrooms": item.bedrooms ?? undefined,
    "numberOfBathroomsTotal": item.bathrooms ?? undefined,
    "offers": price > 0 ? { "@type": "Offer", "price": price, "priceCurrency": item.currency || "MAD", "url": canonical } : undefined
  };
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c");
  html = html.replace(/<title>[^<]*<\/title>/i, "<title>" + esc(title) + "</title>");
  html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, '<link rel="canonical" href="' + canonical + '">');
  html = setMeta(html, /<meta\s+name=["']description["'][^>]*>/i, '<meta name="description" content="' + esc(description) + '">');
  html = setMeta(html, /<meta\s+property=["']og:title["'][^>]*>/i, '<meta property="og:title" content="' + esc(title) + '">');
  html = setMeta(html, /<meta\s+property=["']og:description["'][^>]*>/i, '<meta property="og:description" content="' + esc(description) + '">');
  html = setMeta(html, /<meta\s+property=["']og:url["'][^>]*>/i, '<meta property="og:url" content="' + canonical + '">');
  html = setMeta(html, /<meta\s+property=["']og:image["'][^>]*>/i, '<meta property="og:image" content="' + image + '">');
  html = setMeta(html, /<meta\s+name=["']twitter:card["'][^>]*>/i, '<meta name="twitter:card" content="summary_large_image">');
  html = setMeta(html, /<meta\s+name=["']twitter:title["'][^>]*>/i, '<meta name="twitter:title" content="' + esc(title) + '">');
  html = setMeta(html, /<meta\s+name=["']twitter:description["'][^>]*>/i, '<meta name="twitter:description" content="' + esc(description) + '">');
  html = setMeta(html, /<meta\s+name=["']twitter:image["'][^>]*>/i, '<meta name="twitter:image" content="' + image + '">');
  html = html.replace(/<script type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i, '<script type="application/ld+json">' + jsonLd + "</script>");
  return html;
}

async function listingImage(id) {
  const listing = await publicListing(id);
  if (!listing) return new Response("Not found", { status: 404 });
  const imageRowsUrl = SUPABASE_URL + "/rest/v1/listing_images?listing_id=eq." + encodeURIComponent(id)
    + "&select=storage_path,is_cover,sort_order&order=is_cover.desc,sort_order.asc&limit=1";
  const imageRowsResponse = await fetch(imageRowsUrl, { headers });
  if (!imageRowsResponse.ok) return new Response("Image unavailable", { status: 404 });
  const rows = await imageRowsResponse.json();
  const path = rows?.[0]?.storage_path;
  if (!path) return new Response("Image unavailable", { status: 404 });
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const signResponse = await fetch(SUPABASE_URL + "/storage/v1/object/sign/listing-media/" + encodedPath, {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 })
  });
  if (!signResponse.ok) return new Response("Image unavailable", { status: 404 });
  const signed = await signResponse.json();
  const signedUrl = new URL(signed.signedURL || signed.signedUrl, SUPABASE_URL).toString();
  const imageResponse = await fetch(signedUrl);
  if (!imageResponse.ok) return new Response("Image unavailable", { status: 404 });
  const responseHeaders = new Headers(imageResponse.headers);
  responseHeaders.set("Cache-Control", "public, max-age=3600, s-maxage=86400");
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  return withSecurityHeaders(new Response(imageResponse.body, { status: 200, headers: responseHeaders }), new Request("https://locahome.app/og/listing/" + id));
}

async function listingSitemap() {
  const url = SUPABASE_URL + "/rest/v1/listings?status=eq.published&select=id,title,updated_at&order=updated_at.desc&limit=5000";
  const response = await fetch(url, { headers });
  if (!response.ok) return new Response("Sitemap temporarily unavailable", { status: 503 });
  const rows = await response.json();
  const urls = (rows || []).map(item => '<url><loc>' + esc(SITE + listingPath(item)) + '</loc>'
    + (item.updated_at ? '<lastmod>' + esc(new Date(item.updated_at).toISOString()) + '</lastmod>' : '')
    + '<changefreq>weekly</changefreq><priority>0.7</priority></url>').join("");
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>', {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=900" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap-listings.xml") return listingSitemap();
    const imageMatch = url.pathname.match(/^\/og\/listing\/([0-9a-f-]{36})\/?$/i);
    if (imageMatch && request.method === "GET") return listingImage(imageMatch[1]);
    const match = url.pathname.match(/^\/annonce\/([^/]+)\/?$/i);
    if (match && (request.method === "GET" || request.method === "HEAD")) {
      const id = match[1].match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)?.[0];
      if (!id) return new Response("Not found", { status: 404 });
      const item = await publicListing(id);
      if (!item) return new Response("Annonce introuvable", { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow" } });
      const asset = await env.ASSETS.fetch(new Request(new URL("/", request.url), request));
      if (!asset.ok) return asset;
      const html = seoHtml(await asset.text(), item);
      const responseHeaders = new Headers(asset.headers);
      responseHeaders.set("Content-Type", "text/html; charset=utf-8");
      responseHeaders.set("Cache-Control", "public, max-age=60, s-maxage=300");
      responseHeaders.set("X-Content-Type-Options", "nosniff");
      return withSecurityHeaders(new Response(request.method === "HEAD" ? null : html, { status: 200, headers: responseHeaders }), request);
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request), request);
  }
};
