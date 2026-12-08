"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function MyHisabPage() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [hisab, setHisab] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/monthly-hisab?month=${month}`)
      .then((data) => {
        if (!cancelled) {
          setHisab(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const member = hisab?.members?.[0];

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">My monthly hisab</h2>
          <p className="text-sm text-slate-500">
            Purchase contributions and confirmed payments reduce your balance.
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
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {hisab?.month !== month ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : hisab.status === "not_generated" ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          The manager has not generated this month’s hisab yet.
        </p>
      ) : !member ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          You do not have a record in this month’s hisab.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Meals", member.meals],
            ["Meal cost", money(member.cost)],
            ["Contribution / paid", money(member.paid)],
            ["Balance", money(member.balance)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-bold text-teal-800">{value}</p>
            </div>
          ))}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-2 lg:col-span-4">
            <p className="text-sm">
              {member.balance > 0
                ? `You have ৳${money(member.balance).slice(1)} due.`
                : member.balance < 0
                  ? `You have a ৳${money(Math.abs(member.balance)).slice(1)} credit.`
                  : "Your balance is settled."}
            </p>
            <p className="mt-1 text-xs capitalize text-slate-500">
              Hisab status: {hisab.status}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
