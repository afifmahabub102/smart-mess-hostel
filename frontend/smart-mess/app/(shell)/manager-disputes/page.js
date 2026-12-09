"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function ManagerDisputesPage() {
  const [status, setStatus] = useState("pending");
  const [disputes, setDisputes] = useState([]);
  const [replies, setReplies] = useState({});
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const limit = 50;

  useEffect(() => {
    let cancelled = false;
    api(`/disputes?status=${status}&limit=${limit}&offset=${offset}`)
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
  }, [status, offset, refresh]);

  async function resolve(id, nextStatus) {
    setBusyId(id);
    setError("");
    try {
      await api(`/disputes/${id}/resolve`, {
        method: "PATCH",
        body: { status: nextStatus, managerReply: replies[id] || "" },
      });
      if (offset > 0 && offset + 1 >= total) {
        setOffset(Math.max(0, offset - limit));
      }
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Review member disputes</h2>
          <p className="text-sm text-slate-500">
            Review the member’s claim against the meal value recorded in the
            system.
          </p>
        </div>
        <select
          className={`${field} w-auto`}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="all">All</option>
        </select>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="space-y-3">
        {disputes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            No {status === "all" ? "" : `${status} `}disputes.
          </div>
        ) : (
          disputes.map((dispute) => (
            <article
              key={dispute.id}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{dispute.name}</h3>
                  <p className="text-sm text-slate-500">
                    {dispute.date} ·{" "}
                    <span className="capitalize">{dispute.meal}</span>
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">
                  {dispute.status}
                </span>
              </div>
              <p className="mt-3 text-sm">{dispute.message}</p>
              <p className="mt-1 text-xs text-slate-500">
                Member claims: {dispute.claimed ? "On" : "Off"} · Recorded:
                {" "}{dispute.shown ? "On" : "Off"}
              </p>
              {dispute.status === "pending" ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    className={field}
                    rows={2}
                    maxLength={500}
                    placeholder="Optional reply to the member"
                    value={replies[dispute.id] ?? ""}
                    onChange={(event) =>
                      setReplies({
                        ...replies,
                        [dispute.id]: event.target.value,
                      })
                    }
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => resolve(dispute.id, "approved")}
                      disabled={busyId === dispute.id}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => resolve(dispute.id, "rejected")}
                      disabled={busyId === dispute.id}
                      className="rounded-lg border border-red-300 px-4 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ) : (
                dispute.managerReply && (
                  <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">
                    Manager reply: {dispute.managerReply}
                  </p>
                )
              )}
            </article>
          ))
        )}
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
