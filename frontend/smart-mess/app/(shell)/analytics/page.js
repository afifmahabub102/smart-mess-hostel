"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const currentMonthDhaka = () => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year").value;
  const month = parts.find((part) => part.type === "month").value;
  return `${year}-${month}`;
};

const shiftMonth = (month, offset) => {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
};

const money = (amount) =>
  `৳${Number(amount || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

export default function AnalyticsPage() {
  const [months, setMonths] = useState([]);
  const [error, setError] = useState("");
  const currentMonth = currentMonthDhaka();

  useEffect(() => {
    let cancelled = false;
    const ranges = Array.from({ length: 6 }, (_, index) =>
      shiftMonth(currentMonth, index - 5),
    );
    Promise.all(
      ranges.map(async (month) => ({
        month,
        report: await api(`/monthly-hisab?month=${month}`),
      })),
    )
      .then((results) => {
        if (!cancelled) {
          setMonths(results);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [currentMonth]);

  const current = months.find((item) => item.month === currentMonth)?.report;
  const maxSpend = Math.max(
    1,
    ...months.map(
      ({ report }) =>
        Number(report.totalBazar || 0) + Number(report.totalExpense || 0),
    ),
  );
  const maxMeals = Math.max(
    1,
    ...months.map(({ report }) => Number(report.totalMeals || 0)),
  );
  const currentMembers = current?.members ?? [];
  const highestBalance = [...currentMembers]
    .filter((member) => Number(member.balance) > 0)
    .sort((a, b) => Number(b.balance) - Number(a.balance))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-indigo-900 to-teal-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-medium text-indigo-100">Manager reports</p>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
          Mess analytics
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-indigo-50">
          Compare spending, meals and member balances over the last six months.
          Figures are calculated from your monthly hisab records.
        </p>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!months.length && !error && (
        <p className="text-sm text-slate-500">Loading monthly analytics…</p>
      )}
      {current && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Bazar this month", money(current.totalBazar)],
              ["Other expenses", money(current.totalExpense)],
              ["Total meals", Number(current.totalMeals || 0).toLocaleString()],
              ["Current meal rate", money(current.mealRate)],
            ].map(([label, value]) => (
              <article key={label} className={card}>
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                <p className="mt-1 text-xs capitalize text-slate-500">
                  {current.status === "preview" ? "Live estimate" : current.status}
                </p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <article className={card}>
              <div className="mb-5">
                <h3 className="font-semibold">Monthly spending</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Bazar and shared expenses combined.
                </p>
              </div>
              <div className="space-y-4">
                {months.map(({ month, report }) => {
                  const bazar = Number(report.totalBazar || 0);
                  const expenses = Number(report.totalExpense || 0);
                  const total = bazar + expenses;
                  return (
                    <div key={month}>
                      <div className="mb-1 flex justify-between gap-3 text-xs">
                        <span className="font-medium text-slate-700">{month}</span>
                        <span className="text-slate-600">{money(total)}</span>
                      </div>
                      <div
                        className="flex h-3 overflow-hidden rounded-full bg-slate-100"
                        aria-label={`${month} spending: ${money(total)}`}
                      >
                        <div
                          className="h-full bg-teal-600"
                          style={{ width: `${(bazar / maxSpend) * 100}%` }}
                        />
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${(expenses / maxSpend) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex gap-4 text-xs text-slate-500">
                <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-teal-600" />Bazar</span>
                <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />Expenses</span>
              </div>
            </article>

            <article className={card}>
              <div className="mb-5">
                <h3 className="font-semibold">Meals served</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Monthly meal count from the hisab calculation.
                </p>
              </div>
              <div className="space-y-4">
                {months.map(({ month, report }) => {
                  const meals = Number(report.totalMeals || 0);
                  return (
                    <div key={month}>
                      <div className="mb-1 flex justify-between gap-3 text-xs">
                        <span className="font-medium text-slate-700">{month}</span>
                        <span className="text-slate-600">
                          {meals.toLocaleString()} meals
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${(meals / maxMeals) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-5 text-xs text-slate-500">
                Month bars show recorded totals; an open month may be a live
                estimate.
              </p>
            </article>
          </section>

          <section className={card}>
            <div className="mb-4">
              <h3 className="font-semibold">Members with an outstanding balance</h3>
              <p className="mt-1 text-sm text-slate-500">
                Top balances in {currentMonth}; only positive amounts are shown.
              </p>
            </div>
            {highestBalance.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="py-2">Member</th>
                      <th>Meals</th>
                      <th>Contribution / paid</th>
                      <th className="text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {highestBalance.map((member) => (
                      <tr
                        key={member.userId}
                        className="border-t border-slate-100"
                      >
                        <td className="py-3 font-medium">{member.name}</td>
                        <td>{member.meals}</td>
                        <td>{money(member.paid)}</td>
                        <td className="text-right font-semibold text-amber-800">
                          {money(member.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
                No outstanding member balances in the current hisab.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
