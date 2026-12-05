import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { SCRIPTS } from './scripts.js';
const scriptFor = panel => SCRIPTS[panel] || SCRIPTS.default; // new businesses use the general script until they get their own

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);

// Element builder. Strings become text nodes, so lead data from forms can never inject HTML.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v != null && v !== false) el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return el;
}

const PHONE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>';
const phoneIcon = () => { const s = h('span', { class: 'ico' }); s.innerHTML = PHONE_SVG; return s; }; // static markup only
const NAV_ICONS = { // static, lucide-style outlines
  queue: '<path d="M3 6h18M3 12h18M3 18h12"/>',
  leads: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 9M22 21a7 7 0 0 0-4-6.3"/>',
  calls: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4l2.7.7a2 2 0 0 1 1.7 2z"/>',
  recordings: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
  bookings: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  team: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M9 12l2 2 4-4"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  press1: '<path d="M15 3h6v6M21 3l-7 7"/><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3"/>',
};
const navIcon = v => { const s = h('span', { class: 'nav-ico', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${NAV_ICONS[v]}</svg>`; return s; };

// Small confirmation that slides in bottom-right.
function toast(msg) {
  const t = h('div', { class: 'toast' }, '✓ ', msg);
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 2600);
}

// Shimmer placeholder while a page loads.
const skeleton = () => h('section', { class: 'skeleton', 'aria-busy': 'true' }, h('i', { class: 'sk-title' }),
  h('div', { class: 'list' }, [1, 2, 3, 4].map(() => h('div', { class: 'row' }, h('i', { class: 'sk-avatar' }), h('div', { class: 'grow' }, h('i', { class: 'sk-line' }), h('i', { class: 'sk-line short' }))))));

const VIEWS = { queue: 'Queue', leads: 'Leads', calls: 'Calls', recordings: 'Saved Call Recordings', bookings: 'Bookings', phone: 'My phone' };
// Lead tags. The queue takes call_now; each call's outcome moves the lead to its tag.
const STATUSES = { call_now: 'Call Now', left_vm: 'Left Voicemail', call_back: 'Call Back', in_progress: 'In Progress', won: 'Won', dead: 'Dead Lead' };
const OUTCOME_STATUS = { 'Call back later': 'call_back', 'Left voicemail': 'left_vm', 'Not answering': 'call_now', 'No answer': 'call_now', 'Not interested': 'dead', 'Dead lead': 'dead', 'Not a fit': 'dead', 'Deal agreed': 'won' }; // others → in_progress
// outcome button colors
const OUTCOME_TONE = { 'Call back later': 'violet', 'Left voicemail': 'amber', 'Not answering': 'gray', 'Not interested': 'red', 'Dead lead': 'red', 'Deal agreed': 'green', 'Meeting booked': 'green' };
const statusOf = s => s in STATUSES ? s : s === 'new' ? 'call_now' : 'in_progress';
const AGENT = { available: 'Available', break: 'Break', offline: 'Offline' };
let user = null, panels = [], people = {}, call = null, renderId = 0, agentStatus = 'offline', dialing = 0, lastHash = null, focusNext = null, signup = false, approvalTimer = null, device = null, phoneReady = false, team = [], owner = false, myApp = {}, swLine = false, vg = null, vgReady = false, vgLine = false;

const when = t => t ? new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const iso = ms => new Date(ms).toISOString();
const tel = p => 'tel:' + (p || '').replace(/[^\d+]/g, '');
const e164 = p => { const d = (p || '').replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : d; };
const usPhone = p => (p || '').replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3'); // +12165550142 → (216) 555-0142
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const initials = n => (n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const route = () => { const [panel, view = 'queue', id] = location.hash.slice(1).split('/'); return { panel, view, id }; };
const go = (view, id) => { location.hash = [route().panel, view, id].filter(Boolean).join('/'); };
const membership = () => panels.find(p => p.panel_id === route().panel);
const isAdmin = () => membership()?.role === 'admin';
const needsApp = () => !phoneReady && !vgLine && !myApp.gv_number; // no cell on My phone yet (the phone the SignalWire line rings; Vonage needs none)
const isOwner = () => owner; // the one account (brycen0407@gmail.com) that writes the press-1 messages, adds and deletes leads
// Owner 2026-12-04: Customer support only for now. These sections are hidden, not deleted (their leads stay); remove an id to bring it back.
const HIDDEN = ['betteridge', 'highline'];
const show = el => $('#main').replaceChildren(el);
const fail = e => show(h('div', { class: 'error', role: 'alert' }, "Couldn't load this page. ", e.message || String(e), ' Refresh to try again.'));
const head = (title, ...actions) => h('div', { class: 'head' }, h('h2', { tabindex: '-1' }, title), h('div', { class: 'actions' }, actions));
const empty = text => h('div', { class: 'empty' }, text);
const pill = s => { const k = statusOf(s); return h('span', { class: 'pill s-' + k }, STATUSES[k]); };
const label = (text, control, req) => h('label', { class: req ? 'field req' : 'field' }, h('span', {}, text), control);
const field = (text, name, attrs = {}) => label(text, h('input', { name, ...attrs }), attrs.required);
const kv = (k, v) => v ? h('div', { class: 'kv-row' }, h('span', {}, k), h('div', {}, v)) : null;
const nameLink = r => r.lead_id ? h('a', { href: `#${route().panel}/lead/${r.lead_id}`, class: 'strong' }, r.name || r.phone || 'Lead') : h('strong', {}, r.name || r.phone || 'Unknown');

function ago(t) {
  const s = Math.round((Date.now() - new Date(t)) / 1000);
  if (s < 0) return `in ${Math.ceil(-s / 60)}m`;
  if (s < 3600) return clock(s);
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`;
  return `${Math.floor(s / 86400)}d`;
}
// Queue rows: a call back shows "due in 8m" / "overdue 21h 4m", a new lead "waiting 2d" (owner read a bare "21h 41m" as a call running for 21 hours).
const dur = s => s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m` : s < 86400 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : `${Math.floor(s / 86400)}d`;
const dueText = (t, cb) => { const s = Math.round((Date.now() - new Date(t)) / 1000); return cb ? (s < 0 ? `due in ${dur(-s)}` : `overdue ${dur(s)}`) : `waiting ${dur(s)}`; };
setInterval(() => {
  document.querySelectorAll('[data-since]').forEach(el => { el.textContent = ago(el.dataset.since); });
  document.querySelectorAll('[data-due]').forEach(el => { el.textContent = dueText(el.dataset.due, el.dataset.cb === '1'); });
}, 1000);
// shortcut: the queue polls every 20 s; switch to Supabase Realtime if leads need to appear instantly
setInterval(() => { if (user && panels.length && route().view === 'queue' && !document.hidden && !call) render(); }, 20000);
setInterval(() => { if ((phoneReady || vgReady) && user && route().view === 'queue' && !document.hidden && !call) render(); }, 6000); // live callers

async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

// Saves from a form: shows the error inside the form and keeps what was typed.
async function save(form, promise) {
  const btn = form.querySelector('button.primary');
  btn.disabled = true;
  form.querySelector('.form-error')?.remove();
  const { error } = await promise;
  btn.disabled = false;
  if (error) form.append(h('p', { class: 'form-error', role: 'alert' }, error.message));
  return !error;
}

function select(options, value, onchange) {
  return h('select', { onchange: e => onchange(e.target.value) }, options.map(o => {
    const [v, text] = Array.isArray(o) ? o : [o, o];
    return h('option', { value: v, selected: v === (value ?? '') }, text);
  }));
}

function dial(phone) {
  if (!phone) return;
  dialing = Date.now();
  location.href = tel(phone); // on a phone this opens the dialer
}

// ---------- theme (index.html sets it before first paint) ----------

const markTheme = () => document.querySelectorAll('[data-theme-set]').forEach(b =>
  b.setAttribute('aria-pressed', String(b.dataset.themeSet === document.documentElement.dataset.theme)));
document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => {
  document.documentElement.dataset.theme = b.dataset.themeSet;
  localStorage.setItem('theme', b.dataset.themeSet);
  markTheme();
}));
markTheme();

// ---------- login ----------

sb.auth.onAuthStateChange((event, session) => {
  if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
  setTimeout(() => session ? start(session.user) : showLogin()); // supabase-js: don't await other calls inside this callback
});

function showLogin() {
  user = null;
  $('#app').hidden = true;
  $('#login').hidden = false;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) $('#login-error').textContent = 'Not connected yet: fill in config.js.';
}

$('#mode-toggle').addEventListener('click', () => {
  signup = !signup;
  $('#name-field').hidden = !signup;
  $('#role-field').hidden = !signup;
  $('#su-name').required = signup;
  $('#password').autocomplete = signup ? 'new-password' : 'current-password';
  $('#password').minLength = signup ? 8 : 0;
  $('#login-title').textContent = signup ? 'Create your account' : 'Welcome back';
  $('#login-btn').textContent = signup ? 'Create account' : 'Log in';
  $('#switch-text').textContent = signup ? 'Already have an account?' : 'New to the team?';
  $('#mode-toggle').textContent = signup ? 'Log in' : 'Create an account';
  $('#login-error').textContent = $('#login-note').textContent = '';
  (signup ? $('#su-name') : $('#email')).focus();
});

const SIGNUP_ERRORS = {
  'User already registered': 'That email already has an account. Log in instead.',
  'Signups not allowed for this instance': 'Sign-ups are turned off right now. Ask an admin.',
};

$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#login-btn'), email = $('#email').value.trim(), password = $('#password').value;
  btn.disabled = true;
  $('#login-error').textContent = $('#login-note').textContent = '';
  if (signup) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name: $('#su-name').value.trim(), panel: $('#su-role').value } } });
    if (error) $('#login-error').textContent = SIGNUP_ERRORS[error.message] || error.message;
    else if (!data.session) $('#login-note').textContent = 'Account created. Check your email to confirm it, then log in.';
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) $('#login-error').textContent = error.message === 'Invalid login credentials' ? 'Wrong email or password. Try again.' : error.message;
  }
  btn.disabled = false;
});

$('#logout').addEventListener('click', () => {
  if (call && !confirm("Log out? The open call won't be saved.")) return;
  stopAI();
  stopPhone();
  if (call) stopRecording(call);
  call = null;
  clearInterval(approvalTimer);
  sb.auth.signOut();
});
window.addEventListener('beforeunload', e => { if (call && Date.now() - dialing > 2000) e.preventDefault(); });
window.addEventListener('hashchange', () => { if (user && panels.length) render(); });
$('.skip').addEventListener('click', () => $('#main').focus());

async function start(u) {
  if (user?.id === u.id) return;
  user = u;
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#who').replaceChildren(h('span', { class: 'avatar xs', 'aria-hidden': 'true' }, initials(u.email.split('@')[0])), h('span', { class: 'who-mail' }, u.email));
  await loadPanels();
}

async function loadPanels() {
  try {
    panels = (await q(sb.from('members').select('panel_id, role, name, status, panels(name, say)').eq('user_id', user.id)))
      .filter(p => !HIDDEN.includes(p.panel_id));
  } catch (e) { return fail(e); }
  if (!panels.length) return waitForApproval();
  owner = !!(await sb.rpc('is_owner')).data;
  myApp = (await sb.from('profiles').select('gv_number').eq('id', user.id).maybeSingle()).data || {};
  const line = (await sb.functions.invoke('press1', { body: { action: 'line' } })).data || {};
  swLine = !!line.on; // SignalWire connected: Call buttons ring the agent's phone first
  vgLine = !!line.vonage; // Vonage: calls are made and taken right here in the app
  agentStatus = panels[0].status;
  startPhone();
  if (vgLine) startVonage();
  // land on a page this person may see (e.g. not the admin-only Team page left in the address bar)
  const target = !membership() ? panels[0].panel_id : ['team', 'press1'].includes(route().view) && !isAdmin() ? route().panel : null;
  if (target) location.hash = target; // hashchange renders
  else render();
}

// New sign-ups see nothing until a panel admin adds them on the Team page; this opens the app as soon as they do.
function waitForApproval() {
  show(h('section', { class: 'waiting enter' }, h('div', { class: 'card' },
    h('h2', { tabindex: '-1' }, "You're signed up"),
    h('p', {}, 'An admin needs to add you to a panel before you can see leads and calls. This page opens by itself as soon as they do.'),
    h('p', { class: 'muted small' }, 'Signed in as ', user.email))));
  clearInterval(approvalTimer);
  approvalTimer = setInterval(async () => {
    if (!user) return clearInterval(approvalTimer);
    const { data } = await sb.from('members').select('panel_id').eq('user_id', user.id);
    if (data?.some(m => !HIDDEN.includes(m.panel_id))) { clearInterval(approvalTimer); toast("You're in"); loadPanels(); }
  }, 15000);
}

async function setStatus(s) {
  const { error } = await sb.rpc('set_my_status', { s });
  if (error) return alert(error.message);
  agentStatus = s;
  toast(`Status: ${AGENT[s]}`);
  render();
}

// ---------- layout ----------

