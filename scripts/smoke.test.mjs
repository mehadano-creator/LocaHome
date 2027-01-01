import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('date search accounts for pending and accepted bookings', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /get_public_listing_booked_ranges/)
  assert.match(app, /bookedRanges\.some/)
  assert.match(app, /setBookedRanges\(current=>\[\.\.\.current/)
})

test('interactive rental map renders published listing markers, zoom, location and fit controls', async () => {
  const features = await read('../src/GlobalGrowthFeatures.jsx')
  const map = await read('../src/MapSearch.jsx')
  const styles = await read('../src/locahome-brand-system.css')
  assert.match(features, /import MapSearch from '\.\/MapSearch'/)
  assert.match(features, /listings\.filter\(item => item\.status === 'published'\)/)
  assert.match(map, /tile\.openstreetmap\.org/)
  assert.match(map, /L\.marker\(/)
  assert.match(map, /L\.marker\(\[lat,lon\]/)
  assert.doesNotMatch(map, /markerLat|markerLon/)
  assert.match(map, /fitBounds/)
  assert.match(map, /getCurrentPosition/)
  assert.match(map, /Voir tous les logements/)
  assert.match(styles, /\.lh-map-canvas/)
})

test('locale changes update document language and direction', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /document\.documentElement\.lang=language/)
  assert.match(app, /document\.documentElement\.dir=isArabic\?'rtl':'ltr'/)
})

test('LocaHome Plus only displays active coupons within their validity dates', async () => {
  const features = await read('../src/GlobalFeatures.jsx')
  assert.match(features, /q\.eq\('active',true\)/)
  assert.match(features, /Date\.parse\(coupon\.starts_at\) <= now/)
  assert.match(features, /Date\.parse\(coupon\.ends_at\) >= now/)
})

test('browser Supabase client does not embed a service-role secret', async () => {
  const client = await read('../src/lib/supabase.js')
  assert.doesNotMatch(client, /service_role|SUPABASE_SERVICE_ROLE_KEY/i)
  assert.match(client, /sb_publishable_/)
})

test('private booking-date RPC is restricted to anonymous callers', async () => {
  const migration = await read('../supabase/migrations/20261227140010_limit_public_booking_ranges_rpc_to_anon.sql')
  assert.match(migration, /revoke execute[\s\S]*authenticated/i)
  assert.match(migration, /grant execute[\s\S]*anon/i)
})

test('hotel and riad listings store map links and structured business details', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261227160000_hotel_riad_details_and_booking_requirements.sql')
  assert.match(app, /function parseMapCoordinates/)
  assert.match(app, /updateListingMapUrl/)
  assert.match(app, /map_url:listingForm\.map_url/)
  assert.match(migration, /add column if not exists map_url text/i)
  assert.match(migration, /booking_requirements jsonb/i)
  assert.match(migration, /guest_details jsonb/i)
})

test('hotel booking requirements are validated and shared with the host', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /guest_details:\['hotel','riad'\]/)
  assert.match(app, /require_id_on_arrival/)
  assert.match(app, /b\.guest_details\.full_name/)
  assert.match(app, /b\.guest_details\.phone/)
})

test('hotel room categories and inventory are part of host and guest booking flows', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261227170000_hotel_room_inventory_and_capacity_booking.sql')
  const styles = await read('../src/locahome-theme.css')
  assert.match(app, /hotel_room_types/)
  assert.match(app, /listingRoomTypes/)
  assert.match(app, /Number\(x\.price_per_night\)<=0/)
  assert.match(app, /nightlyPrice<=0/)
  assert.match(app, /monthlyPrice<=0/)
  assert.match(app, /hasLatitude!==hasLongitude/)
  assert.match(app, /listingLatitude < -90\|\|listingLatitude > 90/)
  assert.match(app, /room_count:\['hotel','riad'\]\.includes\(listingForm\.listing_type\)\?listingRoomTypes\.filter/)
  assert.match(app, /selectedRoomTypeId/)
  assert.match(app, /rooms_count:selectedRoomType\?bookingRooms:1/)
  assert.match(migration, /create table if not exists public\.hotel_room_types/i)
  assert.match(migration, /Not enough rooms available for these dates/)
  assert.match(migration, /pg_advisory_xact_lock/)
  assert.match(styles, /\.hotel-room-picker/)
})

test('listing photo upload preserves the existing cover until replacement photos are saved', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /const uploadedPaths=\[\]/)
  assert.match(app, /const insertedImageIds=\[\]/)
  assert.match(app, /listing_images'\)\.delete\(\)\.in\('id',insertedImageIds\)/)
  assert.match(app, /storage\.from\('listing-media'\)\.remove\(uploadedPaths\)/)
  assert.match(app, /update\(\{is_cover:false\}\)\.eq\('listing_id',listingId\)/)
  assert.match(app, /update\(\{is_cover:true\}\)\.eq\('listing_id',listingId\)\.eq\('storage_path',selectedPath\)/)
  assert.match(app, /error:photoCountError/)
})

