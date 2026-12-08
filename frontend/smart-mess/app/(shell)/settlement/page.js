"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../../../lib/api";
import { authSnapshot, getMess, subscribeAuth } from "../../../lib/auth";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function SettlementPage() {
  const authState = useSyncExternalStore(
    subscribeAuth,
    authSnapshot,
    () => null,
  );
  const isManager = authState !== null && getMess()?.role === "manager";
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [hisab, setHisab] = useState(null);
  const [settlementState, setSettlementState] = useState({
    settlements: [],
    hasOutstandingBalance: false,
  });
  const [loadedMonth, setLoadedMonth] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api(`/monthly-hisab?month=${month}`);
        const state =
          data.id && data.status === "finalized"
            ? await api(`/settlements?hisabId=${data.id}`)
            : { settlements: [], hasOutstandingBalance: false };
        if (!cancelled) {
          setHisab(data);
          setSettlementState(state);
          setError("");
          setLoadedMonth(month);
        }
      } catch (err) {
        if (!cancelled) {
          setHisab(null);
          setSettlementState({
            settlements: [],
            hasOutstandingBalance: false,
          });
          setError(err.message);
          setLoadedMonth(month);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [month]);

  async function generate() {
    if (!hisab?.id) return;
    setBusy(true);
    setError("");
    try {
      setSettlementState(
        await api("/settlements/generate", {
          method: "POST",
          body: { hisabId: hisab.id },
        }),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(id) {
    setBusy(true);
    setError("");
    try {
      await api(`/settlements/${id}/paid`, { method: "PATCH" });
      setSettlementState((state) => ({
        ...state,
        settlements: state.settlements.map((row) =>
          row.id === id ? { ...row, isPaid: true } : row,
        ),
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const { settlements, hasOutstandingBalance } = settlementState;

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Settle monthly balances</h2>
          <p className="text-sm text-slate-500">
            See who pays whom after the monthly hisab is finalized.
          </p>
        </div>
        <input
          type="month"
          className={field}
          value={month}
          max={todayLocal().slice(0, 7)}
          onChange={(event) => setMonth(event.target.value)}
        />
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {loadedMonth !== month ? (
        <p className="text-sm text-slate-500">Loading monthly hisab…</p>
      ) : error ? null : hisab.status === "not_generated" ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          Generate this month’s hisab before creating settlements.
        </p>
      ) : hisab.status !== "finalized" ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          Settlements are available after the manager finalizes this month’s
          hisab.
        </p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Suggested transfers</h2>
                <p className="text-xs text-slate-500">
                  Positive balances pay the listed member with a credit.
                </p>
              </div>
              {isManager && !settlements.length && hasOutstandingBalance && (
                <button
                  onClick={generate}
                  disabled={busy}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Working…" : "Generate settlements"}
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2">From</th>
                    <th>To</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {!settlements.length ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        {hasOutstandingBalance
                          ? isManager
                            ? "Generate transfers to settle the balances."
                            : "The manager has not generated settlement transfers yet."
                          : "No transfers needed; all member balances are settled."}
                      </td>
                    </tr>
                  ) : (
                    settlements.map((settlement) => (
                      <tr
                        key={settlement.id}
                        className="border-t border-slate-200"
                      >
                        <td className="py-2.5">{settlement.fromName}</td>
                        <td>{settlement.toName}</td>
                        <td>{money(settlement.amount)}</td>
                        <td className="capitalize">
                          {settlement.isPaid ? "Paid" : "Due"}
                        </td>
                        <td className="text-right">
                          {isManager && !settlement.isPaid && (
                            <button
                              onClick={() => markPaid(settlement.id)}
                              disabled={busy}
                              className="text-xs font-semibold text-teal-800 disabled:opacity-50"
                            >
                              Mark paid
                            </button>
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
