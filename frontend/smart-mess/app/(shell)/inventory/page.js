"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

const UNITS = ["kg", "g", "L", "ml", "pcs", "dz", "pack"];
const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const quantity = (value) =>
  Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

export default function InventoryPage() {
  const [data, setData] = useState({ items: [], logs: [] });
  const [form, setForm] = useState({
    name: "",
    unit: "kg",
    stock: "0",
    alertBelow: "0",
  });
  const [adjustments, setAdjustments] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api("/inventory")
      .then((result) => {
        if (!cancelled) {
          setData(result);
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

  async function createItem(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/inventory", {
        method: "POST",
        body: {
          ...form,
          stock: Number(form.stock),
          alertBelow: Number(form.alertBelow),
        },
      });
      setForm({ name: "", unit: "kg", stock: "0", alertBelow: "0" });
      setNotice("Inventory item added.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function adjustStock(event, item) {
    event.preventDefault();
    const adjustment = adjustments[item.id] || { changeQty: "", reason: "" };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/inventory/${item.id}/adjust`, {
        method: "POST",
        body: {
          changeQty: Number(adjustment.changeQty),
          reason: adjustment.reason,
        },
      });
      setAdjustments({ ...adjustments, [item.id]: { changeQty: "", reason: "" } });
      setNotice(`${item.name} stock updated.`);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveItem(event, id) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/inventory/${id}`, {
        method: "PATCH",
        body: {
          name: editForm.name,
          unit: editForm.unit,
          alertBelow: Number(editForm.alertBelow),
        },
      });
      setEditingId(null);
      setNotice("Inventory item updated.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const lowStockCount = data.items.filter((item) => item.isLow).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Tracked items</p>
          <p className="mt-1 text-2xl font-bold">{data.items.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Low stock</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{lowStockCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Stock history</p>
          <p className="mt-1 text-2xl font-bold">{data.logs.length}</p>
          <p className="text-xs text-slate-500">most recent changes</p>
        </div>
      </div>

      <form
        onSubmit={createItem}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <h2 className="font-semibold sm:col-span-2 lg:col-span-5">
          Add inventory item
        </h2>
        <label className="text-xs text-slate-600">
          Item name
          <input
            className={`${field} mt-1`}
            maxLength={80}
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </label>
        <label className="text-xs text-slate-600">
          Unit
          <select
            className={`${field} mt-1`}
            value={form.unit}
            onChange={(event) => setForm({ ...form, unit: event.target.value })}
          >
            {UNITS.map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Opening stock
          <input
            className={`${field} mt-1`}
            type="number"
            min="0"
            step="0.01"
            required
            value={form.stock}
            onChange={(event) => setForm({ ...form, stock: event.target.value })}
          />
        </label>
        <label className="text-xs text-slate-600">
          Alert below
          <input
            className={`${field} mt-1`}
            type="number"
            min="0"
            step="0.01"
            required
            value={form.alertBelow}
            onChange={(event) =>
              setForm({ ...form, alertBelow: event.target.value })
            }
          />
        </label>
        <button
          disabled={busy}
          className="self-end rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Add item"}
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
        <h2 className="font-semibold">Current stock</h2>
        {data.items.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            No inventory items yet.
          </p>
        ) : (
          data.items.map((item) => {
            const adjustment = adjustments[item.id] || {
              changeQty: "",
              reason: "",
            };
            const editing = editingId === item.id;
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{item.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Stock: <b>{quantity(item.stock)} {item.unit}</b> · Alert
                      below {quantity(item.alertBelow)} {item.unit}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${item.isLow ? "bg-amber-100 text-amber-800" : "bg-teal-100 text-teal-800"}`}
                  >
                    {item.isLow ? "Low stock" : "In stock"}
                  </span>
                </div>

                {editing ? (
                  <form
                    onSubmit={(event) => saveItem(event, item.id)}
                    className="mt-3 grid gap-2 sm:grid-cols-4"
                  >
                    <input
                      className={field}
                      maxLength={80}
                      required
                      aria-label="Item name"
                      value={editForm.name}
                      onChange={(event) =>
                        setEditForm({ ...editForm, name: event.target.value })
                      }
                    />
                    <select
                      className={field}
                      aria-label="Item unit"
                      value={editForm.unit}
                      onChange={(event) =>
                        setEditForm({ ...editForm, unit: event.target.value })
                      }
                    >
                      {UNITS.map((unit) => (
                        <option key={unit}>{unit}</option>
                      ))}
                    </select>
                    <input
                      className={field}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      aria-label="Alert threshold"
                      value={editForm.alertBelow}
                      onChange={(event) =>
                        setEditForm({
                          ...editForm,
                          alertBelow: event.target.value,
                        })
                      }
                    />
                    <div className="flex gap-2">
                      <button
                        disabled={busy}
                        className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                    <form
                      onSubmit={(event) => adjustStock(event, item)}
                      className="grid flex-1 gap-2 sm:grid-cols-[1fr_2fr_auto]"
                    >
                      <input
                        className={field}
                        type="number"
                        step="0.01"
                        placeholder="Change (+/-)"
                        aria-label={`Stock change for ${item.name}`}
                        value={adjustment.changeQty}
                        onChange={(event) =>
                          setAdjustments({
                            ...adjustments,
                            [item.id]: {
                              ...adjustment,
                              changeQty: event.target.value,
                            },
                          })
                        }
                        required
                      />
                      <input
                        className={field}
                        maxLength={100}
                        placeholder="Reason"
                        aria-label={`Reason for ${item.name} stock change`}
                        value={adjustment.reason}
                        onChange={(event) =>
                          setAdjustments({
                            ...adjustments,
                            [item.id]: {
                              ...adjustment,
                              reason: event.target.value,
                            },
                          })
                        }
                        required
                      />
                      <button
                        disabled={busy}
                        className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Adjust stock
                      </button>
                    </form>
                    <button
                      onClick={() => {
                        setEditingId(item.id);
                        setEditForm({
                          name: item.name,
                          unit: item.unit,
                          alertBelow: String(item.alertBelow),
                        });
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      Edit item
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Recent stock changes</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2">Time</th>
              <th>Item</th>
              <th>Change</th>
              <th>Reason</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {data.logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No stock changes recorded yet.
                </td>
              </tr>
            ) : (
              data.logs.map((log) => (
                <tr key={log.id} className="border-t border-slate-200">
                  <td className="whitespace-nowrap py-2.5">{log.createdAt}</td>
                  <td>{log.itemName}</td>
                  <td className={log.changeQty < 0 ? "text-red-700" : "text-teal-700"}>
                    {log.changeQty > 0 ? "+" : ""}
                    {quantity(log.changeQty)} {log.itemUnit}
                  </td>
                  <td>{log.reason}</td>
                  <td>{log.createdBy || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