async function render() {
  const r = route(), id = ++renderId;
  if (!membership()) { location.hash = panels[0].panel_id; return; }
  if (r.view === 'call' && !call) { go('queue'); return; }
  document.body.dataset.panel = r.panel;
  $('#panels').replaceChildren(...panels.map(p => h('a', { href: '#' + p.panel_id, class: p.panel_id === r.panel ? 'panel on' : 'panel', 'data-panel': p.panel_id },
    h('span', { class: 'dot' }), h('span', { class: 'grow' }, p.panels.name), p.role === 'admin' ? h('span', { class: 'role' }, 'admin') : null)));
  $('#nav').replaceChildren(
    ...Object.entries(VIEWS).filter(([v]) => !(v === 'phone' && vgLine)).map(([v, text]) => h('a', { href: `#${r.panel}/${v}`, class: r.view === v || (r.view === 'lead' && v === 'leads') ? 'on' : '' }, navIcon(v), text,
      v === 'phone' && needsApp() ? h('span', { class: 'pill' }, 'Add cell') : null)),
    isAdmin() ? h('a', { href: `#${r.panel}/press1`, class: r.view === 'press1' ? 'on' : '' }, navIcon('press1'), 'Press-1 calls') : '',
    isAdmin() ? h('a', { href: `#${r.panel}/team`, class: r.view === 'team' ? 'on' : '' }, navIcon('team'), 'Team') : '',
    call ? h('a', { href: `#${call.panel}/call`, class: (call.live ? 'oncall-link' : 'opencall-link') + (r.view === 'call' ? ' on' : '') },
      call.live ? [h('span', { class: 'live' }), 'On call ', h('b', { 'data-since': iso(call.pickedAt) }, ago(call.pickedAt))] : 'Open call') : '');
  $('#status').replaceChildren(...Object.entries(AGENT).map(([v, text]) => h('button', {
    class: 'st-' + v + (v === agentStatus ? ' on' : ''), 'aria-pressed': String(v === agentStatus), onclick: () => setStatus(v),
  }, text)));
  if (location.hash !== lastHash && r.view !== 'call') show(skeleton());
  try {
    const [mem, signups] = await Promise.all([q(sb.from('members').select('user_id, name, status').eq('panel_id', r.panel)),
      isAdmin() ? q(sb.from('profiles').select('id, name, email')) : []]);
    people = Object.fromEntries(mem.map(x => [x.user_id, x.name || 'Unnamed']));
    team = mem;
    const waiting = signups.filter(p => !mem.some(m => m.user_id === p.id)); // signed up, not added here yet
    $('#team').replaceChildren(...(isAdmin() ? [h('div', { class: 'eyebrow' }, 'Team'),
      ...mem.map(m => h('div', { class: 'mate' }, h('span', { class: 'sdot ' + m.status, title: AGENT[m.status] }), m.name || 'Unnamed', h('span', { class: 'sr' }, ` (${AGENT[m.status]})`))),
      ...waiting.map(p => h('a', { class: 'mate', href: `#${r.panel}/team` }, h('span', { class: 'sdot' }), p.name || p.email, h('span', { class: 'pill' }, 'waiting')))] : []));
    const view = { queue: queueView, call: callView, leads: leadsView, lead: leadView, calls: callsView, recordings: recordingsView, bookings: bookingsView, team: teamView, press1: press1View, phone: phoneView }[r.view] || queueView;
    const el = await view(r);
    if (id !== renderId) return; // a newer click won the race
    const fresh = location.hash !== lastHash;
    if (fresh) el.classList.add('enter'); // animate page changes, not the queue's refresh
    lastHash = location.hash;
    show(el);
    document.title = `${r.view === 'call' ? (call?.live ? 'On call' : 'Call') : { ...VIEWS, lead: 'Lead', team: 'Team', press1: 'Press-1 calls' }[r.view] || 'Queue'} · Call Desk`;
    // keep keyboard focus somewhere sensible when the clicked control disappears
    if (focusNext) { const sel = focusNext; setTimeout(() => el.querySelector(sel)?.focus()); } // after the script's own input focus
    else if (fresh) el.querySelector('h2')?.focus({ preventScroll: true });
    focusNext = null;
  } catch (e) { if (id === renderId) fail(e); }
}

// ---------- queue: my Call Now leads + my callbacks due, longest waiting first (admins hand out leads on the Leads page) ----------

async function queueItems(panel) {
  const soon = new Date(Date.now() + 15 * 60e3).toISOString();
  const [leads, cbs] = await Promise.all([
    q(sb.from('leads').select('id, name, phone, email, source, status, created_at, assigned_to').eq('panel_id', panel).eq('assigned_to', user.id).eq('status', 'call_now').order('created_at').limit(100)),
    q(sb.from('bookings').select('*').eq('panel_id', panel).eq('user_id', user.id).is('done_at', null).lte('starts_at', soon).order('starts_at').limit(100)),
  ]);
  return [
    ...cbs.map(b => ({ type: 'Call Back', since: b.starts_at, name: b.name, phone: b.phone, note: b.notes, lead: b.lead_id ? { id: b.lead_id } : null, bookingId: b.id })),
    ...leads.map(l => ({ type: 'Call Now', since: l.created_at, name: l.name, phone: l.phone, email: l.email, note: l.source, lead: l })),
  ].sort((a, b) => new Date(a.since) - new Date(b.since));
}

function queueRow(it, i) {
  const off = agentStatus !== 'available';
  return h('div', { class: 'qrow' + (i === 0 ? ' next' : '') },
    h('span', { class: 'qnum' }, '#' + (i + 1)),
    h('div', { class: 'grow' },
      h('div', { class: 'qname' }, it.name || it.phone || 'Unknown', i === 0 ? h('span', { class: 'nextup' }, 'Next up') : null),
      h('div', { class: 'qmeta' },
        h('span', { class: 'tag ' + (it.type === 'Call Back' ? 'cb' : 'lead') }, it.type),
        h('span', { class: 'wait', 'data-due': it.since, 'data-cb': it.type === 'Call Back' ? '1' : '0' }, dueText(it.since, it.type === 'Call Back')),
        it.name && it.phone ? h('span', {}, it.phone) : null,
        it.note ? h('span', {}, it.note) : null)),
    h('button', { class: 'qcall' + (i === 0 ? ' primary' : ''), disabled: off || !!call, 'aria-label': `Call ${it.name || it.phone || 'this lead'}`, onclick: () => callLead(it) },
      off ? `(${agentStatus})` : phoneIcon()));
}

async function queueView({ panel }) {
  const items = await queueItems(panel);
  return h('section', {},
    head(['Call queue ', h('span', { class: 'count' }, items.length)],
      h('button', { class: 'btn', disabled: !!call, onclick: () => begin('in') }, phoneIcon(), 'Log incoming call')),
    agentStatus !== 'available' ? h('div', { class: 'notice' }, `You're on ${AGENT[agentStatus]}. Switch to Available to take calls from the queue.`) : null,
    needsApp() ? h('div', { class: 'notice' }, 'No cell number saved yet. ', h('a', { href: `#${panel}/phone` }, 'Add your cell on My phone'), ': it rings when you click Call or a lead presses 1.') : null,
    h('form', { class: 'manual card', onsubmit: e => {
      e.preventDefault();
      const v = e.target.num.value.trim();
      if (!e164(v)) return alert('Enter a valid phone number.');
      callLead({ phone: v });
    } }, h('label', { class: 'field grow' }, h('span', {}, 'Phone number'), h('input', { name: 'num', type: 'tel', placeholder: '(555) 123-4567', autocomplete: 'off' })),
      h('button', { class: 'btn primary', disabled: !!call }, phoneIcon(), 'Place call')),
    phoneReady || vgReady ? await liveCallers() : null,
    items.length ? h('div', { class: 'list' }, items.map(queueRow)) : empty("You're all caught up. New leads and due call backs will appear here."),
    h('p', { class: 'muted small hint' }, 'Take the top call: next up is always the top row.'));
}

// ---------- call screen: open → (Picked up) on call + recording → (End call) saved → wrap up ----------

function begin(kind, it) {
  const panel = route().panel, S = scriptFor(panel);
  call = { panel, kind, lead: it?.lead || null, bookingId: it?.bookingId || null,
    name: it?.name || '', phone: it?.phone || '', email: it?.email || '', source: it?.note || '',
    outcome: '', notes: '', cbAt: '', live: false, pickedAt: null, ended: false, reachedEnd: false, duration: 0,
    rec: null, recPath: null, recBlob: null, recNote: '', callId: null, upload: null, lines: [], cards: [], aiNote: '',
    hist: [{ id: kind === 'in' ? S.incoming : S.outgoing }] };
  const c = call;
  if (vgReady && it?.pick) { go('call'); vgTake(c, it.pick); return; } // Vonage: right here in the app
  if (vgReady && kind === 'out' && c.phone) { go('call'); vgConnect(c, e164(c.phone)); return; }
  if (swLine && !phoneReady && kind === 'out' && c.phone) { go('call'); bridgeCall(c); return; } // SignalWire: ring their phone, then the customer
  if (phoneReady && (it?.pick || (kind === 'out' && c.phone))) { // real call inside the app
    go('call');
    connectPhone(c, it?.pick ? { pick: it.pick } : { To: e164(c.phone), mode: it?.mode || 'direct' });
    return;
  }
  if (kind === 'out' && c.phone) { dial(c.phone); toast(`Call ${c.phone} from your phone`); } // no phone line yet: their own phone (Phone Link on a Windows PC)
  go('call');
}

function noteRec(c, text) {
  c.recNote = text;
  const el = $('#recnote');
  if (el && call === c) { el.textContent = text; el.hidden = false; }
}

function stopRecording(c) {
  const r = c?.rec;
  if (!r) return Promise.resolve(null);
  c.rec = null;
  return new Promise(done => {
    r.rec.onstop = () => {
      r.ctx.close(); // the shared tab stays shared for the next call
      done(new Blob(r.chunks, { type: r.rec.mimeType || 'audio/webm' }));
    };
    r.rec.stop();
  });
}

async function uploadRecording(c, blob) {
  const type = blob.type.split(';')[0] || 'audio/webm';
  const path = `${c.panel}/${user.id}/${crypto.randomUUID()}.${type.includes('mp4') ? 'm4a' : 'webm'}`;
  const { error } = await sb.storage.from('recordings').upload(path, blob, { contentType: type });
  if (error) throw error;
  return path;
}

// ---------- AI assistant: every ~20 s of a live call, the audio goes to the `coach` Edge Function (Google Gemini) ----------

const AI_EVERY = 20000;
const AI_LABEL = { say: 'Say this', ask: 'Ask', option: 'Option', link: 'Look up', warning: 'Heads up' };
let ai = null;

const joinFloat = parts => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const rms = f => Math.sqrt(f.reduce((s, x) => s + x * x, 0) / (f.length || 1));
// 16-bit mono WAV, base64: a format Gemini accepts (Chrome can't record one directly)
function wavBase64(f32, rate) {
  const buf = new ArrayBuffer(44 + f32.length * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, f32.length * 2, true);
  for (let i = 0; i < f32.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f32[i])) * 0x7fff, true);
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function startAI(c, streams = []) { // streams: the Twilio browser phone's two sides
  if (ai || call !== c || !c.live) return;
  const srcs = streams.filter(s => s?.getAudioTracks?.().length);
  if (!srcs.length) return;
  const ctx = new AudioContext({ sampleRate: 16000 }), proc = ctx.createScriptProcessor(4096, 1, 1), buf = [];
  for (const s of srcs) ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(proc);
  proc.onaudioprocess = e => buf.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  proc.connect(ctx.destination); // a processor only runs when connected; it outputs silence
  ai = { c, ctx, proc, buf, busy: false, timer: setInterval(sendAI, AI_EVERY) };
  c.aiNote = 'Listening…';
  drawAI();
}

function stopAI() {
  if (!ai) return;
  clearInterval(ai.timer);
  ai.proc.disconnect();
  ai.ctx.close();
  ai = null;
}

async function sendAI() {
  const a = ai;
  if (!a || a.busy || a.c !== call) return;
  const pcm = joinFloat(a.buf.splice(0));
  if (rms(pcm) < 0.003) return; // silence: skip, to save the free quota
  const c = a.c, step = scriptFor(c.panel).steps[c.hist.at(-1)?.id];
  a.busy = true;
  const { data, error } = await sb.functions.invoke('coach', { body: {
    panel: c.panel, audio: wavBase64(pcm, 16000), step: (step?.say || '').replaceAll('{me}', 'the rep'),
    transcript: c.lines.map(l => `${l.who}: ${l.text}`).join('\n'), lead: [c.name, c.source].filter(Boolean).join(' · '),
  } });
  a.busy = false;
  if (error) {
    const body = await error.context?.json?.().catch(() => null);
    if (body?.error === 'missing_key') { c.aiNote = 'Off: an admin needs to add the Gemini key in Supabase.'; stopAI(); }
    else c.aiNote = error.context?.status === 502 ? 'Busy (free limit reached). Trying again shortly.' : `Not available right now (${body?.error || error.message}).`;
  } else {
    c.lines.push(...(data?.lines || []));
    if (data?.cards?.length) c.cards = data.cards;
    c.aiNote = 'Listening…';
  }
  drawAI();
}

function aiCard() {
  const c = call;
  return h('div', { class: 'card ai', id: 'ai' },
    h('div', { class: 'coach-head' }, h('span', { class: 'spark', 'aria-hidden': 'true' }, '✦'), h('strong', {}, 'AI assistant'),
      h('span', { class: 'muted small', role: 'status' }, c.aiNote || (c.live ? 'Starting…' : 'Starts when they answer · uses Google Gemini'))),
    c.cards.length ? h('div', { class: 'ai-cards' }, c.cards.map(k => h('div', { class: 'ai-card k-' + k.kind },
      h('span', { class: 'eyebrow' }, AI_LABEL[k.kind] || k.kind),
      k.kind === 'link' && /^https:\/\/[^\s]+$/.test(k.url || '') // only plain https links from the AI
        ? h('a', { href: k.url, target: '_blank', rel: 'noopener noreferrer' }, k.text, ' ↗') : h('p', {}, k.text)))) : null,
    c.lines.length ? h('details', { class: 'transcript', open: true }, h('summary', {}, `Live transcript (${c.lines.length})`),
      h('div', { class: 'lines' }, c.lines.slice(-40).map(l => h('p', { class: 'line ' + l.who }, h('b', {}, l.who === 'rep' ? 'You' : 'Them'), l.text)))) : null);
}

function drawAI() {
  const el = $('#ai');
  if (!el || !call) return;
  const next = aiCard();
  el.replaceWith(next);
  const lines = next.querySelector('.lines');
  if (lines) lines.scrollTop = lines.scrollHeight;
}

