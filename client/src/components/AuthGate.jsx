import { useState } from "react";
import { Shield, ArrowRight } from "lucide-react";

export default function AuthGate({ onLogin, onRegister, error, busy }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    name: "",
    company_name: "",
    currency_symbol: "$",
    email: "",
    password: "",
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === "login") onLogin({ email: form.email, password: form.password });
    else onRegister(form);
  };

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-card border border-slate-100 p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <span className="h-10 w-10 rounded-xl bg-emerald-600 text-white grid place-items-center shrink-0">
            <Shield size={20} />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">SubShield</h1>
            <p className="text-xs text-slate-500">Track the apps your team pays for and stop wasting money on unused seats.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl text-sm font-medium">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`py-2 rounded-lg transition ${mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`py-2 rounded-lg transition ${mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
          >
            Create account
          </button>
        </div>

        {error && (
          <div className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <label className="block text-sm">
                Your name
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Your full name"
                  className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block text-sm">
                  Company name
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                    placeholder="Your company"
                    className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3"
                  />
                </label>
                <label className="block text-sm">
                  Currency
                  <input
                    value={form.currency_symbol}
                    onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                    className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3"
                  />
                </label>
              </div>
            </>
          )}

          <label className="block text-sm">
            Email address
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@company.com"
              className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3"
            />
          </label>
          <label className="block text-sm">
            Password
            <input
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
              className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3"
            />
          </label>

          <button
            disabled={busy}
            className="touch-target w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Get started"}
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