test('hotel room availability lookup exposes only room inventory for published stays', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261227171000_public_hotel_room_availability.sql')
  assert.match(app, /get_public_hotel_room_availability/)
  assert.match(app, /available_units/)
  assert.match(migration, /status in \('pending','accepted'\)/)
  assert.match(migration, /p_check_in/)
  assert.match(migration, /p_check_out/)
  assert.doesNotMatch(migration, /guest_id|guest_details|phone|email/i)
})

test('hotel inventory cannot be deleted or reduced below existing reservations', async () => {
  const migration = await read('../supabase/migrations/20261227172000_protect_reserved_hotel_inventory.sql')
  assert.match(migration, /on delete restrict/i)
  assert.match(migration, /guard_hotel_room_inventory_update/)
  assert.match(migration, /Room inventory cannot be reduced below already reserved rooms/)
})

test('hotel search cards use the lowest active room rate and do not hide partial inventory', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /lowestRoomRate/)
  assert.match(app, /!\['hotel','riad'\]\.includes\(x\.listing_type\)\|\|!bookedRanges\.some/)
  assert.match(app, /b\.pricing_breakdown\?\.room_type/)
})

test('seasonal rates require valid dates and bounded positive pricing', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /!\['percent','fixed'\]\.includes\(d\.rate_type\)/)
  assert.match(app, /Number\(d\.rate_value\)>500/)
  assert.match(app, /d\.rate_type==='fixed'&&Number\(d\.rate_value\)<=0/)
  assert.match(app, /\.test\(d\.start_date\)/)
})

test('seasonal room rates, VAT and city fees are managed and shown at booking', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261227173000_seasonal_rates_taxes_and_city_fees.sql')
  assert.match(app, /listing_seasonal_rates/)
  assert.match(app, /setBookingSeasonalRates\(seasonRows\|\|\[\]\)/)
  assert.match(app, /vat_percent/)
  assert.match(app, /city_tax_per_guest_per_night/)
  assert.match(app, /city_fee_per_stay/)
  assert.match(app, /calculateBookingPricing\(selectedListing,bookingDates\.start,bookingDates\.end,bookingExtras,[\s\S]*bookingSeasonalRates,bookingGuests\)/)
  assert.match(app, /Tarifs saisonniers et périodes spéciales/)
  assert.match(app, /TVA \(\%\)/)
  assert.match(migration, /create table if not exists public\.listing_seasonal_rates/i)
  assert.match(migration, /enable row level security/i)
  assert.match(migration, /calculate_booking_price/)
  assert.match(migration, /vat_amount/)
  assert.match(migration, /city_tax_total/)
})

test('booking validates guest capacity and server recalculates final price', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261227174000_enforce_room_capacity_and_existing_discounts.sql')
  assert.match(app, /bookingGuests>Number\(selectedRoomType\.max_guests/)
  assert.match(migration, /Guest count exceeds the selected room capacity/)
  assert.match(migration, /new\.total_price := round\(v_total, 2\)/)
  assert.match(migration, /v_discount := v_base_total/)
  assert.match(migration, /add column if not exists seasonal_discount/i)
  assert.match(migration, /seasonal_offer_starts_on date/i)
  assert.match(migration, /seasonal_offer_ends_on date/i)
  assert.match(migration, /greatest\(1, coalesce\(new\.guests, 1\)\) > coalesce\(v_room\.max_guests, 1\) \* v_rooms/i)
})

test('hotel room edits cannot deactivate or shrink inventory below future reservations', async () => {
  const migration = await read('../supabase/migrations/20261229180000_protect_future_room_reservations_on_edit.sql')
  assert.match(migration, /old\.active and not new\.active/)
  assert.match(migration, /b\.status in \('pending','accepted'\)/)
  assert.match(migration, /generate_series\([\s\S]*b\.check_out - 1/)
  assert.match(migration, /booked_units > new\.total_units/)
  assert.match(migration, /b\.guests > new\.max_guests \* b\.rooms_count/)
  assert.match(migration, /before update of total_units, active, max_guests/)
})

test('disabling a hotel room category also disables its linked seasonal rates', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261229180000_protect_future_room_reservations_on_edit.sql')
  assert.match(app, /if\(!active&&room\.id\)setListingSeasonalRates/)
  assert.match(app, /rate\.room_type_id===room\.id\?\{\.\.\.rate,active:false\}:rate/)
  assert.match(migration, /update public\.listing_seasonal_rates[\s\S]*set active = false[\s\S]*where room_type_id = old\.id/)
})