// ---------- in-app phone: Twilio browser calling through the `voice` Edge Function ----------
// Without Twilio secrets the token request fails and calls go through SignalWire (or the person's own phone).

async function voice(action, extra = {}) {
  const { data, error } = await sb.functions.invoke('voice', { body: { action, panel: route().panel, ...extra } });
  if (!error) return data;
  const body = await error.context?.json?.().catch(() => null);
  return { error: body?.error || error.message };
}

async function startPhone() {
  if (device || !window.Twilio?.Device) return;
  const r = await voice('token');
  if (!r?.token) return;
  device = new Twilio.Device(r.token, { codecPreferences: ['opus', 'pcmu'], closeProtection: true, logLevel: 'error' });
  device.on('registered', () => { if (!phoneReady) { phoneReady = true; toast('Phone ready: calls ring right here'); render(); } });
  device.on('tokenWillExpire', async () => { const t = await voice('token'); if (t?.token) device.updateToken(t.token); });
  device.on('incoming', incomingCall);
  device.on('error', e => console.warn('phone:', e?.message));
  device.register();
}

function stopPhone() {
  device?.destroy();
  device = null;
  phoneReady = false;
}

// Call button: with the in-app phone, ask Direct Connect or IVR First.
function callLead(it) {
  if (!phoneReady) return begin('out', it);
  const dlg = h('dialog', { class: 'modal' }, h('form', { method: 'dialog', class: 'form', onsubmit: e => {
    const mode = new FormData(e.target).get('mode') || 'direct';
    if (e.submitter?.value === 'call') begin('out', { ...it, mode });
  } },
    h('div', { class: 'modal-head' }, h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(it.name || it.phone)),
      h('div', {}, h('h2', {}, it.name || 'Call'), h('p', { class: 'muted' }, it.phone || ''))),
    h('fieldset', { class: 'modes' }, h('legend', { class: 'eyebrow' }, 'Connection type'),
      h('label', { class: 'mode' }, h('input', { type: 'radio', name: 'mode', value: 'direct', checked: true }),
        h('span', {}, h('strong', {}, 'Direct Connect '), h('em', {}, 'Recommended'), h('br'), 'Connect as soon as they answer.')),
      h('label', { class: 'mode' }, h('input', { type: 'radio', name: 'mode', value: 'ivr' }),
        h('span', {}, h('strong', {}, 'IVR First'), h('br'), 'Play a short message; they press 1 to connect.'))),
    h('div', { class: 'actions end-actions' }, h('button', { class: 'btn ghost', value: 'cancel' }, 'Cancel'),
      h('button', { class: 'btn primary', value: 'call' }, phoneIcon(), 'Call'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

async function liveCallers() {
  const r = vgReady ? { waiting: ((await sb.rpc('waiting_calls')).data || []).filter(w => w.panel_id === route().panel).map(w => ({ sid: w.sid, name: w.name, from: w.phone,
    lead: w.lead_id, type: w.kind === 'ivr' ? 'Pressed 1' : 'Calling in', wait: Math.round((Date.now() - new Date(w.created_at)) / 1000) })) } : await voice('queue');
  const waiting = r?.waiting || [];
  const off = agentStatus !== 'available';
  return h('div', { class: 'card live-q' },
    h('div', { class: 'qhead' }, h('span', { class: 'live' }), 'Live callers ', h('span', { class: 'count' }, waiting.length),
      waiting.length ? h('span', { class: 'muted small push' }, `Longest wait ${clock(Math.max(...waiting.map(w => w.wait)))}`) : null),
    waiting.length ? waiting.map((w, i) => h('div', { class: 'qrow' + (i === 0 ? ' next' : '') },
      h('span', { class: 'qnum' }, '#' + (i + 1)),
      h('div', { class: 'grow' },
        h('div', { class: 'qname' }, w.name || w.from || 'Caller', i === 0 ? h('span', { class: 'nextup' }, 'Next up') : null),
        h('div', { class: 'qmeta' }, h('span', { class: 'tag ' + (w.type === 'Pressed 1' ? 'cb' : 'lead') }, w.type),
          h('span', { class: 'wait', 'data-since': new Date(Date.now() - w.wait * 1000).toISOString() }, clock(w.wait)),
          w.name && w.from ? h('span', {}, w.from) : null)),
      h('button', { class: 'qcall primary', disabled: off || (vgReady ? onCall() : !!call), 'aria-label': `Pick up ${w.name || w.from || 'caller'}`,
        onclick: () => begin('in', { name: w.name, phone: w.from, lead: w.lead ? { id: w.lead } : null, pick: w.sid }) }, off ? `(${agentStatus})` : phoneIcon())))
      : h('p', { class: 'muted small pad' }, off ? 'Set yourself to Available to take live callers.' : 'No callers waiting.'));
}

async function connectPhone(c, params) {
  c.twState = 'connecting';
  try {
    c.tw = await device.connect({ params: { panel: c.panel, lead: c.lead?.id || '', ...params } });
  } catch (e) {
    c.tw = null;
    noteRec(c, `Call failed: ${e.message}`);
    return render();
  }
  c.tw.on('accept', () => {
    c.room = 'r_' + c.tw.parameters.CallSid;
    c.twState = 'ringing';
    if (params.pick) goLive(c); // a picked-up caller is already there
    watchRoom(c);
    render();
  });
  c.tw.on('volume', meter);
  for (const ev of ['disconnect', 'cancel', 'reject', 'error']) c.tw.on(ev, () => phoneEnded(c));
  render();
}

// The customer leg rings on Twilio's side; check the room until they're on (then "On call" starts) or it ends.
function watchRoom(c) {
  clearInterval(c.poll);
  c.poll = setInterval(async () => {
    if (call !== c || c.ended || !c.room) return clearInterval(c.poll);
    const s = await voice('state', { room: c.room, panel: c.panel });
    if (s?.ended) return phoneEnded(c);
    if (s?.customer && s.customer !== 'ringing') goLive(c);
    if (c.transferring && s?.people >= 3) { c.transferring = false; toast('Transferred'); c.tw.disconnect(); }
  }, 2000);
}

function goLive(c) {
  if (c.live) return;
  c.live = true;
  c.pickedAt = Date.now();
  c.twState = 'live';
  noteRec(c, '● Recording both sides. Say: “Just so you know, this call is recorded.”');
  focusNext = '.end';
  render();
  startAI(c, c.vg ? vgStreams() : [c.tw?.getRemoteStream?.(), c.tw?.getLocalStream?.()]);
}

function phoneEnded(c) {
  if (c.phoneDone) return;
  c.phoneDone = true;
  clearInterval(c.poll);
  if (call !== c) return;
  if (c.vgTake && !c.live) { call = null; toast('That caller was already taken or hung up.'); return go('queue'); } // nothing to wrap up
  stopAI();
  if (c.live) { c.live = false; c.duration = Math.round((Date.now() - c.pickedAt) / 1000); }
  else if (!c.outcome) c.outcome = 'Not answering';
  c.ended = true;
  c.upload = (async () => { // the server logged this call; find its row so the wrap-up updates it (else Save inserts one)
    for (let i = 0; i < 4 && c.room && !c.callId; i++) {
      const { data } = await sb.from('calls').select('id').eq('twilio_sid', c.room).limit(1);
      c.callId = data?.[0]?.id || null;
      if (!c.callId) await new Promise(r => setTimeout(r, 1000));
    }
  })().catch(() => {});
  noteRec(c, c.room ? 'Call ended. The recording shows up in Saved Call Recordings within a minute.' : 'Call ended.');
  focusNext = '#coach input[name=outcome]';
  render();
}

async function endPhone(c) {
  if (c.vg) return vg?.hangup(c.vgId).catch(() => phoneEnded(c));
  if (c.room && !c.joined) await voice('end', { room: c.room, panel: c.panel });
  c.tw?.disconnect();
}

async function holdPhone(c) {
  const on = !c.onHold;
  const r = await voice('hold', { room: c.room, panel: c.panel, on });
  if (r?.error) return alert(r.error);
  c.onHold = on;
  toast(on ? 'Customer on hold' : 'Customer back on the line');
  render();
}

// ---------- SignalWire Call button: the server rings the agent's own phone; they press 1 and it dials the customer from the business number ----------
// The server logs the call (row status dialing → connecting → live → answered or not) and records it; this follows that row.
async function bridgeCall(c) {
  c.sw = 'starting';
  noteRec(c, 'Calling your phone…');
  const { data, error } = await sb.functions.invoke('press1', { body: { action: 'bridge', panel: c.panel, to: c.phone, lead: c.lead?.id || '', name: c.name } });
  const r = error ? { error: (await error.context?.json?.().catch(() => null))?.error || error.message } : data;
  if (call !== c) return;
  if (r?.error || !r?.callId) { c.sw = null; noteRec(c, `${r?.error || 'The call didn’t start.'} You can still call from your own phone with Dial.`); return render(); }
  Object.assign(c, { sw: 'dialing', callId: r.callId });
  noteRec(c, `Your phone ${usPhone(r.yourPhone)} is ringing: answer and press 1, and it calls ${c.name || c.phone} from the business number. Calls are recorded.`);
  render();
  c.poll = setInterval(async () => {
    if (call !== c || c.ended) return clearInterval(c.poll);
    const { data: row } = await sb.from('calls').select('status, outcome, duration_s').eq('id', c.callId).maybeSingle();
    if (!row || row.status === c.sw) return;
    if (row.status === 'connecting') { c.sw = 'connecting'; return render(); }
    if (row.status === 'live') {
      Object.assign(c, { sw: 'live', live: true, pickedAt: Date.now() });
      noteRec(c, '● Recording both sides. Say: “Just so you know, this call is recorded.”');
      focusNext = '.end';
      return render();
    }
    clearInterval(c.poll); // anything else: the call is over
    if (row.status === 'answered') c.duration = row.duration_s || (c.pickedAt ? Math.round((Date.now() - c.pickedAt) / 1000) : 0);
    if (row.status === 'answered' && !c.pickedAt) c.pickedAt = Date.now() - c.duration * 1000; // missed the "live" step
    else if (row.status !== 'answered' && !c.outcome) c.outcome = 'Not answering';
    Object.assign(c, { sw: 'done', live: false, ended: true });
    noteRec(c, row.status === 'answered' ? 'Call ended. The recording shows up in Saved Call Recordings within a minute.' : (row.outcome || 'The call didn’t connect.'));
    focusNext = '#coach input[name=outcome]';
    render();
  }, 2000);
}

// ---------- Vonage in-app phone (Client SDK): take waiting callers and make Call-button calls right here; the server logs and records them ----------
// Owner, 2026-11-29: no cell phone, no "press 1 to take it": a lead who presses 1 (or says yes) shows "Take call now" on every Available agent's screen.

const VG_SDK = 'https://cdn.jsdelivr.net/npm/@vonage/client-sdk@2.11.3/dist/vonageClientSDK.min.js'; // sets window.vonageClientSDK
let rtcPc = null, waitingNow = [], ringer = null, ringCtx = null;
// The SDK doesn't hand out its audio, so keep its WebRTC connection: the AI assistant listens to both sides from it.
if (window.RTCPeerConnection) window.RTCPeerConnection = class extends window.RTCPeerConnection { constructor(...a) { super(...a); rtcPc = this; } };
const vgStreams = () => rtcPc ? [new MediaStream(rtcPc.getReceivers().map(r => r.track).filter(Boolean)), new MediaStream(rtcPc.getSenders().map(x => x.track).filter(Boolean))] : [];
const rtcToken = async () => (await sb.functions.invoke('press1', { body: { action: 'rtc' } })).data?.token;

async function startVonage() {
  if (vg) return;
  try {
    if (!window.vonageClientSDK) await new Promise((ok, no) => document.head.append(h('script', { src: VG_SDK, onload: ok, onerror: no })));
    const token = await rtcToken();
    if (!token) throw new Error('no phone token');
    vg = new vonageClientSDK.VonageClient({ region: 'US' }); // Virginia, where the server makes the users
    await vg.createSession(token);
    vg.on('callHangup', id => { if (call?.vgId === id) phoneEnded(call); });
    vg.on('callInvite', id => vgInvite(id));
    vg.on('legStatusUpdate', (id, leg, st) => { if (call?.vgId === id && leg !== id && st === 'ANSWERED') goLive(call); }); // Call button: they picked up
    vg.on('sessionError', () => { vgReady = false; vg = null; setTimeout(startVonage, 5000); });
    vgReady = true;
    render();
  } catch (e) {
    console.warn('phone:', e?.message || e);
    vg = null;
    return setTimeout(startVonage, 30000);
  }
  if (!startVonage.timers) startVonage.timers = [
    setInterval(async () => { const t = await rtcToken(); if (t) vg?.refreshSession(t).catch(() => {}); }, 6 * 3600e3), // the token lasts 8 hours
    setInterval(checkWaiting, 3000)];
}

// Busy = on a live call or one being connected. An open call screen that isn't live (a wrap-up, a Call screen that never connected) doesn't
// hide "Take call now" (live test: a leftover open screen hid it while the lead waited); taking the call replaces that screen.
const onCall = () => !!call && (call.live || (!!call.vg && !call.ended));
async function checkWaiting() {
  if (!vgReady || !user || agentStatus !== 'available' || onCall()) waitingNow = [];
  else waitingNow = (await sb.rpc('waiting_calls')).data || [];
  drawTakeBar();
}

function drawTakeBar() {
  const w = waitingNow[0];
  ringing(!!w);
  let bar = $('#takebar');
  if (!w) return bar?.remove();
  const key = w.sid + waitingNow.length;
  if (bar?.dataset.key === key) return; // unchanged: keep the button (and keyboard focus) as it is
  if (!bar) { bar = h('div', { id: 'takebar', role: 'alert' }); document.body.append(bar); }
  bar.dataset.key = key;
  const where = panels.length > 1 ? panels.find(p => p.panel_id === w.panel_id)?.panels.name : '';
  bar.replaceChildren(h('span', { class: 'live' }),
    h('div', { class: 'grow' }, h('strong', {}, `${w.name || usPhone(w.phone) || 'A caller'} ${w.kind === 'ivr' ? 'pressed 1' : 'is calling'}`),
      h('div', { class: 'small' }, [where, 'waiting ', h('b', { 'data-since': w.created_at }, ago(w.created_at)), waitingNow.length > 1 ? ` · ${waitingNow.length - 1} more` : ''].filter(Boolean))),
    h('button', { class: 'btn primary', onclick: () => takeCall(w) }, phoneIcon(), 'Take call now'));
}

function takeCall(w) {
  if (onCall() || !vgReady) return;
  waitingNow = [];
  drawTakeBar();
  if (w.panel_id !== route().panel) location.hash = w.panel_id;
  begin('in', { name: w.name, phone: w.phone, lead: w.lead_id ? { id: w.lead_id } : null, pick: w.sid });
}

// a soft two-tone ring every 2.5 s while someone is waiting
function ringing(on) {
  if (!on) { clearInterval(ringer); ringer = null; return; }
  if (ringer) return;
  const beep = () => {
    ringCtx ||= new AudioContext();
    for (const [f, t] of [[880, 0], [660, 0.25]]) {
      const o = ringCtx.createOscillator(), g = ringCtx.createGain();
      o.frequency.value = f; g.gain.value = 0.12;
      o.connect(g).connect(ringCtx.destination);
      o.start(ringCtx.currentTime + t); o.stop(ringCtx.currentTime + t + 0.22);
    }
  };
  beep();
  ringer = setInterval(beep, 2500);
}

// Take call now: claim the caller (press1 action take); a few seconds later the server rings this in-app phone with their call and it
// answers by itself (vgInvite). c.room = the caller's call, the call row the server logs and records.
async function vgTake(c, sid) {
  Object.assign(c, { vg: 'connecting', vgTake: true, vgWait: true, room: sid });
  noteRec(c, 'Connecting you to the caller…');
  render();
  const { data, error } = await sb.functions.invoke('press1', { body: { action: 'take', panel: c.panel, call: sid } });
  const err = error ? (await error.context?.json?.().catch(() => null))?.error || error.message : data?.error;
  if (err && call === c) { call = null; toast(err); return go('queue'); }
  setTimeout(() => { if (call === c && c.vgWait) { call = null; toast('The caller didn’t come through. They’re back in the queue.'); go('queue'); } }, 30000);
}

function vgInvite(id) {
  const c = call;
  if (!c?.vgWait) return; // not taking a call in this tab: leave it ringing for the tab that is (rejecting here would cancel it everywhere)
  Object.assign(c, { vgWait: false, vgId: id });
  vg.answer(id).then(() => { goLive(c); vgSound(c); }, e => { noteRec(c, `Couldn’t connect (${e?.message || e}).`); phoneEnded(c); });
}

// The caller's sound plays through Web Audio, not the SDK's own <audio>: live test on the owner's PC showed the caller's sound arriving
// (the meter moved) but nothing in the headphones from the SDK player. Web Audio reads the same stream (that's the meter), so it plays it
// to the default output; the SDK player is muted so nothing doubles. If the browser holds the sound back, a button turns it on.
function vgSound(c) {
  setTimeout(async () => {
    const el = vg?.getAudioOutputElement?.(), s = el?.srcObject;
    if (call !== c || !s?.getAudioTracks?.().length) return;
    el.muted = true;
    const ctx = c.audioCtx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(1024), src = ctx.createMediaStreamSource(s);
    an.fftSize = 1024;
    src.connect(an);
    src.connect(ctx.destination);
    await ctx.resume().catch(() => {});
    c.soundBlocked = ctx.state !== 'running';
    render();
    c.meterTimer = setInterval(() => {
      if (call !== c || c.ended) { clearInterval(c.meterTimer); return ctx.close(); }
      an.getFloatTimeDomainData(buf);
      let x = 0; for (const v of buf) x += v * v;
      meter(0, Math.sqrt(x / buf.length) * 4);
    }, 120);
  }, 800);
}

// Call button: the server answers this in-app call by dialing the customer from the business number (recorded) and logs the call row.
async function vgConnect(c, to) {
  c.vg = 'connecting';
  noteRec(c, `Calling ${c.name || c.phone} from the business number…`);
  render();
  try { c.vgId = await vg.serverCall({ panel: c.panel, lead: c.lead?.id || '', name: c.name || '', to }); }
  catch (e) { c.vg = null; noteRec(c, `The call didn’t start (${e?.message || e}). Refresh the page and try again.`); return render(); }
  c.room = c.vgId;
  clearInterval(c.poll);
  c.poll = setInterval(async () => { // backup for legStatusUpdate: the server marks the row live when they answer
    if (call !== c || c.ended || c.live) return clearInterval(c.poll);
    const { data } = await sb.from('calls').select('status, twilio_sid').eq('user_id', user.id).eq('kind', 'out').in('status', ['connecting', 'live'])
      .gte('created_at', new Date(Date.now() - 120e3).toISOString()).order('created_at', { ascending: false }).limit(1);
    const row = data?.[0];
    if (row) c.room = row.twilio_sid; // the call row the server logged (its id can differ from the SDK's call id)
    if (row?.status === 'live') goLive(c);
  }, 1500);
  vgSound(c);
}

function vgControls(c) {
  const mute = async () => { c.muted = !c.muted; await (c.muted ? vg.mute(c.vgId) : vg.unmute(c.vgId)).catch(() => {}); render(); };
  return [
    c.soundBlocked ? h('button', { class: 'btn primary', onclick: async () => { await c.audioCtx?.resume().catch(() => {}); c.soundBlocked = c.audioCtx?.state !== 'running'; render(); } }, '🔊 Turn on sound') : null,
    c.live ? h('div', { class: 'meters', 'aria-hidden': 'true' }, h('div', {}, h('span', {}, 'Caller sound'), h('i', { id: 'meter-them' }))) : null,
    h('div', { class: 'controls' },
      h('button', { class: 'ctl' + (c.muted ? ' on' : ''), 'aria-pressed': String(!!c.muted), disabled: !c.live || c.ended, onclick: mute }, c.muted ? 'Unmute' : 'Mute'),
      h('button', { class: 'ctl' + (c.live ? ' rec' : ''), disabled: true }, c.live ? '● Recording' : 'Records automatically')),
    c.ended ? null : h('button', { class: 'end', onclick: () => endPhone(c) }, phoneIcon(), c.live ? 'End call' : 'Cancel call'),
  ];
}

function meter(inV, outV) {
  $('#meter-you')?.style.setProperty('--lvl', Math.min(1, inV * 2.5));
  $('#meter-them')?.style.setProperty('--lvl', Math.min(1, outV * 2.5));
}

// Transfer or 3-way: ring another Available agent's app into this call.
function pickAgent(c, mode) {
  const others = team.filter(m => m.user_id !== user.id && m.status === 'available');
  const dlg = h('dialog', { class: 'modal' }, h('form', { method: 'dialog', class: 'form', onsubmit: async e => {
    const target = new FormData(e.target).get('agent');
    if (e.submitter?.value !== 'go' || !target) return;
    const r = await voice('add', { room: c.room, panel: c.panel, target, mode });
    if (r?.error) return alert(r.error);
    if (mode === 'transfer') { c.transferring = true; toast(`Ringing ${people[target]}… the customer hears hold music`); }
    else toast(`Adding ${people[target]} to the call…`);
  } },
    h('h2', {}, mode === 'transfer' ? 'Transfer call' : 'Start 3-way call'),
    h('p', { class: 'muted' }, mode === 'transfer' ? 'They take over and you drop off once they answer.' : 'They join this call; anyone can leave without ending it for the others.'),
    others.length ? h('fieldset', { class: 'modes' }, h('legend', { class: 'eyebrow' }, 'Available agents'),
      others.map((m, i) => h('label', { class: 'mode' }, h('input', { type: 'radio', name: 'agent', value: m.user_id, checked: i === 0 }), h('span', {}, h('strong', {}, m.name || 'Unnamed')))))
      : h('p', { class: 'notice' }, 'Nobody else is Available right now.'),
    h('div', { class: 'actions end-actions' }, h('button', { class: 'btn ghost', value: 'cancel' }, 'Cancel'),
      h('button', { class: 'btn primary', value: 'go', disabled: !others.length }, mode === 'transfer' ? 'Transfer' : 'Add to call'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// A teammate is transferring or adding this agent to a call.
function incomingCall(inc) {
  const dlg = h('dialog', { class: 'modal' }, h('div', { class: 'form' },
    h('h2', {}, 'Incoming call'), h('p', { class: 'muted' }, 'A teammate is transferring you a call or adding you to one.'),
    h('div', { class: 'actions end-actions' },
      h('button', { class: 'btn ghost', onclick: () => { inc.reject(); dlg.close(); } }, 'Decline'),
      h('button', { class: 'btn primary', onclick: () => { dlg.close(); acceptIncoming(inc); } }, phoneIcon(), 'Answer'))));
  inc.on('cancel', () => dlg.close());
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

async function acceptIncoming(inc) {
  if (call) return inc.reject();
  inc.accept();
  begin('in', { name: 'Transferred call' });
  const c = call;
  Object.assign(c, { tw: inc, live: true, pickedAt: Date.now(), twState: 'live', joined: true });
  inc.on('volume', meter);
  for (const ev of ['disconnect', 'cancel', 'error']) inc.on(ev, () => phoneEnded(c));
  // a transfer hands this agent the call: pick up its room so hold / end work here too
  const { data } = await sb.from('calls').select('twilio_sid, name, phone, lead_id, created_at').eq('user_id', user.id).like('twilio_sid', 'r_%')
    .order('created_at', { ascending: false }).limit(1);
  const latest = data?.[0];
  if (latest && Date.now() - new Date(latest.created_at) < 15 * 60e3) {
    Object.assign(c, { room: latest.twilio_sid, joined: false, name: latest.name || c.name, phone: latest.phone || '', lead: latest.lead_id ? { id: latest.lead_id } : null });
    watchRoom(c);
  }
  render();
}

function phoneControls(c) {
  const muted = !!c.tw?.isMuted?.(), ready = c.live && !!c.room && !c.joined;
  return [
    h('div', { class: 'meters', 'aria-hidden': 'true' },
      h('div', {}, h('span', {}, 'You'), h('i', { id: 'meter-you' })), h('div', {}, h('span', {}, 'Customer'), h('i', { id: 'meter-them' }))),
    h('div', { class: 'controls three' },
      h('button', { class: 'ctl' + (muted ? ' on' : ''), 'aria-pressed': String(muted), disabled: c.ended, onclick: () => { c.tw.mute(!muted); render(); } }, muted ? 'Unmute' : 'Mute'),
      h('button', { class: 'ctl' + (c.onHold ? ' on' : ''), 'aria-pressed': String(!!c.onHold), disabled: !ready, onclick: () => holdPhone(c) }, c.onHold ? 'Resume' : 'Hold'),
      h('button', { class: 'ctl' + (c.live ? ' rec' : ''), disabled: true }, c.live ? '● Recording' : 'Record')),
    h('button', { class: 'btn', disabled: !ready, onclick: () => pickAgent(c, 'transfer') }, '→ Transfer call'),
    h('button', { class: 'btn', disabled: !ready, onclick: () => pickAgent(c, '3way') }, '+ Start 3-way call'),
    c.ended ? null : h('button', { class: 'end', onclick: () => endPhone(c) }, phoneIcon(), c.live ? 'End call' : 'Cancel call'),
  ];
}

function pickup() {
  const c = call;
  c.live = true;
  c.pickedAt = Date.now();
  focusNext = '.end';
  render();
}

// Ends the live call: logs it right away, then saves the recording to it. The wrap-up adds the outcome later.
function hangup() {
  const c = call;
  if (!c?.live) return;
  if (c.vg) return endPhone(c); // Vonage in-app call: the server logs and records it
  if (c.sw) { // SignalWire call: the server logged and records it; they hang up on their phone
    Object.assign(c, { live: false, ended: true, duration: Math.round((Date.now() - c.pickedAt) / 1000) });
    clearInterval(c.poll);
    focusNext = '#coach input[name=outcome]';
    return render();
  }
  c.live = false;
  c.ended = true;
  c.duration = Math.round((Date.now() - c.pickedAt) / 1000);
  stopAI();
  const stopped = stopRecording(c);
  focusNext = '#coach input[name=outcome]';
  render();
  c.upload = (async () => {
    c.callId = crypto.randomUUID();
    const { error } = await sb.from('calls').insert({ id: c.callId, panel_id: c.panel, lead_id: c.lead?.id || null, kind: c.kind,
      status: 'answered', duration_s: c.duration, name: c.name || null, phone: c.phone || null });
    if (error) c.callId = null; // the wrap-up's Save will insert it instead
    const blob = await stopped;
    if (!blob?.size) return;
    noteRec(c, 'Saving recording…');
    try {
      c.recPath = await uploadRecording(c, blob);
      if (c.callId) await sb.from('calls').update({ recording_url: c.recPath }).eq('id', c.callId);
      noteRec(c, '✓ Recording saved to Saved Call Recordings.');
    } catch (e) {
      c.recBlob = blob;
      noteRec(c, `Recording didn't upload (${e.message}). It will retry when you save the call.`);
    }
  })();
}

async function discard() {
  if (!confirm('Discard this call? Nothing will be saved.')) return;
  const c = call;
  call = null;
  stopAI();
  await stopRecording(c);
  go('queue');
}

async function callView() {
  const items = await queueItems(call.panel).catch(() => []);
  const set = k => e => { call[k] = e.target.value; };
  const state = call.live ? 'live' : call.ended ? 'ended' : 'ready';
  return h('section', { class: 'oncall' },
    h('div', { class: 'col' },
      h('div', { class: 'card caller is-' + state },
        h('div', { class: 'who' },
          h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(call.name)),
          h('div', { class: 'grow' },
            h('input', { class: 'bare big', value: call.name, placeholder: 'Name', 'aria-label': 'Name', oninput: set('name') }),
            h('input', { class: 'bare', value: call.phone, placeholder: 'Phone', type: 'tel', 'aria-label': 'Phone', oninput: set('phone') })),
          null),
        h('div', { class: 'callstate cs-' + state },
          state === 'live' ? [h('span', { class: 'bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), 'On call']
            : state === 'ended' ? '✓ Call ended' : call.tw ? (call.twState === 'connecting' ? 'Connecting…' : 'Ringing…') : call.vg ? (call.vgTake ? 'Connecting you…' : 'Calling them…')
            : call.sw ? (call.sw === 'connecting' ? 'Calling them…' : 'Ringing your phone…') : 'Not connected yet',
          h('b', state === 'live' ? { 'data-since': iso(call.pickedAt) } : {}, state === 'live' ? ago(call.pickedAt) : state === 'ended' ? clock(call.duration) : '0:00')),
        call.email || call.source ? h('div', { class: 'muted small' }, [call.email, call.source].filter(Boolean).join(' · ')) : null,
        call.tw ? phoneControls(call) : call.vg ? vgControls(call) : null,
        call.sw && !call.ended ? h('p', { class: 'muted small' }, 'Answer on your phone and press 1. Hang up on your phone to end the call.') : null,
        call.tw || call.sw || call.vg ? null : h('div', { class: 'controls' },
          h('button', { class: 'ctl', onclick: () => dial(call.phone) }, phoneIcon(), 'Dial'),
          call.callId || call.upload ? null : h('button', { class: 'ctl', onclick: discard }, 'Discard')),
        state === 'ready' && !call.tw && !call.sw && !call.vg ? [
          h('button', { class: 'pickup', onclick: pickup }, phoneIcon(), call.kind === 'in' ? 'Start call' : 'They answered · Start call'),
          h('p', { class: 'muted small' }, 'Call them from your phone, tap this when they answer, and take notes here.'),
        ] : null,
        state === 'live' && !call.tw && !call.sw && !call.vg ? h('button', { class: 'end', onclick: hangup }, phoneIcon(), 'End call') : null,
        h('div', { class: 'recnote', id: 'recnote', role: 'status', 'aria-live': 'polite', hidden: !call.recNote }, call.recNote)),
      h('div', { class: 'card notes' },
        label('Notes', h('textarea', { rows: 7, placeholder: 'Add the details you want to remember…', oninput: set('notes') }, call.notes)))),
    h('div', { class: 'col' }, aiCard(), coachCard()),
    h('aside', { class: 'card side-queue' },
      h('div', { class: 'qhead' }, h('span', { class: 'live' }), 'Call queue ', h('span', { class: 'count' }, items.length)),
      items.length ? items.map(queueRow) : h('p', { class: 'muted small pad' }, 'Queue is clear.')));
}

// "Say this": the line for this step of the call. The owner can reword any of them (✎ Edit); saved per business in panels.say
// ({ step id: text }, 'wrap' = the wrap-up line) and used by everyone in that business. {me} becomes the agent's first name.
function sayCard(key, fallback, me, note) {
  const p = panels.find(x => x.panel_id === call.panel);
  let text = p?.panels?.say?.[key] || fallback;
  const card = h('div', { class: 'say-card' });
  const view = () => card.replaceChildren(...[
    h('div', { class: 'say-head' }, h('span', { class: 'eyebrow' }, 'Say this'),
      isOwner() ? h('button', { class: 'link say-edit', 'aria-label': 'Edit what you say here', onclick: edit }, '✎ Edit') : null),
    h('p', { class: 'quote', tabindex: '-1' }, `“${text.replaceAll('{me}', me)}”`),
    note ? h('div', { class: 'muted small' }, note) : null].filter(Boolean)); // replaceChildren would print a null
  const edit = () => {
    const box = h('textarea', { rows: 3, maxlength: 600, 'aria-label': 'What you say' }, text);
    const save = async () => {
      const next = box.value.trim(), say = { ...(p.panels.say || {}) };
      if (next && next !== fallback) say[key] = next; else delete say[key]; // blank = back to the original line
      const { data, error } = await sb.from('panels').update({ say }).eq('id', call.panel).select('id');
      if (error || !data?.length) return alert(`Couldn't save: ${error?.message || 'only the owner can change these lines'}`);
      p.panels.say = say;
      text = next || fallback;
      toast('Saved');
      view();
    };
    card.replaceChildren(h('div', { class: 'eyebrow' }, 'Say this'), box,
      h('p', { class: 'muted small' }, '{me} becomes your first name. Leave it empty to go back to the original line.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: save }, 'Save'), h('button', { class: 'btn ghost', onclick: view }, 'Cancel')));
    box.focus();
  };
  view();
  return card;
}

function coachCard() {
  const S = scriptFor(call.panel), top = call.hist.at(-1), step = S.steps[top.id], n = call.hist.length;
  const redraw = () => { const el = coachCard(); $('#coach').replaceWith(el); if (!el.querySelector('input')) el.querySelector('.quote')?.focus({ preventScroll: true }); };
  const answered = (call.reachedEnd ? call.hist : call.hist.slice(0, -1)).filter(x => S.steps[x.id].k && x.a);
  const me = (panels.find(p => p.panel_id === call.panel)?.name || user.email.split('@')[0]).split(' ')[0];

  if (call.ended) return h('div', { class: 'card coach enter', id: 'coach' },
    h('div', { class: 'coach-head' }, h('strong', {}, 'Wrap up')),
    sayCard('wrap', 'Thanks for your time. I’ll be in touch.', me, 'Pick an outcome. It moves the lead to the right tab.'),
    wrapUp(answered),
    call.pickedAt ? null : h('button', { class: 'link', onclick: () => { call.ended = call.reachedEnd = false; render(); } }, '← Back'));

  const answer = (a, next, outcome) => {
    top.a = a;
    if (outcome) call.outcome = outcome;
    if (next !== 'end') { call.hist.push({ id: next }); return redraw(); }
    call.reachedEnd = true;
    if (call.live) hangup(); else { call.ended = true; stopRecording(call); focusNext = '#coach input[name=outcome]'; render(); } // never answered: drop the ringing
  };
  let body;
  if (step.input) {
    const input = h('input', { placeholder: step.input, value: top.a || '', 'aria-label': step.k });
    body = h('form', { class: 'choices', onsubmit: e => { e.preventDefault(); answer(input.value.trim(), step.next); } },
      input, h('div', {}, h('button', { class: 'btn primary' }, 'Next step →')));
    setTimeout(() => input.focus());
  } else body = h('div', { class: 'choices' }, step.opts.map(([text, next, outcome]) =>
    h('button', { class: 'choice', onclick: () => answer(text, next, outcome) }, text)));

  return h('div', { class: 'card coach enter', id: 'coach' },
    h('div', { class: 'coach-head' }, h('span', { class: 'live' }), h('strong', {}, 'Call script'),
      h('span', { class: 'muted small' }, call.kind === 'in' ? 'Incoming' : 'Outgoing')),
    sayCard(top.id, step.say, me),
    h('div', { class: 'step' },
      h('div', { class: 'step-head' }, h('span', { class: 'eyebrow' }, `STEP ${n}`), h('strong', {}, step.k || 'Explain'),
        h('span', { class: 'segs', 'aria-hidden': 'true' }, Array.from({ length: Math.max(n, 7) }, (_, i) => h('i', { class: i < n ? 'on' : '' })))),
      body,
      answered.length ? h('div', { class: 'covered' }, `✓ ${answered.length} covered · `, answered.map(x => `${S.steps[x.id].k}: ${x.a}`).join(' · ')) : null),
    n > 1 ? h('button', { class: 'link', onclick: () => { call.hist.pop(); redraw(); } }, '← Back') : null,
    S.faq.length ? h('details', { class: 'faq' }, h('summary', {}, 'If they ask…'),
      S.faq.map(([qq, a]) => h('div', {}, h('strong', {}, qq), h('p', {}, a)))) : null);
}

function wrapUp(answered) {
  const S = scriptFor(call.panel);
  const cb = h('input', { type: 'datetime-local', value: call.cbAt, required: call.outcome === 'Call back later', oninput: e => { call.cbAt = e.target.value; } });
  const cbField = label('Call back on (date and time)', cb, true);
  cbField.hidden = call.outcome !== 'Call back later';
  const outcome = h('fieldset', { class: 'outcomes' }, h('legend', {}, 'How did it go?'), S.outcomes.map(o =>
    h('label', { class: 'chip ' + (OUTCOME_TONE[o] || 'blue') },
      h('input', { type: 'radio', name: 'outcome', value: o, required: true, checked: o === call.outcome, onchange: () => {
        call.outcome = o;
        cb.required = o === 'Call back later';
        cbField.hidden = !cb.required;
        if (cb.required) cb.focus();
      } }), h('span', {}, o))));
  return h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault();
    const form = e.target, c = call, at = c.cbAt ? new Date(c.cbAt).toISOString() : null, leadId = c.lead?.id || null;
    if (c.upload) await c.upload.catch(() => {}); // the End call upload / call lookup may still be running; never block saving
    if (c.recBlob) {
      try { c.recPath = await uploadRecording(c, c.recBlob); c.recBlob = null; }
      catch (err) { form.querySelector('.form-error')?.remove(); form.append(h('p', { class: 'form-error', role: 'alert' }, `Recording didn't upload (${err.message}). Check your connection and save again.`)); return; }
    }
    const fields = { outcome: c.outcome, callback_at: at, notes: c.notes, name: c.name || null, phone: c.phone || null, ...(c.tw || c.sw || c.vg ? {} : { recording_url: c.recPath }), // phone-line calls: the server saves the recording
      transcript: c.lines.map(l => `${l.who === 'rep' ? 'Rep' : 'Customer'}: ${l.text}`).join('\n') || null,
      answers: answered.map(x => ({ q: S.steps[x.id].k, a: x.a })),
      status: c.pickedAt ? 'answered' : c.outcome === 'Left voicemail' ? 'voicemail' : 'no answer' };
    // callId: already logged at End call; saved: stops a retry from logging twice if only the booking failed
    const ok = c.callId ? await save(form, sb.from('calls').update(fields).eq('id', c.callId))
      : c.saved || (c.saved = await save(form, sb.from('calls').insert({ panel_id: c.panel, lead_id: leadId, kind: c.kind, duration_s: c.duration, ...fields })));
    if (!ok) return;
    if (at && !c.booked) {
      c.booked = await save(form, sb.from('bookings').insert({
        panel_id: c.panel, lead_id: leadId, starts_at: at, name: c.name, phone: c.phone, notes: 'Call back', source: 'callback',
      }));
      if (!c.booked) return;
    }
    // best effort: the call itself is already saved
    if (c.bookingId) await sb.from('bookings').update({ done_at: new Date().toISOString() }).eq('id', c.bookingId);
    if (leadId) await sb.from('leads').update({ status: OUTCOME_STATUS[c.outcome] || 'in_progress' }).eq('id', leadId);
    call = null;
    toast(leadId ? `Call saved · moved to ${STATUSES[OUTCOME_STATUS[c.outcome] || 'in_progress']}` : 'Call saved');
    go('queue');
  } },
    outcome, cbField,
    h('div', {}, h('button', { class: 'btn primary' }, 'Save call')));
}

// ---------- leads, split by tag ----------

// Bulk lead import (owner only) from Excel (.csv) or Notepad (.txt), laid out any way: one person per line, or a few
// lines per person with a blank line between. Name, phone and email are found by what they look like, wherever they sit
// (owner 2026-12-05: "even if it's not the right spot"); column titles only help. Everything else shows on the lead.
const CSV_NAME = ['name', 'full name', 'fullname', 'contact', 'contact name', 'customer', 'customer name', 'first name', 'firstname', 'first', 'lead'];
const CSV_LAST = ['last name', 'lastname', 'last', 'surname'];
const CSV_PHONE = ['phone', 'phone number', 'phonenumber', 'number', 'mobile', 'mobile number', 'cell', 'cell phone', 'tel', 'telephone'];
const CSV_EMAIL = ['email', 'e-mail', 'email address', 'mail'];
const LABELS = [...CSV_NAME, ...CSV_LAST, ...CSV_PHONE, ...CSV_EMAIL];
const labelOf = s => (s || '').toLowerCase().replace(/[_#:]+/g, ' ').replace(/\s+/g, ' ').trim(); // "Phone #", "full_name"
const EMAIL_RE = /[^\s,;:<>()"'|]+@[^\s,;:<>()"'|]+\.[a-z]{2,}/i;
const PHONE_RE = /\+?\(?\d[\d ().-]{7,}\d/g;
// Card numbers carry a Luhn check digit, so only a passing 13-19 digit run is taken — that keeps order ids and
// phone numbers out. Expiry and CVV are only read when their column says so, or when they sit with a card.
const CARD_RE = /\b\d[\d ]{11,25}\d\b/g;
const luhn = d => { let s = 0; for (let i = d.length - 1, alt = false; i >= 0; i--, alt = !alt) { let x = +d[i]; if (alt) { x *= 2; if (x > 9) x -= 9; } s += x; } return s % 10 === 0; };
function takeCard(s) { // first Luhn-passing run; a trailing " 12" from a date after the number is given back
  for (const m of s.matchAll(CARD_RE)) {
    const digits = m[0].replace(/\D/g, "");
    for (let cut = 0; cut <= 3; cut++) {
      const t = digits.slice(0, digits.length - cut);
      if (t.length < 13 || t.length > 19 || !luhn(t)) continue;
      let seen = 0, idx = m.index;
      for (; idx < m.index + m[0].length; idx++) { if (/\d/.test(s[idx]) && ++seen === t.length) { idx++; break; } }
      return { card: t, start: m.index, end: idx };
    }
  }
  return null;
}
const EXP_RE = /\b(0?[1-9]|1[0-2])\s*[\/\-. ]\s*(\d{2}|\d{4})\b/;
const CSV_CARD = ["card", "card number", "cardnumber", "cc", "cc number", "ccnumber", "pan", "number on card", "credit card"];
const CSV_EXP = ["exp", "expiry", "expiration", "expires", "exp date", "expiry date", "expiration date", "valid thru", "valid through"];
const CSV_CVV = ["cvv", "cvc", "cvn", "security code", "cvv2", "cvc2", "cid"];
const CSV_MORE = ["address", "street", "city", "town", "state", "county", "zip", "zip code", "postcode", "postal code", "dob", "date of birth", "birthday", "ssn", "social", "license", "licence", "drivers license", "dl", "bank", "bank brand", "lender", "issuer", "gender", "sex", "occupation", "job", "notes", "note", "comment", "budget", "source"];
LABELS.push(...CSV_CARD, ...CSV_EXP, ...CSV_CVV);
const LABEL_TITLES = [...CSV_CARD, ...CSV_EXP, ...CSV_CVV, ...CSV_MORE];
// Column titles are tidied to what the lead shows, so any file's headers read properly ("bank_brand" → "Bank").
const pretty = t => { const k = labelOf(t); const hit = [...CSV_CARD, ...CSV_EXP, ...CSV_CVV, ...CSV_MORE].find(l => k === l || k.replace(/[ _]/g, "") === l.replace(/[ _]/g, "")); if (!hit) return t.trim().replace(/[_]+/g, " ").replace(/\b\p{Ll}/gu, c => c.toUpperCase()); return hit.split(" ").map(w => w[0].toUpperCase() + w.slice(1)).join(" ").replace("Cvv", "CVV").replace("Ssn", "SSN").replace("Dob", "DOB"); };
// a number the phones can dial: 10 digits, 11 starting with 1, or + and a country code
const findPhone = s => {
  const check = m => { const d = m[0].replace(/\D/g, ''); return d.length === 10 || (d.length === 11 && d[0] === '1') || (m[0][0] === '+' && d.length > 8 && d.length < 16); };
  // first pass takes the whole run ("123 216-555-0199" is 13 digits, so it fails); the second retries inside it
  return [...s.matchAll(PHONE_RE)].find(check) || [...s.matchAll(/\b\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g)].find(check);
};
const looksLikeName = s => /^\p{L}[\p{L} .'"-]{1,50}$/u.test(s) && s.split(' ').length <= 5 && !LABELS.includes(labelOf(s));
const blankRow = r => !r.some(c => c.trim());

function parseCSV(text, sep = ',') { // rows of cells; blank lines stay (in Notepad lists they split one person from the next)
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && !field.trim()) q = true; // only a quote that opens a cell; a stray one in Notepad text is just text
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// One line's cells → what it says about a person. head = the file's column titles, when it has them.
function readLine(cells, head) {
  const p = { name: '', last: '', phone: '', email: '', details: {}, loose: [] };
  cells.forEach((cell, i) => {
    let s = cell.trim();
    const cc0 = takeCard(s); if (cc0) { p.details.Card ||= cc0.card; s = s.slice(0, cc0.start) + " | " + s.slice(cc0.end); s = s.replace(/(\d{1,2}\s*[\/\-.]\s*\d{2,4})\s+/g, "$1 | "); }
    const em = s.match(EMAIL_RE); if (em) { p.email ||= em[0]; s = s.replace(em[0], ' | '); }
    const ph = findPhone(s); if (ph) { p.phone ||= ph[0].trim(); s = s.slice(0, ph.index) + ' | ' + s.slice(ph.index + ph[0].length); }
    for (let part of s.split(/\s*(?:[|\t;]| [-–] )\s*/)) {
      part = part.replace(/^[\s:.,-]+|[\s:,-]+$/g, '');
      const lab = part.match(/^(\p{L}[\p{L} _#'/-]{0,24}):\s*(.+)$/u); // "Name: John Smith"
      const title = lab ? lab[1].trim() : (head?.[i] || '').trim(), k = labelOf(title);
      let val = lab ? lab[2].trim() : part;
      if (!val || LABELS.includes(labelOf(val))) continue; // empty, or a bare "Phone:" whose number was taken out
      if (CSV_CARD.includes(k)) { const c = takeCard(val); if (c) p.details.Card ||= c.card; continue; }
      if (CSV_EXP.includes(k)) { const e = val.match(EXP_RE); if (e) p.details.Expiry ||= e[0].replace(/\s/g, ''); continue; }
      if (CSV_CVV.includes(k) && /^\d{3,4}$/.test(val)) { p.details.CVV ||= val; continue; }
      const flip = CSV_NAME.includes(k) && val.match(/^(\p{L}[\p{L}'-]+),\s*(\p{L}[\p{L} .'-]+)$/u); // "Doe, Jane" → "Jane Doe"
      if (flip) val = flip[2] + ' ' + flip[1];
      if (CSV_NAME.includes(k) && !p.name && looksLikeName(val)) p.name = val;
      else if (CSV_LAST.includes(k) && !p.last && looksLikeName(val)) p.last = val;
      else if (!title || LABELS.includes(k)) { if (val.length > 1) p.loose.push(val); } // no title, or a name/phone/email column holding something else: may still be the name ("p" of Facebook's "p:+1…" is dropped)
      else p.details[pretty(title)] = p.details[pretty(title)] ? p.details[pretty(title)] + ', ' + val : val;
    }
  });
  if (p.details.Card) { // a card without its expiry on a titled line: take the date and code out of the loose words
    if (!p.details.Expiry) { const i = p.loose.findIndex(l => EXP_RE.test(l) && /^\s*\d{1,2}\s*[\/\-. ]\s*\d{2,4}\s*$/.test(l)); if (i >= 0) p.details.Expiry = p.loose.splice(i, 1)[0].trim(); }
    if (!p.details.CVV) { const i = p.loose.findIndex(l => /^\d{3,4}$/.test(l.trim())); if (i >= 0) p.details.CVV = p.loose.splice(i, 1)[0].trim(); }
  }
  if (!p.name) {    const i = p.loose.findIndex(looksLikeName);
    if (i >= 0) { // "Mike Jones needs a refund" with nothing between: the first two words are the name, the rest a note
      const w = p.loose[i].split(' ');
      if (w.length > 3) p.loose[i] = w.slice(2).join(' '), p.name = w.slice(0, 2).join(' '); else p.name = p.loose.splice(i, 1)[0];
    }
  }
  return p;
}

function readLeadFile(text) {
  text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const top = text.slice(0, 4000), sep = top.includes('\t') ? '\t' : !top.includes(',') && top.includes(';') ? ';' : ',';
  const rows = parseCSV(text, sep);
  while (rows.length && blankRow(rows[0])) rows.shift();
  const hasContact = r => r.some(c => EMAIL_RE.test(c) || findPhone(c));
  // column titles: a first line with no number or email in it that names a column ("Name", "Phone #", "email_address")
  const head = rows[0] && rows[0].length > 1 && !hasContact(rows[0]) && rows[0].some(c => /\b(name|phone|e-?mail|mobile|cell|card|cc|exp)\b/.test(labelOf(c))) ? rows[0] : null;
  const people = [];
  if (head) rows.slice(1).forEach(r => { if (!blankRow(r)) people.push(readLine(r, head)); }); // one person per row
  else { // no titles: a line that brings a second name, phone or email starts the next person; so does a blank line
    let cur = null;
    for (const r of rows) {
      if (blankRow(r)) { if (cur) people.push(cur); cur = null; continue; }
      const p = readLine(r);
      if (cur && ((p.name && cur.name) || (p.phone && cur.phone) || (p.email && cur.email))) { people.push(cur); cur = null; }
      if (!cur) { cur = p; continue; }
      for (const k of ['name', 'last', 'phone', 'email']) cur[k] ||= p[k];
      cur.loose.push(...p.loose); Object.assign(cur.details, p.details);
    }
    if (cur) people.push(cur);
  }
  return people.map(p => ({ name: [p.name, p.last].filter(Boolean).join(' '), phone: p.phone, email: p.email,
    details: p.loose.length ? { ...p.details, Notes: [p.details.Notes, ...p.loose].filter(Boolean).join(', ') } : p.details }))
    .filter(p => p.name || p.phone);
}

async function importLeads(panel, file) {
  let people;
  try {
    const b = new Uint8Array(await file.arrayBuffer()); // Notepad's "Unicode" saves UTF-16
    people = readLeadFile(new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b));
  } catch { return alert("Couldn't read that file. Save it from Excel as .csv or from Notepad as .txt and try again."); }
  if (!people.length) return alert("Couldn't find a name or phone number in that file.\n\nOne person per line works best, like:\nJohn Smith 216-555-1234 john@email.com");
  const leads = people.map(p => ({ panel_id: panel, source: 'Imported file', status: 'call_now', consent: false, name: p.name || null, phone: p.phone || null, email: p.email || null, details: p.details }));
  const peek = people.slice(0, 5).map(p => '• ' + [p.name || '(no name)', p.phone || '(no phone)', p.email].filter(Boolean).join('  ·  ')).join('\n') + (people.length > 5 ? `\n…and ${people.length - 5} more` : '');
  if (!confirm(`Import ${leads.length} lead${leads.length === 1 ? '' : 's'} into ${membership().panels.name}?\n\n${peek}\n\nOnly upload people you have permission to contact. They can be called by hand or by automated press-1 calls right away.`)) return;
  let done = 0, failed = 0;
  for (let i = 0; i < leads.length; i += 500) {
    const chunk = leads.slice(i, i + 500);
    const { error } = await sb.from('leads').insert(chunk);
    if (error) failed += chunk.length; else done += chunk.length;
  }
  if (failed) alert(`Imported ${done}. ${failed} could not be added${done ? '' : ' — only the owner account can import leads'}.`);
  else toast(`Imported ${done} lead${done === 1 ? '' : 's'}`);
  render();
}

// Each lead: Call (you talk to them) or Automated call (they hear the press-1 message; pressing 1 rings whoever is Available).
const leadButtons = (l, cls = 'btn small') => [
  h('button', { class: cls + ' primary', disabled: !!call || !l.phone, onclick: () => callLead({ lead: l, name: l.name, phone: l.phone, email: l.email, note: l.source }) }, phoneIcon(), 'Call'),
  h('button', { class: cls, disabled: !l.phone || !!l.dnc, title: l.dnc ? 'Opted out of calls' : 'Press-1 message with your words (Press-1 calls → What they hear)', onclick: () => automatedCall(l) }, 'Automated call'),
];
async function automatedCall(l) {
  if (!confirm(`Start an automated call to ${l.name || l.phone}? They hear your press-1 message, and if they press 1, the phones of everyone Available ring.`)) return;
  const { data, error } = await sb.functions.invoke('press1', { body: { action: 'one', panel: route().panel, lead: l.id } });
  const err = error ? (await error.context?.json?.().catch(() => null))?.error || error.message : data?.error;
  if (err) return alert(err);
  toast(`Automated call started to ${l.name || l.phone}`);
}
// Owner only (the database allows nobody else): the lead is gone for good. Its past calls stay in Calls; its booked call-backs go too.
const deleteButton = (l, cls = 'btn small') => isOwner() ? h('button', { class: cls + ' ghost danger', onclick: () => deleteLead(l) }, 'Delete') : null;
async function deleteLead(l) {
  if (!confirm(`Delete ${l.name || l.phone || 'this lead'} for good? This can't be undone.\n\nPast calls stay in Calls; booked call-backs for this lead are removed.`)) return;
  const b = await sb.from('bookings').delete().eq('lead_id', l.id);
  const { data, error } = b.error ? b : await sb.from('leads').delete().eq('id', l.id).select('id');
  if (error || !data?.length) return alert(error?.message || 'Only the owner can delete leads.');
  toast(`${l.name || l.phone || 'Lead'} deleted`);
  if (route().view === 'lead') location.hash = `#${l.panel_id}/leads/${statusOf(l.status)}`; else render();
}

async function leadsView({ panel, id }) {
  const tab = id in STATUSES ? id : 'call_now';
  const [leads, cbs] = await Promise.all([
    q(sb.from('leads').select('*').eq('panel_id', panel).order('created_at', { ascending: false }).limit(500)),
    q(sb.from('bookings').select('lead_id, starts_at').eq('panel_id', panel).is('done_at', null).order('starts_at')),
  ]);
  const nextCall = {};
  cbs.forEach(b => { if (b.lead_id && !nextCall[b.lead_id]) nextCall[b.lead_id] = b.starts_at; });
  const counts = {};
  leads.forEach(l => { const k = statusOf(l.status); counts[k] = (counts[k] || 0) + 1; });
  const shown = leads.filter(l => statusOf(l.status) === tab);
  return h('section', {},
    head('Leads', isOwner() ? h('div', { class: 'row-actions' },
      h('label', { class: 'btn', title: 'Excel (.csv) or Notepad (.txt), any layout: name, phone and email are picked out wherever they are' }, 'Import file',
        h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', hidden: true,
        onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) importLeads(panel, f); } })),
      h('button', { class: 'btn', onclick: () => $('#add-lead').toggleAttribute('hidden') }, '+ Add lead')) : null),
    isOwner() ? h('form', { id: 'add-lead', class: 'card form', hidden: true, onsubmit: async e => {
      e.preventDefault();
      const f = new FormData(e.target), notes = f.get('notes');
      const ok = await save(e.target, sb.from('leads').insert({
        panel_id: panel, assigned_to: f.get('assigned_to') || null, source: 'Added by hand', status: 'call_now',
        name: f.get('name'), phone: f.get('phone'), email: f.get('email'), details: notes ? { Notes: notes } : {},
      }));
      if (ok) { toast('Lead added'); render(); }
    } },
      h('div', { class: 'grid2' }, field('Name', 'name', { required: true }), field('Phone', 'phone', { type: 'tel' }),
        field('Email', 'email', { type: 'email' }), field('Notes', 'notes'),
        label('Send to', h('select', { name: 'assigned_to' }, [['', 'Unassigned (send later)'], ...Object.entries(people)].map(([v, t]) => h('option', { value: v }, t))))),
      h('div', {}, h('button', { class: 'btn primary' }, 'Save lead'))) : null,
    h('nav', { class: 'tabs', 'aria-label': 'Lead tags' }, Object.entries(STATUSES).map(([k, text]) =>
      h('a', { href: `#${panel}/leads/${k}`, class: k === tab ? 'on' : '', 'aria-current': k === tab ? 'page' : null },
        k === 'dead' ? 'Dead Leads' : text, h('span', { class: 'n' }, counts[k] || 0)))),
    shown.length ? h('div', { class: 'list' }, shown.map(l => h('div', { class: 'row' },
      h('div', { class: 'avatar sm', 'aria-hidden': 'true' }, initials(l.name)),
      h('a', { class: 'grow plain', href: `#${panel}/lead/${l.id}` }, h('strong', {}, l.name || l.phone || 'No name'),
        h('div', { class: 'muted small' }, [l.phone, l.source].filter(Boolean).join(' · ')),
        nextCall[l.id] ? h('div', { class: 'small accent' }, 'Call back ', when(nextCall[l.id])) : null),
      isAdmin() ? h('label', { class: 'assign' }, h('span', { class: 'sr' }, 'Send to'), select([['', 'Unassigned'], ...Object.entries(people)], l.assigned_to, async v => {
        const { error } = await sb.from('leads').update({ assigned_to: v || null }).eq('id', l.id);
        if (error) alert(error.message); else { toast(v ? `Sent to ${people[v]}` : 'Lead unassigned'); render(); }
      })) : null,
      h('div', { class: 'row-actions' }, leadButtons(l), deleteButton(l)),
      h('span', { class: 'muted small right' }, when(l.created_at)))))
      : empty(tab === 'call_now' ? 'No leads waiting for a first call.' : `No ${tab === 'dead' ? 'dead leads' : STATUSES[tab]} leads.`));
}

async function leadView({ panel, id }) {
  const [lead] = await q(sb.from('leads').select('*').eq('id', id));
  if (!lead) return empty('Lead not found.');
  const [calls, bookings] = await Promise.all([
    q(sb.from('calls').select('*').eq('lead_id', id).order('created_at', { ascending: false })),
    q(sb.from('bookings').select('*').eq('lead_id', id).order('starts_at')),
  ]);
  const update = async patch => {
    const { error } = await sb.from('leads').update(patch).eq('id', id);
    if (error) alert(error.message); else { toast(patch.status ? `Moved to ${STATUSES[patch.status]}` : patch.assigned_to ? `Sent to ${people[patch.assigned_to]}` : 'Saved'); render(); }
  };
  return h('section', {},
    h('a', { href: `#${panel}/leads/${statusOf(lead.status)}`, class: 'back' }, '← Leads'),
    head(lead.name || lead.phone || 'Lead', h('div', { class: 'row-actions' }, leadButtons(lead, 'btn'), deleteButton(lead, 'btn'))),
    h('div', { class: 'card kv' },
      kv('Phone', lead.phone), kv('Email', lead.email), kv('Source', lead.source), kv('Added', when(lead.created_at)),
      Object.entries(lead.details || {}).map(([k, v]) => kv(k, typeof v === 'object' ? JSON.stringify(v) : String(v))),
      h('label', { class: 'kv-row' }, h('span', {}, 'Tag'), select(Object.entries(STATUSES), statusOf(lead.status), v => update({ status: v }))),
      isAdmin() ? h('label', { class: 'kv-row' }, h('span', {}, 'Assigned to'),
        select([['', 'Unassigned'], ...Object.entries(people)], lead.assigned_to, v => update({ assigned_to: v || null }))) : null,
      lead.dnc ? h('div', { class: 'kv-row' }, h('span', {}, 'Calls'), h('div', {}, 'Do not call (pressed 9 to opt out)')) : null),
    h('h3', {}, 'Calls'), calls.length ? h('div', { class: 'list' }, calls.map(callRow)) : h('p', { class: 'muted' }, 'No calls yet.'),
    h('h3', {}, 'Bookings'), bookings.length ? h('div', { class: 'list' }, bookings.map(b => bookingRow(b, true))) : h('p', { class: 'muted' }, 'Nothing booked.'));
}

// ---------- calls + recordings ----------

function player(c) {
  return h('div', { class: 'player row-actions' }, h('button', { class: 'btn small', onclick: async e => {
    const btn = e.currentTarget;
    const { data, error } = await sb.storage.from('recordings').createSignedUrl(c.recording_url, 3600);
    if (error) return alert(error.message);
    btn.replaceWith(h('audio', { controls: true, autoplay: true, src: data.signedUrl }));
  } }, '▶ Play recording'),
    c.user_id === user.id || isAdmin() ? h('button', { class: 'btn small ghost', onclick: () => deleteRecording(c) }, 'Delete recording') : null);
}

// Same rule as the storage policy: your own calls' recordings, or any in the section for admins. The call and its notes stay.
async function deleteRecording(c) {
  if (!confirm('Delete this call recording for good? It can’t be undone. The call, its outcome and notes stay.')) return;
  const { error } = await sb.storage.from('recordings').remove([c.recording_url]);
  if (error) return alert(`Couldn't delete the recording: ${error.message}`);
  const { data, error: e2 } = await sb.from('calls').update({ recording_url: null }).eq('id', c.id).select('id');
  if (e2 || !data?.length) return alert(`The recording was deleted, but the call didn't update${e2 ? ': ' + e2.message : ''}.`);
  toast('Recording deleted');
  render();
}

function callRow(c) {
  return h('div', { class: 'row top' },
    h('span', { class: 'badge ' + c.kind }, { in: '↙ In', out: '↗ Out', ai: '✦ AI', ivr: '☎ Press-1' }[c.kind]),
    h('div', { class: 'grow' },
      nameLink(c), c.outcome ? h('span', { class: 'muted' }, ' · ', c.outcome) : null,
      c.answers?.length ? h('div', { class: 'muted small' }, c.answers.map(a => `${a.q}: ${a.a}`).join(' · ')) : null,
      c.notes ? h('div', { class: 'small' }, c.notes) : null,
      c.summary ? h('div', { class: 'small' }, c.summary) : null,
      c.callback_at ? h('div', { class: 'small accent' }, 'Call back ', when(c.callback_at)) : null,
      c.recording_url ? player(c) : null),
    h('div', { class: 'muted small right' }, when(c.created_at),
      c.duration_s ? h('div', {}, clock(c.duration_s)) : null,
      isAdmin() && people[c.user_id] ? h('div', {}, people[c.user_id]) : null));
}

async function callsView({ panel }) {
  const calls = await q(sb.from('calls').select('*').eq('panel_id', panel).order('created_at', { ascending: false }).limit(300));
  return h('section', {},
    head('Calls', h('button', { class: 'btn', disabled: !!call, onclick: () => begin('in') }, phoneIcon(), 'Log incoming call')),
    calls.length ? h('div', { class: 'list' }, calls.map(callRow)) : empty('No calls yet. Saved calls appear here.'));
}

async function recordingsView({ panel }) {
  const rows = await q(sb.from('calls').select('*').eq('panel_id', panel).not('recording_url', 'is', null).order('created_at', { ascending: false }).limit(200));
  return h('section', {},
    head(['Saved Call Recordings ', h('span', { class: 'count' }, rows.length)]),
    rows.length ? h('div', { class: 'list' }, rows.map(callRow))
      : empty('No recordings yet. Tap “They answered” when a call connects; the recording appears here after End call.'));
}

// ---------- team (admins): approve sign-ups, roles, names, remove ----------

// My phone: each person saves their own cell number (profiles.gv_number: the column name is historical).
// It's the phone the SignalWire line rings: when they click Call (then the customer is dialed) and when a lead presses 1 or a customer calls.
async function phoneView() {
  const save = async e => {
    e.preventDefault();
    const num = e164(new FormData(e.target).get('num').trim());
    if (!/^\+1\d{10}$/.test(num)) return alert('Enter your cell number: 10 digits, like (216) 555-0123.');
    const { data, error } = await sb.from('profiles').update({ gv_number: num, gv_email: null, phone_app: null }).eq('id', user.id).select('gv_number');
    if (error || !data?.length) return alert(`Couldn't save${error ? ': ' + error.message : ''}.`);
    myApp = data[0];
    toast('Cell number saved');
    render();
  };
  const remove = async () => {
    if (!confirm('Remove your cell number? Call Desk won’t be able to ring you.')) return;
    const { error } = await sb.from('profiles').update({ gv_number: null }).eq('id', user.id);
    if (error) return alert(error.message);
    myApp = {};
    toast('Cell number removed');
    render();
  };
  const form = h('form', { class: 'form', onsubmit: save },
    label('Your cell number', h('input', { name: 'num', type: 'tel', required: true, maxlength: 20, placeholder: '(216) 555-0123', value: usPhone(myApp.gv_number), autocomplete: 'tel' }), true),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, myApp.gv_number ? 'Save' : 'Add my cell')));
  const check = (ok, text) => h('div', { class: 'check ' + (ok ? 'ok' : 'no') }, h('span', { 'aria-hidden': 'true' }, ok ? '✓' : '✕'), text);
  return h('section', {},
    head('My phone'),
    h('div', { class: 'card press1-msg' },
      h('div', { class: 'eyebrow' }, 'Your cell'),
      check(!!myApp.gv_number, myApp.gv_number ? `Saved: ${usPhone(myApp.gv_number)}` : 'No cell number yet'),
      h('p', { class: 'muted small' }, 'When you click Call, this phone rings first: answer, press 1, and Call Desk dials the customer from the business number and records the call. It also rings when a lead presses 1 or a customer calls the business number while you’re Available.'),
      myApp.gv_number ? [h('details', {}, h('summary', { class: 'muted small' }, 'Change number'), form),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: remove }, 'Remove'))] : form,
      swLine ? null : h('p', { class: 'muted small' }, 'The phone line isn’t connected yet, so for now Call buttons open your own phone’s dialer.')));
}

async function teamView({ panel }) {
  if (!isAdmin()) return empty('Only admins can manage the team.');
  const [profiles, mem] = await Promise.all([
    q(sb.from('profiles').select('id, email, name, created_at, declined_at, gv_number').order('created_at', { ascending: false })),
    q(sb.from('members').select('user_id, role, name, status, cell').eq('panel_id', panel)),
  ]);
  const inPanel = new Set(mem.map(m => m.user_id)), byId = Object.fromEntries(profiles.map(p => [p.id, p]));
  const notIn = profiles.filter(p => !inPanel.has(p.id)); // signed up, not in this section yet
  const waiting = notIn.filter(p => !p.declined_at), declined = notIn.filter(p => p.declined_at);
  const panelName = membership().panels.name;
  const act = async (promise, msg) => { const { error } = await promise; if (error) alert(error.message); else { toast(msg); render(); } };
  const add = (p, role) => () => act(sb.from('members').insert({ user_id: p.id, panel_id: panel, role, name: p.name }), `${p.name || p.email} added as ${role}`);
  // Decline (owner only): the person keeps their account but drops off the waiting list and can't be let in. Reversible with Undo.
  const decline = p => () => { if (confirm(`Decline ${p.name || p.email}? They won't be able to join, and they drop off this list. You can undo it.`)) act(sb.rpc('set_signup_declined', { target: p.id, declined: true }), `${p.name || p.email} declined`); };
  const undecline = p => () => act(sb.rpc('set_signup_declined', { target: p.id, declined: false }), `${p.name || p.email} back on the waiting list`);
  const rename = m => () => {
    const name = prompt('Name shown in the app and the call script', m.name || '');
    if (name != null) act(sb.from('members').update({ name: name.trim() || null }).eq('user_id', m.user_id).eq('panel_id', panel), 'Name saved');
  };
  const setCell = m => () => {
    const cell = prompt('Cell number that rings when a lead presses 1 (e.g. 216-555-0142). Leave empty to remove.', m.cell || '');
    if (cell == null) return;
    const d = cell.replace(/[^\d+]/g, ''), ok = !d || /^\+?1?\d{10}$/.test(d);
    if (!ok) return alert('That does not look like a US phone number.');
    act(sb.from('members').update({ cell: d || null }).eq('user_id', m.user_id).eq('panel_id', panel), d ? 'Cell saved' : 'Cell removed');
  };
  const remove = (m, label) => () => {
    if (confirm(`Remove ${label} from ${panelName}? They lose access to its leads and calls.`))
      act(sb.from('members').delete().eq('user_id', m.user_id).eq('panel_id', panel), `${label} removed`);
  };
  return h('section', {},
    head('Team'),
    h('p', { class: 'muted' }, 'Send your team the link. They tap “Create an account”, then show up here for you to add.'),
    h('h3', {}, `Waiting to join ${panelName}`),
    waiting.length ? h('div', { class: 'list' }, waiting.map(p => h('div', { class: 'row' },
      h('div', { class: 'avatar sm', 'aria-hidden': 'true' }, initials(p.name || p.email)),
      h('div', { class: 'grow' }, h('strong', {}, p.name || 'No name given'), h('div', { class: 'muted small' }, `${p.email} · signed up ${when(p.created_at)}`)),
      h('button', { class: 'btn small primary', onclick: add(p, 'member') }, 'Add as member'),
      h('button', { class: 'btn small ghost', onclick: add(p, 'admin') }, 'Add as admin'),
      isOwner() ? h('button', { class: 'btn small ghost danger', onclick: decline(p) }, 'Decline') : null)))
      : h('p', { class: 'muted' }, 'Nobody waiting right now.'),
    isOwner() && declined.length ? h('details', { class: 'declined' },
      h('summary', { class: 'muted small' }, `Declined (${declined.length})`),
      h('div', { class: 'list' }, declined.map(p => h('div', { class: 'row' },
        h('div', { class: 'avatar sm', 'aria-hidden': 'true' }, initials(p.name || p.email)),
        h('div', { class: 'grow' }, h('strong', {}, p.name || 'No name given'), h('div', { class: 'muted small' }, `${p.email} · declined`)),
        h('button', { class: 'btn small ghost', onclick: undecline(p) }, 'Undo'))))) : null,
    h('h3', {}, `In ${panelName}`),
    h('div', { class: 'list' }, mem.map(m => {
      const p = byId[m.user_id] || {}, self = m.user_id === user.id, label = m.name || p.name || p.email || 'Unnamed';
      return h('div', { class: 'row' },
        h('span', { class: 'sdot ' + m.status, title: AGENT[m.status] }),
        h('div', { class: 'grow' }, h('strong', {}, label, self ? ' (you)' : ''), h('div', { class: 'muted small' }, [p.email, AGENT[m.status], m.cell || p.gv_number ? `cell ${m.cell || usPhone(p.gv_number)}` : 'no cell'].filter(Boolean).join(' · '))),
        h('button', { class: 'btn small ghost', onclick: rename(m) }, 'Rename'),
        h('button', { class: 'btn small ghost', onclick: setCell(m) }, 'Cell'),
        self ? h('span', { class: 'pill' }, m.role) // no self-demote, so a panel never loses its last admin by accident
          : h('label', { class: 'assign' }, h('span', { class: 'sr' }, `Role for ${label}`), select([['member', 'Member'], ['admin', 'Admin']], m.role,
            v => act(sb.from('members').update({ role: v }).eq('user_id', m.user_id).eq('panel_id', panel), `${label} is now ${v}`))),
        self ? null : h('button', { class: 'btn small ghost', onclick: remove(m, label) }, 'Remove'));
    })));
}

// ---------- press-1 calls (admins): automated outbound calls; press 1 joins the live queue (Edge Function `press1`, Twilio) ----------

// Phone line: an admin pastes the SignalWire (or Twilio) details; the `voice` function points the number here (Twilio: also the browser phone's key and app).
// SignalWire has no browser phone here: press-1 and incoming callers ring Available agents' own phones, and each agent presses 1 to take it.
function phoneLine(s) {
  const connect = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Connecting…';
    const r = await voice('connect', f);
    btn.disabled = false;
    btn.textContent = 'Connect';
    if (r?.error) return alert(r.error);
    toast(`Phone line connected: ${r.number}`);
    if (r.provider === 'signalwire' && !r.incoming) alert(`Connected. Customers see ${usPhone(r.number)} when Call Desk calls them. There's no SignalWire number, so calls to ${usPhone(r.number)} still ring where they ring today, not in Call Desk.`);
    if (r.trial) alert('Twilio trial: calls only reach numbers verified in Twilio (like your own cell), and people hear a short trial message first. Upgrade in Twilio to call leads.');
    stopPhone();
    startPhone();
    render();
  };
  const text = (name, lab, attrs = {}) => label(lab, h('input', { name, required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...attrs }), true);
  const sw = h('form', { class: 'form', onsubmit: connect },
    h('p', { class: 'muted small' }, 'In SignalWire open API Credentials (left menu) and copy these here. Make the API token with Voice and Numbers access, and click Show for the Signing Key. Call Desk points your SignalWire number here.'),
    text('space', 'Space URL', { placeholder: 'yourname.signalwire.com' }),
    text('project', 'Project ID', { placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' }),
    text('apiToken', 'API token', { type: 'password' }),
    text('signingKey', 'Signing Key', { type: 'password' }),
    label('Caller ID (optional)', h('input', { name: 'callerId', type: 'tel', maxlength: 20, autocomplete: 'off', placeholder: '(216) 555-0123' })),
    h('p', { class: 'muted small' }, 'A number you already have and verified in SignalWire (Phone Numbers → Verified). Customers see it when Call Desk calls them, and their call-backs go where that number rings today. Leave empty to use a number bought in SignalWire.'),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, 'Connect')));
  const tw = h('form', { class: 'form', onsubmit: connect },
    h('p', { class: 'muted small' }, 'Twilio console home page → Account Info: copy these two here. Call Desk sets up the rest.'),
    text('sid', 'Account SID', { placeholder: 'AC…' }),
    text('authToken', 'Auth Token', { type: 'password' }),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, 'Connect')));
  // Vonage (owner, 2026-11-29): no ID upload; Connect makes the calling app and points the bought number here.
  const vo = h('form', { class: 'form', onsubmit: connect },
    h('p', { class: 'muted small' }, 'Vonage dashboard home page: copy the API key and API secret here. Buy a US number in Vonage first (Numbers → Buy numbers). Call Desk sets up the rest.'),
    text('vonageKey', 'API key'),
    text('vonageSecret', 'API secret', { type: 'password' }),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, 'Connect')));
  const name = { twilio: 'Twilio', vonage: 'Vonage', signalwire: 'SignalWire' }[s.provider] ?? 'not connected';
  const more = (title, form) => h('details', {}, h('summary', { class: 'muted small' }, title), form);
  return h('div', { class: 'card' }, h('div', { class: 'eyebrow' }, `Phone line (${name})`),
    s.configured ? h('p', {}, `Connected: ${s.number}`) : null,
    s.ringsPhones ? h('p', { class: 'muted small' }, 'When a lead presses 1, or someone calls this number, the phones of everyone set to Available ring (the cell they saved on My phone). The first to press 1 gets the caller, and the call is recorded to Saved Call Recordings.') : null,
    s.provider === 'vonage' ? h('p', { class: 'muted small' }, 'When a lead presses 1 or says yes, or someone calls this number, everyone set to Available sees “Take call now” in Call Desk. The first to click it talks to them right here in the app, and the call is recorded to Saved Call Recordings automatically.') : null,
    s.provider === 'vonage' && s.configured ? more('Switch Vonage account', vo) : vo,
    more(s.provider === 'signalwire' ? 'Switch SignalWire account' : 'Use SignalWire instead', sw),
    more('Use Twilio instead', tw));
}

// The section's press-1 script, said word for word (owner's choice): "What they hear" (panels.ivr_text) then "What they hear last" (ivr_end). Nothing is added.
// Pressing 1 puts them on hold in a queue while the Available agents' phones ring until one takes it.
function messageEditor(s, panel) {
  const save = async e => {
    e.preventDefault();
    const f = new FormData(e.target), text = f.get('text').trim(), end = f.get('end').trim();
    // pressing 1 is the only way through, so a last line that never says it strands the caller
    if (end && !/\b(1|one)\b/i.test(end) && !confirm('Your last line doesn\'t mention pressing 1, and pressing 1 is how they reach you. Save anyway?')) return;
    const { data, error } = await sb.from('panels').update({ ivr_from: null, ivr_start: null, ivr_text: text || null, ivr_end: end || null }).eq('id', panel).select('id');
    if (error || !data?.length) return alert(`Couldn't save${error ? ': ' + error.message : ' (owner only)'}.`);
    toast('Saved: press-1 calls and IVR First use it now');
    render();
  };
  if (!isOwner()) return h('div', { class: 'card press1-msg' }, // other admins see the message but can't change it
    h('div', { class: 'eyebrow' }, 'What they hear'),
    h('p', { class: 'quote' }, `“${s.message || '…'}”`),
    h('p', { class: 'muted small' }, 'Only the owner account can change this.'));
  return h('form', { class: 'card press1-msg', onsubmit: save },
    label('What they hear', h('textarea', { name: 'text', rows: 4, maxlength: 400, placeholder: s.defaultText || '' }, s.text || '')),
    h('p', { class: 'muted small' }, 'Your message, said first, word for word.'),
    label('What they hear last', h('input', { name: 'end', maxlength: 200, placeholder: s.defaultEnd || 'Press 1 to talk with someone now.', value: s.endText || '' })),
    h('p', { class: 'muted small' }, s.provider === 'vonage'
      ? 'Said right after: the key to press. They can also just answer out loud. Pressing 1 (or saying yes, or asking for a call back) puts them on hold until an Available agent clicks Take call now; saying they’re not interested makes them a Dead Lead; pressing 9 or saying stop always stops future calls.'
      : 'Said right after: the key to press. Pressing 1 puts them on hold in a queue until an Available agent picks up on their phone; pressing 9 always stops future calls.'),
    h('p', { class: 'muted small' }, 'Automated calls are expected to say who is calling, a number to call back, and how to stop the calls (like “press 9 to stop these calls”). Put those in your own words above.'),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, 'Save')));
}

async function press1View({ panel }) {
  if (!isAdmin()) return empty('Only admins can run press-1 calls.');
  const [res, calls] = await Promise.all([
    sb.functions.invoke('press1', { body: { action: 'status', panel } }),
    q(sb.from('calls').select('*').eq('panel_id', panel).eq('kind', 'ivr').order('created_at', { ascending: false }).limit(100)),
  ]);
  const s = res.data || {}, n = Math.min(s.agents || 0, s.eligible || 0);
  const ready = s.configured && n > 0;
  const check = (ok, yes, no) => h('div', { class: 'check ' + (ok ? 'ok' : 'no') }, h('span', { 'aria-hidden': 'true' }, ok ? '✓' : '✕'), ok ? yes : no);
  const start = async e => {
    const btn = e.currentTarget;
    const count = Math.max(1, Math.min(Number($('#p1-count')?.value) || 1, s.eligible || 1));
    btn.disabled = true;
    const { data, error } = await sb.functions.invoke('press1', { body: { action: 'start', panel, count } });
    btn.disabled = false;
    if (error) { const body = await error.context?.json?.().catch(() => null); return alert(body?.error || error.message); }
    toast(`Calling ${data.started} lead${data.started === 1 ? '' : 's'}`);
    if (data.problems?.length) alert(`Some calls didn't start:\n${data.problems.join('\n')}`);
    render();
  };
  return h('section', {},
    head('Press-1 calls', h('div', { class: 'p1-start' },
      ready ? h('label', { class: 'p1-count' }, h('span', {}, 'How many'),
        h('input', { id: 'p1-count', type: 'number', min: '1', max: String(s.eligible || 1), value: String(Math.min(s.eligible || 1, Math.max(1, s.agents || 1))) })) : null,
      h('button', { class: 'btn primary', disabled: !ready, onclick: start }, phoneIcon(), 'Call leads'))),
    res.error ? h('div', { class: 'error' }, 'Could not check the dialer: ', res.error.message) : null,
    h('div', { class: 'card checks' },
      check(s.configured, 'Phone line connected', 'Phone line not connected yet: connect it below'),
      check(s.agents > 0, `${s.agents} agent${s.agents === 1 ? '' : 's'} Available to take calls${s.ringsPhones ? ' on their phone' : ''}`,
        s.ringsPhones ? 'No Available agent has a phone to ring: each person adds their cell on My phone' : 'No agent is set to Available'),
      check(s.eligible > 0, `${s.eligible} lead${s.eligible === 1 ? '' : 's'} ready to call`, 'No leads ready: only leads with a phone number, tagged Call Now or Left Voicemail, and not opted out')),
    phoneLine(s),
    messageEditor(s, panel),
    h('h3', {}, 'Recent press-1 calls'),
    calls.length ? h('div', { class: 'list' }, calls.map(callRow)) : empty('No press-1 calls yet.'));
}

// ---------- bookings ----------

function bookingRow(b, withDate) {
  const cancel = async () => {
    if (!confirm(`Cancel the booking with ${b.name || 'this person'}?`)) return;
    const { error } = await sb.from('bookings').delete().eq('id', b.id);
    if (error) alert(error.message); else { toast('Booking cancelled'); render(); }
  };
  return h('div', { class: 'row' + (b.done_at ? ' done' : '') },
    h('div', { class: withDate ? 'time wide' : 'time' }, withDate ? when(b.starts_at) : new Date(b.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })),
    h('div', { class: 'grow' }, nameLink(b), h('div', { class: 'muted small' }, [b.phone, b.notes].filter(Boolean).join(' · '))),
    b.done_at ? h('span', { class: 'pill s-won' }, 'done') : b.source !== 'manual' ? h('span', { class: 'pill' }, { callback: 'Call back', ai: 'AI' }[b.source] || b.source) : null,
    isAdmin() && people[b.user_id] ? h('span', { class: 'muted small' }, people[b.user_id]) : null,
    b.phone && !b.done_at ? h('a', { class: 'btn small', href: tel(b.phone) }, 'Call') : null,
    b.done_at ? null : h('button', { class: 'btn small ghost', onclick: cancel }, 'Cancel'));
}

async function bookingsView({ panel }) {
  const since = new Date(Date.now() - 12 * 3600e3).toISOString();
  const rows = await q(sb.from('bookings').select('*').eq('panel_id', panel).is('done_at', null).gte('starts_at', since).order('starts_at'));
  let day = '';
  const items = rows.flatMap(b => {
    const d = new Date(b.starts_at).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const out = d === day ? [] : [h('div', { class: 'day' }, d)];
    day = d;
    return [...out, bookingRow(b)];
  });
  return h('section', {},
    head('Bookings', h('button', { class: 'btn', onclick: () => $('#add-booking').toggleAttribute('hidden') }, '+ Add booking')),
    h('form', { id: 'add-booking', class: 'card form', hidden: true, onsubmit: async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const ok = await save(e.target, sb.from('bookings').insert({
        panel_id: panel, name: f.get('name'), phone: f.get('phone'), notes: f.get('notes'),
        starts_at: new Date(f.get('starts_at')).toISOString(),
      }));
      if (ok) { toast('Booking added'); render(); }
    } },
      h('div', { class: 'grid2' }, field('Name', 'name', { required: true }), field('Phone', 'phone', { type: 'tel' }),
        field('When', 'starts_at', { type: 'datetime-local', required: true }), field('Notes', 'notes')),
      h('div', {}, h('button', { class: 'btn primary' }, 'Save booking'))),
    rows.length ? h('div', { class: 'list' }, items) : empty('Nothing booked yet.'));
}
