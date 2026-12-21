// Šeimos programėlė – push pranešimai.
// Kviečiama iš duomenų bazės (pg_net): trigerių ir pg_cron. Autentifikacija – x-notify-secret.
// Privatiems (tik tėvų) darbams pavadinimai pranešimuose nerodomi (matosi užrakintame ekrane).
// Pasikartojančių užduočių kitas terminas skaičiuojamas nuo paskutinio atlikimo dienos.
// Šaltinis saugomas GitHub repozitorijoje: supabase/functions/notify/index.ts
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const APP_URL = 'https://ignas883.github.io/seimos-programele/';
const TZ = 'Europe/Vilnius';
const PRIVATE_LABEL = '🔒 privati užduotis';
const SLOTS: Record<number, 'morning' | 'afternoon' | 'evening'> = { 8: 'morning', 16: 'afternoon', 19: 'evening' };

let cfg: Record<string, string> | null = null;
async function config() {
  if (cfg) return cfg;
  const { data, error } = await admin.rpc('get_push_config');
  if (error) throw error;
  cfg = data as Record<string, string>;
  webpush.setVapidDetails(cfg.VAPID_SUBJECT, cfg.VAPID_PUBLIC_KEY, cfg.VAPID_PRIVATE_KEY);
  return cfg;
}

function vDate(d: Date | string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
}
function vHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(d));
}
function addInterval(dayIso: string, n: number, unit: string) {
  const [y, m, dd] = dayIso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, dd, 12));
  if (unit === 'month') {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  } else {
    d.setUTCDate(d.getUTCDate() + n * (unit === 'week' ? 7 : 1));
  }
  return d.toISOString().slice(0, 10);
}

type Msg = { title: string; body: string; tag?: string; url?: string };

async function sendToMembers(memberIds: string[], msg: Msg) {
  if (!memberIds.length) return 0;
  const { data: subs } = await admin.from('push_subscriptions').select('*').in('member_id', memberIds);
  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, url: msg.url ?? APP_URL }),
        { TTL: 6 * 3600 },
      );
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
      else console.error('push error', code, (e as Error).message);
    }
  }
  return sent;
}

async function parentsOf(familyId: string, exclude?: string) {
  const { data } = await admin.from('members').select('id').eq('family_id', familyId).eq('role', 'parent');
  return (data ?? []).map((m) => m.id).filter((id) => id !== exclude);
}

async function onCompletion(id: string) {
  const { data: c } = await admin.from('task_completions')
    .select('family_id, member_id, points, task_id, tasks(title, is_private), members!task_completions_member_id_fkey(display_name)')
    .eq('id', id).single();
  if (!c) return 0;
  // deno-lint-ignore no-explicit-any
  const x = c as any;
  const { data: as } = await admin.from('task_assignees').select('member_id').eq('task_id', x.task_id);
  const joint = (as ?? []).length >= 2;
  const priv = !!x.tasks?.is_private;
  return sendToMembers(await parentsOf(x.family_id, x.member_id), {
    title: `✅ ${x.members?.display_name ?? 'Narys'} atliko užduotį${joint ? ' (kartu)' : ''}`,
    body: priv ? PRIVATE_LABEL : `${x.tasks?.title ?? ''} · +${x.points} ⭐ – patvirtinkite`,
    tag: 'approve-' + id,
  });
}

async function onRewardRequest(id: string) {
  const { data: r } = await admin.from('reward_requests')
    .select('family_id, member_id, cost_points, rewards(title), members!reward_requests_member_id_fkey(display_name)')
    .eq('id', id).single();
  if (!r) return 0;
  // deno-lint-ignore no-explicit-any
  const x = r as any;
  return sendToMembers(await parentsOf(x.family_id, x.member_id), {
    title: `🎁 ${x.members?.display_name ?? 'Narys'} prašo prizo`,
    body: `${x.rewards?.title ?? ''} · ${x.cost_points} ⭐`,
    tag: 'reward-' + id,
  });
}

async function onProposal(id: string) {
  const { data: e } = await admin.from('events')
    .select('family_id, title, icon, start_date, start_time, created_by, visible_to_child, members!events_created_by_fkey(display_name)')
    .eq('id', id).single();
  if (!e) return 0;
  // deno-lint-ignore no-explicit-any
  const x = e as any;
  let q = admin.from('members').select('id').eq('family_id', x.family_id);
  if (!x.visible_to_child) q = q.eq('role', 'parent');
  const { data: ms } = await q;
  const to = (ms ?? []).map((m) => m.id).filter((m) => m !== x.created_by);
  const date = new Date(x.start_date + 'T12:00:00Z').toLocaleDateString('lt-LT', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ });
  return sendToMembers(to, {
    title: `💡 ${x.members?.display_name ?? 'Narys'} siūlo: ${x.icon ?? ''} ${x.title}`,
    body: `${date}${x.start_time ? ' ' + String(x.start_time).slice(0, 5) : ''} – balsuokite kalendoriuje 👍👎`,
    tag: 'proposal-' + id,
  });
}

