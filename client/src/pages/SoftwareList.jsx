import { useMemo, useState } from "react";
import { Pencil, Trash2, Plus, Upload, Download, Search, ExternalLink } from "lucide-react";
import { money } from "../lib/money";

export default function SoftwareList({ items, currency, onAdd, onEdit, onDelete, onImportCsv, onExportCsv }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [billing, setBilling] = useState("All");

  const categories = useMemo(() => ["All", ...new Set(items.map((i) => i.category))], [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      if (category !== "All" && s.category !== category) return false;
      if (billing !== "All" && s.billing_cycle !== billing) return false;
      if (q && !`${s.name} ${s.category} ${s.owner_email || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, query, category, billing]);

  if (!items.length) {
    return (
      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-10 text-center">
        <h1 className="text-xl font-semibold">No apps added yet</h1>
        <p className="text-sm text-slate-500 mt-2">Add the apps you pay for, or upload a spreadsheet (CSV), so you can keep an eye on every bill.</p>
        <div className="mt-5 flex justify-center gap-2 flex-wrap">
          <button onClick={onAdd} className="touch-target inline-flex items-center gap-2 bg-emerald-600 text-white px-5 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add your first app
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-2 bg-white border border-slate-200 px-5 rounded-xl text-sm font-medium">
            <Upload size={16} /> Import list
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Paid Apps</h1>
          <p className="text-sm text-slate-500 mt-1">Showing {filtered.length} of {items.length} apps</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onExportCsv} className="touch-target inline-flex items-center gap-1.5 bg-white border border-slate-200 px-3 rounded-xl text-sm font-medium">
            <Download size={15} /> Download list
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-1.5 bg-white border border-slate-200 px-3 rounded-xl text-sm font-medium">
            <Upload size={15} /> Import list
          </button>
          <button onClick={onAdd} className="touch-target inline-flex items-center gap-1.5 bg-emerald-600 text-white px-4 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add app
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-3 grid sm:grid-cols-3 gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search app, group, or person..."
            className="w-full h-10 pl-9 pr-3 border border-slate-200 rounded-xl text-sm"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 px-3 border border-slate-200 rounded-xl text-sm">
          {categories.map((c) => <option key={c} value={c}>{c === "All" ? "All groups" : c}</option>)}
        </select>
        <select value={billing} onChange={(e) => setBilling(e.target.value)} className="h-10 px-3 border border-slate-200 rounded-xl text-sm">
          <option value="All">Monthly & yearly</option>
          <option value="Monthly">Monthly only</option>
          <option value="Annual">Yearly only</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">App</th>
                <th className="px-4 py-3 font-medium">How often</th>
                <th className="px-4 py-3 font-medium">Seats used</th>
                <th className="px-4 py-3 font-medium">Cost per month</th>
                <th className="px-4 py-3 font-medium">Next bill</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-medium">
                      {s.name}
                      {s.cancel_url && (
                        <a href={s.cancel_url} target="_blank" rel="noreferrer" title="Open billing or cancel page" className="text-slate-400 hover:text-emerald-600">
                          <ExternalLink size={13} />
                        </a>
                      )}
                      {Number(s.canceling) === 1 && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">Canceling</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.category}
                      {s.owner_email ? ` · In charge: ${s.owner_email}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">{s.billing_cycle === "Annual" ? "Yearly" : "Monthly"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {s.activeSeats}/{s.total_seats}
                    {s.activeSeats < s.total_seats && (
                      <span className="ml-2 text-[11px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                        {s.total_seats - s.activeSeats} empty
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    {money(currency, s.monthlyCost)}
                    <div className="text-[11px] font-normal text-slate-400">{money(currency, s.costPerSeat || 0)} per person</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {s.daysUntilRenewal <= 7 && s.daysUntilRenewal >= 0 ? (
                      <span className="text-[11px] bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full">in {s.daysUntilRenewal}d</span>
                    ) : (
                      <span className="text-slate-500">{s.renewal_date}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => onEdit(s)} className="touch-target inline-flex items-center px-2 text-slate-500 hover:text-slate-900" aria-label="Edit">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => onDelete(s)} className="touch-target inline-flex items-center px-2 text-rose-500 hover:text-rose-700" aria-label="Remove">
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No apps match what you searched for.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
