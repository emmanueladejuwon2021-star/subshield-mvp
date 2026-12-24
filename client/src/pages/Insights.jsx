import { Camera, Download, TrendingDown, TrendingUp, UserPlus } from "lucide-react";
import { money } from "../lib/money";

const colors = ["bg-emerald-500", "bg-sky-500", "bg-amber-500", "bg-violet-500", "bg-rose-500"];

function SpendTrendChart({ history = [], currency }) {
  if (!history.length) {
    return <p className="text-sm text-slate-500">Capture a monthly snapshot to start tracking spend trends.</p>;
  }
  const maxVal = Math.max(10, ...history.map((h) => Math.max(Number(h.monthly_burn || 0), Number(h.wasted_seat_cost || 0))));
  const width = 640;
  const height = 180;
  const padX = 32;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const stepX = history.length > 1 ? innerW / (history.length - 1) : 0;

  const toPoints = (key) =>
    history
      .map((h, i) => {
        const x = history.length > 1 ? padX + i * stepX : width / 2;
        const y = padY + innerH - (Number(h[key] || 0) / maxVal) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[360px] h-44">
          {[0, 0.5, 1].map((t) => {
            const y = padY + innerH - t * innerH;
            return (
              <g key={t}>
                <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={2} y={y + 4} fontSize="10" fill="#94a3b8">
                  {currency}{Math.round(maxVal * t)}
                </text>
              </g>
            );
          })}
          <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={toPoints("monthly_burn")} />
          <polyline fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" strokeLinecap="round" points={toPoints("wasted_seat_cost")} />
          {history.map((h, i) => {
            const x = history.length > 1 ? padX + i * stepX : width / 2;
            const yBurn = padY + innerH - (Number(h.monthly_burn || 0) / maxVal) * innerH;
            return (
              <g key={h.month}>
                <circle cx={x} cy={yBurn} r="3.5" fill="#10b981" />
                <text x={x} y={height - 3} fontSize="10" textAnchor="middle" fill="#64748b">
                  {String(h.month).slice(2)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex items-center gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-emerald-500" /> Monthly burn</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" /> Wasted seat cost</span>
      </div>
    </div>
  );
}

export default function Insights({
  insights,
  currency,
  settings,
  team = [],
  userRole = "Admin",
  onSaveSettings,
  onInvite,
  onExportCsv,
  onCaptureSnapshot,
}) {
  const isAdmin = userRole === "Admin";
  const budget = Number(insights?.monthlyBudget || settings?.monthly_budget || 0);
  const total = Number(insights?.total || 0);
  const overBudget = budget > 0 && total > budget;
  const mom = Number(insights?.momChangePct || 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Cost Insights</h1>
          <p className="text-sm text-slate-500 mt-1">Historical trends, spend attribution, reclaimed savings, and workspace settings.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onCaptureSnapshot} className="touch-target inline-flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 px-4 rounded-xl text-sm font-medium">
            <Camera size={15} /> Capture snapshot
          </button>
          <button onClick={onExportCsv} className="touch-target inline-flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 px-4 rounded-xl text-sm font-medium">
            <Download size={15} /> Export finance CSV
          </button>
        </div>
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
          <p className="text-xs text-slate-500 flex items-center gap-1">
            {mom > 0 ? <TrendingUp size={13} className="text-rose-500" /> : <TrendingDown size={13} className="text-emerald-600" />}
            Month-over-month spend
          </p>
          <p className={`mt-1 text-xl font-semibold ${mom > 0 ? "text-rose-600" : mom < 0 ? "text-emerald-700" : "text-slate-900"}`}>
            {mom > 0 ? `+${mom}%` : `${mom}%`}
          </p>
          <p className="text-xs text-slate-400 mt-1">{insights?.spendHistory?.length || 0} monthly snapshots</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Spend & waste trend</h2>
          <span className="text-xs text-slate-400">Last {insights?.spendHistory?.length || 0} months</span>
        </div>
        <SpendTrendChart history={insights?.spendHistory || []} currency={currency} />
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
          <h2 className="font-semibold">Workspace & alert settings</h2>
          <label className="block text-sm">
            Company name
            <input name="company_name" disabled={!isAdmin} defaultValue={settings?.company_name || ""} className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 disabled:bg-slate-50" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              Currency
              <input name="currency_symbol" disabled={!isAdmin} defaultValue={settings?.currency_symbol || "$"} className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 disabled:bg-slate-50" />
            </label>
            <label className="block text-sm">
              Monthly budget
              <input name="monthly_budget" type="number" min="0" step="1" disabled={!isAdmin} defaultValue={settings?.monthly_budget || 0} className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 disabled:bg-slate-50" />
            </label>
          </div>
          <label className="block text-sm">
            Alert email
            <input name="alert_email" type="email" disabled={!isAdmin} defaultValue={settings?.alert_email || ""} placeholder="finance@company.com" className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 disabled:bg-slate-50" />
          </label>
          <label className="block text-sm">
            Slack / webhook URL
            <input name="alert_webhook_url" type="url" disabled={!isAdmin} defaultValue={settings?.alert_webhook_url || ""} placeholder="https://hooks.slack.com/..." className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 disabled:bg-slate-50" />
          </label>
          <label className="block text-sm">
            Alert days (comma-separated)
            <input name="alert_days" disabled={!isAdmin} defaultValue={settings?.alert_days || "30,14,7,1"} className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3 font-mono text-xs disabled:bg-slate-50" />
          </label>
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
