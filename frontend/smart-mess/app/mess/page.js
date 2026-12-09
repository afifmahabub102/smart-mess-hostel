"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import {
  clearAuth,
  getToken,
  getUser,
  saveMess,
  saveMesses,
} from "../../lib/auth";
import { HOME, ROLE_LABEL } from "../../lib/nav";

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600";

export default function MessPage() {
  const router = useRouter();
  const [messes, setMesses] = useState([]);
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [type, setType] = useState("mess");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [notificationData, setNotificationData] = useState({
    notifications: [],
    unreadCount: 0,
  });
  const [notificationError, setNotificationError] = useState("");

  const refresh = useCallback(async () => {
    const data = await api("/auth/me");
    saveMesses(data.messes);
    setMesses(data.messes);
    const notifications = await api("/notifications");
    setNotificationData(notifications);
  }, []);

  useEffect(() => {
    if (!getToken() || !getUser()) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    api("/auth/me")
      .then((data) => {
        if (cancelled) return;
        saveMesses(data.messes);
        setMesses(data.messes);
      })
      .catch((e) => {
        if (e.status === 401) {
          clearAuth();
          router.replace("/login");
        }
      });
    api("/notifications")
      .then((data) => {
        if (!cancelled) {
          setNotificationData(data);
          setNotificationError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setNotificationError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function choose(m) {
    setError("");
    try {
      const data = await api(`/tenants/${m.tenantId}/select`, {
        method: "POST",
      });
      saveMess(data);
      window.location.assign(HOME[data.role]);
    } catch (e) {
      setError(e.message);
    }
  }

  async function join(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const data = await api("/tenants/join", {
        method: "POST",
        body: { code },
      });
      setMsg(`Request sent to ${data.name}. Wait for the manager to accept.`);
      setCode("");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markNotificationRead(id) {
    setNotificationError("");
    try {
      await api(`/notifications/${id}/read`, { method: "PATCH" });
      const data = await api("/notifications");
      setNotificationData(data);
    } catch (err) {
      setNotificationError(err.message);
    }
  }

  async function create(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const data = await api("/tenants", {
        method: "POST",
        body: { name: newName, type },
      });
      setMsg(`Created ${data.name}. Join code: ${data.joinCode}`);
      setCreating(false);
      setNewName("");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function logout() {
    clearAuth();
    router.replace("/login");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 p-6 text-slate-900">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">Choose a mess</h1>
            <p className="text-sm text-slate-500">
              One user, many messes. Your role depends on the mess.
            </p>
          </div>
          <button onClick={logout} className="text-sm text-slate-500 underline">
            Logout
          </button>
        </div>

        {error && (
          <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        {msg && (
          <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
            {msg}
          </p>
        )}
        {notificationData.notifications.length > 0 && (
          <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Notifications</h2>
              <span className="text-xs text-slate-500">
                {notificationData.unreadCount} unread
              </span>
            </div>
            {notificationError && (
              <p className="rounded-lg bg-red-100 p-2 text-sm text-red-800">
                {notificationError}
              </p>
            )}
            {notificationData.notifications.slice(0, 5).map((notification) => (
              <div
                key={notification.id}
                className={`flex items-start justify-between gap-3 rounded-lg p-2 ${
                  notification.isRead ? "bg-slate-50" : "bg-teal-50"
                }`}
              >
                <p className="text-sm">
                  {notification.tenantName && (
                    <span className="font-semibold">
                      {notification.tenantName}:{" "}
                    </span>
                  )}
                  {notification.message}
                </p>
                {!notification.isRead && (
                  <button
                    onClick={() => markNotificationRead(notification.id)}
                    className="shrink-0 text-xs font-semibold text-teal-800 underline"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </section>
        )}
        {messes.length === 0 && (
          <p className="text-sm text-slate-500">
            You are not in any mess yet. Join with a code or create one.
          </p>
        )}

        {messes.map((m) => {
          const usable =
            m.membershipStatus === "active" && m.tenantStatus !== "blocked";
          const label =
            m.tenantStatus === "blocked"
              ? "Blocked"
              : m.membershipStatus === "pending"
                ? "Pending approval"
                : ROLE_LABEL[m.role];
          return (
            <button
              key={m.tenantId}
              disabled={!usable}
              onClick={() => choose(m)}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm enabled:hover:border-teal-600 disabled:opacity-60"
            >
              <span className="font-semibold">{m.name}</span>
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-bold ${usable ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"}`}
              >
                {label}
              </span>
            </button>
          );
        })}

        <form onSubmit={join} className="flex items-end gap-2">
          <label className="flex-1 text-xs text-slate-600">
            Join with code
            <input
              className={`${input} mt-1`}
              placeholder="e.g. SUN-4821"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>
          <button className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white">
            Join
          </button>
        </form>

        {creating ? (
          <form
            onSubmit={create}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <input
              className={input}
              placeholder="Mess or hostel name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <select
              className={input}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="mess">Mess</option>
              <option value="hostel">Hostel</option>
            </select>
            <div className="flex gap-2">
              <button className="flex-1 rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white">
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setCreating(true)}
            className="w-full rounded-lg border border-teal-700 py-2.5 text-sm font-semibold text-teal-700"
          >
            + Create new mess
          </button>
        )}
      </div>
    </main>
  );
}
