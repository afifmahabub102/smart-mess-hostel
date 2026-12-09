"use client";
import { useEffect, useState } from "react";
import { api, apiBlob } from "../../../lib/api";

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
  `৳${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function RentPage() {
  const [month, setMonth] = useState(() => todayDhaka().slice(0, 7));
  const [loadedMonth, setLoadedMonth] = useState(null);
  const [dues, setDues] = useState([]);
  const [reviewNotes, setReviewNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api(`/hostel/rent?month=${month}`)
      .then((data) => {
        if (!cancelled) {
          setDues(data.dues);
          setError("");
          setLoadedMonth(month);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDues([]);
          setError(err.message);
          setLoadedMonth(month);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [month, refresh]);

  async function generateDues() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/hostel/rent/generate", {
        method: "POST",
        body: { month },
      });
      setNotice(
        result.created
          ? `${result.created} rent due${result.created === 1 ? "" : "s"} created.`
          : "No new dues created; existing records were left unchanged.",
      );
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function reviewSubmission(submission, status) {
    setBusyId(submission.id);
    setError("");
    setNotice("");
    try {
      const result = await api(`/hostel/rent/submissions/${submission.id}`, {
        method: "PATCH",
        body: {
          status,
          reviewNote: reviewNotes[submission.id] || "",
        },
      });
      setNotice(
        `Payment submission ${status}. Rent status is now ${result.rentStatus}.`,
      );
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function openReceipt(submissionId) {
    setError("");
    const receiptWindow = window.open("about:blank", "_blank");
    if (!receiptWindow) {
      setError("Allow pop-ups to view receipts.");
      return;
    }
    receiptWindow.opener = null;
    try {
      const blob = await apiBlob(
        `/hostel/rent/submissions/${submissionId}/receipt`,
      );
      const url = URL.createObjectURL(blob);
      receiptWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      receiptWindow.close();
      setError(err.message);
    }
  }

  const totals = dues.reduce(
    (result, due) => ({
      billed: result.billed + due.amount,
      paid: result.paid + due.confirmedAmount,
      pending: result.pending + due.pendingAmount,
      remaining: result.remaining + due.remainingAmount,
    }),
    { billed: 0, paid: 0, pending: 0, remaining: 0 },
  );

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Monthly rent dues</h2>
          <p className="text-sm text-slate-500">
            Member submissions stay pending until you verify and confirm them.
            Generating dues again won’t duplicate existing records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="month"
            className={field}
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
          <button
            onClick={generateDues}
            disabled={busy}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Generate dues
          </button>
        </div>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
          {notice}
        </p>
      )}

      {loadedMonth !== month ? (
        <p className="text-sm text-slate-500">Loading rent records…</p>
      ) : error ? null : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Billed", money(totals.billed)],
              ["Confirmed", money(totals.paid)],
              ["Awaiting review", money(totals.pending)],
              ["Outstanding", money(totals.remaining)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </section>

          <section className="space-y-3">
            {dues.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
                No rent records for {month}. Generate dues after assigning seats
                and monthly rent.
              </p>
            ) : (
              dues.map((due) => (
                <article
                  key={due.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{due.userName}</h3>
                      <p className="text-sm text-slate-500">
                        Room {due.roomNo}, seat {due.seatLabel} · {due.month}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize">
                      {due.legacyPaid ? "paid (previous record)" : due.status}
                    </span>
                  </div>
                  <div className="grid gap-2 text-sm sm:grid-cols-4">
                    <p>Billed: <b>{money(due.amount)}</b></p>
                    <p>Confirmed: <b>{money(due.confirmedAmount)}</b></p>
                    <p>Pending: <b>{money(due.pendingAmount)}</b></p>
                    <p>Remaining: <b>{money(due.remainingAmount)}</b></p>
                  </div>
                  {due.confirmedAt && (
                    <p className="text-xs text-slate-500">
                      Latest confirmation: {due.confirmedBy || "Manager"} ·{" "}
                      {due.confirmedAt}
                    </p>
                  )}

                  {due.submissions.length > 0 ? (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <h4 className="text-sm font-semibold">Payment submissions</h4>
                      {due.submissions.map((submission) => (
                        <div
                          key={submission.id}
                          className="space-y-2 rounded-xl bg-slate-50 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                              {money(submission.amount)} ·{" "}
                              <span className="capitalize">{submission.method}</span>
                              {" · "}
                              <span className="capitalize">{submission.status}</span>
                            </p>
                            <span className="text-xs text-slate-500">
                              Submitted by {submission.submittedByName} ·{" "}
                              {submission.createdAt}
                            </span>
                          </div>
                          {submission.txnRef && (
                            <p className="text-sm">
                              Reference: {submission.txnRef}
                            </p>
                          )}
                          {submission.gatewayStatus === "verified" && (
                            <p className="text-sm font-semibold text-teal-800">
                              bKash transaction verified; manager confirmation is still required.
                              Refund through the bKash merchant portal before rejecting.
                            </p>
                          )}
                          {submission.gatewayStatus === "initiated" && (
                            <p className="text-sm text-amber-800">
                              bKash checkout is pending. Wait for its callback
                              before reviewing this submission.
                            </p>
                          )}
                          {submission.note && (
                            <p className="text-sm">Note: {submission.note}</p>
                          )}
                          {submission.reviewNote && (
                            <p className="text-sm text-slate-600">
                              Review note: {submission.reviewNote}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              {submission.receiptId && (
                                <button
                                  onClick={() => openReceipt(submission.id)}
                                  className="text-xs font-semibold text-teal-800 underline"
                                >
                                  View receipt
                                </button>
                              )}
                              {submission.reviewedAt && (
                                <span className="text-xs text-slate-500">
                                  Reviewed by {submission.reviewedByName || "manager"} ·{" "}
                                  {submission.reviewedAt}
                                </span>
                              )}
                            </div>
                            {submission.status === "pending" &&
                              submission.gatewayStatus !== "initiated" && (
                              <div className="flex flex-wrap gap-2">
                                <input
                                  className={`${field} min-w-48`}
                                  maxLength={255}
                                  placeholder="Optional review note"
                                  aria-label={`Review note for submission ${submission.id}`}
                                  value={reviewNotes[submission.id] || ""}
                                  onChange={(event) =>
                                    setReviewNotes({
                                      ...reviewNotes,
                                      [submission.id]: event.target.value,
                                    })
                                  }
                                />
                                <button
                                  onClick={() =>
                                    reviewSubmission(submission, "confirmed")
                                  }
                                  disabled={busyId === submission.id}
                                  className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() =>
                                    reviewSubmission(submission, "rejected")
                                  }
                                  disabled={busyId === submission.id}
                                  className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                      No payment submissions yet.
                    </p>
                  )}
                </article>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
