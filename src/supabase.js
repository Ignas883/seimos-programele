import { createClient } from '@supabase/supabase-js'

// Viešieji (publishable) raktai – juos saugu laikyti naršyklės kode.
// Duomenų apsaugą užtikrina RLS taisyklės duomenų bazėje.
const SUPABASE_URL = 'https://ymzfkdnjzhmysfykzqmd.supabase.co'
const SUPABASE_KEY = 'sb_publishable_bOgm1HbBrSZ915Zob5VRSA_kXh7pPSS'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

// Supabase klaidų vertimas į suprantamą tekstą
export function errText(err) {
  if (!err) return ''
  const m = err.message || String(err)
  const map = {
    'Invalid login credentials': 'Neteisingas el. paštas arba slaptažodis',
    'Email not confirmed': 'El. paštas dar nepatvirtintas – paspauskite nuorodą laiške',
    'User already registered': 'Toks naudotojas jau užregistruotas',
    'Password should be at least 6 characters': 'Slaptažodis turi būti bent 6 simbolių',
  }
  return map[m] || m
}
