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

export default function BazarPlannerPage() {
  const [month, setMonth] = useState(() => todayDhaka().slice(0, 7));
  const [loadedMonth, setLoadedMonth] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/planner?month=${month}`)
      .then((data) => {
        if (!cancelled) {
          setForecast(data);
          setError("");
          setLoadedMonth(month);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setForecast(null);
          setError(err.message);
          setLoadedMonth(month);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Month-end bazar forecast</h2>
          <p className="text-sm text-slate-500">
            Estimate the final shared cost and meal rate from this month’s
            recorded activity.
          </p>
        </div>
        <input
          type="month"
          className={field}
          max={todayDhaka().slice(0, 7)}
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {loadedMonth !== month ? (
        <p className="text-sm text-slate-500">Calculating forecast…</p>
      ) : error ? null : forecast ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Bazar recorded", money(forecast.totalBazar)],
              ["Other expenses", money(forecast.totalExpense)],
              ["Meals so far", forecast.totalMeals],
              ["Days remaining", forecast.daysRemaining],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-teal-800">{value}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
            <p className="text-sm font-semibold text-teal-900">
              Projected month-end meal rate
            </p>
            <p className="mt-1 text-4xl font-bold text-teal-800">
              {money(forecast.projectedMealRate)}
              <span className="ml-2 text-base font-medium">per meal</span>
            </p>
            {forecast.projectedTotalMeals === 0 && (
              <p className="mt-2 text-sm text-amber-800">
                No meals are recorded for this period, so a meal rate cannot be
                estimated yet.
              </p>
            )}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            {[
              ["Recorded cost so far", money(forecast.totalCost)],
              ["Average cost per elapsed day", money(forecast.averageDailyCost)],
              ["Projected remaining cost", money(forecast.projectedAdditionalCost)],
              ["Projected month-end cost", money(forecast.projectedTotalCost)],
              ["Projected month-end meals", forecast.projectedTotalMeals],
              ["Days used for estimate", forecast.daysElapsed],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-xl font-semibold">{value}</p>
              </div>
            ))}
          </section>

          <p className="rounded-xl bg-white p-4 text-xs leading-relaxed text-slate-500">
            Estimate assumption: recorded bazar and expense costs, and meal
            counts, continue at their average daily pace for the remaining days.
            This is a planning estimate, not a finalized hisab.
          </p>
        </>
      ) : null}
    </div>
  );
}
