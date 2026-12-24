import { useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, Search, ShieldAlert } from "lucide-react";
import { money } from "../lib/money";

export default function SeatAudit({
  seats,
  employees,
  subscriptions,
  offboarding = [],
  currency,
  onToggle,
  onAssign,
  onDepart,
  onAddPerson,
  onRevokeTask,
}) {
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("All");

  const wasted = seats.filter((s) => Number(s.is_active) === 0);
  const monthlySavings = wasted.reduce((sum, s) => sum + Number(s.cost_per_seat), 0);
  const pendingTasks = offboarding.filter((t) => t.status === "Pending");

  const departments = useMemo(() => ["All", ...new Set(employees.map((e) => e.department))], [employees]);
  const filteredSeats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return seats.filter((s) => {
      if (dept !== "All" && s.department !== dept) return false;
      if (q && !`${s.full_name} ${s.software_name} ${s.department}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [seats, query, dept]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">People & Seats</h1>
          <p className="text-sm text-slate-500 mt-1">See who uses each paid app and turn off seats for people who no longer need them.</p>
        </div>
        <div className="bg-amber-50 text-amber-800 text-sm font-medium px-4 py-2 rounded-xl border border-amber-200">
          Could save {money(currency, monthlySavings)} every month
        </div>
      </div>

      {pendingTasks.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-amber-900">
            <ShieldAlert size={18} className="text-amber-600" />
            Apps to turn off ({pendingTasks.length} left to do)
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingTasks.map((t) => (
              <div key={t.id} className="bg-white rounded-xl border border-amber-100 p-3 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-sm text-slate-900">{t.software_name}</p>
                    <p className="text-xs text-slate-500">{t.full_name} · {t.department}</p>
                  </div>
                  <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                    {money(currency, t.monthly_amount)}/mo
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-auto">
                  <button
                    onClick={() => onRevokeTask(t)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-3 rounded-lg"
                  >
                    <CheckCircle2 size={14} /> Turn off & save money
                  </button>
                  {t.cancel_url && (
                    <a
                      href={t.cancel_url}
                      target="_blank"
                      rel="noreferrer"
                      title="Open app billing page"
                      className="p-2 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-3">
        <form className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 grid sm:grid-cols-3 gap-2" onSubmit={onAddPerson}>
          <input name="full_name" required placeholder="Person's name" className="border border-slate-200 rounded-xl px-3 h-11 text-sm" />
          <select name="department" className="border border-slate-200 rounded-xl px-3 h-11 text-sm">
            <option>Engineering</option>
            <option>Design</option>
            <option>Marketing</option>
            <option>Operations</option>
            <option>Sales</option>
            <option>Finance</option>
          </select>
          <button className="touch-target bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium">Add person</button>
        </form>
        <form className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 grid sm:grid-cols-3 gap-2" onSubmit={onAssign}>
          <select name="employee_id" required className="border border-slate-200 rounded-xl px-3 h-11 text-sm">
            <option value="">Pick a person</option>
            {employees.filter((e) => e.status === "Active").map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </select>
          <select name="subscription_id" required className="border border-slate-200 rounded-xl px-3 h-11 text-sm">
            <option value="">Pick an app</option>
            {subscriptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button className="touch-target bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium">Give seat</button>
        </form>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4">
          <h2 className="font-semibold mb-3">Team ({employees.length})</h2>
          <ul className="divide-y divide-slate-100">
            {employees.map((e) => (
              <li key={e.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{e.full_name}</p>
                  <p className="text-xs text-slate-500">{e.department} · {e.seats?.length || 0} app{e.seats?.length === 1 ? "" : "s"}</p>
                </div>
                {e.status === "Active" ? (
                  <button onClick={() => onDepart(e)} className="text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 px-3 py-2 rounded-lg shrink-0">
                    Left team
                  </button>
                ) : (
                  <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-full shrink-0">Left</span>
                )}
              </li>
            ))}
            {!employees.length && <li className="py-4 text-sm text-slate-500">Add your team members above to get started.</li>}
          </ul>
        </div>
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-card border border-slate-100 overflow-hidden">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
            <span className="font-semibold">Who uses each app ({filteredSeats.length})</span>
            <div className="flex gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search person or app..."
                  className="h-9 pl-8 pr-2.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-9 px-2.5 border border-slate-200 rounded-lg text-xs">
                {departments.map((d) => <option key={d} value={d}>{d === "All" ? "All teams" : d}</option>)}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2 font-medium">Person</th>
                  <th className="px-4 py-2 font-medium">App</th>
                  <th className="px-4 py-2 font-medium">Cost/mo</th>
                  <th className="px-4 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {filteredSeats.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100">
                    <td className="px-4 py-2">
                      <div className="font-medium">{s.full_name}</div>
                      <div className="text-[11px] text-slate-400">{s.department}</div>
                    </td>
                    <td className="px-4 py-2">{s.software_name}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{money(currency, s.cost_per_seat)}</td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => onToggle(s)}
                        className={`text-xs font-medium px-3 py-1.5 rounded-lg ${Number(s.is_active) === 1 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                      >
                        {Number(s.is_active) === 1 ? "In use" : "Not used"}
                      </button>
                    </td>
                  </tr>
                ))}
                {!filteredSeats.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500 text-sm">No seats to show yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
