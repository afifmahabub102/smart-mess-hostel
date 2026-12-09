"use client";
import { useEffect, useState } from "react";
import { api, apiBlob } from "../../../lib/api";

const money = (amount) =>
  `৳${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function MySeatPage() {
  const [data, setData] = useState({
    seat: null,
    dues: [],
    outstandingTotal: 0,
  });
  const [selectedRentId, setSelectedRentId] = useState(null);
  const [form, setForm] = useState({
    amount: "",
    method: "cash",
    txnRef: "",
    note: "",
  });
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api("/my-hostel")
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError("");
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const selectedDue = data.dues.find((due) => due.id === selectedRentId);

  async function submitPayment(event) {
    event.preventDefault();
    if (!selectedDue) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("amount", form.amount);
      body.append("method", form.method);
      body.append("txnRef", form.txnRef);
      body.append("note", form.note);
      if (receipt) body.append("receipt", receipt);
      await api(`/my-hostel/rent/${selectedDue.id}/submissions`, {
        method: "POST",
        body,
      });
      setNotice("Payment submitted. It will count as paid after manager confirmation.");
      setSelectedRentId(null);
      setForm({ amount: "", method: "cash", txnRef: "", note: "" });
      setReceipt(null);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function payWithBkash() {
    if (!selectedDue) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const checkout = await api("/gateways/bkash/checkout", {
        method: "POST",
        body: {
          flow: "hostel_rent",
          rentPaymentId: selectedDue.id,
          amount: form.amount,
          note: form.note,
        },
      });
      window.location.assign(checkout.checkoutUrl);
    } catch (err) {
      setError(err.message);
      setBusy(false);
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
        `/my-hostel/rent-submissions/${submissionId}/receipt`,
      );
      const url = URL.createObjectURL(blob);
      receiptWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      receiptWindow.close();
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
          {notice}
        </p>
      )}

      {!loaded && !error && (
        <p className="text-sm text-slate-500">Loading your rent history…</p>
      )}
      {loaded && !error && (
        <>
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Assigned seat</p>
          <p className="mt-1 text-xl font-bold">
            {data.seat
              ? `${data.seat.roomNo}-${data.seat.seatLabel}`
              : "Not assigned"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Monthly rent</p>
          <p className="mt-1 text-xl font-bold">
            {data.seat ? money(data.seat.monthlyRent) : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Rent remaining</p>
          <p className="mt-1 text-xl font-bold text-amber-700">
            {money(data.outstandingTotal)}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">My rent history</h2>
        {data.dues.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            No rent records are available.
          </p>
        ) : (
          data.dues.map((due) => (
            <article
              key={due.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{due.month} · {money(due.amount)}</h3>
                  <p className="text-sm text-slate-500">
                    Confirmed {money(due.confirmedAmount)} · Pending{" "}
                    {money(due.pendingAmount)} · Remaining{" "}
                    {money(due.remainingAmount)}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize">
                  {due.legacyPaid ? "paid (previous record)" : due.status}
                </span>
              </div>
              {due.confirmedBy && (
                <p className="text-xs text-slate-500">
                  Latest confirmation: {due.confirmedBy} · {due.confirmedAt}
                </p>
              )}

              {due.submissions.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <h4 className="text-sm font-semibold">My submissions</h4>
                  {due.submissions.map((submission) => (
                    <div
                      key={submission.id}
                      className="rounded-xl bg-slate-50 p-3 text-sm"
                    >
                      <p className="font-semibold">
                        {money(submission.amount)} ·{" "}
                        <span className="capitalize">{submission.method}</span>
                        {" · "}
                        <span className="capitalize">{submission.status}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Submitted {submission.createdAt}
                        {submission.reviewedAt
                          ? ` · Reviewed ${submission.reviewedAt}${submission.reviewedByName ? ` by ${submission.reviewedByName}` : ""}`
                          : ""}
                      </p>
                      {submission.txnRef && (
                        <p className="mt-1 text-xs">Reference: {submission.txnRef}</p>
                      )}
                      {submission.gatewayStatus === "verified" && (
                        <p className="mt-1 text-xs font-semibold text-teal-800">
                          bKash verified · awaiting hostel manager confirmation
                        </p>
                      )}
                      {submission.gatewayStatus === "initiated" && (
                        <p className="mt-1 text-xs text-amber-800">
                          bKash checkout is still processing.
                        </p>
                      )}
                      {submission.note && (
                        <p className="mt-1 text-xs">Note: {submission.note}</p>
                      )}
                      {submission.reviewNote && (
                        <p className="mt-1 text-xs">
                          Manager note: {submission.reviewNote}
                        </p>
                      )}
                      {submission.receiptId && (
                        <button
                          onClick={() => openReceipt(submission.id)}
                          className="mt-1 text-xs font-semibold text-teal-800 underline"
                        >
                          View my receipt
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {due.availableAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRentId(due.id);
                    setForm({
                      amount: String(due.availableAmount),
                      method: "cash",
                      txnRef: "",
                      note: "",
                    });
                    setReceipt(null);
                  }}
                  className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
                >
                  Submit payment
                </button>
              )}

              {selectedRentId === due.id && (
                <form
                  onSubmit={submitPayment}
                  className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2"
                >
                  <label className="text-xs text-slate-600">
                    Amount to submit (৳)
                    <input
                      className={`${field} mt-1`}
                      type="number"
                      min="0.01"
                      max={due.availableAmount}
                      step="0.01"
                      required
                      value={form.amount}
                      onChange={(event) =>
                        setForm({ ...form, amount: event.target.value })
                      }
                    />
                    <span className="mt-1 block">
                      Available to submit: {money(due.availableAmount)}
                    </span>
                  </label>
                  <label className="text-xs text-slate-600">
                    Payment method
                    <select
                      className={`${field} mt-1`}
                      value={form.method}
                      onChange={(event) => {
                        const method = event.target.value;
                        setForm({
                          ...form,
                          method,
                          txnRef: method === "cash" ? "" : form.txnRef,
                        });
                      }}
                    >
                      <option value="cash">Cash</option>
                      <option value="bkash">bKash</option>
                      <option value="nagad">Nagad</option>
                    </select>
                  </label>
                  {form.method !== "cash" && (
                    <label className="text-xs text-slate-600">
                      Transaction reference
                      <input
                        className={`${field} mt-1`}
                        maxLength={100}
                        required
                        value={form.txnRef}
                        onChange={(event) =>
                          setForm({ ...form, txnRef: event.target.value })
                        }
                      />
                    </label>
                  )}
                  <label className="text-xs text-slate-600">
                    Note (optional; useful for cash)
                    <input
                      className={`${field} mt-1`}
                      maxLength={255}
                      value={form.note}
                      onChange={(event) =>
                        setForm({ ...form, note: event.target.value })
                      }
                    />
                  </label>
                  {form.method === "bkash" && (
                    <p className="text-xs text-slate-500 sm:col-span-2">
                      Online bKash checkout does not use a manually uploaded receipt.
                    </p>
                  )}
                  {form.method === "nagad" && (
                    <p className="text-xs text-slate-500 sm:col-span-2">
                      Nagad online checkout is deferred until its official
                      integration documentation is available. Reference
                      submissions remain supported.
                    </p>
                  )}
                  <label className="text-xs text-slate-600">
                    Receipt (optional JPG, PNG or PDF; max 2 MB; manual submissions only)
                    <input
                      className={`${field} mt-1`}
                      type="file"
                      accept="image/jpeg,image/png,application/pdf"
                      onChange={(event) =>
                        setReceipt(event.target.files?.[0] || null)
                      }
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    <button
                      disabled={busy}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Submitting…" : "Submit for confirmation"}
                    </button>
                    {form.method === "bkash" && (
                      <button
                        type="button"
                        onClick={payWithBkash}
                        disabled={busy}
                        className="rounded-lg border border-pink-600 px-4 py-2 text-sm font-semibold text-pink-700 disabled:opacity-50"
                      >
                        {busy ? "Opening bKash…" : "Pay online"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedRentId(null)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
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