test('listing editor does not open with empty room or seasonal data after a query error', async () => {
  const app = await read('../src/App.jsx')
  const start = app.indexOf('async function startEditListing(item){')
  const end = app.indexOf('function updateListingMapUrl', start)
  const loader = app.slice(start, end)
  assert.ok(loader.includes('roomResult.error||seasonResult.error'))
  assert.ok(loader.includes('if(roomResult.error||seasonResult.error)throw roomResult.error||seasonResult.error'))
  assert.ok(loader.includes('const roomRows=roomResult.data||[],seasonRows=seasonResult.data||[]'))
  assert.ok(loader.includes('catch(error)'))
  assert.ok(loader.includes('setListingRoomTypes(roomRows);setListingSeasonalRates(seasonRows)'))
  assert.ok(loader.indexOf('roomResult.error') < loader.indexOf('setEditingListingId(item.id)'))
})

test('hotel room availability and booking guard calculate peak occupancy per night', async () => {
  const migration = await read('../supabase/migrations/20261229183000_calculate_hotel_inventory_per_night.sql')
  assert.match(migration, /max\(daily\.booked_units\)/i)
  assert.match(migration, /min\(greatest\(0, rt\.total_units - coalesce\(daily\.booked_units,0\)\)\)/i)
  assert.match(migration, /generate_series\([\s\S]*new\.check_in[\s\S]*new\.check_out - 1/i)
  assert.match(migration, /generate_series\([\s\S]*p_check_in[\s\S]*p_check_out - 1/i)
})


test('hotel booking is blocked until room availability is confirmed for selected dates', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /setRoomAvailabilityStatus\('loading'\)/)
  assert.match(app, /setRoomAvailabilityStatus\('error'\)/)
  assert.match(app, /roomAvailabilityStatus!=='ready'/)
  assert.match(app, /if\(!availabilityRow\)/)
})

test('booking inserts cannot choose their own status or client-calculated price', async () => {
  const app = await read('../src/App.jsx')
  const migration = await read('../supabase/migrations/20261229200000_restrict_booking_client_privileges.sql')
  const start = app.indexOf("supabase.from('bookings').insert({")
  const end = app.indexOf("}).select('id,listing_id,check_in,check_out,status')", start)
  assert.ok(start >= 0 && end > start, 'booking insert must exist')
  const insert = app.slice(start, end)
  assert.doesNotMatch(insert, /\bstatus\s*:/)
  assert.doesNotMatch(insert, /\btotal_price\s*:/)
  assert.doesNotMatch(insert, /\bcurrency\s*:/)
  assert.match(insert, /pricing_breakdown:\{selected_extras:pricing\.services\}/)
  assert.match(migration, /revoke all privileges on table public\.bookings from anon, authenticated/i)
  assert.match(migration, /grant insert\s*\([\s\S]*pricing_breakdown[\s\S]*\) on table public\.bookings to authenticated/i)
  assert.match(migration, /grant update\s*\(status\) on table public\.bookings to authenticated/i)
  assert.match(migration, /as restrictive\s+for insert\s+to authenticated\s+with check \(status = 'pending'/i)
  assert.match(migration, /revoke all on function public\.accept_my_cohost_invites\(\) from public, anon/i)
  assert.match(migration, /revoke all on function public\.apply_coupon_to_booking\(uuid, text\) from public, anon/i)
})

test('Super Admin dashboard loads validation queues and platform oversight', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /admin_review_identity_verification/)
  assert.match(app, /admin_review_host_application/)
  assert.match(app, /admin_review_listing_verification/)
  assert.match(app, /from\('profiles'\)\.select\('id,full_name,phone,city,role,host_status,identity_status,created_at'\)/)
  assert.match(app, /from\('bookings'\)\.select\('id,status,check_in,check_out,total_price,currency,guests,created_at,listings\(title,city\)'\)/)
  assert.match(app, /updateSupportTicket\(row\.id,'resolved'\)/)
  assert.match(app, /updateBookingDispute\(row\.id,'resolved'\)/)
  assert.match(app, /admin-summary/)
  assert.match(app, /ESPACE SUPER ADMIN SÉCURISÉ/)
})


test('Super Admin has a dedicated publication approval case with explicit accept and reject actions', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /admin-publications-case/)
  assert.match(app, /Publications · Validation/)
  assert.match(app, /Accepter et publier/)
  assert.match(app, /reviewListing\(row\.id,'published'\)/)
  assert.match(app, /reviewListing\(row\.id,'rejected'\)/)
  assert.match(app, /listing_published/)
})


test('Super Admin can refresh validation queues without closing the panel', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /Actualiser les dossiers/)
  assert.match(app, /onClick=\{openAdminPanel\}/)
  assert.match(app, /disabled=\{adminLoading\}/)
})

