"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

export default function NotificationsPage() {
  const [data, setData] = useState({ notifications: [], unreadCount: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api("/notifications")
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
  }, [refresh]);

  async function markRead(id) {
    setBusy(true);
    setError("");
    try {
      await api(`/notifications/${id}/read`, { method: "PATCH" });
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    setError("");
    try {
      await api("/notifications/read-all", { method: "PATCH" });
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Your notifications</h2>
          <p className="text-sm text-slate-500">
            {data.unreadCount} unread
          </p>
        </div>
        <button
          onClick={markAllRead}
          disabled={busy || data.unreadCount === 0}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Mark all as read
        </button>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="space-y-2">
        {data.notifications.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            You have no notifications yet.
          </p>
        ) : (
          data.notifications.map((notification) => (
            <article
              key={notification.id}
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 ${
                notification.isRead
                  ? "border-slate-200 bg-white"
                  : "border-teal-200 bg-teal-50"
              }`}
            >
              <div>
                <p className="text-sm">{notification.message}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {notification.createdAt}
                </p>
              </div>
              {!notification.isRead && (
                <button
                  onClick={() => markRead(notification.id)}
                  disabled={busy}
                  className="shrink-0 rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-semibold text-teal-800 disabled:opacity-50"
                >
                  Mark read
                </button>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
