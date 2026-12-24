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
        <h1 className="text-xl font-semibold">No software tracked yet</h1>
        <p className="text-sm text-slate-500 mt-2">Add tools manually or bulk-import a billing CSV so spend and seats stay visible.</p>
        <div className="mt-5 flex justify-center gap-2 flex-wrap">
          <button onClick={onAdd} className="touch-target inline-flex items-center gap-2 bg-emerald-600 text-white px-5 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add Your First Software
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-2 bg-white border border-slate-200 px-5 rounded-xl text-sm font-medium">
            <Upload size={16} /> Import CSV
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Software List</h1>
          <p className="text-sm text-slate-500 mt-1">{filtered.length} of {items.length} tools shown</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onExportCsv} className="touch-target inline-flex items-center gap-1.5 bg-white border border-slate-200 px-3 rounded-xl text-sm font-medium">
            <Download size={15} /> Export CSV
          </button>
          <button onClick={onImportCsv} className="touch-target inline-flex items-center gap-1.5 bg-white border border-slate-200 px-3 rounded-xl text-sm font-medium">
            <Upload size={15} /> Import CSV
          </button>
          <button onClick={onAdd} className="touch-target inline-flex items-center gap-1.5 bg-emerald-600 text-white px-4 rounded-xl text-sm font-medium">
            <Plus size={16} /> Add software
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-3 grid sm:grid-cols-3 gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tool, category, owner..."
            className="w-full h-10 pl-9 pr-3 border border-slate-200 rounded-xl text-sm"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 px-3 border border-slate-200 rounded-xl text-sm">
          {categories.map((c) => <option key={c} value={c}>{c === "All" ? "All categories" : c}</option>)}
        </select>
        <select value={billing} onChange={(e) => setBilling(e.target.value)} className="h-10 px-3 border border-slate-200 rounded-xl text-sm">
          <option value="All">All billing cycles</option>
          <option value="Monthly">Monthly</option>
          <option value="Annual">Annual</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Tool</th>
                <th className="px-4 py-3 font-medium">Billing</th>
                <th className="px-4 py-3 font-medium">Seats</th>
                <th className="px-4 py-3 font-medium">Monthly cost</th>
                <th className="px-4 py-3 font-medium">Renewal</th>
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
                        <a href={s.cancel_url} target="_blank" rel="noreferrer" title="Open billing / cancel page" className="text-slate-400 hover:text-emerald-600">
                          <ExternalLink size={13} />
                        </a>
                      )}
                      {Number(s.canceling) === 1 && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">Canceling</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.category}
                      {s.owner_email ? ` · ${s.owner_email}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">{s.billing_cycle}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {s.activeSeats}/{s.total_seats}
                    {s.activeSeats < s.total_seats && (
                      <span className="ml-2 text-[11px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                        {s.total_seats - s.activeSeats} unused
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    {money(currency, s.monthlyCost)}
                    <div className="text-[11px] font-normal text-slate-400">{money(currency, s.costPerSeat || 0)}/seat</div>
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
                    No tools match your current filters.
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
