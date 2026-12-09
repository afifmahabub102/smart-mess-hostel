"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export default function RoomsPage() {
  const [rooms, setRooms] = useState([]);
  const [members, setMembers] = useState([]);
  const [roomForm, setRoomForm] = useState({ roomNo: "", capacity: "4" });
  const [roomDraft, setRoomDraft] = useState(null);
  const [seatDrafts, setSeatDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api("/hostel/rooms"), api("/members")])
      .then(([roomData, memberData]) => {
        if (!cancelled) {
          setRooms(roomData.rooms);
          setMembers(
            memberData.members.filter(
              (member) => member.status === "active" && member.role === "member",
            ),
          );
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

  async function createRoom(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/hostel/rooms", {
        method: "POST",
        body: { ...roomForm, capacity: Number(roomForm.capacity) },
      });
      setRoomForm({ roomNo: "", capacity: "4" });
      setNotice("Room created with its seats.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveRoom(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/hostel/rooms/${roomDraft.id}`, {
        method: "PATCH",
        body: {
          roomNo: roomDraft.roomNo,
          capacity: Number(roomDraft.capacity),
        },
      });
      setRoomDraft(null);
      setNotice("Room updated.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteRoom(room) {
    if (!window.confirm(`Delete room ${room.roomNo}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/hostel/rooms/${room.id}`, { method: "DELETE" });
      setNotice("Room deleted.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveSeat(seat) {
    const draft = seatDrafts[seat.id] || {
      userId: seat.userId === null ? "" : String(seat.userId),
      monthlyRent: String(seat.monthlyRent),
    };
    if (!draft.monthlyRent.trim()) {
      setError("Monthly rent is required; enter 0 if the seat is rent-free.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/hostel/seats/${seat.id}`, {
        method: "PATCH",
        body: {
          userId: draft.userId ? Number(draft.userId) : null,
          monthlyRent: Number(draft.monthlyRent),
        },
      });
      setSeatDrafts((current) => {
        const next = { ...current };
        delete next[seat.id];
        return next;
      });
      setNotice(`Seat ${seat.label} updated.`);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={createRoom}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[2fr_1fr_auto]"
      >
        <label className="text-xs text-slate-600">
          Room number
          <input
            className={`${field} mt-1`}
            maxLength={20}
            required
            value={roomForm.roomNo}
            onChange={(event) =>
              setRoomForm({ ...roomForm, roomNo: event.target.value })
            }
          />
        </label>
        <label className="text-xs text-slate-600">
          Capacity (1–100)
          <input
            className={`${field} mt-1`}
            type="number"
            min="1"
            max="100"
            step="1"
            required
            value={roomForm.capacity}
            onChange={(event) =>
              setRoomForm({ ...roomForm, capacity: event.target.value })
            }
          />
        </label>
        <button
          disabled={busy}
          className="self-end rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Add room
        </button>
      </form>

      {error && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg bg-teal-100 p-3 text-sm text-teal-900">
          {notice}
        </p>
      )}

      <section className="space-y-3">
        {rooms.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            No rooms yet. Add a room to create its seats.
          </p>
        ) : (
          rooms.map((room) => (
            <article
              key={room.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Room {room.roomNo}</h2>
                  <p className="text-sm text-slate-500">
                    {room.seats.filter((seat) => seat.userId !== null).length} of{" "}
                    {room.capacity} seats occupied
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setRoomDraft({
                        id: room.id,
                        roomNo: room.roomNo,
                        capacity: String(room.capacity),
                      })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    Edit room
                  </button>
                  <button
                    onClick={() => deleteRoom(room)}
                    disabled={busy}
                    className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {roomDraft?.id === room.id && (
                <form
                  onSubmit={saveRoom}
                  className="grid gap-2 sm:grid-cols-[2fr_1fr_auto_auto]"
                >
                  <input
                    className={field}
                    maxLength={20}
                    required
                    aria-label="Room number"
                    value={roomDraft.roomNo}
                    onChange={(event) =>
                      setRoomDraft({ ...roomDraft, roomNo: event.target.value })
                    }
                  />
                  <input
                    className={field}
                    type="number"
                    min="1"
                    max="100"
                    required
                    aria-label="Room capacity"
                    value={roomDraft.capacity}
                    onChange={(event) =>
                      setRoomDraft({
                        ...roomDraft,
                        capacity: event.target.value,
                      })
                    }
                  />
                  <button
                    disabled={busy}
                    className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomDraft(null)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {room.seats.map((seat) => {
                  const draft = seatDrafts[seat.id] || {
                    userId: seat.userId === null ? "" : String(seat.userId),
                    monthlyRent: String(seat.monthlyRent),
                  };
                  return (
                    <div
                      key={seat.id}
                      className="space-y-2 rounded-xl border border-slate-200 p-3"
                    >
                      <p className="text-sm font-semibold">
                        Seat {seat.label}
                        <span className="ml-2 font-normal text-slate-500">
                          {seat.userName || "Unassigned"}
                        </span>
                      </p>
                      <select
                        className={field}
                        value={draft.userId}
                        aria-label={`Member for seat ${seat.label}`}
                        onChange={(event) =>
                          setSeatDrafts((current) => ({
                            ...current,
                            [seat.id]: {
                              ...draft,
                              userId: event.target.value,
                            },
                          }))
                        }
                      >
                        <option value="">Unassigned</option>
                        {members.map((member) => (
                          <option key={member.userId} value={member.userId}>
                            {member.name}
                          </option>
                        ))}
                      </select>
                      <label className="block text-xs text-slate-600">
                        Monthly rent (৳)
                        <input
                          className={`${field} mt-1`}
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={draft.monthlyRent}
                          onChange={(event) =>
                            setSeatDrafts((current) => ({
                              ...current,
                              [seat.id]: {
                                ...draft,
                                monthlyRent: event.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                      <button
                        onClick={() => saveSeat(seat)}
                        disabled={busy}
                        className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Save seat
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
