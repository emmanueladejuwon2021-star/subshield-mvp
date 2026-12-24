import { useState } from "react";
import { AlertCircle, Bell, ExternalLink, Send } from "lucide-react";
import { money } from "../lib/money";

const FILTERS = [
  { id: "all", label: "All renewals" },
  { id: "7", label: "≤ 7 days" },
  { id: "14", label: "≤ 14 days" },
  { id: "30", label: "≤ 30 days" },
];

export default function Renewals({ items, alerts, currency, onToggleCancel, onDispatchAlerts }) {
  const [windowDays, setWindowDays] = useState("all");

  const filtered = items.filter((s) => {
    if (windowDays === "all") return true;
    return s.daysUntilRenewal >= 0 && s.daysUntilRenewal <= Number(windowDays);
  });

  const dueCount = alerts?.due?.length || 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Renewal Calendar & Alerts</h1>
          <p className="text-sm text-slate-500 mt-1">Catch renewals and notice-period cutoffs before cards get charged.</p>
        </div>
        <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setWindowDays(f.id)}
              className={`px-3 py-1.5 rounded-lg transition ${windowDays === f.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold flex items-center gap-2">
              <Bell size={16} className="text-emerald-600" />
              Renewal Alerts Center
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Active windows: <span className="font-mono">{alerts?.alert_days || "30,14,7,1"}</span> days ·{" "}
              {dueCount} alert{dueCount === 1 ? "" : "s"} due now
              {alerts?.alert_webhook_url ? " · Webhook connected" : alerts?.alert_email ? ` · Email: ${alerts.alert_email}` : " · Configure webhook/email in Insights"}
            </p>
          </div>
          <button
            onClick={onDispatchAlerts}
            disabled={!dueCount}
            className="touch-target inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium px-4 rounded-xl"
          >
            <Send size={14} /> Send / log {dueCount} alert{dueCount === 1 ? "" : "s"}
          </button>
        </div>

        {(alerts?.logs || []).length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">Recent alert history</p>
            <ul className="divide-y divide-slate-100 text-xs">
              {alerts.logs.slice(0, 5).map((log) => (
                <li key={log.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="text-slate-700">{log.message}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 whitespace-nowrap">
                    {log.channel} · {log.delivery_status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {filtered.map((s) => {
          const urgent = s.daysUntilRenewal >= 0 && s.daysUntilRenewal <= 7;
          const soon = s.daysUntilRenewal > 7 && s.daysUntilRenewal <= 14;
          const amount = s.billing_cycle === "Annual" ? s.cost : s.monthlyCost;
          return (
            <div key={s.id} className="bg-white rounded-2xl shadow-card border border-slate-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-semibold">{s.name}</h2>
                  {urgent && (
                    <span className="text-[11px] font-semibold bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full">
                      {s.daysUntilRenewal === 0 ? "Renews today" : `In ${s.daysUntilRenewal}d`} — {money(currency, amount)}/{s.billing_cycle === "Annual" ? "yr" : "mo"}
                    </span>
                  )}
                  {soon && (
                    <span className="text-[11px] font-semibold bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                      In {s.daysUntilRenewal}d — {money(currency, amount)}/{s.billing_cycle === "Annual" ? "yr" : "mo"}
                    </span>
                  )}
                  {Number(s.canceling) === 1 && (
                    <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">Canceling before renewal</span>
                  )}
                  {s.noticeDeadlinePassed && Number(s.canceling) === 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full">
                      <AlertCircle size={12} /> Inside {s.notice_days}d notice window
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {s.category} · Next charge {s.renewal_date}
                  {s.owner_email ? ` · Owner ${s.owner_email}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {s.cancel_url && (
                  <a
                    href={s.cancel_url}
                    target="_blank"
                    rel="noreferrer"
                    className="touch-target inline-flex items-center gap-1 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-xl px-3"
                  >
                    Manage <ExternalLink size={13} />
                  </a>
                )}
                <button
                  onClick={() => onToggleCancel(s)}
                  className={`touch-target text-xs font-medium rounded-xl px-4 border ${
                    Number(s.canceling) === 1
                      ? "bg-slate-100 text-slate-700 border-slate-200"
                      : "bg-white hover:bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {Number(s.canceling) === 1 ? "Keep this tool" : "Cancel before renewal"}
                </button>
              </div>
            </div>
          );
        })}
        {!filtered.length && (
          <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-8 text-center text-sm text-slate-500">
            No renewals in this window.
          </div>
        )}
      </div>
    </div>
  );
}
