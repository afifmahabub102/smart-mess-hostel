"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function MonthlyHisabPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [hisab, setHisab] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/monthly-hisab?month=${month}`)
      .then((data) => {
        if (cancelled) return;
        setHisab(data);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      setHisab(
        await api("/monthly-hisab/generate", {
          method: "POST",
          body: { month },
        }),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function finalize() {
    if (!hisab?.id || !window.confirm("Finalize this month? It cannot be reopened.")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/monthly-hisab/${hisab.id}/finalize`, { method: "POST" });
      setHisab(await api(`/monthly-hisab?month=${month}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = hisab?.members ?? [];
  const canFinalize =
    hisab?.month === month &&
    hisab?.status === "open" &&
    month < todayLocal().slice(0, 7);
  const currentHisab = hisab?.month === month ? hisab : null;

  function printReport() {
    const previousTitle = document.title;
    document.title = `Smart-Mess-Monthly-Hisab-${month}`;
    window.addEventListener(
      "afterprint",
      () => {
        document.title = previousTitle;
      },
      { once: true },
    );
    window.print();
  }

  return (
    <div className="hisab-report space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Monthly calculation</h2>
          <p className="text-sm text-slate-500">
            Meal rate is shared monthly cost divided by meals. Purchase payers
            receive contribution credit.
          </p>
          <p className="hidden text-sm font-medium print:block">{month}</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <input
            type="month"
            className={field}
            value={month}
            max={todayLocal().slice(0, 7)}
            onChange={(event) => setMonth(event.target.value)}
          />
          {currentHisab?.status !== "finalized" && (
            <button
              onClick={generate}
              disabled={busy}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Working…" : "Generate / refresh"}
            </button>
          )}
          {currentHisab && (
            <button
              onClick={printReport}
              className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800"
            >
              Print / Save PDF
            </button>
          )}
        </div>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!currentHisab ? (
        <p className="text-sm text-slate-500">Loading monthly hisab…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Bazar", hisab.totalBazar],
              ["Other expenses", hisab.totalExpense],
              ["Total meals", hisab.totalMeals],
              ["Meal rate", money(hisab.mealRate)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-teal-800">
                  {label === "Total meals" ? value : typeof value === "number" ? money(value) : value}
                </p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Member balances</h2>
                <p className="text-xs text-slate-500">
                  Positive balance means due; negative means credit.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize">
                {currentHisab.status}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2">Member</th>
                    <th>Meals</th>
                    <th>Cost</th>
                    <th>Contributions / paid</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No members or meals for this month
                      </td>
                    </tr>
                  ) : (
                    rows.map((member) => (
                      <tr
                        key={member.userId}
                        className="border-t border-slate-200"
                      >
                        <td className="py-2.5">{member.name}</td>
                        <td>{member.meals}</td>
                        <td>{money(member.cost)}</td>
                        <td>{money(member.paid)}</td>
                        <td
                          className={
                            member.balance > 0
                              ? "font-semibold text-red-700"
                              : "font-semibold text-teal-700"
                          }
                        >
                          {money(member.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {currentHisab.status === "preview" && (
              <p className="mt-3 text-sm text-amber-800">
                Preview only. Generate the month to save its editable snapshot.
              </p>
            )}
            {currentHisab.status === "open" && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={finalize}
                  disabled={busy || !canFinalize}
                  className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 disabled:opacity-40 print:hidden"
                >
                  Finalize month
                </button>
                {!canFinalize && (
                  <span className="text-xs text-slate-500">
                    A month can be finalized after it ends and all pending
                    payments are resolved.
                  </span>
                )}
              </div>
            )}
            {currentHisab.status === "finalized" && currentHisab.finalizedAt && (
              <p className="mt-3 text-xs text-slate-500">
                Finalized at {hisab.finalizedAt}
              </p>
            )}
          </section>
          {currentHisab.id && (
            <Link
              href={`/collect?month=${month}`}
              className="inline-block text-sm font-semibold text-teal-800 underline print:hidden"
            >
              Open payment collection
            </Link>
          )}
        </>
      )}
    </div>
  );
}
