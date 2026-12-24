import { Download, TrendingDown, UserPlus } from "lucide-react";
import { money } from "../lib/money";

const colors = ["bg-emerald-500", "bg-sky-500", "bg-amber-500", "bg-violet-500", "bg-rose-500"];

export default function Insights({
  insights,
  currency,
  settings,
  team = [],
  userRole = "Admin",
  onSaveSettings,
  onInvite,
  onExportCsv,
}) {
  const isAdmin = userRole === "Admin";
  const budget = Number(insights?.monthlyBudget || settings?.monthly_budget || 0);
  const total = Number(insights?.total || 0);
  const overBudget = budget > 0 && total > budget;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Cost Insights</h1>
          <p className="text-sm text-slate-500 mt-1">Spend by category and department, reclaimed savings, and workspace controls.</p>
        </div>
        <button onClick={onExportCsv} className="touch-target inline-flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 px-4 rounded-xl text-sm font-medium">
          <Download size={15} /> Export finance CSV
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
          <p className="text-xs text-slate-500">Monthly spend</p>
          <p className="mt-1 text-xl font-semibold">{money(currency, total)}</p>
          {budget > 0 && (
            <p className={`text-xs mt-1 ${overBudget ? "text-rose-600" : "text-emerald-700"}`}>
              {overBudget ? `Over budget by ${money(currency, total - budget)}` : `${money(currency, budget - total)} under budget`}
            </p>
          )}
        </div>
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1"><TrendingDown size={13} className="text-emerald-600" /> Monthly savings reclaimed</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">{money(currency, insights?.totalSavedMonthly || 0)}</p>
          <p className="text-xs text-slate-400 mt-1">{money(currency, insights?.totalSavedAnnual || 0)} annualized</p>
        </div>
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
          <p className="text-xs text-slate-500">Savings events logged</p>
          <p className="mt-1 text-xl font-semibold">{insights?.savingsLedger?.length || 0}</p>
          <p className="text-xs text-slate-400 mt-1">Revocations & cancellations</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-4">
          <h2 className="font-semibold">Spend by category</h2>
          {(insights?.breakdown || []).map((row, i) => (
            <div key={row.category}>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium">{row.category}</span>
                <span>{money(currency, row.monthly)} · {row.share}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${colors[i % colors.length]}`} style={{ width: `${row.share}%` }} />
              </div>
            </div>
          ))}
          {!insights?.breakdown?.length && <p className="text-sm text-slate-500">Add software to see a category breakdown.</p>}
        </div>

        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-4">
          <h2 className="font-semibold">Assigned seat spend by department</h2>
          {(insights?.departmentBreakdown || []).map((row, i) => (
            <div key={row.department}>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium">{row.department}</span>
                <span>{money(currency, row.monthly)} · {row.share}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${colors[(i + 2) % colors.length]}`} style={{ width: `${row.share}%` }} />
              </div>
            </div>
          ))}
          {!insights?.departmentBreakdown?.length && <p className="text-sm text-slate-500">Assign seats in Seat Audit to attribute spend by department.</p>}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-3">
          <h2 className="font-semibold">Savings ledger</h2>
          {(insights?.savingsLedger || []).length ? (
            <ul className="divide-y divide-slate-100">
              {insights.savingsLedger.map((e) => (
                <li key={e.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-800">{e.label}</p>
                    <p className="text-[11px] text-slate-400">{String(e.created_at || "").slice(0, 10)}</p>
                  </div>
                  <span className="font-semibold text-emerald-700 whitespace-nowrap">+{money(currency, e.monthly_amount)}/mo</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Revoke a departed seat or mark a tool canceling to log savings here.</p>
          )}
        </div>

        <form onSubmit={onSaveSettings} className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-3">
          <h2 className="font-semibold">Workspace settings</h2>
          <label className="block text-sm">
            Company name
            <input name="company_name" disabled={!isAdmin} defaultValue={settings?.company_name || ""} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3 disabled:bg-slate-50" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              Currency
              <input name="currency_symbol" disabled={!isAdmin} defaultValue={settings?.currency_symbol || "$"} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3 disabled:bg-slate-50" />
            </label>
            <label className="block text-sm">
              Monthly budget
              <input name="monthly_budget" type="number" min="0" step="1" disabled={!isAdmin} defaultValue={settings?.monthly_budget || 0} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3 disabled:bg-slate-50" />
            </label>
          </div>
          {isAdmin ? (
            <button className="touch-target w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium">
              Save workspace settings
            </button>
          ) : (
            <p className="text-xs text-slate-400">Only workspace Admins can edit settings.</p>
          )}
        </form>
      </div>

      {isAdmin && (
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><UserPlus size={16} className="text-emerald-600" /> Workspace access & roles</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {team.map((m) => (
                <li key={m.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-slate-500">{m.email}</p>
                  </div>
                  <span className="text-xs font-medium bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">{m.role}</span>
                </li>
              ))}
            </ul>
            <form onSubmit={onInvite} className="grid sm:grid-cols-2 gap-2 content-start">
              <input name="name" required placeholder="Teammate name" className="border border-slate-200 rounded-xl h-10 px-3 text-sm" />
              <input name="email" type="email" required placeholder="email@company.com" className="border border-slate-200 rounded-xl h-10 px-3 text-sm" />
              <input name="password" type="password" required minLength={8} placeholder="Temp password (8+)" className="border border-slate-200 rounded-xl h-10 px-3 text-sm" />
              <select name="role" className="border border-slate-200 rounded-xl h-10 px-3 text-sm">
                <option value="Finance">Finance</option>
                <option value="Viewer">Viewer</option>
                <option value="Admin">Admin</option>
              </select>
              <button className="sm:col-span-2 touch-target bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-medium">
                Add teammate
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
