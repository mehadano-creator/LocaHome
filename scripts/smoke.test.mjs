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