test('publication moderation validates status and always releases the busy state', async () => {
  const app = await read('../src/App.jsx')
  const start = app.indexOf('async function reviewListing(id,status)')
  const end = app.indexOf('async function reviewIdentity', start)
  const handler = app.slice(start, end)
  assert.match(handler, /!\['published','rejected'\]\.includes\(status\)/)
  assert.match(handler, /\.in\('status',\['draft','pending_review'\]\)/)
  assert.match(handler, /finally\{setAdminBusy\(''\)\}/)
  assert.match(handler, /detailError/)
})

test('render failures show a recovery screen instead of a blank application', async () => {
  const main = await read('../src/main.jsx')
  assert.match(main, /class AppErrorBoundary extends React\.Component/)
  assert.match(main, /LocaHome render error/)
  assert.match(main, /Recharger LocaHome/)
  assert.match(main, /<AppErrorBoundary>/)
})


test('WhatsApp account linking uses an authenticated OTP flow without exposing private link tables', async () => {
  const app = await read('../src/App.jsx')
  const functionSource = await read('../supabase/functions/whatsapp-account-link/index.ts')
  const webhook = await read('../supabase/functions/whatsapp-webhook/index.ts')
  const migration = await read('../supabase/migrations/20261230120000_whatsapp_account_linking.sql')
  assert.match(app, /whatsapp-account-link/)
  assert.match(app, /Générer mon code WhatsApp/)
  assert.match(app, /Ouvrir WhatsApp et envoyer le code/)
  assert.match(functionSource, /auth\/v1\/user/)
  assert.match(functionSource, /HMAC/)
  assert.match(functionSource, /15 \* 60 \* 1000/)
  assert.match(webhook, /LOCAHOME\\s\+LINK/)
  assert.match(webhook, /consume_whatsapp_link_code/)
  assert.match(migration, /enable row level security/i)
  assert.match(migration, /revoke all[\s\S]*authenticated/i)
  assert.match(migration, /grant execute[\s\S]*service_role/i)
})

test('listing form accepts a manually entered neighborhood when it is not in the city list', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /listingNeighborhoodOther/)
  assert.match(app, /listingNeighborhood\|\|listingNeighborhoodOther\.trim\(\)/)
  assert.match(app, /كتب الحي يدوياً/)
})


test('approved host status cannot be downgraded by a stale host application response', async () => {
  const app = await read('../src/App.jsx')
  assert.ok(app.includes("setHostStatus(current=>current==='approved'?'approved':(data.status||'pending'))"))
})

test('hotel room categories reject duplicate names and invalid inventory, capacity or prices', async () => {
  const app = await read('../src/App.jsx')
  assert.ok(app.includes("listingRoomTypes.some(room=>String(room.name||'').trim().toLocaleLowerCase('fr')===roomName)"))
  assert.match(app, /roomUnits>10000/)
  assert.match(app, /roomGuests>30/)
  assert.ok(app.includes('Number.isFinite(roomPrice)'))
})


test('guest booking flow checks identity, ownership, dates, room availability and capacity before inserting', async () => {
  const app = await read('../src/App.jsx')
  const start = app.indexOf('async function sendBookingRequest(){')
  const end = app.indexOf('async function openBookings()', start)
  assert.ok(start >= 0 && end > start, 'booking request handler must exist')
  const flow = app.slice(start, end)
  const insertAt = flow.indexOf("supabase.from('bookings').insert")
  assert.ok(insertAt > 0, 'booking insert must exist')
  const guards = [
    "identityStatus!=='verified'",
    "selectedListing.host_id===user.id",
    "!bookingDates.start||!bookingDates.end",
    "roomAvailabilityStatus!=='ready'",
    "bookingRooms>available",
    "bookingGuests>Number(selectedRoomType.max_guests"
  ]
  for (const guard of guards) {
    const index = flow.indexOf(guard)
    assert.ok(index >= 0, 'missing booking guard: ' + guard)
    assert.ok(index < insertAt, 'booking guard runs after insert: ' + guard)
  }
})

test('host decision only updates a still-pending booking request', async () => {
  const app = await read('../src/App.jsx')
  const start = app.indexOf('async function updateBookingStatus(id,status)')
  const end = app.indexOf('async function cancelBooking(id)', start)
  assert.ok(start >= 0 && end > start, 'host booking decision handler must exist')
  const handler = app.slice(start, end)
  assert.ok(handler.includes(".eq('status','pending')"))
  assert.ok(handler.includes('.update({status})'))
  assert.ok(handler.includes('if(!data)'))
})


