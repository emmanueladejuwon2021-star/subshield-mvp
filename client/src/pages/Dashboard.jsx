import { Plus, UserMinus, Upload, AlertTriangle, TrendingDown } from "lucide-react";
import { Link } from "react-router-dom";
import { money } from "../lib/money";

export default function Dashboard({ overview, onAddSoftware, onLogDeparted, onImportCsv }) {
  if (!overview) return null;
  const budget = Number(overview.monthlyBudget || 0);
  const pct = budget > 0 ? Math.min(100, Number(overview.budgetUtilization || 0)) : 0;
  const overBudget = budget > 0 && overview.monthlyBurnRate > budget;

  const cards = [
    { label: "Spent each month", value: money(overview.currency, overview.monthlyBurnRate), hint: `${overview.softwareCount || 0} paid apps` },
    { label: "Spent each year", value: money(overview.currency, overview.annualSpending), hint: "Estimated over 12 months" },
    { label: "Unused seats cost", value: money(overview.currency, overview.wastedSeatCost), hint: "Seats no one is using", warn: overview.wastedSeatCost > 0 },
    { label: "Money saved", value: money(overview.currency, overview.monthlySavingsReclaimed || 0), hint: "Saved every month", good: (overview.monthlySavingsReclaimed || 0) > 0 },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
          <p className="text-sm text-slate-500 mt-1">An easy look at what {overview.companyName} pays for every month.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onAddSoftware} className="touch-target inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add app
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 px-4 rounded-xl text-sm font-medium">
            <Upload size={16} /> Import list
          </button>
          <button onClick={onLogDeparted} className="touch-target inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 px-4 rounded-xl text-sm font-medium">
            <UserMinus size={16} /> Someone left
          </button>
        </div>
      </div>

      {overview.pendingOffboardingCount > 0 && (
        <Link to="/seats" className="block bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3 hover:bg-amber-100/70 transition">
          <div className="flex items-center gap-3">
            <AlertTriangle size={20} className="text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-900">
                {overview.pendingOffboardingCount} paid seat{overview.pendingOffboardingCount === 1 ? "" : "s"} still need to be turned off
              </p>
              <p className="text-xs text-amber-700">Go to People & Seats to remove access for staff who left and save money.</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-amber-800 bg-white px-3 py-1.5 rounded-lg border border-amber-200 shrink-0">
            Check list →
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
            <span className="font-semibold text-slate-800">Monthly budget used</span>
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
              You are over budget by {money(overview.currency, overview.monthlyBurnRate - budget)} this month. Check unused seats or upcoming bills.
            </p>
          )}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Bills due in the next 30 days</h2>
          <Link to="/renewals" className="text-xs font-medium text-emerald-700 hover:underline">
            See all bills →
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
                      {r.billing_cycle === "Annual" ? "Yearly" : "Monthly"} · {r.category} · {money(overview.currency, r.monthlyCost)}/mo
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${badge}`}>
                    {r.days === 0 ? "Due today" : `In ${r.days} day${r.days === 1 ? "" : "s"}`}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No bills coming up in the next 30 days.</p>
        )}
      </div>
    </div>
  );
}
