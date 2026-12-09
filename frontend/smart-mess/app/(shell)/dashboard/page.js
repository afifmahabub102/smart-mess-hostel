"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import { authSnapshot, getUser, subscribeAuth } from "../../../lib/auth";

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
  `৳${Number(amount || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const card =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const authState = useSyncExternalStore(
    subscribeAuth,
    authSnapshot,
    () => "",
  );

  useEffect(() => {
    let cancelled = false;
    const month = todayDhaka().slice(0, 7);
    Promise.all([
      api(`/monthly-hisab?month=${month}`),
      api("/meals/sheet"),
      api("/members"),
      api("/notifications?limit=5"),
    ])
      .then(async ([hisab, mealSheet, memberData, notifications]) => {
        const payments = hisab.id
          ? await api(`/payments?hisabId=${hisab.id}`)
          : [];
        if (!cancelled) {
          setData({
            hisab,
            mealSheet,
            members: memberData.members,
            notifications,
            payments,
          });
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

  const user = authState ? getUser() : null;
  const activeMembers =
    data?.members.filter((member) => member.status === "active") ?? [];
  const outstanding = Math.max(
    0,
    (data?.hisab?.members ?? []).reduce(
      (total, member) => total + Math.max(0, Number(member.balance)),
      0,
    ),
  );
  const pendingPayments =
    data?.payments.filter((payment) => payment.status === "pending") ?? [];
  const pendingAmount = pendingPayments.reduce(
    (total, payment) => total + Number(payment.amount),
    0,
  );
  const monthLabel = new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(new Date());

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-teal-800 to-emerald-600 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-medium text-teal-100">Manager workspace · {monthLabel}</p>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
          Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-teal-50">
          Keep meals, bazar spending and member payments organized from one
          place.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/meal-sheet"
            className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
          >
            View meal sheet
          </Link>
          <Link
            href="/monthly-hisab"
            className="rounded-lg border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
          >
            Open monthly hisab
          </Link>
        </div>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!data && !error && (
        <p className="text-sm text-slate-500">Loading your dashboard…</p>
      )}
      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Active members", activeMembers.length, "People in your mess"],
              [
                "Meals today",
                data.mealSheet.totals.today,
                `${data.mealSheet.totals.tomorrow} planned for tomorrow`,
              ],
              [
                "Bazar this month",
                money(data.hisab.totalBazar),
                data.hisab.status === "preview" ? "Live estimate" : "Recorded total",
              ],
              [
                "Meal rate",
                money(data.hisab.mealRate),
                `${Number(data.hisab.totalMeals || 0)} meals this month`,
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
                  <h3 className="font-semibold">Payment overview</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Pending payments need manager review.
                  </p>
                </div>
                <Link href="/collect" className="text-sm font-semibold text-teal-800 underline">
                  Review payments
                </Link>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-amber-50 p-4">
                  <p className="text-xs text-amber-800">Awaiting review</p>
                  <p className="mt-1 text-xl font-bold text-amber-900">
                    {pendingPayments.length}
                  </p>
                </div>
                <div className="rounded-xl bg-teal-50 p-4">
                  <p className="text-xs text-teal-800">Pending amount</p>
                  <p className="mt-1 text-xl font-bold text-teal-900">
                    {money(pendingAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 p-4">
                  <p className="text-xs text-slate-600">Member balances due</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {money(outstanding)}
                  </p>
                </div>
              </div>
              {data.hisab.status === "preview" && (
                <p className="mt-4 text-xs text-slate-500">
                  This month is a live estimate. Generate the hisab to save it
                  and manage payment submissions.
                </p>
              )}
            </article>

            <article className={card}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Recent notifications</h3>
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
                  No new notifications yet.
                </p>
              )}
            </article>
          </section>

          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold">Quick actions</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Common tasks for today.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["/bazar", "Record bazar", "Add purchases and receipts"],
                ["/expenses", "Add an expense", "Track shared costs"],
                ["/members", "Manage members", "Review the member list"],
                ["/analytics", "View analytics", "Explore monthly trends"],
              ].map(([href, title, detail]) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-xl border border-slate-200 p-4 transition hover:border-teal-400 hover:bg-teal-50"
                >
                  <p className="font-semibold text-teal-900">{title}</p>
                  <p className="mt-1 text-xs text-slate-500">{detail}</p>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
