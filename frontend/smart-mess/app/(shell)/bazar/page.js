"use client";
import { useEffect, useState } from "react";
import { api, apiBlob } from "../../../lib/api";

const UNITS = ["kg", "g", "L", "ml", "pcs", "dz", "pack"];
const MAX_BYTES = 2 * 1024 * 1024;
const blank = () => ({ name: "", quantity: "", unit: "kg", price: "" });
const money = (n) => `৳${Number(n).toLocaleString("en-US")}`;
const todayLocal = () => new Date().toLocaleDateString("en-CA");
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600";

export default function BazarPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [members, setMembers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [monthTotal, setMonthTotal] = useState(0);
  const [tick, setTick] = useState(0);
  const [date, setDate] = useState(() => todayLocal());
  const [boughtBy, setBoughtBy] = useState("");
  const [items, setItems] = useState([blank()]);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api("/bazar/members")
      .then((d) => {
        if (cancelled) return;
        setMembers(d);
        setBoughtBy((prev) => prev || String(d[0]?.id ?? ""));
      })
      .catch((e) => {
        if (!cancelled)
          setError(`${e.message}. Only managers can open this page.`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api(`/bazar?month=${month}`)
      .then((d) => {
        if (cancelled) return;
        setEntries(d.entries);
        setMonthTotal(d.monthTotal);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month, tick]);

  const total = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
  const setItem = (i, k, v) =>
    setItems(items.map((it, idx) => (idx === i ? { ...it, [k]: v } : it)));

  function pickFile(e) {
    const f = e.target.files[0] || null;
    if (f && f.size > MAX_BYTES) {
      setError("Receipt must be 2 MB or smaller");
      setFileKey((k) => k + 1);
      setFile(null);
      return;
    }
    setError("");
    setFile(f);
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    const fd = new FormData();
    fd.append("date", date);
    fd.append("boughtBy", boughtBy);
    fd.append(
      "items",
      JSON.stringify(
        items.map((i) => ({
          name: i.name.trim(),
          quantity: Number(i.quantity),
          unit: i.unit,
          price: Number(i.price),
        })),
      ),
    );
    if (file) fd.append("receipt", file);
    setBusy(true);
    try {
      await api("/bazar", { method: "POST", body: fd });
      setItems([blank()]);
      setFile(null);
      setFileKey((k) => k + 1);
      setMsg("Bazar entry saved");
      setTick((t) => t + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openReceipt(id) {
    const w = window.open("", "_blank");
    try {
      const blob = await apiBlob(`/receipts/${id}`);
      const url = URL.createObjectURL(blob);
      if (w) w.location.href = url;
      else window.location.assign(url);
    } catch (err) {
      if (w) w.close();
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this bazar entry and its receipt?")) return;
    setError("");
    try {
      await api(`/bazar/${id}`, { method: "DELETE" });
      setTick((t) => t + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <form
        onSubmit={submit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h2 className="font-semibold">New bazar entry</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-600">
            Date
            <input
              type="date"
              max={todayLocal()}
              className={`${field} mt-1`}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          <label className="text-xs text-slate-600">
            Bazar by
            <select
              className={`${field} mt-1`}
              value={boughtBy}
              onChange={(e) => setBoughtBy(e.target.value)}
              required
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-[3fr_1.3fr_1.2fr_1.5fr_auto] gap-2 text-xs text-slate-500">
            <span>Item</span>
            <span>Qty</span>
            <span>Unit</span>
            <span>Price (৳)</span>
            <span />
          </div>
          {items.map((it, i) => (
            <div
              key={i}
              className="grid grid-cols-[3fr_1.3fr_1.2fr_1.5fr_auto] gap-2"
            >
              <input
                className={field}
                placeholder="Chal"
                value={it.name}
                onChange={(e) => setItem(i, "name", e.target.value)}
                required
              />
              <input
                className={field}
                type="number"
                min="0"
                step="any"
                value={it.quantity}
                onChange={(e) => setItem(i, "quantity", e.target.value)}
                required
              />
              <select
                className={field}
                value={it.unit}
                onChange={(e) => setItem(i, "unit", e.target.value)}
              >
                {UNITS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <input
                className={field}
                type="number"
                min="0"
                step="any"
                value={it.price}
                onChange={(e) => setItem(i, "price", e.target.value)}
                required
              />
              <button
                type="button"
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
                className="px-2 text-slate-400 hover:text-red-700 disabled:opacity-30"
                aria-label="Remove item"
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setItems([...items, blank()])}
            className="text-sm font-semibold text-teal-700"
          >
            + Add item
          </button>
        </div>

        <label className="block rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
          Receipt (JPG, PNG or PDF, up to 2 MB)
          <input
            key={fileKey}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={pickFile}
            className="mt-2 block w-full text-xs"
          />
        </label>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-bold">
          <span>Total</span>
          <span>{money(total)}</span>
        </div>
        {error && (
          <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        {msg && (
          <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
            {msg}
          </p>
        )}
        <button
          disabled={busy || !boughtBy}
          className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Submit"}
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Recent entries</h2>
            <p className="text-xs text-slate-500">
              Month total: <b>{money(monthTotal)}</b>
            </p>
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className={`${field} w-40`}
          />
        </div>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2">Date</th>
              <th>By</th>
              <th>Total</th>
              <th>Receipt</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No entries this month
                </td>
              </tr>
            )}
            {entries.map((en) => (
              <tr key={en.id} className="border-t border-slate-200">
                <td className="py-2.5">{en.date}</td>
                <td>{en.boughtBy}</td>
                <td>{money(en.total)}</td>
                <td>
                  {en.receiptId ? (
                    <button
                      onClick={() => openReceipt(en.receiptId)}
                      className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800"
                    >
                      Attached · View
                    </button>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      Missing
                    </span>
                  )}
                </td>
                <td className="text-right">
                  <button
                    onClick={() => remove(en.id)}
                    className="text-xs font-semibold text-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
