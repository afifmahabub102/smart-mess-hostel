"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { connectSocket } from "../../../lib/socket";

const KEYS = ["breakfast", "lunch", "dinner"];
const LETTER = { breakfast: "B", lunch: "L", dinner: "D" };
const dateLabel = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });

function describe(ev) {
  const parts = KEYS.filter((k) => ev.before[k] !== ev.after[k]).map(
    (k) => `${ev.after[k] ? "on" : "off"} ${k}`,
  );
  return `${ev.name || "A member"} turned ${parts.join(" and ")} for ${dateLabel(ev.date)}`;
}

function Meals({ m }) {
  const on = KEYS.filter((k) => m[k]);
  if (!on.length) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex gap-1">
      {on.map((k) => (
        <span
          key={k}
          className="rounded bg-teal-100 px-1.5 py-0.5 text-xs font-bold text-teal-800"
        >
          {LETTER[k]}
        </span>
      ))}
    </span>
  );
}

const STATUS = {
  live: ["● Live", "bg-teal-100 text-teal-800"],
  connecting: ["Connecting…", "bg-slate-200 text-slate-600"],
  offline: ["Offline, retrying…", "bg-amber-100 text-amber-800"],
};

export default function MealSheetPage() {
  const [data, setData] = useState(null);
  const [feed, setFeed] = useState([]);
  const [status, setStatus] = useState("connecting");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api("/meals/sheet")
        .then((d) => {
          if (!cancelled) {
            setData(d);
            setError("");
          }
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        });

    load();
    const socket = connectSocket();
    socket.on("ready", () => {
      setStatus("live");
      load();
    });
    socket.on("disconnect", () => setStatus("offline"));
    socket.on("connect_error", () => setStatus("offline"));
    socket.on("meal:updated", (ev) => {
      setFeed((f) => [ev, ...f].slice(0, 8));
      load();
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, []);

  if (!data) {
    return (
      <p className="text-sm text-slate-500">
        {error ? `${error}. Only managers can open this page.` : "Loading…"}
      </p>
    );
  }

  const [statusText, statusClass] = STATUS[status];
  const recent = new Set(feed.slice(0, 5).map((e) => e.userId));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            Today ({dateLabel(data.today)})
          </p>
          <p className="text-3xl font-bold text-teal-700">
            {data.totals.today}
          </p>
          <p className="text-xs text-slate-500">meals</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            Tomorrow ({dateLabel(data.tomorrow)})
          </p>
          <p className="text-3xl font-bold">{data.totals.tomorrow}</p>
          <p className="text-xs text-slate-500">meals on</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Connection</p>
          <span
            className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${statusClass}`}
          >
            {statusText}
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 font-semibold">Member-wise meals</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2">Member</th>
                <th>Today</th>
                <th>Tomorrow</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.userId} className="border-t border-slate-200">
                  <td className="py-2.5">
                    {m.name}
                    {recent.has(m.userId) && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        Updated
                      </span>
                    )}
                  </td>
                  <td>
                    <Meals m={m.today} />
                  </td>
                  <td>
                    <Meals m={m.tomorrow} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">
            B = breakfast, L = lunch, D = dinner
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 font-semibold">Live meal activity</h2>
          {feed.length === 0 ? (
            <p className="text-sm text-slate-500">Waiting for changes…</p>
          ) : (
            feed.map((ev, i) => (
              <div
                key={`${ev.at}-${i}`}
                className="flex justify-between gap-3 border-t border-slate-200 py-2 text-sm first:border-0"
              >
                <span>{describe(ev)}</span>
                <span className="shrink-0 text-xs text-slate-400">
                  {new Date(ev.at).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
