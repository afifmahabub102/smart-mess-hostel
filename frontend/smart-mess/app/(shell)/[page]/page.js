"use client";
import { useParams } from "next/navigation";
import { titleFor } from "../../../lib/nav";

export default function Placeholder() {
  const { page } = useParams();
  const title = titleFor(page);
  if (!title) return <p className="text-slate-500">Page not found.</p>;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">
        This screen is built in a later step.
      </p>
    </div>
  );
}
