import { Plus, UserMinus, Upload, AlertTriangle, TrendingDown } from "lucide-react";
import { Link } from "react-router-dom";
import { money } from "../lib/money";

export default function Dashboard({ overview, onAddSoftware, onLogDeparted, onImportCsv }) {
  if (!overview) return null;
  const budget = Number(overview.monthlyBudget || 0);
  const pct = budget > 0 ? Math.min(100, Number(overview.budgetUtilization || 0)) : 0;
  const overBudget = budget > 0 && overview.monthlyBurnRate > budget;

  const cards = [
    { label: "Monthly burn rate", value: money(overview.currency, overview.monthlyBurnRate), hint: `${overview.softwareCount || 0} active tools` },
    { label: "Annual spending", value: money(overview.currency, overview.annualSpending), hint: "Projected 12 months" },
    { label: "Wasted seat cost", value: money(overview.currency, overview.wastedSeatCost), hint: "Inactive or departed seats", warn: overview.wastedSeatCost > 0 },
    { label: "Savings reclaimed", value: money(overview.currency, overview.monthlySavingsReclaimed || 0), hint: "Monthly recurring savings", good: (overview.monthlySavingsReclaimed || 0) > 0 },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Software spend, seat waste, and renewal risk for {overview.companyName}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onAddSoftware} className="touch-target inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add software
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 px-4 rounded-xl text-sm font-medium">
            <Upload size={16} /> Import CSV
          </button>
          <button onClick={onLogDeparted} className="touch-target inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 px-4 rounded-xl text-sm font-medium">
            <UserMinus size={16} /> Offboard staff
          </button>
        </div>
      </div>

      {overview.pendingOffboardingCount > 0 && (
        <Link to="/seats" className="block bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3 hover:bg-amber-100/70 transition">
          <div className="flex items-center gap-3">
            <AlertTriangle size={20} className="text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-900">
                {overview.pendingOffboardingCount} departed seat{overview.pendingOffboardingCount === 1 ? "" : "s"} still pending revocation
              </p>
              <p className="text-xs text-amber-700">Open Seat Audit to revoke licenses and log monthly savings.</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-amber-800 bg-white px-3 py-1.5 rounded-lg border border-amber-200 shrink-0">
            Review →
          </span>
        </Link>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-2xl p-4 shadow-card border border-slate-100">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              {c.good && <TrendingDown size={13} className="text-emerald-600" />}
              {c.label}
            </p>
            <p className={`mt-2 text-xl font-semibold ${c.warn ? "text-amber-600" : c.good ? "text-emerald-700" : "text-slate-900"}`}>{c.value}</p>
            <p className="text-xs text-slate-400 mt-1">{c.hint}</p>
          </div>
        ))}
      </div>

      {budget > 0 && (
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-800">Monthly budget utilization</span>
            <span className={overBudget ? "text-rose-600 font-semibold" : "text-slate-600"}>
              {money(overview.currency, overview.monthlyBurnRate)} / {money(overview.currency, budget)} ({overview.budgetUtilization}%)
            </span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${overBudget ? "bg-rose-500" : pct > 85 ? "bg-amber-500" : "bg-emerald-500"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {overBudget && (
            <p className="text-xs text-rose-600">
              Over monthly budget by {money(overview.currency, overview.monthlyBurnRate - budget)}. Review unused seats or upcoming renewals.
            </p>
          )}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Upcoming renewals (next 30 days)</h2>
          <Link to="/renewals" className="text-xs font-medium text-emerald-700 hover:underline">
            View full calendar →
          </Link>
        </div>
        {overview.upcomingRenewals?.length ? (
          <ul className="divide-y divide-slate-100">
            {overview.upcomingRenewals.map((r) => {
              const badge =
                r.days <= 7
                  ? "bg-rose-50 text-rose-700"
                  : r.days <= 14
                  ? "bg-amber-50 text-amber-700"
                  : "bg-slate-100 text-slate-600";
              return (
                <li key={r.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-slate-500">
                      {r.billing_cycle} · {r.category} · {money(overview.currency, r.monthlyCost)}/mo
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${badge}`}>
                    {r.days === 0 ? "Renews today" : `In ${r.days} day${r.days === 1 ? "" : "s"}`}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No charges due in the next 30 days.</p>
        )}
      </div>
    </div>
  );
}