test('account activity is scoped to the signed-in user and personal favorites remain available', async () => {
  const app = await read('../src/App.jsx')
  const globalFeatures = await read('../src/GlobalFeatures.jsx')
  assert.match(app, /from\('notifications'\)[\s\S]*?\.eq\('user_id',user\.id\)/)
  assert.match(app, /from\('bookings'\)[\s\S]*?\.or\('guest_id\.eq\.'\+user\.id\+',host_id\.eq\.'\+user\.id\)/)
  assert.match(app, /from\('favorites'\)[\s\S]*?if\(error\)\{setFavoriteError/)
  assert.match(app, /async function toggleFavorite\(item\)/)
  assert.doesNotMatch(app, /function shareFavorites\(\)/)
  assert.doesNotMatch(app, /searchParams\.set\('wishlist'/)
  assert.doesNotMatch(globalFeatures, /SharedWishlistPreview/)
})
test('PWA service worker registers whether React mounts before or after window load', async () => {
  const prompt = await read('../src/PwaInstallPrompt.jsx')
  assert.match(prompt, /document\.readyState\s*===\s*'complete'/)
  assert.match(prompt, /registerServiceWorker\(\)/)
  assert.match(prompt, /addEventListener\('load',\s*registerServiceWorker/)
  assert.match(prompt, /removeEventListener\('load',\s*registerServiceWorker/)
})

test('destination explorer is visible and uses the already-published listings supplied by the app', async () => {
  const features = await read('../src/GlobalGrowthFeatures.jsx')
  const app = await read('../src/App.jsx')
  assert.match(features, /<CityExplorer listings=\{listings\}/)
  assert.match(features, /listings\.filter\(x => x\.city\)/)
  const cityExplorer = features.split('function CityExplorer')[1]?.split('function PriceMap')[0] || ''
  assert.doesNotMatch(cityExplorer, /x\.status/)
  assert.match(app, /\.eq\('status','published'\)/)
})


test('activity panels always release loading states and show recoverable errors on request failures', async () => {
  const app = await read('../src/App.jsx')
  const messages = app.slice(app.indexOf(' async function openMessages()'), app.indexOf(' async function loadConversation'))
  const bookings = app.slice(app.indexOf(' async function openBookings()'), app.indexOf(' async function acceptCohostInvites'))
  const notifications = app.slice(app.indexOf(' async function loadNotifications()'), app.indexOf(' async function openNotifications'))
  for (const [name, source, setter] of [
    ['messages', messages, 'setMessagesLoading(false)'],
    ['bookings', bookings, 'setBookingsLoading(false)'],
    ['notifications', notifications, 'setNotificationsLoading(false)']
  ]) {
    assert.ok(source.includes('try{'), name + ' loader must catch rejected requests')
    assert.ok(source.includes('catch(error)'), name + ' loader must expose request failures')
    assert.ok(source.includes('finally{'), name + ' loader must release its spinner')
    assert.ok(source.includes(setter), name + ' loader must reset loading state')
  }
})


test('support ticket lists are scoped to the signed-in user and requests recover from failures', async () => {
  const globalFeatures = await read('../src/GlobalFeatures.jsx')
  const platformTools = await read('../src/PlatformTools.jsx')
  assert.match(globalFeatures, /if \(!isAdmin\) query = query\.eq\('user_id', user\.id\)/)
  assert.match(globalFeatures, /finally \{\s*setTicketBusy\(false\)/)
  assert.match(platformTools, /from\('support_tickets'\)[\s\S]*?\.eq\('user_id',user\.id\)/)
  assert.match(platformTools, /catch\(error\)/)
  assert.match(platformTools, /finally\{setBusy\(false\)\}/)
})


test('favorite buttons expose saved state and clear accessible labels', async () => {
  const app = await read('../src/App.jsx')
  const styles = await read('../src/styles.css')
  assert.match(app, /className=\{favorites\.includes\(x\.id\)\?'is-favorite':''\}/)
  assert.match(app, /aria-pressed=\{favorites\.includes\(x\.id\)\}/)
  assert.match(app, /aria-label=\{favorites\.includes\(x\.id\)\?'Retirer des favoris':'Ajouter aux favoris'\}/)
  assert.match(styles, /\.cover button\.is-favorite/)
})


test('favorite updates prevent duplicate clicks and always clear pending state', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /favoriteBusy\.includes\(item\.id\)/)
  assert.match(app, /setFavoriteBusy\(v=>\[\.\.\.v,item\.id\]\)/)
  assert.match(app, /finally\{setFavoriteBusy\(v=>v\.filter\(id=>id!==item\.id\)\)\}/)
  assert.match(app, /disabled=\{favoriteBusy\.includes\(x\.id\)\}/)
})


test('in-site LocaHome AI has a secure function client and accessible chat controls', async () => {
  const app = await read('../src/App.jsx')
  const features = await read('../src/GlobalFeatures.jsx')
  const edge = await read('../supabase/functions/locahome-ai/index.ts')
  const styles = await read('../src/styles.css')
  assert.match(app, /<LocaHomeAI supabase=\{supabase\} user=\{user\}\/>/)
  assert.match(features, /functions\.invoke\('locahome-ai'/)
  assert.match(features, /aria-live="polite"/)
  assert.match(edge, /auth\.getUser\(token\)/)
  assert.match(edge, /GEMINI_API_KEY/)
  assert.match(styles, /\.lh-ai-widget/)
})


test('in-site LocaHome AI searches only published listings through the caller RLS session', async () => {
  const edge = await read('../supabase/functions/locahome-ai/index.ts')
  assert.match(edge, /global: \{ headers: \{ Authorization: authorization \} \}/)
  assert.match(edge, /from\("listings"\)/)
  assert.match(edge, /eq\("status", "published"\)/)
  assert.match(edge, /Live listing search context/)
  assert.doesNotMatch(edge, /SUPABASE_SERVICE_ROLE_KEY/)
})


test('LocaHome AI extracts attached Darija city names and searches Moroccan city aliases', async () => {
  const edge = await read('../supabase/functions/locahome-ai/index.ts')
  assert.ok(edge.includes(String.raw`|كراء|للإيجار|شقة|دار|فندق|رياض|بيت)`))
  assert.ok(edge.includes(String.raw`\b(?:fi|f|in|at|à|a)\s*`))
  assert.match(edge, /ف\(\?:ي\)\?/)
  assert.match(edge, /"كازا": \["Casablanca", "Casa", "كازا", "الدار البيضاء"\]/)
  assert.match(edge, /"مكناس": \["Meknes", "مكناس"\]/)
  assert.match(edge, /listingQuery\.or\(cityTerms\.map/)
})


test('host listings panel always recovers from listing, verification, or image loading failures', async () => {
  const app = await read('../src/App.jsx')
  const loader = app.slice(app.indexOf('async function openMyListings()'), app.indexOf('async function submitListingForReview'))
  assert.match(loader, /try\{/)
  assert.match(loader, /catch\(error\)/)
  assert.match(loader, /setMyListingsError\(/)
  assert.match(loader, /finally\{/)
  assert.match(loader, /setMyListingsLoading\(false\)/)
})

test('editing a host listing reports load failures without opening an incomplete form', async () => {
  const app = await read('../src/App.jsx')
  const editor = app.slice(app.indexOf('async function startEditListing(item)'), app.indexOf('function updateListingMapUrl'))
  assert.match(editor, /Promise\.all\(/)
  assert.match(editor, /if\(roomResult\.error\|\|seasonResult\.error\)throw/)
  assert.match(editor, /catch\(error\)/)
  assert.match(editor, /لم يتم تغيير بياناته/)
  assert.match(editor, /setHostOpen\(true\)/)
})


test('editing an apartment or other non-hotel rental does not depend on hotel inventory tables', async () => {
  const app = await read('../src/App.jsx')
  const editor = app.slice(app.indexOf('async function startEditListing(item)'), app.indexOf('function updateListingMapUrl'))
  assert.match(editor, /\['hotel','riad'\]\.includes\(item\.listing_type\)\?await Promise\.all/)
  assert.match(editor, /\):\[\{data:\[\],error:null\},\{data:\[\],error:null\}\]/)
})


test('support tickets are cleared before loading a different account and on sign-out', async () => {
  const features = await read('../src/GlobalFeatures.jsx')
  const loader = features.slice(features.indexOf('async function loadSupport()'), features.indexOf('async function loadCoupons()'))
  assert.match(loader, /setTickets\(\[\]\)/)
  assert.match(loader, /if \(!user \|\| !supabase\)/)
  assert.match(loader, /setTicketNotice\(''\)/)
  assert.match(loader, /if \(!isAdmin\) query = query\.eq\('user_id', user\.id\)/)
})


test('mobile primary navigation remains visible and horizontally scrollable after final styles load', async () => {
  const main = await read('../src/main.jsx')
  const polish = await read('../src/locahome-pages-polish.css')
  assert.match(main, /locahome-brand-system\.css[\s\S]*locahome-pages-polish\.css/)
  assert.match(polish, /@media\(max-width:760px\)[\s\S]*#home \.nav>nav\{[\s\S]*display:flex!important/)
  assert.match(polish, /overflow-x:auto/)
})


test('production SEO canonical URLs use the branded custom domain consistently', async () => {
  const html = await read('../index.html')
  const worker = await read('../worker.js')
  const generator = await read('../scripts/generate-seo-pages.mjs')
  const robots = await read('../public/robots.txt')
  const domain = 'https://www.locahome.app'
  assert.ok(html.includes('<link rel="canonical" href="' + domain + '/"/>'))
  assert.ok(html.includes('"url":"' + domain + '/"'))
  assert.ok(worker.includes('const SITE = "' + domain + '"'))
  assert.ok(generator.includes("const baseUrl = '" + domain + "'"))
  assert.ok(robots.includes('Sitemap: ' + domain + '/sitemap.xml'))
  assert.doesNotMatch(html + worker + generator + robots, /locahome\.mehadano\.workers\.dev/)
})


test('homepage visual refresh keeps six locales, new photography and responsive styling connected', async () => {
  const app = await read('../src/App.jsx')
  const copy = await read('../src/home-copy.js')
  const main = await read('../src/main.jsx')
  const styles = await read('../src/locahome-visual-refresh.css')
  for (const locale of ['fr','ar','en','es','de','it']) {
    assert.ok(copy.includes('  ' + locale + ': {'))
    assert.ok(copy.includes('heroTitle:'))
  }
  assert.ok(app.includes("import { homeCopy } from './home-copy.js'"))
  assert.ok(app.includes('homeCopy[language]?.[key]'))
  assert.ok(app.includes('heroPhoto'))
  assert.ok(app.includes('heroGalleryPhotos'))
  assert.ok(app.includes('className="hero-gallery"'))
  assert.ok(app.includes("t('aboutTitle')"))
  assert.ok(app.includes("t('spaceTitle')"))
  assert.ok(app.includes('document.title=homeCopy[language]?.siteTitle'))
  assert.ok(app.includes("meta[name=") && app.includes("description"))
  assert.ok(app.includes("localeByLanguage[language]||'fr-FR'"))
  assert.ok(copy.includes('siteDescription:'))
  assert.ok(main.indexOf("locahome-visual-refresh.css") > main.indexOf("locahome-pages-polish.css"))
  assert.ok(styles.includes('hero-gallery'))
  assert.ok(styles.includes('#home[dir="rtl"]'))
  assert.ok(styles.includes('@media(max-width:760px)'))
})


test('listing cards use distinct type-specific photography only when no owner photo exists', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /const listingFallbackPhotos = \{/)
  for (const kind of ['apartment','house','villa','studio','hotel','student']) {
    assert.ok(app.includes(kind + ": 'https://images.unsplash.com/"))
  }
  assert.match(app, /const listingPhoto = item =>/)
  assert.match(app, /if \(\/hotel\|riad/)
  assert.match(app, /if \(\/villa\|palace/)
  assert.match(app, /if \(\/student\|etudiant/)
  assert.match(app, /src=\{x\.imageUrl\|\|listingPhoto\(x\)\}/)
  assert.match(app, /src=\{item\.imageUrl\|\|listingPhoto\(item\)\}/)
  assert.match(app, /src=\{item\?\.imageUrl\|\|listingPhoto\(item\)\}/)
  assert.match(app, /const imageFallback = event =>/)
})


test('account navigation and key dialogs are localized across all six supported languages', async () => {
  const app = await read('../src/App.jsx')
  const copy = await read('../src/home-copy.js')
  const styles = await read('../src/locahome-visual-refresh.css')
  for (const key of ['navPersonalSpace','navDashboard','navListings','navBookings','navMessages','navFavorites','navProfile','navSupport','navBilling','navAppearance','profileCover','profilePhoto','billingHeading','listingReport','reportReason','verifyDocuments','submitVerification','openPhotos','reviewRating','leaveReview','loginTitle','signupTitle']) {
    assert.equal((copy.match(new RegExp('^\\s{4}' + key + ':', 'gm')) || []).length, 6, key + ' should exist in every locale')
  }
  for (const key of ['navPersonalSpace','navDashboard','navListings','navBookings','navMessages','navFavorites','navProfile','navSupport','navBilling','navAppearance','billingHeading','listingReport','reportReason','verifyDocuments','openPhotos','reviewRating','leaveReview']) {
    assert.ok(app.includes('t("' + key + '")') || app.includes("t('" + key + "')"), key + ' should be used in the app')
  }
  assert.ok(app.includes('onError={imageFallback}'))
  assert.ok(app.includes('loading="lazy" decoding="async" onError={imageFallback}'))
  assert.ok(styles.includes(':focus-visible'))
  assert.ok(styles.includes('max-height:calc(100dvh - 16px)'))
  assert.ok(styles.includes('@media(hover:hover)'))
})


test('light mode overrides legacy dark dashboard surfaces in dialogs and forms', async () => {
  const styles = await read('../src/locahome-visual-refresh.css')
  const dashboard = await read('../src/dashboard.css')
  assert.ok(dashboard.includes('background:linear-gradient(150deg,#111d32'))
  assert.ok(styles.includes('#home:not(.dark-mode) :where(.dialog,.listings-dialog,.listing-detail,.admin-dialog,.host-dialog,.profile-dialog,.analytics-dialog,.billing-dialog)'))
  assert.ok(styles.includes('background:#fff!important'))
  assert.ok(styles.includes('#home:not(.dark-mode) .thread'))
  assert.ok(styles.includes('#home:not(.dark-mode) .profile-cover'))
  assert.ok(styles.includes('#home:not(.dark-mode) .bubble.mine'))
})


test('host analytics and super-admin moderation labels are translated in every supported locale', async () => {
  const app = await read('../src/App.jsx')
  const copy = await read('../src/home-copy.js')
  const styles = await read('../src/locahome-visual-refresh.css')
  const keys = [
    'Super Admin · Validation et contrôle','Vérifications d’identité','Demandes hôtes',
    'Logements','Signalements','Publications · Validation','Comptes utilisateurs',
    'Réservations récentes','Journal de contrôle','Litiges de réservation',
    'Valider l’identité','Approuver l’hôte','Valider le logement','Accepter et publier',
    'Classer sans suite','Résoudre le litige','Note de traitement','Note de résolution',
    'Statistiques de mon activité','Activité des 6 derniers mois','Actualiser les statistiques',
    'Aucun dossier d’identité en attente.','Aucune demande hôte en attente.',
    'Aucun logement en attente de vérification.','Aucun signalement ouvert.'
  ]
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
    assert.equal((copy.match(new RegExp('^\\s{4}"' + escaped + '":', 'gm')) || []).length, 6, key)
  }
  for (const label of ['Super Admin · Validation et contrôle','Vérifications d’identité','Demandes hôtes','Signalements','Publications · Validation','Réservations récentes','Journal de contrôle','Litiges de réservation','Valider l’identité','Approuver l’hôte','Valider le logement','Accepter et publier']) {
    assert.ok(app.includes('t("' + label + '")'), label + ' should be rendered through the locale dictionary')
  }
  assert.ok(styles.includes('.admin-dialog>.admin-summary'))
  assert.ok(styles.includes('@media(max-width:640px)'))
})

test('listing comparison toggle removes an already-selected listing and keeps a maximum of three', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /setCompareListings\(v=>v\.some\(item=>item\.id===x\.id\)\?v\.filter\(item=>item\.id!==x\.id\):\[\.\.\.v,x\]\.slice\(-3\)\)/)
  assert.match(app, /compareListings\.length<2/)
  assert.match(app, /compareListings\.length>0/)
})

test('saved searches and booking disputes recover from request failures', async () => {
  const tools = await read('../src/PlatformTools.jsx')
  assert.match(tools, /async function save\(\)[\s\S]*?finally \{\s*setBusy\(false\)/)
  assert.match(tools, /searchDates\.end <= searchDates\.start/)
  assert.match(tools, /async function submit\(e\)[\s\S]*?finally \{\s*setBusy\(false\)/)
  assert.match(tools, /Impossible de charger vos recherches enregistrées/)
  assert.match(tools, /Impossible de charger les dossiers de résolution/)
})

test('coupon loading and admin creation recover cleanly from network errors', async () => {
  const features = await read('../src/GlobalFeatures.jsx')
  assert.match(features, /const \[couponBusy, setCouponBusy\] = useState\(false\)/)
  assert.match(features, /Impossible de charger les offres pour le moment/)
  assert.match(features, /if \(!isAdmin \|\| !supabase \|\| couponBusy\) return/)
  assert.match(features, /finally \{\s*setCouponBusy\(false\)/)
  assert.match(features, /disabled=\{couponBusy\}/)
})

test('Cloudflare Worker applies baseline browser security headers to app, listing and image responses', async () => {
  const worker = await read('../worker.js')
  assert.match(worker, /function withSecurityHeaders\(response, request\)/)
  assert.match(worker, /X-Content-Type-Options", "nosniff"/)
  assert.match(worker, /Referrer-Policy", "strict-origin-when-cross-origin"/)
  assert.match(worker, /X-Frame-Options", "SAMEORIGIN"/)
  assert.match(worker, /Permissions-Policy", "camera=\(\), microphone=\(\), geolocation=\(self\)"/)
  assert.match(worker, /Strict-Transport-Security", "max-age=31536000; includeSubDomains"/)
  assert.match(worker, /withSecurityHeaders\(await env\.ASSETS\.fetch\(request\), request\)/)
  assert.match(worker, /return withSecurityHeaders\(new Response\(request\.method === "HEAD"/)
})

test('static sitemap uses the same canonical host as robots and page metadata', async () => {
  const sitemap = await read('../public/sitemap.xml')
  const robots = await read('../public/robots.txt')
  const html = await read('../index.html')
  assert.match(html, /rel="canonical" href="https:\/\/www\.locahome\.app\//)
  assert.match(robots, /Sitemap: https:\/\/www\.locahome\.app\/sitemap\.xml/)
  assert.match(sitemap, /https:\/\/www\.locahome\.app\//)
  assert.doesNotMatch(sitemap, /locahome\.mehadano\.workers\.dev/)
})