// Tėvams: nauja užduotis (pavadinimas slepiamas, jei privati)
async function onNewTask(id: string) {
  const { data: t } = await admin.from('tasks')
    .select('family_id, title, is_private, created_by, members!tasks_created_by_fkey(display_name)')
    .eq('id', id).single();
  if (!t) return 0;
  // deno-lint-ignore no-explicit-any
  const x = t as any;
  return sendToMembers(await parentsOf(x.family_id, x.created_by), {
    title: '📝 Nauja užduotis',
    body: `${x.members?.display_name ? x.members.display_name + ': ' : ''}${x.is_private ? PRIVATE_LABEL : x.title}`,
    tag: 'task-' + id,
    url: APP_URL + '?tab=tasks',
  });
}

// Tėvams: naujas pirkinys; paspaudus atsidaro „Pirkiniai“
async function onNewShopping(id: string) {
  const { data: s } = await admin.from('shopping_items')
    .select('family_id, name, quantity, added_by, members!shopping_items_added_by_fkey(display_name)')
    .eq('id', id).single();
  if (!s) return 0;
  // deno-lint-ignore no-explicit-any
  const x = s as any;
  return sendToMembers(await parentsOf(x.family_id, x.added_by), {
    title: '🛒 Naujas pirkinys',
    body: `${x.members?.display_name ? x.members.display_name + ': ' : ''}${x.name}${x.quantity ? ' · ' + x.quantity : ''}`,
    tag: 'shopping-' + id,
    url: APP_URL + '?tab=shopping',
  });
}

async function digest(slot: 'morning' | 'afternoon' | 'evening') {
  const today = vDate(new Date());

  const { data: subs } = await admin.from('push_subscriptions').select('member_id');
  const memberIds = [...new Set((subs ?? []).map((s) => s.member_id).filter(Boolean))] as string[];
  if (!memberIds.length) return 0;

  const [{ data: tasks }, { data: assignees }, { data: areaMembers }, { data: comps }] = await Promise.all([
    admin.from('tasks').select('id, title, recurrence, recur_n, recur_unit, due_date, area_id, is_private').eq('is_active', true),
    admin.from('task_assignees').select('task_id, member_id'),
    admin.from('area_members').select('area_id, member_id'),
    admin.from('task_completions').select('task_id, member_id, status, completed_at').neq('status', 'rejected')
      .gte('completed_at', new Date(Date.now() - 400 * 864e5).toISOString()),
  ]);
  const asOf = (tid: string) => (assignees ?? []).filter((a) => a.task_id === tid).map((a) => a.member_id);
  const amOf = (aid: string | null) => aid ? (areaMembers ?? []).filter((a) => a.area_id === aid).map((a) => a.member_id) : [];

  // Ar užduotis šiandien laukia atlikimo (bendra visiems jos vykdytojams)
  const isOpen = (t: { id: string; recurrence: string; recur_n: number; recur_unit: string; due_date: string | null }, who: string[] | null) => {
    const mine = (comps ?? []).filter((c) => c.task_id === t.id && (!who || who.includes(c.member_id)));
    if (t.recurrence === 'none') {
      if (t.due_date && t.due_date > today) return false;
      return mine.length === 0;
    }
    if (!mine.length) return !(t.due_date && t.due_date > today);
    const last = mine.reduce((a, b) => (a.completed_at > b.completed_at ? a : b));
    return today >= addInterval(vDate(last.completed_at), t.recur_n || 1, t.recur_unit || 'day');
  };

  let sent = 0;
  for (const mid of memberIds) {
    const open = (tasks ?? []).filter((t) => {
      const as = asOf(t.id);
      const eligible = as.length ? as : amOf(t.area_id);
      if (!eligible.includes(mid)) return false; // niekam nepriskirtos – nepriminamos
      return isOpen(t, as.length ? as : null);
    });
    if (!open.length) continue;
    const pub = open.filter((t) => !t.is_private).map((t) => t.title);
    const privCount = open.length - pub.length;
    const parts = pub.slice(0, 4);
    if (pub.length > 4) parts.push(`ir dar ${pub.length - 4}`);
    if (privCount) parts.push(privCount === 1 ? PRIVATE_LABEL : `🔒 privačių: ${privCount}`);
    const names = parts.join(', ');
    const title = slot === 'morning'
      ? `☀️ Šiandien laukia ${open.length} užd.`
      : slot === 'afternoon' ? `⏰ Dar neatlikta: ${open.length} užd.` : `🌙 Paskutinis priminimas: ${open.length} užd.`;
    sent += await sendToMembers([mid], { title, body: names, tag: 'digest' });
  }
  return sent;
}

Deno.serve(async (req) => {
  try {
    const c = await config();
    if (req.headers.get('x-notify-secret') !== c.CRON_SECRET) return new Response('forbidden', { status: 403 });
    const body = await req.json().catch(() => ({}));
    let sent = 0;
    if (body.type === 'task_completions') sent = await onCompletion(body.id);
    else if (body.type === 'reward_requests') sent = await onRewardRequest(body.id);
    else if (body.type === 'event_proposal') sent = await onProposal(body.id);
    else if (body.type === 'new_tasks') sent = await onNewTask(body.id);
    else if (body.type === 'new_shopping_items') sent = await onNewShopping(body.id);
    else if (body.type === 'digest') {
      const slot = body.slot ?? SLOTS[vHour()];
      if (!slot) return Response.json({ skipped: true, hour: vHour() });
      sent = await digest(slot);
    } else if (body.type === 'test' && body.member_id) {
      sent = await sendToMembers([body.member_id], { title: '🔔 Pranešimai veikia!', body: 'Taip atrodys priminimai apie užduotis.' });
    }
    return Response.json({ ok: true, sent });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
});

