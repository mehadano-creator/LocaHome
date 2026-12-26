import { createClient } from '@supabase/supabase-js'

// Public client configuration. Environment variables override these defaults
// so the app also works on static Cloudflare deployments without build-time env injection.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://jiedaiymjjyumjxwldao.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_4i0t2PmZldsM-9grZW8_MQ_1ycQJIZU'

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

/*
 * Anonymous-only client for explicitly public, RLS-filtered data such as
 * approved host display cards. It never reads or persists the signed-in session.
 */
export const publicSupabase = createClient(url, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})
