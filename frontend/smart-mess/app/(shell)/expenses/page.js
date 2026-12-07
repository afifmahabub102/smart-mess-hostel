"use client";
import { useEffect, useState } from "react";
import { api, apiBlob } from "../../../lib/api";

const MAX_BYTES = 2 * 1024 * 1024;
const money = (n) => `৳${Number(n).toLocaleString("en-US")}`;
const todayLocal = () => new Date().toLocaleDateString("en-CA");
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600";

export default function ExpensesPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [data, setData] = useState(null);
  const [tick, setTick] = useState(0);
  const [form, setForm] = useState({
    date: todayLocal(),
    category: "Gas",
    amount: "",
    note: "",
  });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    let cancelled = false;
    api(`/expenses?month=${month}`)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month, tick]);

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
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append("receipt", file);
    setBusy(true);
    try {
      await api("/expenses", { method: "POST", body: fd });
      setForm({ ...form, amount: "", note: "" });
      setFile(null);
      setFileKey((k) => k + 1);
      setMsg("Expense added");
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
      else window.open(url, "_self");
    } catch (err) {
      if (w) w.close();
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this expense and its receipt?")) return;
    setError("");
    try {
      await api(`/expenses/${id}`, { method: "DELETE" });
      setTick((t) => t + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  const categories = data?.categories ?? [
    "Gas",
    "Utility",
    "Cook salary",
    "Cleaning",
    "Other",
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Other expenses</p>
          <p className="text-3xl font-bold text-teal-700">
            {money(data?.total ?? 0)}
          </p>
          <p className="text-xs text-slate-500">this month</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Entries</p>
          <p className="text-3xl font-bold">{data?.count ?? 0}</p>
          <p className="text-xs text-slate-500">gas, utility, salary</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Receipts</p>
          <p className="text-3xl font-bold text-amber-700">
            {data?.withReceipt ?? 0} of {data?.count ?? 0}
          </p>
          <p className="text-xs text-slate-500">attached</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
        <form
          onSubmit={submit}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <h2 className="font-semibold">New expense</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-slate-600">
              Date
              <input
                type="date"
                max={todayLocal()}
                className={`${field} mt-1`}
                value={form.date}
                onChange={set("date")}
                required
              />
            </label>
            <label className="text-xs text-slate-600">
              Category
              <select
                className={`${field} mt-1`}
                value={form.category}
                onChange={set("category")}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-600">
              Amount (৳)
              <input
                type="number"
                min="0"
                step="any"
                className={`${field} mt-1`}
                value={form.amount}
                onChange={set("amount")}
                required
              />
            </label>
            <label className="text-xs text-slate-600">
              Note
              <input
                className={`${field} mt-1`}
                maxLength={255}
                value={form.note}
                onChange={set("note")}
                placeholder="Gas cylinder"
              />
            </label>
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
            disabled={busy}
            className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Saving…" : "Add expense"}
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Recent expenses</h2>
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
                <th>Category</th>
                <th>Amount</th>
                <th>Receipt</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.expenses ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No expenses this month
                  </td>
                </tr>
              )}
              {(data?.expenses ?? []).map((ex) => (
                <tr key={ex.id} className="border-t border-slate-200">
                  <td className="py-2.5">{ex.date}</td>
                  <td>{ex.category}</td>
                  <td>{money(ex.amount)}</td>
                  <td>
                    {ex.receiptId ? (
                      <button
                        onClick={() => openReceipt(ex.receiptId)}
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
                      onClick={() => remove(ex.id)}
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
    </div>
  );
}
