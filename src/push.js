import { supabase } from './supabase'

// Viešasis VAPID raktas (privatusis saugomas tik serveryje)
const VAPID_PUBLIC_KEY = 'BOe7_TEzfe6IsMPEkGyqLtTo9dINo1aIrtgV_FP9e7U6zZQ76vTnebi3wo39IZh7-MDr-U_YclXUlryNdclwhbc'

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyToBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

async function registration() {
  return (
    (await navigator.serviceWorker.getRegistration()) ||
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
  )
}

export async function currentSubscription() {
  if (!pushSupported()) return null
  const reg = await registration()
  return reg.pushManager.getSubscription()
}

export async function enablePush() {
  if (!pushSupported()) throw new Error('Šis telefonas / naršyklė nepalaiko pranešimų')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Pranešimai neleisti. Įjunkite juos telefono nustatymuose šiai programėlei.')
  const reg = await registration()
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY) })
  }
  const json = sub.toJSON()
  await supabase.from('push_subscriptions').delete().eq('endpoint', json.endpoint)
  const { error } = await supabase.from('push_subscriptions').insert({
    endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  })
  if (error) throw error
  return sub
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
