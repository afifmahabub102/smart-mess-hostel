"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";

function subscribeLocation(onChange) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getCheckoutId() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("checkoutId") || "";
}

export default function PaymentResultPage() {
  const checkoutId = useSyncExternalStore(
    subscribeLocation,
    getCheckoutId,
    () => "",
  );
  const [checkout, setCheckout] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!checkoutId) return;
    let cancelled = false;
    api(`/gateways/checkouts/${encodeURIComponent(checkoutId)}?reconcile=1`)
      .then((result) => {
        if (cancelled) return;
        setCheckout(result);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [checkoutId, refresh]);

  const destination =
    checkout?.flow === "hostel_rent" ? "/seat" : "/payments";

  return (
    <section className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">Payment status</h2>
      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {!checkout && !error && (
        <p className="text-sm text-slate-500">Checking the payment…</p>
      )}
      {checkout?.status === "verified" && (
        <p className="text-sm text-teal-900">
          bKash verified the payment. It remains pending until your manager
          confirms it.
        </p>
      )}
      {checkout?.status === "initiated" && (
        <p className="text-sm text-amber-900">
          The checkout is still awaiting a final bKash response. Refresh this
          page in a moment before starting another payment.
        </p>
      )}
      {checkout?.status === "failed" && (
        <p className="text-sm text-red-800">
          The bKash checkout was not completed. You can try again.
        </p>
      )}
      {checkout && (
        <p className="text-sm text-slate-600">
          Amount: ৳
          {Number(checkout.amount).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setRefresh((value) => value + 1)}
          disabled={!checkoutId}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Refresh payment status
        </button>
        <Link
          href={destination}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to payments
        </Link>
      </div>
    </section>
  );
}
