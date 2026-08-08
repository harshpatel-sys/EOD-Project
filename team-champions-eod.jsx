import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Plus, Trash2, AlertTriangle, CheckCircle2, Copy, Printer, LogOut, Settings2,
  ChevronRight, ChevronDown, Users, Target, Loader2, Calendar, ShieldCheck,
  ArrowLeft, RefreshCw, Minus, TrendingUp, Sparkles, Lock
} from 'lucide-react';

/* ---------------------------------------------------------------------- */
/* Constants & helpers                                                     */
/* ---------------------------------------------------------------------- */

const UNITS = [
  { code: 'k', label: '₹ Thousands (K)', fmt: (v) => `₹${fmtNum(v)}K`, agg: 'sum' },
  { code: 'l', label: '₹ Lakhs (L)', fmt: (v) => `₹${fmtNum(v)}L`, agg: 'sum' },
  { code: 'num', label: 'Number', fmt: (v) => fmtNum(v), agg: 'sum' },
  { code: 'pct', label: 'Percentage (%)', fmt: (v) => `${fmtNum(v)}%`, agg: 'avg' },
  { code: 'count', label: 'Count', fmt: (v) => fmtNum(v), agg: 'sum' },
];
function unitByCode(code) { return UNITS.find((u) => u.code === code) || UNITS[2]; }
function fmtNum(v) {
  if (v === '' || v === null || v === undefined || isNaN(v)) return '—';
  return Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
function slugify(name) {
  return (name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'kam';
}
function todayStr() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}
function formatDateLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}
function formatTime(iso) {
  if (!iso) return null;
  try { return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return null; }
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

/* ---------------------------------------------------------------------- */
/* Storage helpers                                                         */
/* Private (per-device) keys -> localStorage. Shared (team) keys -> Supabase.*/
/* Requires: npm install @supabase/supabase-js                             */
/* Requires: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env      */
/* ---------------------------------------------------------------------- */

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

async function sGetRaw(key, shared) {
  if (!shared) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  try {
    const { data, error } = await supabase.from('kv_store').select('value').eq('key', key).maybeSingle();
    if (error || !data) return null;
    return JSON.stringify(data.value);
  } catch (e) { return null; }
}
async function sGet(key, shared) {
  const raw = await sGetRaw(key, shared);
  if (raw == null) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
async function sSet(key, value, shared) {
  if (!shared) {
    try { localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  try {
    const { error } = await supabase.from('kv_store').upsert({ key, value, updated_at: new Date().toISOString() });
    return !error;
  } catch (e) { console.error('storage set failed', key, e); return false; }
}
async function sDelete(key, shared) {
  if (!shared) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } return; }
  try { await supabase.from('kv_store').delete().eq('key', key); } catch (e) { /* ignore */ }
}
async function sList(prefix, shared) {
  if (!shared) return [];
  try {
    const { data, error } = await supabase.from('kv_store').select('key').like('key', `${prefix}%`);
    if (error || !data) return [];
    return data.map((r) => r.key);
  } catch (e) { return []; }
}

const K_ROSTER = 'roster';
const kPoa = (date) => `poa:${date}`;
const kEntry = (date, slug) => `entry:${date}:${slug}`;

/* ---------------------------------------------------------------------- */
/* Small shared UI bits                                                    */
/* ---------------------------------------------------------------------- */

function Toast({ toast }) {
  if (!toast) return null;
  const isErr = toast.type === 'error';
  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2 no-print"
      style={{ background: isErr ? '#D6455A' : '#1E8E5A', color: 'white' }}
    >
      {isErr ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
      {toast.msg}
    </div>
  );
}

function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  return [toast, show];
}

function Spinner({ label }) {
  return (
    <div className="flex items-center gap-2 text-sm py-10 justify-center" style={{ color: 'var(--muted)' }}>
      <Loader2 size={18} className="animate-spin" /> {label || 'Loading…'}
    </div>
  );
}

function EmptyState({ icon, title, sub, action }) {
  const Icon = icon || Target;
  return (
    <div className="text-center py-14 px-6 rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
      <Icon size={28} className="mx-auto mb-3" style={{ color: 'var(--muted)' }} />
      <div className="font-semibold" style={{ color: 'var(--text)' }}>{title}</div>
      {sub && <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{sub}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* Signature element: target-tick progress bar showing actual vs committed */
function ProgressTick({ committed, actual, size = 'md' }) {
  const hasCommitted = committed !== undefined && committed !== null && committed !== '' && !isNaN(committed);
  const hasActual = actual !== undefined && actual !== null && actual !== '' && !isNaN(actual);
  const h = size === 'sm' ? 6 : 8;
  if (!hasCommitted && !hasActual) {
    return <div className="rounded-full" style={{ height: h, width: '100%', background: 'var(--track)' }} />;
  }
  const c = Number(committed) || 0;
  const a = hasActual ? Number(actual) : 0;
  const pct = c > 0 ? (a / c) * 100 : (a > 0 ? 100 : 0);
  const width = Math.max(0, Math.min(pct, 140));
  const color = !hasActual ? 'var(--muted)' : pct >= 100 ? 'var(--success)' : pct >= 70 ? '#D89A2A' : 'var(--danger)';
  return (
    <div className="relative rounded-full overflow-visible" style={{ height: h, width: '100%', background: 'var(--track)' }}>
      <div className="absolute top-0 left-0 rounded-full transition-all" style={{ height: h, width: `${Math.min(width, 100)}%`, background: color }} />
      {width > 100 && (
        <div className="absolute top-0 rounded-full" style={{ height: h, left: '100%', width: 6, marginLeft: 2, background: color }} />
      )}
      <div className="absolute top-1/2 -translate-y-1/2" style={{ left: '100%', marginLeft: 2, width: 2, height: h + 6, background: 'var(--ink)', opacity: 0.35 }} />
    </div>
  );
}

function FlagBadge({ committed, actual }) {
  const hasCommitted = committed !== undefined && committed !== null && committed !== '' && !isNaN(committed);
  const hasActual = actual !== undefined && actual !== null && actual !== '' && !isNaN(actual);
  if (!hasActual) return <span className="text-xs" style={{ color: 'var(--muted)' }}>—</span>;
  if (!hasCommitted) return <span className="text-xs" style={{ color: 'var(--muted)' }}>no target set</span>;
  const short = Number(actual) < Number(committed);
  if (short) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
        <AlertTriangle size={11} /> Below target
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded" style={{ color: 'var(--success)', background: 'var(--success-bg)' }}>
      <CheckCircle2 size={11} /> On track
    </span>
  );
}

function Avatar({ name }) {
  const initials = (name || '?').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="flex items-center justify-center rounded-full font-bold shrink-0" style={{ width: 34, height: 34, background: 'var(--gold-bg)', color: 'var(--ink)', fontFamily: 'var(--font-display)' }}>
      {initials}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Roster setup (first run)                                                */
/* ---------------------------------------------------------------------- */

function RosterSetup({ onSaved, showToast }) {
  const [teamName, setTeamName] = useState('Team Champions');
  const [zlName, setZlName] = useState('');
  const [zlPin, setZlPin] = useState('');
  const [kams, setKams] = useState(['', '', '', '', '', '']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function updateKam(i, v) { setKams((k) => k.map((x, idx) => (idx === i ? v : x))); }
  function addKam() { setKams((k) => [...k, '']); }
  function removeKam(i) { setKams((k) => k.filter((_, idx) => idx !== i)); }

  async function handleSave() {
    setError('');
    const cleanKams = kams.map((k) => k.trim()).filter(Boolean);
    if (!zlName.trim()) return setError('Enter the Zonal Lead’s name.');
    if (!/^\d{4,6}$/.test(zlPin.trim())) return setError('Set a 4–6 digit PIN for the Zonal Lead master view.');
    if (cleanKams.length < 1) return setError('Add at least one KAM.');
    const allNames = [zlName.trim(), ...cleanKams];
    const lower = allNames.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) return setError('Names must be unique — two people have the same name.');

    const usedSlugs = new Set();
    const kamObjs = cleanKams.map((name) => {
      let slug = slugify(name);
      let s = slug, i = 2;
      while (usedSlugs.has(s)) { s = `${slug}-${i++}`; }
      usedSlugs.add(s);
      return { name, slug: s };
    });
    const roster = { teamName: teamName.trim() || 'Team Champions', zlName: zlName.trim(), zlPin: zlPin.trim(), kams: kamObjs };
    setSaving(true);
    const ok = await sSet(K_ROSTER, roster, true);
    setSaving(false);
    if (!ok) { showToast('Could not save — check your connection and try again.', 'error'); return; }
    onSaved(roster);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--paper)' }}>
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold tracking-wide mb-3" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>
            <Sparkles size={13} /> FIRST-TIME SETUP
          </div>
          <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--ink)' }}>Set up your team</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>This runs once. Everyone on the team will see this same setup.</p>
        </div>

        <div className="rounded-2xl border p-5 space-y-5" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Team name</label>
            <input value={teamName} onChange={(e) => setTeamName(e.target.value)} className="tc-input mt-1" placeholder="Team Champions" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Zonal Lead's name</label>
            <input value={zlName} onChange={(e) => setZlName(e.target.value)} className="tc-input mt-1" placeholder="e.g. Rohit Sharma" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Zonal Lead PIN</label>
            <input value={zlPin} onChange={(e) => setZlPin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={6} className="tc-input mt-1" placeholder="4–6 digits" />
            <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Keeps the master view and summaries visible to the Zonal Lead only. Share this only with them.</p>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>KAMs on this team</label>
            <div className="space-y-2 mt-1">
              {kams.map((k, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input value={k} onChange={(e) => updateKam(i, e.target.value)} className="tc-input" placeholder={`KAM ${i + 1} name`} />
                  {kams.length > 1 && (
                    <button onClick={() => removeKam(i)} className="p-2 rounded-lg shrink-0" style={{ color: 'var(--danger)' }} aria-label="Remove">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button onClick={addKam} className="mt-2 text-sm font-semibold inline-flex items-center gap-1" style={{ color: 'var(--ink)' }}>
              <Plus size={15} /> Add another KAM
            </button>
          </div>

          {error && <div className="text-sm font-medium px-3 py-2 rounded-lg" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div>}

          <button onClick={handleSave} disabled={saving} className="tc-btn-primary w-full justify-center">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            {saving ? 'Saving…' : 'Create team workspace'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Login ("who are you") + PIN gate                                        */
/* ---------------------------------------------------------------------- */

function LoginScreen({ roster, onPick }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--paper)' }}>
      <div className="w-full max-w-md text-center">
        <div className="inline-flex items-center gap-2 mb-1">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--gold)' }} />
          <span className="text-xs font-bold tracking-[0.2em]" style={{ color: 'var(--muted)' }}>{roster.teamName?.toUpperCase()}</span>
        </div>
        <h1 className="font-display text-3xl font-bold mb-1" style={{ color: 'var(--ink)' }}>Who's checking in?</h1>
        <p className="text-sm mb-7" style={{ color: 'var(--muted)' }}>Pick your name to open today's EOD.</p>

        <div className="space-y-2.5 text-left">
          <button onClick={() => onPick(roster.zlName)} className="tc-person-btn">
            <Avatar name={roster.zlName} />
            <div className="flex-1">
              <div className="font-semibold" style={{ color: 'var(--text)' }}>{roster.zlName}</div>
              <div className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--gold-dark)' }}><ShieldCheck size={12} /> Zonal Lead</div>
            </div>
            <ChevronRight size={18} style={{ color: 'var(--muted)' }} />
          </button>
          {roster.kams.map((k) => (
            <button key={k.slug} onClick={() => onPick(k.name)} className="tc-person-btn">
              <Avatar name={k.name} />
              <div className="flex-1">
                <div className="font-semibold" style={{ color: 'var(--text)' }}>{k.name}</div>
                <div className="text-xs" style={{ color: 'var(--muted)' }}>KAM</div>
              </div>
              <ChevronRight size={18} style={{ color: 'var(--muted)' }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PinGate({ roster, onSuccess, onBack }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  function submit() {
    if (pin.trim() === roster.zlPin) onSuccess();
    else setError('Incorrect PIN. Try again.');
  }
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--paper)' }}>
      <div className="w-full max-w-sm text-center">
        <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'var(--gold-bg)' }}>
          <Lock size={20} style={{ color: 'var(--ink)' }} />
        </div>
        <h1 className="font-display text-2xl font-bold mb-1" style={{ color: 'var(--ink)' }}>Enter the ZL PIN</h1>
        <p className="text-sm mb-5" style={{ color: 'var(--muted)' }}>This protects the master view and team summaries.</p>
        <input
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          inputMode="numeric"
          maxLength={6}
          autoFocus
          className="tc-input text-center tracking-[0.5em] font-mono text-xl"
          placeholder="••••"
        />
        {error && <div className="text-sm font-medium mt-2" style={{ color: 'var(--danger)' }}>{error}</div>}
        <button onClick={submit} className="tc-btn-primary w-full justify-center mt-4">Unlock</button>
        <button onClick={onBack} className="text-sm font-medium mt-4 inline-flex items-center gap-1" style={{ color: 'var(--muted)' }}>
          <ArrowLeft size={14} /> Not {roster.zlName}? Switch user
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* KAM: Today tab                                                          */
/* ---------------------------------------------------------------------- */

function KamToday({ roster, myName, kamSlug, showToast }) {
  const date = todayStr();
  const [loading, setLoading] = useState(true);
  const [poa, setPoa] = useState(null);
  const [committedDraft, setCommittedDraft] = useState({});
  const [actualDraft, setActualDraft] = useState({});
  const [remarks, setRemarks] = useState('');
  const [committedAt, setCommittedAt] = useState(null);
  const [actualAt, setActualAt] = useState(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [savingEod, setSavingEod] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const p = await sGet(kPoa(date), true);
    setPoa(p);
    if (p) {
      const e = await sGet(kEntry(date, kamSlug), true);
      setCommittedDraft(e?.committed || {});
      setActualDraft(e?.actual || {});
      setRemarks(e?.remarks || '');
      setCommittedAt(e?.committedAt || null);
      setActualAt(e?.actualAt || null);
    }
    setLoading(false);
  }, [date, kamSlug]);

  useEffect(() => { load(); }, [load]);

  const allItems = useMemo(() => (poa?.priorities || []).flatMap((g) => g.items.map((it) => ({ ...it, groupLabel: g.label }))), [poa]);

  async function savePlan() {
    setSavingPlan(true);
    const nowIso = new Date().toISOString();
    const existing = (await sGet(kEntry(date, kamSlug), true)) || { date, kamSlug, kamName: myName, committed: {}, actual: {}, committedAt: null, actualAt: null, remarks: '' };
    const updated = { ...existing, kamName: myName, committed: committedDraft, committedAt: nowIso };
    const ok = await sSet(kEntry(date, kamSlug), updated, true);
    setSavingPlan(false);
    if (ok) { setCommittedAt(nowIso); showToast('Plan saved for today.'); }
    else showToast('Could not save. Check connection and retry.', 'error');
  }

  async function saveEod() {
    setSavingEod(true);
    const nowIso = new Date().toISOString();
    const existing = (await sGet(kEntry(date, kamSlug), true)) || { date, kamSlug, kamName: myName, committed: {}, actual: {}, committedAt: null, actualAt: null, remarks: '' };
    const updated = { ...existing, kamName: myName, actual: actualDraft, actualAt: nowIso, remarks };
    const ok = await sSet(kEntry(date, kamSlug), updated, true);
    setSavingEod(false);
    if (ok) { setActualAt(nowIso); showToast('EOD saved for today.'); }
    else showToast('Could not save. Check connection and retry.', 'error');
  }

  if (loading) return <Spinner label="Loading today's plan…" />;

  if (!poa) {
    return (
      <EmptyState
        icon={Target}
        title="No POA posted yet"
        sub={`${roster.zlName} hasn't set today's priorities. Check back once they do.`}
        action={<button onClick={load} className="tc-btn-ghost mx-auto"><RefreshCw size={14} /> Refresh</button>}
      />
    );
  }

  const shortfalls = allItems.filter((it) => {
    const c = committedDraft[it.id], a = actualDraft[it.id];
    return c !== undefined && c !== '' && a !== undefined && a !== '' && Number(a) < Number(c);
  });

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{formatDateLabel(date)}</div>
          <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>Hi {myName.split(' ')[0]}, here's today's POA</h2>
        </div>
      </div>

      {/* Morning: plan */}
      <section className="tc-card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-xs font-bold tracking-wide" style={{ color: 'var(--gold-dark)' }}>MORNING</div>
            <h3 className="font-display font-bold text-lg" style={{ color: 'var(--ink)' }}>Add your commitments</h3>
          </div>
          {committedAt && <span className="text-xs" style={{ color: 'var(--muted)' }}>Saved {formatTime(committedAt)}</span>}
        </div>
        {(poa.priorities || []).map((g) => (
          <div key={g.id} className="mb-4 last:mb-0">
            <div className="text-xs font-bold mb-2 px-2 py-1 rounded inline-block" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>{g.label}</div>
            <div className="space-y-2">
              {g.items.map((it) => (
                <div key={it.id} className="flex items-center gap-3">
                  <div className="w-28 shrink-0 text-sm font-medium" style={{ color: 'var(--text)' }}>{it.name}</div>
                  <input
                    value={committedDraft[it.id] ?? ''}
                    onChange={(e) => setCommittedDraft((d) => ({ ...d, [it.id]: e.target.value.replace(/[^0-9.]/g, '') }))}
                    inputMode="decimal"
                    placeholder="0"
                    className="tc-input flex-1 font-mono"
                  />
                  <div className="w-14 shrink-0 text-xs font-mono" style={{ color: 'var(--muted)' }}>{unitByCode(it.unit).code.toUpperCase()}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <button onClick={savePlan} disabled={savingPlan} className="tc-btn-primary mt-3">
          {savingPlan ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save commitments
        </button>
      </section>

      {/* Evening: actuals */}
      <section className="tc-card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-xs font-bold tracking-wide" style={{ color: 'var(--ink)' }}>EVENING</div>
            <h3 className="font-display font-bold text-lg" style={{ color: 'var(--ink)' }}>Log today's EOD</h3>
          </div>
          {actualAt && <span className="text-xs" style={{ color: 'var(--muted)' }}>Saved {formatTime(actualAt)}</span>}
        </div>

        {shortfalls.length > 0 && (
          <div className="mb-4 text-sm font-medium px-3 py-2 rounded-lg flex items-center gap-2" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
            <AlertTriangle size={15} /> {shortfalls.length} metric{shortfalls.length > 1 ? 's are' : ' is'} below what you planned this morning — you can still save, it'll be flagged to {roster.zlName}.
          </div>
        )}

        {(poa.priorities || []).map((g) => (
          <div key={g.id} className="mb-5 last:mb-0">
            <div className="text-xs font-bold mb-2 px-2 py-1 rounded inline-block" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>{g.label}</div>
            <div className="space-y-3">
              {g.items.map((it) => {
                const c = committedDraft[it.id], a = actualDraft[it.id];
                return (
                  <div key={it.id}>
                    <div className="flex items-center gap-3">
                      <div className="w-28 shrink-0 text-sm font-medium" style={{ color: 'var(--text)' }}>{it.name}</div>
                      <input
                        value={a ?? ''}
                        onChange={(e) => setActualDraft((d) => ({ ...d, [it.id]: e.target.value.replace(/[^0-9.]/g, '') }))}
                        inputMode="decimal"
                        placeholder="0"
                        className="tc-input flex-1 font-mono"
                      />
                      <div className="w-14 shrink-0 text-xs font-mono" style={{ color: 'var(--muted)' }}>{unitByCode(it.unit).code.toUpperCase()}</div>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 pl-[7.5rem]">
                      <div className="w-24"><ProgressTick committed={c} actual={a} size="sm" /></div>
                      <FlagBadge committed={c} actual={a} />
                      <span className="text-xs ml-auto" style={{ color: 'var(--muted)' }}>Target: {c !== undefined && c !== '' ? unitByCode(it.unit).fmt(c) : '—'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="mt-4">
          <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Remarks (optional)</label>
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} placeholder="Any blockers or context for the ZL…" className="tc-input mt-1 resize-none" />
        </div>

        <button onClick={saveEod} disabled={savingEod} className="tc-btn-primary mt-4">
          {savingEod ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save EOD
        </button>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* KAM: History tab                                                        */
/* ---------------------------------------------------------------------- */

function KamHistory({ myName, kamSlug }) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [limit, setLimit] = useState(14);

  const load = useCallback(async (lim) => {
    setLoading(true);
    const keys = await sList('poa:', true);
    const dates = keys.map((k) => k.slice(4)).filter((d) => d <= todayStr()).sort().reverse().slice(0, lim);
    const data = await Promise.all(dates.map(async (date) => {
      const [poa, entry] = await Promise.all([sGet(kPoa(date), true), sGet(kEntry(date, kamSlug), true)]);
      return { date, poa, entry };
    }));
    setRows(data);
    setLoading(false);
  }, [kamSlug]);

  useEffect(() => { load(limit); }, [load, limit]);

  if (loading) return <Spinner label="Loading your history…" />;
  if (rows.length === 0) return <EmptyState icon={Calendar} title="No history yet" sub="Once POAs have been posted, your past days will show up here." />;

  return (
    <div className="space-y-2 pb-10">
      {rows.map(({ date, poa, entry }) => {
        const items = (poa?.priorities || []).flatMap((g) => g.items.map((it) => ({ ...it })));
        const shortfallCount = items.filter((it) => {
          const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
          return c !== undefined && c !== '' && a !== undefined && a !== '' && Number(a) < Number(c);
        }).length;
        const isOpen = expanded === date;
        return (
          <div key={date} className="tc-card !p-0 overflow-hidden">
            <button onClick={() => setExpanded(isOpen ? null : date)} className="w-full flex items-center justify-between px-4 py-3">
              <div className="text-left">
                <div className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{formatDateLabel(date)}</div>
                <div className="text-xs" style={{ color: 'var(--muted)' }}>
                  {entry?.actualAt ? `EOD saved · ${formatTime(entry.actualAt)}` : entry?.committedAt ? 'Commitments saved, EOD pending' : 'Not filled'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {shortfallCount > 0 && <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>{shortfallCount} below target</span>}
                {isOpen ? <ChevronDown size={16} style={{ color: 'var(--muted)' }} /> : <ChevronRight size={16} style={{ color: 'var(--muted)' }} />}
              </div>
            </button>
            {isOpen && (
              <div className="px-4 pb-4 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                {items.length === 0 && <div className="text-sm" style={{ color: 'var(--muted)' }}>No metrics recorded.</div>}
                <div className="space-y-2">
                  {items.map((it) => {
                    const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
                    return (
                      <div key={it.id} className="flex items-center gap-3 text-sm">
                        <div className="w-24 shrink-0 font-medium" style={{ color: 'var(--text)' }}>{it.name}</div>
                        <div className="font-mono w-32 shrink-0" style={{ color: 'var(--muted)' }}>
                          {c !== undefined && c !== '' ? unitByCode(it.unit).fmt(c) : '—'} → {a !== undefined && a !== '' ? unitByCode(it.unit).fmt(a) : '—'}
                        </div>
                        <div className="w-20"><ProgressTick committed={c} actual={a} size="sm" /></div>
                        <FlagBadge committed={c} actual={a} />
                      </div>
                    );
                  })}
                </div>
                {entry?.remarks && <div className="text-sm mt-3 italic" style={{ color: 'var(--muted)' }}>“{entry.remarks}”</div>}
              </div>
            )}
          </div>
        );
      })}
      <button onClick={() => setLimit((l) => l + 14)} className="tc-btn-ghost mx-auto mt-2">Load more</button>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* ZL: Set POA tab                                                         */
/* ---------------------------------------------------------------------- */

function emptyGroup(n) { return { id: newId(), label: `Priority ${n}`, items: [{ id: newId(), name: '', unit: 'k' }] }; }

function ZlSetPoa({ roster, myName, showToast }) {
  const [date, setDate] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([emptyGroup(1)]);
  const [existingMeta, setExistingMeta] = useState(null);
  const [entriesCount, setEntriesCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [publishError, setPublishError] = useState('');

  const load = useCallback(async (d) => {
    setLoading(true);
    const p = await sGet(kPoa(d), true);
    if (p && p.priorities?.length) {
      setGroups(p.priorities);
      setExistingMeta({ setAt: p.setAt, setBy: p.setBy });
    } else {
      setGroups([emptyGroup(1)]);
      setExistingMeta(null);
    }
    const entries = await Promise.all(roster.kams.map((k) => sGet(kEntry(d, k.slug), true)));
    setEntriesCount(entries.filter((e) => e && (e.committedAt || e.actualAt)).length);
    setLoading(false);
  }, [roster.kams]);

  useEffect(() => { load(date); }, [date, load]);

  async function copyPrevious() {
    const keys = await sList('poa:', true);
    const dates = keys.map((k) => k.slice(4)).filter((d) => d < date).sort().reverse();
    if (dates.length === 0) return showToast('No earlier POA found to copy.', 'error');
    const prev = await sGet(kPoa(dates[0]), true);
    if (!prev) return showToast('Could not load the previous POA.', 'error');
    setGroups(prev.priorities.map((g) => ({ ...g, id: newId(), items: g.items.map((it) => ({ ...it, id: newId() })) })));
    showToast(`Copied POA from ${formatDateLabel(dates[0])}. Review and save.`);
  }

  function updateGroupLabel(gi, val) { setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, label: val } : g))); }
  function addGroup() { setGroups((gs) => [...gs, emptyGroup(gs.length + 1)]); }
  function removeGroup(gi) { setGroups((gs) => gs.filter((_, i) => i !== gi)); }
  function addItem(gi) { setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, items: [...g.items, { id: newId(), name: '', unit: 'k' }] } : g))); }
  function removeItem(gi, ii) { setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, items: g.items.filter((_, j) => j !== ii) } : g))); }
  function updateItem(gi, ii, field, val) {
    setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, items: g.items.map((it, j) => (j === ii ? { ...it, [field]: val } : it)) } : g)));
  }

  async function save() {
    setPublishError('');

    // Only drop a group if it has no label AND every item in it is completely
    // untouched (no name typed). Otherwise, keep it — auto-name any blank
    // metric instead of silently dropping it, so a forgotten field never
    // makes a whole priority (or the whole POA) vanish without explanation.
    const clean = groups
      .map((g, gi) => {
        const label = g.label.trim() || `Priority ${gi + 1}`;
        const items = g.items
          .filter((it) => it.name.trim() || it.unit) // keep anything touched at all
          .map((it, ii) => ({ ...it, name: it.name.trim() || `Metric ${ii + 1}` }));
        return { ...g, label, items };
      })
      .filter((g) => g.items.length > 0);

    if (clean.length === 0) {
      const msg = 'Nothing to publish yet — add at least one priority and one metric below before publishing.';
      setPublishError(msg);
      showToast(msg, 'error');
      return;
    }

    setSaving(true);
    const ok = await sSet(kPoa(date), { date, priorities: clean, setBy: myName, setAt: new Date().toISOString() }, true);
    setSaving(false);
    if (ok) {
      setPublishError('');
      showToast('POA published for the team.');
      setGroups(clean);
      setExistingMeta({ setAt: new Date().toISOString(), setBy: myName });
    } else {
      const msg = 'Could not save — check your connection and try Publish again.';
      setPublishError(msg);
      showToast(msg, 'error');
    }
  }

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>Set today's POA</h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Decide the priorities. KAMs will add their numbers against these.</p>
        </div>
        <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className="tc-input w-auto" />
      </div>

      {existingMeta && (
        <div className="text-xs px-3 py-2 rounded-lg" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>
          Already published by {existingMeta.setBy} at {formatTime(existingMeta.setAt)}. Saving again will update it.
          {entriesCount > 0 && ` ${entriesCount} KAM(s) have already submitted numbers for this date — edits won't remove what they entered, but removed metrics will stop showing.`}
        </div>
      )}

      {loading ? <Spinner /> : (
        <>
          <div className="space-y-4">
            {groups.map((g, gi) => (
              <div key={g.id} className="tc-card">
                <div className="flex items-center gap-2 mb-3">
                  <input value={g.label} onChange={(e) => updateGroupLabel(gi, e.target.value)} className="tc-input font-semibold flex-1" placeholder="Priority 1" />
                  {groups.length > 1 && <button onClick={() => removeGroup(gi)} className="p-2" style={{ color: 'var(--danger)' }}><Trash2 size={16} /></button>}
                </div>
                <div className="space-y-2">
                  {g.items.map((it, ii) => (
                    <div key={it.id} className="flex items-center gap-2">
                      <input value={it.name} onChange={(e) => updateItem(gi, ii, 'name', e.target.value)} className="tc-input flex-1" placeholder="Metric name, e.g. Ads" />
                      <select value={it.unit} onChange={(e) => updateItem(gi, ii, 'unit', e.target.value)} className="tc-input w-auto">
                        {UNITS.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
                      </select>
                      {g.items.length > 1 && <button onClick={() => removeItem(gi, ii)} className="p-2 shrink-0" style={{ color: 'var(--danger)' }}><Trash2 size={15} /></button>}
                    </div>
                  ))}
                </div>
                <button onClick={() => addItem(gi)} className="text-sm font-semibold inline-flex items-center gap-1 mt-2" style={{ color: 'var(--ink)' }}>
                  <Plus size={14} /> Add metric
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={addGroup} className="tc-btn-ghost"><Plus size={14} /> Add priority</button>
            <button onClick={copyPrevious} className="tc-btn-ghost"><RefreshCw size={14} /> Copy from last POA</button>
          </div>

          {publishError && (
            <div className="text-sm font-medium px-3 py-2 rounded-lg flex items-center gap-2" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              <AlertTriangle size={15} /> {publishError}
            </div>
          )}

          <button onClick={save} disabled={saving} className="tc-btn-primary">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Publish POA for {formatDateLabel(date)}
          </button>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* ZL: Master View tab                                                     */
/* ---------------------------------------------------------------------- */

function computeTeamAgg(items, entries) {
  return items.map((it) => {
    const u = unitByCode(it.unit);
    const vals = entries.map((e) => ({ c: e?.entry?.committed?.[it.id], a: e?.entry?.actual?.[it.id] })).filter((v) => v.c !== undefined && v.c !== '');
    const committedVals = vals.map((v) => Number(v.c)).filter((n) => !isNaN(n));
    const actualVals = vals.filter((v) => v.a !== undefined && v.a !== '').map((v) => Number(v.a)).filter((n) => !isNaN(n));
    let committed = null, actual = null;
    if (committedVals.length) committed = u.agg === 'sum' ? committedVals.reduce((a, b) => a + b, 0) : committedVals.reduce((a, b) => a + b, 0) / committedVals.length;
    if (actualVals.length) actual = u.agg === 'sum' ? actualVals.reduce((a, b) => a + b, 0) : actualVals.reduce((a, b) => a + b, 0) / actualVals.length;
    return { item: it, committed, actual };
  });
}

function ZlMasterView({ roster }) {
  const [date, setDate] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [poa, setPoa] = useState(null);
  const [entries, setEntries] = useState([]);

  const load = useCallback(async (d) => {
    setLoading(true);
    const p = await sGet(kPoa(d), true);
    setPoa(p);
    const data = await Promise.all(roster.kams.map(async (k) => ({ kam: k, entry: await sGet(kEntry(d, k.slug), true) })));
    setEntries(data);
    setLoading(false);
  }, [roster.kams]);

  useEffect(() => { load(date); }, [date, load]);

  const items = useMemo(() => (poa?.priorities || []).flatMap((g) => g.items.map((it) => ({ ...it, groupLabel: g.label }))), [poa]);
  const teamAgg = useMemo(() => computeTeamAgg(items, entries), [items, entries]);

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>Master view</h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Everyone's numbers, side by side. Only you can see this.</p>
        </div>
        <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className="tc-input w-auto" />
      </div>

      {loading ? <Spinner /> : !poa ? (
        <EmptyState icon={Target} title="No POA for this date" sub="Publish a POA from the Set POA tab first." />
      ) : (
        <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
          <table className="w-full text-sm border-collapse" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th className="text-left px-3 py-2 sticky left-0" style={{ background: 'var(--ink)', color: 'white' }}>KAM</th>
                {items.map((it) => (
                  <th key={it.id} className="text-left px-3 py-2 whitespace-nowrap" style={{ background: 'var(--ink)', color: 'white' }}>
                    <div className="text-[10px] font-normal opacity-70">{it.groupLabel}</div>
                    {it.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map(({ kam, entry }, ri) => (
                <tr key={kam.slug} style={{ background: ri % 2 ? 'var(--paper)' : 'var(--card)' }}>
                  <td className="px-3 py-2.5 font-semibold sticky left-0" style={{ background: ri % 2 ? 'var(--paper)' : 'var(--card)', color: 'var(--text)' }}>{kam.name}</td>
                  {items.map((it) => {
                    const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
                    const u = unitByCode(it.unit);
                    return (
                      <td key={it.id} className="px-3 py-2.5 align-top">
                        <div className="font-mono text-xs whitespace-nowrap" style={{ color: 'var(--text)' }}>
                          {c !== undefined && c !== '' ? u.fmt(c) : '—'} <span style={{ color: 'var(--muted)' }}>→</span> {a !== undefined && a !== '' ? u.fmt(a) : '—'}
                        </div>
                        <div className="w-20 mt-1"><ProgressTick committed={c} actual={a} size="sm" /></div>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="px-3 py-2.5 font-bold sticky left-0" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>Team total</td>
                {teamAgg.map(({ item, committed, actual }) => {
                  const u = unitByCode(item.unit);
                  return (
                    <td key={item.id} className="px-3 py-2.5 font-bold font-mono text-xs whitespace-nowrap" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>
                      {committed != null ? u.fmt(committed) : '—'} → {actual != null ? u.fmt(actual) : '—'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* ZL: Defaulters tab                                                      */
/* ---------------------------------------------------------------------- */

function ZlDefaulters({ roster }) {
  const [range, setRange] = useState(7);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [perKam, setPerKam] = useState([]);
  const [instances, setInstances] = useState([]);

  async function runReport() {
    setLoading(true);
    const from = addDays(todayStr(), -(range - 1));
    const keys = await sList('poa:', true);
    const dates = keys.map((k) => k.slice(4)).filter((d) => d >= from && d <= todayStr()).sort();

    const perKamAgg = {};
    roster.kams.forEach((k) => { perKamAgg[k.slug] = { kam: k, withTarget: 0, shortfalls: 0, ratioSum: 0, ratioCount: 0 }; });
    const allInstances = [];

    for (const date of dates) {
      const poa = await sGet(kPoa(date), true);
      if (!poa) continue;
      const items = (poa.priorities || []).flatMap((g) => g.items.map((it) => ({ ...it, groupLabel: g.label })));
      const dayEntries = await Promise.all(roster.kams.map(async (k) => ({ kam: k, entry: await sGet(kEntry(date, k.slug), true) })));
      dayEntries.forEach(({ kam, entry }) => {
        items.forEach((it) => {
          const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
          if (c === undefined || c === '' || isNaN(c)) return;
          const agg = perKamAgg[kam.slug];
          agg.withTarget += 1;
          if (a !== undefined && a !== '' && !isNaN(a)) {
            const ratio = Number(c) > 0 ? (Number(a) / Number(c)) * 100 : 100;
            agg.ratioSum += ratio; agg.ratioCount += 1;
            if (Number(a) < Number(c)) {
              agg.shortfalls += 1;
              allInstances.push({ date, kam: kam.name, item: it.name, groupLabel: it.groupLabel, committed: c, actual: a, unit: it.unit, gapPct: 100 - ratio });
            }
          }
        });
      });
    }

    const result = Object.values(perKamAgg).map((v) => ({
      kam: v.kam,
      withTarget: v.withTarget,
      shortfalls: v.shortfalls,
      shortfallRate: v.withTarget ? (v.shortfalls / v.withTarget) * 100 : 0,
      avgAchievement: v.ratioCount ? v.ratioSum / v.ratioCount : null,
    })).sort((a, b) => b.shortfallRate - a.shortfallRate);

    allInstances.sort((a, b) => b.gapPct - a.gapPct);
    setPerKam(result);
    setInstances(allInstances);
    setLoading(false);
    setLoaded(true);
  }

  return (
    <div className="space-y-5 pb-16">
      <div>
        <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>Defaulters report</h2>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Who committed more than they delivered, over a period.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[7, 14, 30].map((n) => (
          <button key={n} onClick={() => setRange(n)} className="px-3 py-1.5 rounded-full text-sm font-semibold border" style={{ borderColor: range === n ? 'var(--ink)' : 'var(--border)', background: range === n ? 'var(--ink)' : 'transparent', color: range === n ? 'white' : 'var(--text)' }}>
            Last {n} days
          </button>
        ))}
        <button onClick={runReport} disabled={loading} className="tc-btn-primary ml-auto">
          {loading ? <Loader2 size={15} className="animate-spin" /> : <TrendingUp size={15} />} {loading ? 'Crunching…' : 'Run report'}
        </button>
      </div>

      {!loaded && !loading && <EmptyState icon={TrendingUp} title="No report run yet" sub="Pick a period and run the report to see who's falling short of their commitments." />}

      {loaded && (
        <>
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr style={{ background: 'var(--ink)' }}>
                  <th className="text-left px-3 py-2" style={{ color: 'white' }}>KAM</th>
                  <th className="text-left px-3 py-2" style={{ color: 'white' }}>Targets set</th>
                  <th className="text-left px-3 py-2" style={{ color: 'white' }}>Times below target</th>
                  <th className="text-left px-3 py-2" style={{ color: 'white' }}>Shortfall rate</th>
                  <th className="text-left px-3 py-2" style={{ color: 'white' }}>Avg. achievement</th>
                </tr>
              </thead>
              <tbody>
                {perKam.map((r, i) => (
                  <tr key={r.kam.slug} style={{ background: i % 2 ? 'var(--paper)' : 'var(--card)' }}>
                    <td className="px-3 py-2.5 font-semibold" style={{ color: 'var(--text)' }}>{r.kam.name}</td>
                    <td className="px-3 py-2.5 font-mono" style={{ color: 'var(--text)' }}>{r.withTarget}</td>
                    <td className="px-3 py-2.5 font-mono" style={{ color: 'var(--text)' }}>{r.shortfalls}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono font-semibold" style={{ color: r.shortfallRate >= 40 ? 'var(--danger)' : r.shortfallRate > 0 ? '#D89A2A' : 'var(--success)' }}>
                        {r.withTarget ? `${r.shortfallRate.toFixed(0)}%` : '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono" style={{ color: 'var(--text)' }}>{r.avgAchievement != null ? `${r.avgAchievement.toFixed(0)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="font-display font-bold mb-2" style={{ color: 'var(--ink)' }}>Biggest shortfalls</h3>
            {instances.length === 0 ? (
              <div className="text-sm" style={{ color: 'var(--muted)' }}>No shortfalls in this period — clean sheet.</div>
            ) : (
              <div className="space-y-1.5">
                {instances.slice(0, 15).map((inst, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm px-3 py-2 rounded-lg border" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
                    <span className="text-xs w-20 shrink-0" style={{ color: 'var(--muted)' }}>{formatDateLabel(inst.date).slice(0, 10)}</span>
                    <span className="font-semibold w-28 shrink-0 truncate" style={{ color: 'var(--text)' }}>{inst.kam}</span>
                    <span className="w-20 shrink-0" style={{ color: 'var(--muted)' }}>{inst.item}</span>
                    <span className="font-mono text-xs" style={{ color: 'var(--danger)' }}>
                      {unitByCode(inst.unit).fmt(inst.actual)} of {unitByCode(inst.unit).fmt(inst.committed)}
                    </span>
                    <span className="ml-auto text-xs font-semibold" style={{ color: 'var(--danger)' }}>-{inst.gapPct.toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* ZL: EOD Summary tab (+ share as text / print to PDF)                    */
/* ---------------------------------------------------------------------- */

function ZlSummary({ roster, showToast }) {
  const [date, setDate] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [poa, setPoa] = useState(null);
  const [entries, setEntries] = useState([]);

  const load = useCallback(async (d) => {
    setLoading(true);
    const p = await sGet(kPoa(d), true);
    setPoa(p);
    const data = await Promise.all(roster.kams.map(async (k) => ({ kam: k, entry: await sGet(kEntry(d, k.slug), true) })));
    setEntries(data);
    setLoading(false);
  }, [roster.kams]);

  useEffect(() => { load(date); }, [date, load]);

  const items = useMemo(() => (poa?.priorities || []).flatMap((g) => g.items.map((it) => ({ ...it, groupLabel: g.label }))), [poa]);
  const teamAgg = useMemo(() => computeTeamAgg(items, entries), [items, entries]);
  const defaultersToday = useMemo(() => {
    const out = [];
    entries.forEach(({ kam, entry }) => {
      items.forEach((it) => {
        const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
        if (c !== undefined && c !== '' && a !== undefined && a !== '' && Number(a) < Number(c)) {
          out.push({ kam: kam.name, item: it.name, unit: it.unit, committed: c, actual: a });
        }
      });
    });
    return out;
  }, [entries, items]);

  const overallAchievement = useMemo(() => {
    const withBoth = teamAgg.filter((t) => t.committed != null && t.actual != null && t.committed > 0);
    if (!withBoth.length) return null;
    const totalC = withBoth.reduce((s, t) => s + t.committed, 0);
    const totalA = withBoth.reduce((s, t) => s + t.actual, 0);
    return totalC > 0 ? (totalA / totalC) * 100 : null;
  }, [teamAgg]);

  function buildText() {
    let lines = [];
    lines.push(`*${roster.teamName} – EOD Summary*`);
    lines.push(`${formatDateLabel(date)}`);
    lines.push('');
    (poa?.priorities || []).forEach((g) => {
      lines.push(`*${g.label}*`);
      g.items.forEach((it) => {
        const agg = teamAgg.find((t) => t.item.id === it.id);
        const u = unitByCode(it.unit);
        const c = agg?.committed, a = agg?.actual;
        const pct = c && a != null && c > 0 ? ` (${((a / c) * 100).toFixed(0)}%)` : '';
        lines.push(`• ${it.name}: Target ${c != null ? u.fmt(c) : '—'} | Actual ${a != null ? u.fmt(a) : '—'}${pct}`);
      });
      lines.push('');
    });
    lines.push('*KAM-wise:*');
    entries.forEach(({ kam, entry }) => {
      const parts = items.map((it) => {
        const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
        const u = unitByCode(it.unit);
        if (c === undefined || c === '') return null;
        const flag = a !== undefined && a !== '' ? (Number(a) < Number(c) ? ' ⚠️' : ' ✅') : ' ⏳';
        return `${it.name} ${a !== undefined && a !== '' ? u.fmt(a) : '—'}/${u.fmt(c)}${flag}`;
      }).filter(Boolean);
      lines.push(`${kam.name}: ${parts.join(', ') || 'no plan submitted'}`);
    });
    if (defaultersToday.length) {
      lines.push('');
      lines.push('*Below target today:*');
      defaultersToday.forEach((d) => lines.push(`• ${d.kam} – ${d.item}: ${unitByCode(d.unit).fmt(d.actual)} vs ${unitByCode(d.unit).fmt(d.committed)}`));
    }
    if (overallAchievement != null) {
      lines.push('');
      lines.push(`*Team achievement: ${overallAchievement.toFixed(0)}%*`);
    }
    return lines.join('\n');
  }

  const [copyFallback, setCopyFallback] = useState(false);
  const [printHint, setPrintHint] = useState(false);
  const textareaRef = useRef(null);

  async function copyText() {
    const text = buildText();
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      // Fallback path for sandboxed environments where the Clipboard API is blocked.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
    }
    if (ok) {
      showToast('Summary copied — paste it into WhatsApp.');
      setCopyFallback(false);
    } else {
      showToast('Auto-copy is blocked here — select the text below and copy it manually.', 'error');
      setCopyFallback(true);
    }
  }

  function printPdf() {
    try { window.print(); } catch (e) { /* sandboxed environments may block this silently */ }
    setPrintHint(true);
  }

  useEffect(() => {
    if (copyFallback && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [copyFallback]);

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>EOD summary</h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Auto-built from today's numbers. Share to Team Supply Core.</p>
        </div>
        <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className="tc-input w-auto" />
      </div>

      {loading ? <Spinner /> : !poa ? (
        <EmptyState icon={Target} title="No POA for this date" />
      ) : (
        <>
          <div className="flex flex-wrap gap-2 no-print">
            <button onClick={copyText} className="tc-btn-primary"><Copy size={15} /> Copy as WhatsApp text</button>
            <button onClick={printPdf} className="tc-btn-ghost"><Printer size={15} /> Save / print as PDF</button>
          </div>

          {copyFallback && (
            <div className="no-print space-y-1.5">
              <div className="text-xs font-medium" style={{ color: 'var(--muted)' }}>Auto-copy didn't go through here — tap inside the box below, select all, then copy manually:</div>
              <textarea
                ref={textareaRef}
                readOnly
                value={buildText()}
                onFocus={(e) => e.target.select()}
                rows={6}
                className="tc-input font-mono text-xs"
              />
            </div>
          )}

          {printHint && (
            <div className="no-print text-xs font-medium px-3 py-2 rounded-lg" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>
              If the print dialog didn't open, this environment may be blocking it — use your browser's own print shortcut (Ctrl/Cmd + P) instead. The card below is what will print.
            </div>
          )}

          <div id="eod-print-area" className="tc-card">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--gold)' }} />
                <span className="font-display font-bold text-lg" style={{ color: 'var(--ink)' }}>{roster.teamName}</span>
              </div>
              {overallAchievement != null && (
                <span className="font-mono font-bold text-sm px-2 py-1 rounded" style={{ background: overallAchievement >= 100 ? 'var(--success-bg)' : 'var(--danger-bg)', color: overallAchievement >= 100 ? 'var(--success)' : 'var(--danger)' }}>
                  {overallAchievement.toFixed(0)}% achieved
                </span>
              )}
            </div>
            <div className="text-sm mb-4" style={{ color: 'var(--muted)' }}>EOD Summary · {formatDateLabel(date)}</div>

            {(poa.priorities || []).map((g) => (
              <div key={g.id} className="mb-4">
                <div className="text-xs font-bold mb-1.5 px-2 py-1 rounded inline-block" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>{g.label}</div>
                <table className="w-full text-sm">
                  <tbody>
                    {g.items.map((it) => {
                      const agg = teamAgg.find((t) => t.item.id === it.id);
                      const u = unitByCode(it.unit);
                      return (
                        <tr key={it.id} style={{ borderTop: '1px solid var(--border)' }}>
                          <td className="py-1.5 font-medium" style={{ color: 'var(--text)' }}>{it.name}</td>
                          <td className="py-1.5 font-mono text-right" style={{ color: 'var(--muted)' }}>{agg?.committed != null ? u.fmt(agg.committed) : '—'}</td>
                          <td className="py-1.5 text-center" style={{ color: 'var(--muted)' }}>→</td>
                          <td className="py-1.5 font-mono text-right font-semibold" style={{ color: 'var(--text)' }}>{agg?.actual != null ? u.fmt(agg.actual) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}

            <div className="mt-5">
              <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'var(--muted)' }}>KAM-wise</div>
              <div className="space-y-2">
                {entries.map(({ kam, entry }) => {
                  const rendered = items.map((it, idx) => {
                    const c = entry?.committed?.[it.id], a = entry?.actual?.[it.id];
                    if (c === undefined || c === '') return null;
                    const u = unitByCode(it.unit);
                    const short = a !== undefined && a !== '' && Number(a) < Number(c);
                    return (
                      <span key={it.id} style={{ color: short ? 'var(--danger)' : 'var(--text)' }}>
                        {idx > 0 ? ', ' : ''}{it.name} {a !== undefined && a !== '' ? u.fmt(a) : '—'}/{u.fmt(c)}
                      </span>
                    );
                  }).filter(Boolean);
                  return (
                    <div key={kam.slug} className="text-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                      <span className="font-semibold" style={{ color: 'var(--text)' }}>{kam.name}: </span>
                      {rendered.length > 0 ? rendered : <span style={{ color: 'var(--muted)' }}>No commitments submitted yet</span>}
                      {entry?.remarks && <div className="text-xs italic mt-0.5" style={{ color: 'var(--muted)' }}>{entry.remarks}</div>}
                    </div>
                  );
                })}
              </div>
            </div>

            {defaultersToday.length > 0 && (
              <div className="mt-5 px-3 py-2 rounded-lg" style={{ background: 'var(--danger-bg)' }}>
                <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--danger)' }}>Below target today</div>
                {defaultersToday.map((d, i) => (
                  <div key={i} className="text-sm" style={{ color: 'var(--danger)' }}>{d.kam} – {d.item}: {unitByCode(d.unit).fmt(d.actual)} vs {unitByCode(d.unit).fmt(d.committed)}</div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* ZL: Settings tab                                                        */
/* ---------------------------------------------------------------------- */

function ZlSettings({ roster, setRoster, showToast }) {
  const [teamName, setTeamName] = useState(roster.teamName);
  const [newKam, setNewKam] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  async function persist(updated) {
    const ok = await sSet(K_ROSTER, updated, true);
    if (ok) { setRoster(updated); showToast('Saved.'); } else showToast('Could not save.', 'error');
  }

  async function saveTeamName() {
    setSavingName(true);
    await persist({ ...roster, teamName: teamName.trim() || 'Team Champions' });
    setSavingName(false);
  }

  async function addKam() {
    const name = newKam.trim();
    if (!name) return;
    if (roster.kams.some((k) => k.name.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === roster.zlName.toLowerCase()) {
      return showToast('That name already exists on the team.', 'error');
    }
    let slug = slugify(name), s = slug, i = 2;
    const used = new Set(roster.kams.map((k) => k.slug));
    while (used.has(s)) s = `${slug}-${i++}`;
    await persist({ ...roster, kams: [...roster.kams, { name, slug: s }] });
    setNewKam('');
  }

  async function removeKam(slug) {
    await persist({ ...roster, kams: roster.kams.filter((k) => k.slug !== slug) });
  }

  async function changePin() {
    setPinMsg('');
    if (curPin !== roster.zlPin) return setPinMsg('Current PIN is incorrect.');
    if (!/^\d{4,6}$/.test(newPin)) return setPinMsg('New PIN must be 4–6 digits.');
    await persist({ ...roster, zlPin: newPin });
    setCurPin(''); setNewPin('');
    setPinMsg('PIN updated.');
  }

  return (
    <div className="space-y-6 pb-16 max-w-xl">
      <div>
        <h2 className="font-display text-xl font-bold" style={{ color: 'var(--ink)' }}>Team settings</h2>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Manage your roster and access.</p>
      </div>

      <div className="tc-card">
        <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Team name</label>
        <div className="flex gap-2 mt-1">
          <input value={teamName} onChange={(e) => setTeamName(e.target.value)} className="tc-input" />
          <button onClick={saveTeamName} disabled={savingName} className="tc-btn-primary shrink-0">{savingName ? <Loader2 size={15} className="animate-spin" /> : 'Save'}</button>
        </div>
      </div>

      <div className="tc-card">
        <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>KAMs ({roster.kams.length})</label>
        <div className="space-y-2 mt-2">
          {roster.kams.map((k) => (
            <div key={k.slug} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: 'var(--paper)' }}>
              <span className="text-sm font-medium" style={{ color: 'var(--text)' }}>{k.name}</span>
              <button onClick={() => removeKam(k.slug)} style={{ color: 'var(--danger)' }}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-3">
          <input value={newKam} onChange={(e) => setNewKam(e.target.value)} placeholder="New KAM name" className="tc-input" onKeyDown={(e) => e.key === 'Enter' && addKam()} />
          <button onClick={addKam} className="tc-btn-primary shrink-0"><Plus size={15} /> Add</button>
        </div>
      </div>

      <div className="tc-card">
        <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>Change ZL PIN</label>
        <div className="space-y-2 mt-2">
          <input value={curPin} onChange={(e) => setCurPin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={6} placeholder="Current PIN" className="tc-input" />
          <input value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={6} placeholder="New PIN" className="tc-input" />
          {pinMsg && <div className="text-sm" style={{ color: pinMsg === 'PIN updated.' ? 'var(--success)' : 'var(--danger)' }}>{pinMsg}</div>}
          <button onClick={changePin} className="tc-btn-primary">Update PIN</button>
        </div>
      </div>

      <div className="text-xs px-3 py-2 rounded-lg" style={{ background: 'var(--gold-bg)', color: 'var(--ink)' }}>
        This is a prototype-level access control: the PIN only gates the interface for people using this artifact. For a live rollout with real accounts, this logic should move to a proper backend.
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Main app shell (tabs)                                                   */
/* ---------------------------------------------------------------------- */

function MainApp({ roster, setRoster, myName, onSwitchUser }) {
  const isZL = myName === roster.zlName;
  const [tab, setTab] = useState(isZL ? 'poa' : 'today');
  const [toast, showToast] = useToast();
  const kamSlug = useMemo(() => roster.kams.find((k) => k.name === myName)?.slug || slugify(myName), [myName, roster]);

  const kamTabs = [
    { id: 'today', label: "Today's EOD", icon: Target },
    { id: 'history', label: 'My history', icon: Calendar },
  ];
  const zlTabs = [
    { id: 'poa', label: 'Set POA', icon: Target },
    { id: 'master', label: 'Master view', icon: Users },
    { id: 'defaulters', label: 'Defaulters', icon: TrendingUp },
    { id: 'summary', label: 'EOD summary', icon: Printer },
    { id: 'settings', label: 'Settings', icon: Settings2 },
  ];
  const tabs = isZL ? zlTabs : kamTabs;

  return (
    <div className="min-h-screen" style={{ background: 'var(--paper)' }}>
      <header className="no-print sticky top-0 z-40" style={{ background: 'var(--ink)' }}>
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--gold)' }} />
            <span className="font-display font-bold tracking-wide text-white text-sm sm:text-base">{roster.teamName.toUpperCase()}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-white text-sm font-semibold leading-tight">{myName}</div>
              <div className="text-[11px] leading-tight" style={{ color: 'var(--gold)' }}>{isZL ? 'Zonal Lead' : 'KAM'}</div>
            </div>
            <Avatar name={myName} />
            <button onClick={onSwitchUser} className="p-2 rounded-lg" style={{ color: 'white', opacity: 0.8 }} aria-label="Switch user">
              <LogOut size={17} />
            </button>
          </div>
        </div>
        <div className="max-w-5xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors"
                style={{ background: active ? 'var(--gold)' : 'rgba(255,255,255,0.08)', color: active ? 'var(--ink)' : 'white' }}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {!isZL && tab === 'today' && <KamToday roster={roster} myName={myName} kamSlug={kamSlug} showToast={showToast} />}
        {!isZL && tab === 'history' && <KamHistory myName={myName} kamSlug={kamSlug} />}
        {isZL && tab === 'poa' && <ZlSetPoa roster={roster} myName={myName} showToast={showToast} />}
        {isZL && tab === 'master' && <ZlMasterView roster={roster} />}
        {isZL && tab === 'defaulters' && <ZlDefaulters roster={roster} />}
        {isZL && tab === 'summary' && <ZlSummary roster={roster} showToast={showToast} />}
        {isZL && tab === 'settings' && <ZlSettings roster={roster} setRoster={setRoster} showToast={showToast} />}
      </main>

      <Toast toast={toast} />
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Root App                                                                */
/* ---------------------------------------------------------------------- */

export default function App() {
  const [phase, setPhase] = useState('loading');
  const [roster, setRoster] = useState(null);
  const [myName, setMyName] = useState(null);
  const [pinVerified, setPinVerified] = useState(false);
  const [toast, showToast] = useToast();

  useEffect(() => { init(); }, []);

  async function init() {
    try {
      const r = await sGet(K_ROSTER, true);
      const name = await sGetRaw('my-name', false);
      const pv = await sGetRaw('zl-pin-verified', false);
      setRoster(r);
      setMyName(name);
      setPinVerified(pv === 'true');
      if (!r) setPhase('setup');
      else if (!name || (r.zlName !== name && !r.kams.some((k) => k.name === name))) setPhase('login');
      else if (name === r.zlName && pv !== 'true') setPhase('pin');
      else setPhase('app');
    } catch (e) {
      setPhase('login-error');
    }
  }

  async function handleRosterSaved(r) { setRoster(r); setPhase('login'); }

  async function handlePick(name) {
    await sSet('my-name', name, false);
    setMyName(name);
    if (name === roster.zlName && !pinVerified) setPhase('pin');
    else setPhase('app');
  }

  function handlePinSuccess() {
    sSet('zl-pin-verified', 'true', false);
    setPinVerified(true);
    setPhase('app');
  }

  async function handleSwitchUser() {
    await sDelete('my-name', false);
    await sDelete('zl-pin-verified', false);
    setMyName(null);
    setPinVerified(false);
    setPhase('login');
  }

  return (
    <div className="tc-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;700;800&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        .tc-app {
          --ink: #16233F; --paper: #F4F5F8; --card: #FFFFFF; --border: #E3E5EC;
          --text: #1B2033; --muted: #6B7180; --track: #E7E9EF;
          --gold: #E3A93A; --gold-dark: #B9822B; --gold-bg: #FBEDD2;
          --success: #1E8E5A; --success-bg: #E2F5EC;
          --danger: #C6455A; --danger-bg: #FBE7EA;
          font-family: 'IBM Plex Sans', sans-serif;
          color: var(--text);
        }
        .tc-app .font-display, .tc-app h1, .tc-app h2, .tc-app h3 { font-family: 'Bricolage Grotesque', sans-serif; }
        .tc-app .font-mono, .tc-app input, .tc-app .tc-input { font-family: 'IBM Plex Mono', monospace; }
        .tc-app button, .tc-app select, .tc-app textarea { font-family: 'IBM Plex Sans', sans-serif; }
        .tc-card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; }
        .tc-input { width: 100%; background: var(--paper); border: 1px solid var(--border); border-radius: 9px; padding: 8px 11px; font-size: 14px; color: var(--text); outline: none; }
        .tc-input:focus { border-color: var(--ink); }
        .tc-btn-primary { display: inline-flex; align-items: center; gap: 7px; background: var(--ink); color: white; font-weight: 600; font-size: 14px; padding: 9px 16px; border-radius: 9px; }
        .tc-btn-primary:disabled { opacity: 0.6; }
        .tc-btn-ghost { display: inline-flex; align-items: center; gap: 7px; background: transparent; border: 1px solid var(--border); color: var(--text); font-weight: 600; font-size: 13px; padding: 8px 14px; border-radius: 9px; }
        .tc-person-btn { display: flex; align-items: center; gap: 12px; width: 100%; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 11px 14px; }
        .tc-person-btn:hover { border-color: var(--gold); }
        select.tc-input { -webkit-appearance: none; appearance: none; }
        @media print {
          body * { visibility: hidden; }
          #eod-print-area, #eod-print-area * { visibility: visible; }
          #eod-print-area { position: absolute; left: 0; top: 0; width: 100%; border: none; }
          .no-print { display: none !important; }
        }
      `}</style>

      {phase === 'loading' && <Spinner label="Loading workspace…" />}
      {phase === 'login-error' && (
        <EmptyState icon={AlertTriangle} title="Couldn't load the workspace" sub="Check your connection and reload the artifact." />
      )}
      {phase === 'setup' && <RosterSetup onSaved={handleRosterSaved} showToast={showToast} />}
      {phase === 'login' && roster && <LoginScreen roster={roster} onPick={handlePick} />}
      {phase === 'pin' && roster && <PinGate roster={roster} onSuccess={handlePinSuccess} onBack={handleSwitchUser} />}
      {phase === 'app' && roster && myName && (
        <MainApp roster={roster} setRoster={setRoster} myName={myName} onSwitchUser={handleSwitchUser} />
      )}
      <Toast toast={toast} />
    </div>
  );
}
