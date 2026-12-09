"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import {
  authSnapshot,
  getMess,
  subscribeAuth,
} from "../../../lib/auth";
import { ROLE_LABEL } from "../../../lib/nav";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function ProfilePage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const authState = useSyncExternalStore(
    subscribeAuth,
    authSnapshot,
    () => "",
  );
  const activeMess = authState ? getMess() : null;

  useEffect(() => {
    let cancelled = false;
    api("/auth/me")
      .then((result) => {
        if (!cancelled) {
          setData(result);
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

  const user = data?.user;
  const currentMembership = data?.messes.find(
    (membership) => Number(membership.tenantId) === Number(activeMess?.id),
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-slate-900 to-teal-800 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-medium text-teal-100">Account settings</p>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">My profile</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-200">
          Your account identity and current mess membership.
        </p>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!data && !error && (
        <p className="text-sm text-slate-500">Loading your profile…</p>
      )}
      {user && (
        <>
          <section className="grid gap-4 lg:grid-cols-3">
            <article className={`${card} flex items-center gap-4 lg:col-span-2`}>
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-teal-100 text-xl font-bold text-teal-800">
                {initials(user.name)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-xl font-bold">{user.name}</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {user.email || user.phone || "No contact information added"}
                </p>
                <p className="mt-2 inline-flex rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                  {ROLE_LABEL[currentMembership?.role] || "Account"}
                </p>
              </div>
            </article>
            <article className={card}>
              <p className="text-sm text-slate-500">Current mess</p>
              <p className="mt-2 text-lg font-bold">
                {activeMess?.name || "No mess selected"}
              </p>
              <p className="mt-1 text-xs capitalize text-slate-500">
                {currentMembership?.membershipStatus || "Membership unavailable"}
              </p>
              <Link
                href="/mess"
                className="mt-4 inline-block text-sm font-semibold text-teal-800 underline"
              >
                Switch mess
              </Link>
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className={card}>
              <h3 className="font-semibold">Account information</h3>
              <dl className="mt-4 divide-y divide-slate-100">
                {[
                  ["Full name", user.name],
                  ["Email", user.email || "Not provided"],
                  ["Phone", user.phone || "Not provided"],
                  ["Preferred language", user.language || "English"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                  >
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-medium text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>
            </article>

            <article className={card}>
              <h3 className="font-semibold">Mess memberships</h3>
              <p className="mt-1 text-sm text-slate-500">
                Workspaces associated with this account.
              </p>
              {data.messes.length ? (
                <ul className="mt-4 space-y-2">
                  {data.messes.map((membership) => (
                    <li
                      key={membership.tenantId}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {membership.name}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {ROLE_LABEL[membership.role] || membership.role} ·{" "}
                          {membership.type}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs capitalize text-slate-600">
                        {membership.membershipStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No mess memberships found.
                </p>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
}
