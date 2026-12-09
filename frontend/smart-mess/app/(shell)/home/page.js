"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import { authSnapshot, getUser, subscribeAuth } from "../../../lib/auth";

const currentDateDhaka = () => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type) => parts.find((value) => value.type === type).value;
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const addDays = (date, count) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
};

const money = (amount) =>
  `৳${Number(amount || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

export default function MemberHomePage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const authState = useSyncExternalStore(
    subscribeAuth,
    authSnapshot,
    () => "",
  );
  const user = authState ? getUser() : null;

  useEffect(() => {
    let cancelled = false;
    const today = currentDateDhaka();
    const month = today.slice(0, 7);
    Promise.all([
      api(`/monthly-hisab?month=${month}`),
      api(`/meals?from=${today}&to=${addDays(today, 6)}`),
      api("/notifications?limit=5"),
    ])
      .then(([hisab, meals, notifications]) => {
        if (!cancelled) {
          setData({ hisab, meals, notifications });
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const member = data?.hisab?.members?.[0];
  const todayMeals = data?.meals?.days?.[0];
  const mealsThisWeek = (data?.meals?.days ?? []).reduce(
    (total, day) =>
      total + Number(day.breakfast) + Number(day.lunch) + Number(day.dinner),
    0,
  );

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-teal-800 to-cyan-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-medium text-teal-100">Your mess at a glance</p>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
          Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : " back"}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-teal-50">
          Check your meals, monthly balance and the latest updates from your
          manager.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/meal"
            className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
          >
            Update meals
          </Link>
          <Link
            href="/payments"
            className="rounded-lg border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
          >
            Submit payment
          </Link>
        </div>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!data && !error && (
        <p className="text-sm text-slate-500">Loading your home…</p>
      )}
      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [
                "This month’s meals",
                member?.meals ?? "—",
                "Meals counted in the current hisab",
              ],
              [
                "My current balance",
                member ? money(Math.abs(member.balance)) : "—",
                member
                  ? member.balance > 0
                    ? "Amount due"
                    : member.balance < 0
                      ? "Credit balance"
                      : "Settled"
                  : "Hisab not available yet",
              ],
              [
                "Meals this week",
                mealsThisWeek,
                "Based on your meal schedule",
              ],
              [
                "Unread updates",
                data.notifications.unreadCount,
                "Notifications from your mess",
              ],
            ].map(([label, value, detail]) => (
              <article key={label} className={card}>
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <article className={`${card} lg:col-span-2`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Today’s meal plan</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Update future meals before the daily cutoff.
                  </p>
                </div>
                <Link href="/meal" className="text-sm font-semibold text-teal-800 underline">
                  Manage meals
                </Link>
              </div>
              {todayMeals ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[
                    ["Breakfast", todayMeals.breakfast],
                    ["Lunch", todayMeals.lunch],
                    ["Dinner", todayMeals.dinner],
                  ].map(([label, included]) => (
                    <div
                      key={label}
                      className={`rounded-xl p-4 ${included ? "bg-teal-50 text-teal-900" : "bg-slate-100 text-slate-600"}`}
                    >
                      <p className="text-xs">{label}</p>
                      <p className="mt-1 font-semibold">
                        {included ? "Included" : "Off"}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Your meal schedule is unavailable right now.
                </p>
              )}
              {data.hisab.status === "not_generated" && (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  This month’s hisab has not been generated by your manager yet.
                </p>
              )}
            </article>

            <article className={card}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">Recent updates</h3>
                <Link href="/notifications" className="text-xs font-semibold text-teal-800 underline">
                  View all
                </Link>
              </div>
              {data.notifications.notifications.length ? (
                <ul className="mt-3 divide-y divide-slate-100">
                  {data.notifications.notifications.slice(0, 4).map((item) => (
                    <li key={item.id} className="py-3">
                      <p className="text-sm">{item.message}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.createdAt}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  You’re all caught up.
                </p>
              )}
            </article>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["/hisab", "My hisab", "Review your monthly costs and balance"],
              ["/payments", "Payments", "Submit and track payment requests"],
              ["/disputes", "Disputes", "Ask a question about a charge"],
              ["/profile", "My profile", "View account and membership details"],
            ].map(([href, title, detail]) => (
              <Link
                key={href}
                href={href}
                className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-teal-400 hover:bg-teal-50"
              >
                <p className="font-semibold text-teal-900">{title}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
