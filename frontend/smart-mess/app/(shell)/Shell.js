"use client";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authSnapshot, clearAuth, getMess, getToken, getUser, subscribeAuth } from '../../lib/auth';
import { NAV, ROLE_LABEL, titleFor } from "../../lib/nav";

export default function Shell({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  // Login ba mess bodlale shell nijei notun kore render hobe
  const snap = useSyncExternalStore(subscribeAuth, authSnapshot, () => null);
  const ready = snap !== null;

  const user = ready ? getUser() : null;
  const mess = ready ? getMess() : null;
  const authed = ready && !!getToken() && !!user;
  const role = mess?.role ?? (user?.isSuperAdmin ? "admin" : null);

  useEffect(() => {
    if (!ready) return;
    if (!authed) router.replace("/login");
    else if (!role) router.replace("/mess");
  }, [ready, authed, role, router]);

  if (!ready || !authed || !role) {
    return <div className="p-8 text-slate-500">Loading…</div>;
  }

  const initials = user.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const title = titleFor(pathname.slice(1)) || "";

  function logout() {
    clearAuth();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears the stale shell state
    window.location.assign('/login');
  }

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 print:hidden">
        <div className="px-2 text-lg font-bold text-teal-700">Smart Mess</div>
        <div className="px-2 pb-3 text-xs uppercase tracking-wide text-slate-500">
          {ROLE_LABEL[role]}
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {NAV[role].map(([slug, label], i) =>
            slug === "#" ? (
              <p
                key={i}
                className="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase text-slate-400"
              >
                {label}
              </p>
            ) : (
              <Link
                key={slug}
                href={`/${slug}`}
                className={`block rounded-lg px-2.5 py-2 text-sm ${pathname === `/${slug}`
                    ? "bg-teal-100 font-semibold text-teal-800"
                    : "hover:bg-slate-100"
                  }`}
              >
                {label}
              </Link>
            ),
          )}
        </nav>
        <div className="border-t border-slate-200 pt-3 text-xs text-slate-500">
          {mess && (
            <p className="mb-2">
              {mess.name} ·{" "}
              <Link href="/mess" className="underline">
                Switch
              </Link>
            </p>
          )}
          <button onClick={logout} className="font-semibold text-red-700">
            Logout
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 print:hidden">
          <h1 className="text-xl font-bold">{title}</h1>
          <div className="flex items-center gap-3">
            <input
              placeholder="Search"
              className="w-56 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-900"
            />
            <span className="grid h-9 w-9 place-items-center rounded-full bg-teal-700 text-xs font-bold text-white">
              {initials}
            </span>
          </div>
        </header>
        <main className="p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
