"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import { getMess, subscribeAuth } from "../../../lib/auth";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function PaymentsPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [hisab, setHisab] = useState(null);
  const [payments, setPayments] = useState([]);
  const [form, setForm] = useState({ amount: "", method: "cash", txnRef: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const role = useSyncExternalStore(
    subscribeAuth,
    () => getMess()?.role ?? "",
    () => "",
  );
  const isMember = role === "member";

  useEffect(() => {
    let cancelled = false;
    api(`/monthly-hisab?month=${month}`)
      .then(async (data) => {
        if (cancelled) return;
        setHisab(data);
        if (data.id) {
          const rows = await api(`/payments?hisabId=${data.id}`);
          if (!cancelled) setPayments(rows);
        } else if (!cancelled) {
          setPayments([]);
        }
        if (!cancelled) setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month, refresh]);

  async function submit(event) {
    event.preventDefault();
    if (!hisab?.id) return;
    setBusy(true);
    setError("");
    try {
      await api("/payments", {
        method: "POST",
        body: { hisabId: hisab.id, ...form },
      });
      setForm({ amount: "", method: "cash", txnRef: "" });
      setMessage("Payment submitted for manager confirmation.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function payWithBkash() {
    if (!hisab?.id) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const checkout = await api("/gateways/bkash/checkout", {
        method: "POST",
        body: {
          flow: "monthly_hisab",
          hisabId: hisab.id,
          amount: form.amount,
        },
      });
      window.location.assign(checkout.checkoutUrl);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Payments</h2>
          <p className="text-sm text-slate-500">
            Manual submissions and gateway-verified payments remain pending
            until the manager confirms them.
          </p>
        </div>
        <input
          type="month"
          className={`${field} w-auto`}
          value={month}
          max={todayLocal().slice(0, 7)}
          onChange={(event) => setMonth(event.target.value)}
        />
      </section>
      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {message && (
        <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
          {message}
        </p>
      )}
      {hisab?.month !== month ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : hisab.status === "not_generated" ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          The manager has not generated this month’s hisab yet.
        </p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Payment history</h2>
              <Link href="/hisab" className="text-sm text-teal-800 underline">
                View my hisab
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2">Date</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No payment records for this month
                      </td>
                    </tr>
                  ) : (
                    payments.map((payment) => (
                      <tr key={payment.id} className="border-t border-slate-200">
                        <td className="py-2.5">{payment.createdAt}</td>
                        <td>{money(payment.amount)}</td>
                        <td className="capitalize">{payment.method}</td>
                        <td>{payment.txnRef || "—"}</td>
                        <td className="capitalize">
                          {payment.status}
                          {payment.gatewayStatus === "initiated" && (
                            <span className="block text-xs normal-case text-amber-800">
                              bKash checkout processing
                            </span>
                          )}
                          {payment.gatewayStatus === "verified" && (
                            <span className="block text-xs normal-case text-teal-800">
                              bKash verified · awaiting manager confirmation
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
          {hisab.status === "open" ? (
            <form
              onSubmit={submit}
              className="max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <h2 className="font-semibold">Submit a payment</h2>
              <label className="block text-xs text-slate-600">
                Amount (৳)
                <input
                  className={`${field} mt-1`}
                  type="number"
                  min="0.01"
                  max="10000000"
                  step="0.01"
                  required
                  value={form.amount}
                  onChange={(event) =>
                    setForm({ ...form, amount: event.target.value })
                  }
                />
              </label>
              <label className="block text-xs text-slate-600">
                Method
                <select
                  className={`${field} mt-1`}
                  value={form.method}
                  onChange={(event) =>
                    setForm({ ...form, method: event.target.value })
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                </select>
              </label>
              {form.method !== "cash" && (
                <label className="block text-xs text-slate-600">
                  Transaction reference
                  <input
                    className={`${field} mt-1`}
                    maxLength={100}
                    required
                    value={form.txnRef}
                    onChange={(event) =>
                      setForm({ ...form, txnRef: event.target.value })
                    }
                  />
                </label>
              )}
              <button
                disabled={busy}
                className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Submitting…" : "Submit for confirmation"}
              </button>
              {isMember && form.method === "bkash" && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={payWithBkash}
                    disabled={busy}
                    className="rounded-lg border border-pink-600 px-5 py-2.5 text-sm font-semibold text-pink-700 disabled:opacity-50"
                  >
                    {busy ? "Opening bKash…" : "Pay online with bKash sandbox"}
                  </button>
                  <p className="text-xs text-slate-500">
                    bKash confirms the transaction; your manager still confirms
                    it in the monthly hisab.
                  </p>
                </div>
              )}
              {isMember && form.method === "nagad" && (
                <p className="text-xs text-slate-500">
                  Nagad online checkout is deferred until its official
                  integration documentation is available. You can still submit
                  a Nagad transaction reference for manager review.
                </p>
              )}
            </form>
          ) : (
            <p className="text-sm text-slate-500">
              This month is finalized; new payments are locked.
            </p>
          )}
        </>
      )}
    </div>
  );
}
