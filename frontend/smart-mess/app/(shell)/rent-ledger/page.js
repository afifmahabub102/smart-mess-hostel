"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const todayDhaka = () => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type) => parts.find((value) => value.type === type).value;
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function RentLedgerPage() {
  const [month, setMonth] = useState(() => todayDhaka().slice(0, 7));
  const [loadedMonth, setLoadedMonth] = useState(null);
  const [dues, setDues] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/my-hostel/ledger?month=${month}`)
      .then((data) => {
        if (!cancelled) {
          setDues(data.dues);
          setError("");
          setLoadedMonth(month);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDues([]);
          setError(err.message);
          setLoadedMonth(month);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const totals = dues.reduce(
    (result, due) => ({
      billed: result.billed + due.amount,
      confirmed: result.confirmed + due.confirmedAmount,
      remaining: result.remaining + due.remainingAmount,
    }),
    { billed: 0, confirmed: 0, remaining: 0 },
  );

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Hostel rent transparency</h2>
          <p className="text-sm text-slate-500">
            All active members can review the rent ledger. Transaction
            references and receipts are private to the payer and hostel manager.
          </p>
        </div>
        <input
          type="month"
          className={field}
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}

      {loadedMonth !== month ? (
        <p className="text-sm text-slate-500">Loading rent ledger…</p>
      ) : error ? null : (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            {[
              ["Billed", money(totals.billed)],
              ["Confirmed payments", money(totals.confirmed)],
              ["Still outstanding", money(totals.remaining)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </section>

          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2">Member</th>
                  <th>Seat</th>
                  <th>Billed</th>
                  <th>Confirmed</th>
                  <th>Pending</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>Latest confirmation</th>
                </tr>
              </thead>
              <tbody>
                {dues.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-400">
                      No rent records for {month}.
                    </td>
                  </tr>
                ) : (
                  dues.map((due) => (
                    <tr key={due.id} className="border-t border-slate-200">
                      <td className="py-2.5">{due.userName}</td>
                      <td>
                        {due.roomNo}-{due.seatLabel}
                      </td>
                      <td>{money(due.amount)}</td>
                      <td>{money(due.confirmedAmount)}</td>
                      <td>{money(due.pendingAmount)}</td>
                      <td>{money(due.remainingAmount)}</td>
                      <td className="capitalize">
                        {due.legacyPaid ? "paid (previous record)" : due.status}
                      </td>
                      <td className="whitespace-nowrap">
                        {due.confirmedBy
                          ? `${due.confirmedBy} · ${due.confirmedAt}`
                          : due.legacyPaid
                            ? "Previous record"
                            : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
