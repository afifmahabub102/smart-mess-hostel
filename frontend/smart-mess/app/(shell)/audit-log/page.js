"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const limit = 50;

export default function AuditLogPage() {
  const [entityType, setEntityType] = useState("");
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (entityType) query.set("entityType", entityType);
    api(`/audit-logs?${query}`)
      .then((data) => {
        if (!cancelled) {
          setLogs(data.logs);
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
  }, [entityType, offset]);

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Audit history</h2>
          <p className="text-sm text-slate-500">
            Recent recorded actions for this mess.
          </p>
        </div>
        <select
          className={field}
          value={entityType}
          onChange={(event) => {
            setEntityType(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">All activity</option>
          <option value="dispute">Disputes</option>
          <option value="meal">Meals</option>
          <option value="payment">Payments</option>
          <option value="monthly_hisab">Monthly hisab</option>
          <option value="settlement">Settlements</option>
          <option value="expense">Expenses</option>
          <option value="bazar">Bazar</option>
        </select>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2">Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No audit events found.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="border-t border-slate-200 align-top">
                  <td className="whitespace-nowrap py-2.5">{log.createdAt}</td>
                  <td>{log.userName || "System"}</td>
                  <td>{log.action}</td>
                  <td className="capitalize">
                    {log.entityType}
                    {log.entityId ? ` #${log.entityId}` : ""}
                  </td>
                  <td className="max-w-sm break-words text-xs text-slate-600">
                    {log.details
                      ? typeof log.details === "string"
                        ? log.details
                        : JSON.stringify(log.details)
                      : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}` : "0 events"}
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
