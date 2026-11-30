import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Įkelia duomenis ir automatiškai atnaujina, kai kas nors šeimoje
 * pakeičia nurodytas lenteles (Supabase Realtime).
 */
export function useLive(loader, tables, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(async () => {
    try {
      const res = await loaderRef.current()
      setData(res)
      setError(null)
    } catch (e) {
      setError(e)
    }
  }, [])

  useEffect(() => {
    reload()
    const ch = supabase.channel('live-' + tables.join('-') + '-' + Math.random().toString(36).slice(2))
    tables.forEach((t) =>
      ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => reload())
    )
    ch.subscribe()
    const onFocus = () => reload()
    window.addEventListener('focus', onFocus)
    return () => {
      supabase.removeChannel(ch)
      window.removeEventListener('focus', onFocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, reload }
}

// Supabase atsakymo „išpakavimas“ – klaida virsta išimtimi
export async function q(promise) {
  const { data, error } = await promise
  if (error) throw error
  return data
}
