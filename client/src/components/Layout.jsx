import { NavLink } from "react-router-dom";
import { LayoutDashboard, AppWindow, Users, CalendarClock, PieChart, Shield, LogOut } from "lucide-react";

const tabs = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/software", label: "Software", icon: AppWindow },
  { to: "/seats", label: "Seat Audit", icon: Users },
  { to: "/renewals", label: "Renewals", icon: CalendarClock },
  { to: "/insights", label: "Insights", icon: PieChart },
];

export default function Layout({ companyName, monthlyBurn, currency, user, pendingOffboarding = 0, demoMode, onLogout, children }) {
  return (
    <div className="min-h-screen bg-paper pb-24 lg:pb-8">
      <header className="hidden lg:block sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center gap-4">
          <div className="flex items-center gap-2 font-semibold shrink-0">
            <span className="h-8 w-8 rounded-lg bg-emerald-600 text-white grid place-items-center">
              <Shield size={16} />
            </span>
            <span>SubShield</span>
            {demoMode && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
                Demo
              </span>
            )}
          </div>
          <div className="text-sm text-slate-500 truncate max-w-[160px]">{companyName || "My Company"}</div>
          <nav className="flex items-center gap-1 ml-2">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.to === "/"}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium touch-target inline-flex items-center gap-1.5 ${
                    isActive ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {t.label}
                {t.to === "/seats" && pendingOffboarding > 0 && (
                  <span className="text-[10px] font-semibold bg-amber-500 text-white px-1.5 py-0.5 rounded-full leading-none">
                    {pendingOffboarding}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-sm font-semibold text-emerald-700 whitespace-nowrap">
              {currency}{Number(monthlyBurn || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
            </div>
            {user && (
              <div className="hidden xl:flex flex-col text-right leading-tight">
                <span className="text-xs font-medium text-slate-800">{user.name}</span>
                <span className="text-[10px] text-slate-500">{user.role}</span>
              </div>
            )}
            <button
              onClick={onLogout}
              title="Sign out"
              className="touch-target inline-flex items-center justify-center px-2.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>
      <div className="lg:hidden sticky top-0 z-40 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <span className="h-8 w-8 rounded-lg bg-emerald-600 text-white grid place-items-center">
            <Shield size={16} />
          </span>
          SubShield
          {demoMode && <span className="text-[10px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">Demo</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-emerald-700">{currency}{Number(monthlyBurn || 0).toFixed(0)}/mo</span>
          <button onClick={onLogout} aria-label="Sign out" className="text-slate-500">
            <LogOut size={16} />
          </button>
        </div>
      </div>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5">{children}</main>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 grid grid-cols-5 z-40">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === "/"}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium touch-target ${
                  isActive ? "text-emerald-700" : "text-slate-500"
                }`
              }
            >
              <Icon size={18} />
              {t.to === "/seats" && pendingOffboarding > 0 && (
                <span className="absolute top-1.5 right-4 h-2 w-2 rounded-full bg-amber-500" />
              )}
              <span className="leading-tight text-center px-1">{t.label.split(" ")[0]}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
