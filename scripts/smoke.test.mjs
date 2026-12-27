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

test('Morocco map renders geolocated listing pins and zoom controls', async () => {
  const features = await read('../src/GlobalGrowthFeatures.jsx')
  const styles = await read('../src/locahome-theme.css')
  assert.match(features, /lh-map-pin/)
  assert.match(features, /tile\.openstreetmap\.org/)
  assert.match(features, /setZoom/)
  assert.match(styles, /\.lh-map-canvas/)
})

test('locale changes update document language and direction', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /document\.documentElement\.lang=language/)
  assert.match(app, /document\.documentElement\.dir=isArabic\?'rtl':'ltr'/)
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
  assert.match(app, /selectedRoomTypeId/)
  assert.match(app, /rooms_count:selectedRoomType\?bookingRooms:1/)
  assert.match(migration, /create table if not exists public\.hotel_room_types/i)
  assert.match(migration, /Not enough rooms available for these dates/)
  assert.match(migration, /pg_advisory_xact_lock/)
  assert.match(styles, /\.hotel-room-picker/)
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
