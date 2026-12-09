"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function CollectPaymentsPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [hisab, setHisab] = useState(null);
  const [payments, setPayments] = useState([]);
  const [form, setForm] = useState({
    userId: "",
    amount: "",
    method: "cash",
    txnRef: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api(`/monthly-hisab?month=${month}`)
      .then(async (data) => {
        if (cancelled) return;
        setHisab(data);
        if (data.id) {
          const rows = await api(`/payments?hisabId=${data.id}`);
          if (cancelled) return;
          setPayments(rows);
          setForm((prev) => {
            const stillIncluded = data.members.some(
              (member) => String(member.userId) === prev.userId,
            );
            return {
              ...prev,
              userId: stillIncluded
                ? prev.userId
                : String(data.members[0]?.userId ?? ""),
            };
          });
        } else {
          setPayments([]);
        }
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month, refresh]);

  async function record(event) {
    event.preventDefault();
    if (!hisab?.id) return;
    setBusy(true);
    setError("");
    try {
      await api("/payments", {
        method: "POST",
        body: { hisabId: hisab.id, ...form },
      });
      setForm({ ...form, amount: "", txnRef: "" });
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(id, status) {
    setError("");
    try {
      await api(`/payments/${id}/status`, {
        method: "PATCH",
        body: { status },
      });
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Collect payments</h2>
          <p className="text-sm text-slate-500">
            Manager-recorded payments are confirmed immediately.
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
      {hisab?.month !== month ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : !hisab.id ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-600">
            Generate this month’s hisab before recording payments.
          </p>
          <Link
            href={`/monthly-hisab?month=${month}`}
            className="mt-2 inline-block text-sm font-semibold text-teal-800 underline"
          >
            Open monthly hisab
          </Link>
        </section>
      ) : (
        <>
          {hisab.status === "open" && (
            <form
              onSubmit={record}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <label className="text-xs text-slate-600">
                Member
                <select
                  className={`${field} mt-1`}
                  required
                  value={form.userId}
                  onChange={(event) =>
                    setForm({ ...form, userId: event.target.value })
                  }
                >
                  {hisab.members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name} · due {money(member.balance)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-slate-600">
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
              <label className="text-xs text-slate-600">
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
              <label className="text-xs text-slate-600">
                Transaction reference
                <input
                  className={`${field} mt-1`}
                  maxLength={100}
                  value={form.txnRef}
                  onChange={(event) =>
                    setForm({ ...form, txnRef: event.target.value })
                  }
                />
              </label>
              <button
                disabled={busy || !form.userId}
                className="self-end rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Saving…" : "Record confirmed payment"}
              </button>
            </form>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Payment records</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2">Member</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No payments recorded
                      </td>
                    </tr>
                  ) : (
                    payments.map((payment) => (
                      <tr key={payment.id} className="border-t border-slate-200">
                        <td className="py-2.5">{payment.name}</td>
                        <td>{money(payment.amount)}</td>
                        <td className="capitalize">{payment.method}</td>
                        <td>
                          {payment.txnRef || "—"}
                          {payment.gatewayStatus === "initiated" && (
                            <span className="block text-xs text-amber-800">
                              bKash checkout pending; wait for its callback
                            </span>
                          )}
                          {payment.gatewayStatus === "verified" && (
                            <span className="block text-xs text-teal-800">
                              bKash verified; refund before marking failed
                            </span>
                          )}
                        </td>
                        <td className="capitalize">{payment.status}</td>
                        <td className="text-right">
                          {hisab.status === "open" &&
                            payment.status === "pending" &&
                            payment.gatewayStatus === "initiated" && (
                              <span className="text-xs text-slate-500">
                                Awaiting bKash
                              </span>
                            )}
                          {hisab.status === "open" &&
                            payment.status === "pending" &&
                            payment.gatewayStatus !== "initiated" && (
                              <span className="inline-flex gap-2">
                                <button
                                  onClick={() =>
                                    updateStatus(payment.id, "confirmed")
                                  }
                                  className="text-xs font-semibold text-teal-800"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() =>
                                    updateStatus(payment.id, "failed")
                                  }
                                  className="text-xs font-semibold text-red-700"
                                >
                                  Mark failed
                                </button>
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
        </>
      )}
    </div>
  );
}
