"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const todayLocal = () => new Date().toLocaleDateString("en-CA");
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function DisputesPage() {
  const [form, setForm] = useState({
    date: todayLocal(),
    meal: "lunch",
    claimed: "0",
    message: "",
  });
  const [disputes, setDisputes] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [shownMeal, setShownMeal] = useState(null);
  const [shownError, setShownError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const limit = 50;

  useEffect(() => {
    let cancelled = false;
    api(`/meals?from=${form.date}&to=${form.date}`)
      .then((data) => {
        if (!cancelled) {
          setShownMeal(Number(Boolean(data.days[0]?.[form.meal])));
          setShownError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setShownMeal(null);
          setShownError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [form.date, form.meal]);

  useEffect(() => {
    let cancelled = false;
    api(`/disputes?limit=${limit}&offset=${offset}`)
      .then((data) => {
        if (!cancelled) {
          setDisputes(data.disputes);
          setTotal(data.total);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [offset, refresh]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/disputes", {
        method: "POST",
        body: form,
      });
      setForm({ ...form, message: "" });
      setNotice("Dispute submitted for manager review.");
      setOffset(0);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Report a meal discrepancy</h2>
        <p className="mt-1 text-sm text-slate-500">
          Select what you believe your meal setting should be and explain the
          issue. The manager can review the value currently recorded.
        </p>
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-600">
            Meal date
            <input
              className={`${field} mt-1`}
              type="date"
              max={todayLocal()}
              required
              value={form.date}
              onChange={(event) =>
                setForm({ ...form, date: event.target.value })
              }
            />
          </label>
          <label className="text-xs text-slate-600">
            Meal
            <select
              className={`${field} mt-1`}
              value={form.meal}
              onChange={(event) =>
                setForm({ ...form, meal: event.target.value })
              }
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
            </select>
          </label>
          <label className="text-xs text-slate-600">
            Your claim
            <select
              className={`${field} mt-1`}
              value={form.claimed}
              onChange={(event) =>
                setForm({ ...form, claimed: event.target.value })
              }
            >
              <option value="1">Meal should be on</option>
              <option value="0">Meal should be off</option>
            </select>
            <span className="mt-1 block text-xs text-slate-500">
              Currently recorded:{" "}
              {shownError
                ? `Could not load (${shownError})`
                : shownMeal === null
                  ? "Loading…"
                  : shownMeal
                    ? "On"
                    : "Off"}
            </span>
          </label>
          <label className="text-xs text-slate-600 sm:col-span-2">
            Explain the discrepancy
            <textarea
              className={`${field} mt-1`}
              maxLength={500}
              rows={3}
              required
              value={form.message}
              onChange={(event) =>
                setForm({ ...form, message: event.target.value })
              }
            />
          </label>
          <button
            disabled={busy}
            className="justify-self-start rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Submitting…" : "Submit dispute"}
          </button>
        </form>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
          {notice}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">My disputes ({total})</h2>
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-400">
              No disputes submitted yet.
            </p>
          ) : (
            disputes.map((dispute) => (
              <article
                key={dispute.id}
                className="rounded-xl border border-slate-200 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {dispute.date} · <span className="capitalize">{dispute.meal}</span>
                  </p>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">
                    {dispute.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{dispute.message}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Your claim: {dispute.claimed ? "On" : "Off"} · Recorded:
                  {" "}{dispute.shown ? "On" : "Off"}
                </p>
                {dispute.managerReply && (
                  <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">
                    Manager reply: {dispute.managerReply}
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      </section>
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}` : "0 disputes"}
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => setOffset(Math.max(0, offset - limit))}
            disabled={offset === 0}
            className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            onClick={() => setOffset(offset + limit)}
            disabled={offset + limit >= total}
            className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
