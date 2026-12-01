'use client';
import { useEffect, useState } from 'react';
import { api } from '../../../lib/api';

const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const hourLabel = (h) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

function Toggle({ on, disabled, onClick }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            aria-pressed={on}
            className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-teal-700' : 'bg-slate-400'} ${disabled ? 'opacity-50' : ''}`}
        >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-5' : 'left-0.5'}`} />
        </button>
    );
}

export default function MealPage() {
    const [view, setView] = useState(() => {
        const n = new Date();
        return { y: n.getFullYear(), m: n.getMonth() };
    });
    const [result, setResult] = useState(null);
    const [selected, setSelected] = useState(null);
    const [edits, setEdits] = useState({});
    const [skew, setSkew] = useState(0);
    const [nowMs, setNowMs] = useState(0);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState('');
    const [error, setError] = useState('');

    const key = `${view.y}-${pad(view.m + 1)}`;
    const lastDay = new Date(view.y, view.m + 1, 0).getDate();

    useEffect(() => {
        let cancelled = false;
        api(`/meals?from=${key}-01&to=${key}-${pad(lastDay)}`)
            .then((d) => {
                if (cancelled) return;
                const s = Date.parse(d.serverNow) - Date.now();
                setSkew(s);
                setNowMs(Date.now() + s);
                setResult({ key, days: d.days, cutoffHour: d.cutoffHour });
            })
            .catch((e) => {
                if (!cancelled) setError(e.message);
            });
        return () => {
            cancelled = true;
        };
    }, [key, lastDay]);

    useEffect(() => {
        const id = setInterval(() => setNowMs(Date.now() + skew), 30000);
        return () => clearInterval(id);
    }, [skew]);

    const loading = !result || result.key !== key;
    const days = loading ? [] : result.days;
    const cutoffHour = result?.cutoffHour ?? 21;
    const byDate = new Map(days.map((d) => [d.date, d]));
    const lockedNow = (d) => nowMs >= Date.parse(d.cutoff);

    const selDate = selected && byDate.has(selected) ? selected : (days.find((d) => !lockedNow(d)) ?? days[0])?.date;
    const day = selDate ? byDate.get(selDate) : null;
    const locked = day ? lockedNow(day) : true;
    const draft = day ? (edits[day.date] ?? { breakfast: day.breakfast, lunch: day.lunch, dinner: day.dinner }) : null;
    const dirty = !!(day && edits[day.date]);
    const onCount = draft ? MEALS.filter(([k]) => draft[k]).length : 0;

    const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
    const msLeft = day && !locked ? Date.parse(day.cutoff) - nowMs : 0;
    const hLeft = Math.floor(msLeft / 3600000);
    const mLeft = Math.floor((msLeft % 3600000) / 60000);

    const shift = (n) =>
        setView((v) => {
            const t = v.m + n;
            return { y: v.y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
        });

    function toggle(k) {
        if (locked || !day) return;
        setEdits({ ...edits, [day.date]: { ...draft, [k]: !draft[k] } });
        setMsg('');
    }

    async function save() {
        setSaving(true);
        setError('');
        setMsg('');
        try {
            const r = await api(`/meals/${day.date}`, { method: 'PUT', body: draft });
            setResult((prev) => ({
                ...prev,
                days: prev.days.map((d) =>
                    d.date === r.date ? { ...d, breakfast: r.breakfast, lunch: r.lunch, dinner: r.dinner, isDefault: false } : d
                ),
            }));
            setEdits((prev) => {
                const next = { ...prev };
                delete next[r.date];
                return next;
            });
            setMsg('Saved');
        } catch (e) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    }

    const title = day
        ? new Date(`${day.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
        : '';

    return (
        <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">{MONTHS[view.m]} {view.y}</h2>
                    <div className="flex gap-2">
                        <button onClick={() => shift(-1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm">‹</button>
                        <button onClick={() => shift(1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm">›</button>
                    </div>
                </div>
                <div className={`grid grid-cols-7 gap-1.5 text-center ${loading ? 'opacity-50' : ''}`}>
                    {WEEK.map((w, i) => (
                        <div key={i} className="text-xs text-slate-500">{w}</div>
                    ))}
                    {Array.from({ length: offset }).map((_, i) => <div key={`b${i}`} />)}
                    {Array.from({ length: lastDay }, (_, i) => i + 1).map((n) => {
                        const date = `${key}-${pad(n)}`;
                        const d = byDate.get(date);
                        const isLocked = d ? lockedNow(d) : true;
                        const isSel = date === selDate;
                        return (
                            <button
                                key={date}
                                disabled={!d}
                                onClick={() => { setSelected(date); setMsg(''); setError(''); }}
                                className={`rounded-lg py-2.5 text-sm ${isSel ? 'bg-teal-700 text-white' : isLocked ? 'bg-slate-100 text-slate-400' : 'bg-teal-50 text-slate-900 hover:bg-teal-100'
                                    }`}
                            >
                                {n}
                            </button>
                        );
                    })}
                </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4">
                {!day ? (
                    <p className="text-sm text-slate-500">{error || 'Loading…'}</p>
                ) : (
                    <>
                        <h2 className="mb-2 font-semibold">{title}</h2>
                        {MEALS.map(([k, label]) => (
                            <div key={k} className="flex items-center justify-between border-b border-slate-200 py-3">
                                <span>{label}</span>
                                <Toggle on={draft[k]} disabled={locked} onClick={() => toggle(k)} />
                            </div>
                        ))}
                        <p className="mt-3 text-sm text-slate-500">
                            {onCount} of 3 meals on{day.isDefault && !dirty ? ' (default, not changed yet)' : ''}
                        </p>
                        <p className={`my-3 rounded-lg p-3 text-sm ${locked ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                            {locked
                                ? `Locked. The ${hourLabel(cutoffHour)} cutoff has passed.`
                                : msLeft < 86400000
                                    ? `Locks in ${hLeft}h ${mLeft}m (${hourLabel(cutoffHour)})`
                                    : `You can edit until ${hourLabel(cutoffHour)} the night before.`}
                        </p>
                        {error && <p className="mb-3 rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>}
                        {msg && <p className="mb-3 rounded-lg bg-teal-100 p-3 text-sm text-teal-900">{msg}</p>}
                        <button
                            onClick={save}
                            disabled={locked || !dirty || saving}
                            className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            {saving ? 'Saving…' : 'Save'}
                        </button>
                    </>
                )}
            </section>
        </div>
    );
}