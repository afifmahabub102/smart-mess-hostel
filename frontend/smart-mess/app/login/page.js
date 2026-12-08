"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import { saveLogin } from "../../lib/auth";

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", identifier: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      let data;
      if (mode === "login") {
        data = await api("/auth/login", {
          method: "POST",
          body: { identifier: form.identifier, password: form.password },
        });
      } else {
        const isEmail = form.identifier.includes("@");
        data = await api("/auth/register", {
          method: "POST",
          body: {
            name: form.name,
            password: form.password,
            ...(isEmail
              ? { email: form.identifier }
              : { phone: form.identifier }),
          },
        });
      }
      saveLogin(data);
      window.location.assign(data.user.isSuperAdmin ? '/admin-overview' : '/mess');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const tab = (m) =>
    `flex-1 rounded-lg py-2.5 text-sm font-semibold ${mode === m
      ? "bg-teal-700 text-white"
      : "border border-teal-700 text-teal-700"
    }`;

  return (
    <div className="flex min-h-screen">
      <section className="hidden flex-1 flex-col bg-linear-to-br from-teal-100 to-teal-300 p-16 text-teal-950 lg:flex">
        <b className="text-lg">Smart Mess</b>
        <h2 className="mt-24 text-5xl font-bold leading-tight">
          Run your mess without
          <br />
          the notebook.
        </h2>
        <ul className="mt-6 space-y-2 text-base">
          <li>• Live meal counts for the manager</li>
          <li>• Automatic monthly hisab and meal rate</li>
          <li>• Settle dues in the fewest payments</li>
        </ul>
      </section>

      <section className="flex flex-1 items-center justify-center bg-slate-100 p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-3">
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={tab("login")}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={tab("register")}
            >
              Register
            </button>
          </div>

          {mode === "register" && (
            <label className="block text-xs text-slate-600">
              Full name
              <input
                className={`${input} mt-1`}
                value={form.name}
                onChange={set("name")}
                required
              />
            </label>
          )}
          <label className="block text-xs text-slate-600">
            Email or phone
            <input
              className={`${input} mt-1`}
              value={form.identifier}
              onChange={set("identifier")}
              required
            />
          </label>
          <label className="block text-xs text-slate-600">
            Password {mode === "register" && "(at least 8 characters)"}
            <input
              type="password"
              className={`${input} mt-1`}
              value={form.password}
              onChange={set("password")}
              required
            />
          </label>

          {error && (
            <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            disabled={busy}
            className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Login"
                : "Create account"}
          </button>
          <p className="text-center text-xs text-slate-500">
            Your role is set by each mess, so there is nothing to pick here.
          </p>
        </form>
      </section>
    </div>
  );
}
