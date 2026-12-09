"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../../lib/api";

const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const STATUSES = ["pending", "active", "removed"];

export default function MembersPage() {
  const [members, setMembers] = useState([]);
  const [status, setStatus] = useState("pending");
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api("/members")
      .then((data) => {
        if (!cancelled) {
          setMembers(data.members);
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

  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUSES.map((value) => [
          value,
          members.filter((member) => member.status === value).length,
        ]),
      ),
    [members],
  );
  const visible = members.filter((member) => member.status === status);

  async function updateMember(member, action) {
    if (
      action === "remove" &&
      !window.confirm(
        `Remove ${member.name} from this mess? Any assigned hostel seat will be freed; existing rent records remain.`,
      )
    ) {
      return;
    }
    setBusyId(member.userId);
    setError("");
    try {
      await api(`/members/${member.userId}`, {
        method: "PATCH",
        body: { action },
      });
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="grid gap-3 sm:grid-cols-3">
        {STATUSES.map((value) => (
          <button
            key={value}
            onClick={() => setStatus(value)}
            className={`rounded-2xl border p-4 text-left ${
              status === value
                ? "border-teal-300 bg-teal-50"
                : "border-slate-200 bg-white"
            }`}
          >
            <p className="text-xs capitalize text-slate-500">{value}</p>
            <p className="mt-1 text-2xl font-bold">{counts[value]}</p>
          </button>
        ))}
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold capitalize">{status} members</h2>
          <select
            className={field}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter members by status"
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value[0].toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            No {status} members.
          </p>
        ) : (
          visible.map((member) => (
            <article
              key={member.userId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div>
                <h3 className="font-semibold">{member.name}</h3>
                <p className="text-sm text-slate-500">
                  {[member.email, member.phone].filter(Boolean).join(" · ") ||
                    "No contact details"}
                </p>
                <p className="mt-1 text-xs capitalize text-slate-400">
                  {member.role} · {member.status} · joined {member.joinedAt}
                </p>
              </div>
              <div className="flex gap-2">
                {member.status === "pending" && (
                  <>
                    <button
                      onClick={() => updateMember(member, "accept")}
                      disabled={busyId === member.userId}
                      className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => updateMember(member, "decline")}
                      disabled={busyId === member.userId}
                      className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </>
                )}
                {member.status === "active" && member.role === "member" && (
                  <button
                    onClick={() => updateMember(member, "remove")}
                    disabled={busyId === member.userId}
                    className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
                {member.status === "removed" && (
                  <button
                    onClick={() => updateMember(member, "restore")}
                    disabled={busyId === member.userId}
                    className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Restore
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
