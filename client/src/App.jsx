import { useCallback, useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Toast from "./components/Toast.jsx";
import Modal from "./components/Modal.jsx";
import AuthGate from "./components/AuthGate.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import SoftwareList from "./pages/SoftwareList.jsx";
import SeatAudit from "./pages/SeatAudit.jsx";
import Renewals from "./pages/Renewals.jsx";
import Insights from "./pages/Insights.jsx";
import { api, getToken, setToken, isDemoMode, setDemoMode } from "./lib/api.js";

const emptyForm = {
  name: "",
  category: "Operations",
  cost: "",
  billing_cycle: "Monthly",
  renewal_date: "",
  total_seats: 1,
  owner_email: "",
  cancel_url: "",
  notice_days: 0,
  notes: "",
};

const SAMPLE_CSV = `name,category,cost,billing_cycle,renewal_date,total_seats,owner_email,notice_days
Notion,Operations,96,Annual,2027-02-15,10,ada@company.com,7
Linear,Engineering,48,Monthly,2027-01-10,6,eng@company.com,0
Canva Teams,Design,120,Annual,2027-03-01,5,design@company.com,0`;

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [overview, setOverview] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [offboarding, setOffboarding] = useState([]);
  const [seats, setSeats] = useState([]);
  const [renewals, setRenewals] = useState([]);
  const [alerts, setAlerts] = useState({ due: [], logs: [], alert_days: "30,14,7,1" });
  const [insights, setInsights] = useState({ total: 0, breakdown: [], departmentBreakdown: [], savingsLedger: [], spendHistory: [], momChangePct: 0 });
  const [settings, setSettings] = useState({ company_name: "My Company", currency_symbol: "$", monthly_budget: 0, alert_email: "", alert_webhook_url: "", alert_days: "30,14,7,1" });
  const [team, setTeam] = useState([]);

  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [departName, setDepartName] = useState("");
  const [csvText, setCsvText] = useState("");

  const notify = (message, type = "ok") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3600);
  };

  const loadAll = useCallback(async () => {
    try {
      const [ov, subs, emps, off, st, ren, al, ins, set, tm] = await Promise.all([
        api.overview(),
        api.subscriptions(),
        api.employees(),
        api.offboarding(),
        api.seats(),
        api.renewals(),
        api.alertsPreview(),
        api.insights(),
        api.settings(),
        api.team(),
      ]);
      setOverview(ov);
      setSubscriptions(subs);
      setEmployees(emps);
      setOffboarding(off);
      setSeats(st);
      setRenewals(ren);
      setAlerts(al);
      setInsights(ins);
      setSettings(set);
      setTeam(tm);
    } catch (err) {
      if (err.status === 401) {
        setToken("");
        setUser(null);
      } else {
        notify(err.message || "Unable to load data—please try again", "error");
      }
    }
  }, []);

  useEffect(() => {
    async function boot() {
      if (isDemoMode() || getToken()) {
        try {
          const me = await api.me();
          setUser(me.user);
        } catch {
          setToken("");
          setUser(null);
        }
      }
      setAuthReady(true);
    }
    boot();
  }, []);

  useEffect(() => {
    if (user) loadAll();
  }, [user, loadAll]);

  async function handleLogin(creds) {
    setAuthBusy(true);
    setAuthError("");
    try {
      setDemoMode(false);
      const res = await api.login(creds);
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegister(payload) {
    setAuthBusy(true);
    setAuthError("");
    try {
      setDemoMode(false);
      const res = await api.register(payload);
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleDemo() {
    setAuthBusy(true);
    setAuthError("");
    try {
      if (isDemoMode()) {
        const me = await api.me();
        setUser(me.user);
      } else {
        const res = await api.demoLogin();
        setToken(res.token);
        setUser(res.user);
      }
    } catch {
      setDemoMode(true);
      const me = await api.me();
      setUser(me.user);
    } finally {
      setAuthBusy(false);
    }
  }

  function handleLogout() {
    setToken("");
    setDemoMode(false);
    setUser(null);
    setOverview(null);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-paper grid place-items-center text-sm text-slate-500">
        Loading SubShield...
      </div>
    );
  }

  if (!user) {
    return <AuthGate onLogin={handleLogin} onRegister={handleRegister} onDemo={handleDemo} error={authError} busy={authBusy} />;
  }

  const currency = settings.currency_symbol || overview?.currency || "$";

  async function saveSoftware(e) {
    e.preventDefault();
    const payload = {
      ...form,
      cost: Number(form.cost),
      total_seats: Number(form.total_seats || 1),
      notice_days: Number(form.notice_days || 0),
    };
    try {
      if (form.id) {
        await api.updateSubscription(form.id, payload);
        notify("Changes saved");
      } else {
        await api.addSubscription(payload);
        notify("Subscription added!");
      }
      setModal(null);
      setForm(emptyForm);
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    try {
      const res = await api.importSubscriptions(csvText);
      notify(res.message);
      setModal(null);
      setCsvText("");
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleExportCsv() {
    try {
      await api.downloadReportCsv();
      notify("Exported subshield-spend-report.csv");
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function removeSoftware(item) {
    const prev = subscriptions;
    setSubscriptions((list) => list.filter((s) => s.id !== item.id));
    try {
      await api.deleteSubscription(item.id);
      notify("Software removed");
      await loadAll();
    } catch (err) {
      setSubscriptions(prev);
      notify(err.message || "Something went wrong. Changes were not saved.", "error");
    }
  }

  async function toggleSeat(seat) {
    const prev = seats;
    setSeats((list) => list.map((s) => (s.id === seat.id ? { ...s, is_active: Number(s.is_active) === 1 ? 0 : 1 } : s)));
    try {
      const res = await api.toggleSeat(seat.id);
      notify(res.message);
      await loadAll();
    } catch (err) {
      setSeats(prev);
      notify(err.message || "Something went wrong. Changes were not saved.", "error");
    }
  }

  async function addPerson(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    try {
      await api.addEmployee({
        full_name: String(data.get("full_name") || "").trim(),
        department: String(data.get("department") || "Operations"),
      });
      notify("Team member added");
      e.target.reset();
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function assignSeat(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    try {
      const res = await api.assignSeat({
        employee_id: Number(data.get("employee_id")),
        subscription_id: Number(data.get("subscription_id")),
      });
      notify(res.message);
      e.target.reset();
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function markDeparted(emp) {
    try {
      const res = await api.setEmployeeStatus(emp.id, "Departed");
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function revokeTask(task) {
    try {
      const res = await api.revokeOffboarding(task.id);
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function submitDeparted(e) {
    e.preventDefault();
    const match = employees.find((p) => p.full_name.toLowerCase() === departName.trim().toLowerCase());
    try {
      if (!match) {
        const created = await api.addEmployee({ full_name: departName.trim(), department: "Operations" });
        const res = await api.setEmployeeStatus(created.id, "Departed");
        notify(res.message);
      } else {
        await markDeparted(match);
      }
      setModal(null);
      setDepartName("");
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function toggleCancel(sub) {
    const next = Number(sub.canceling) === 1 ? 0 : 1;
    const prev = renewals;
    setRenewals((list) => list.map((s) => (s.id === sub.id ? { ...s, canceling: next } : s)));
    try {
      await api.updateSubscription(sub.id, { canceling: next });
      notify(next === 1 ? "Marked canceling & logged savings" : "Tool kept active");
      await loadAll();
    } catch (err) {
      setRenewals(prev);
      notify(err.message || "Something went wrong. Changes were not saved.", "error");
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    try {
      await api.saveSettings({
        company_name: data.get("company_name"),
        currency_symbol: data.get("currency_symbol"),
        monthly_budget: Number(data.get("monthly_budget") || 0),
        alert_email: String(data.get("alert_email") || ""),
        alert_webhook_url: String(data.get("alert_webhook_url") || ""),
        alert_days: String(data.get("alert_days") || "30,14,7,1"),
      });
      notify("Workspace settings saved");
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function dispatchAlerts() {
    try {
      const res = await api.dispatchAlerts();
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function captureSnapshot() {
    try {
      const res = await api.captureSnapshot();
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function inviteTeammate(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    try {
      const res = await api.inviteMember({
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        password: String(data.get("password") || ""),
        role: String(data.get("role") || "Viewer"),
      });
      notify(res.message);
      e.target.reset();
      await loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  return (
    <Layout
      companyName={overview?.companyName || settings.company_name}
      monthlyBurn={overview?.monthlyBurnRate}
      currency={currency}
      user={user}
      pendingOffboarding={overview?.pendingOffboardingCount || 0}
      demoMode={isDemoMode()}
      onLogout={handleLogout}
    >
      <Toast toast={toast} onClose={() => setToast(null)} />
      <Routes>
        <Route
          path="/"
          element={
            <Dashboard
              overview={overview}
              onAddSoftware={() => { setForm(emptyForm); setModal("software"); }}
              onLogDeparted={() => setModal("depart")}
              onImportCsv={() => setModal("csv")}
            />
          }
        />
        <Route
          path="/software"
          element={
            <SoftwareList
              items={subscriptions}
              currency={currency}
              onAdd={() => { setForm(emptyForm); setModal("software"); }}
              onEdit={(s) => {
                setForm({
                  id: s.id,
                  name: s.name,
                  category: s.category,
                  cost: s.cost,
                  billing_cycle: s.billing_cycle,
                  renewal_date: s.renewal_date,
                  total_seats: s.total_seats,
                  owner_email: s.owner_email || "",
                  cancel_url: s.cancel_url || "",
                  notice_days: s.notice_days || 0,
                  notes: s.notes || "",
                });
                setModal("software");
              }}
              onDelete={removeSoftware}
              onImportCsv={() => setModal("csv")}
              onExportCsv={handleExportCsv}
            />
          }
        />
        <Route
          path="/seats"
          element={
            <SeatAudit
              seats={seats}
              employees={employees}
              subscriptions={subscriptions}
              offboarding={offboarding}
              currency={currency}
              onToggle={toggleSeat}
              onAssign={assignSeat}
              onDepart={markDeparted}
              onAddPerson={addPerson}
              onRevokeTask={revokeTask}
            />
          }
        />
        <Route
          path="/renewals"
          element={
            <Renewals
              items={renewals}
              alerts={alerts}
              currency={currency}
              onToggleCancel={toggleCancel}
              onDispatchAlerts={dispatchAlerts}
            />
          }
        />
        <Route
          path="/insights"
          element={
            <Insights
              insights={insights}
              currency={currency}
              settings={settings}
              team={team}
              userRole={user.role}
              onSaveSettings={saveSettings}
              onInvite={inviteTeammate}
              onExportCsv={handleExportCsv}
              onCaptureSnapshot={captureSnapshot}
            />
          }
        />
      </Routes>

      {modal === "software" && (
        <Modal title={form.id ? "Edit software" : "Add software"} onClose={() => setModal(null)}>
          <form onSubmit={saveSoftware} className="space-y-3">
            <label className="block text-sm">Tool name
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3" />
            </label>
            <label className="block text-sm">Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3">
                {["Design", "Engineering", "Marketing", "Operations", "Sales", "Security", "Finance", "Other"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">Price
                <input required type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3" />
              </label>
              <label className="block text-sm">Billing
                <select value={form.billing_cycle} onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3">
                  <option>Monthly</option>
                  <option>Annual</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2 block text-sm">Renewal date
                <input required type="date" value={form.renewal_date} onChange={(e) => setForm({ ...form, renewal_date: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3" />
              </label>
              <label className="block text-sm">Seats
                <input required type="number" min="1" value={form.total_seats} onChange={(e) => setForm({ ...form, total_seats: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-11 px-3" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2 block text-sm">Owner email
                <input type="email" value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} placeholder="owner@company.com" className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3" />
              </label>
              <label className="block text-sm">Notice days
                <input type="number" min="0" max="365" value={form.notice_days} onChange={(e) => setForm({ ...form, notice_days: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3" />
              </label>
            </div>
            <label className="block text-sm">Billing / cancellation URL
              <input type="url" value={form.cancel_url} onChange={(e) => setForm({ ...form, cancel_url: e.target.value })} placeholder="https://vendor.com/billing" className="mt-1 w-full border border-slate-200 rounded-xl h-10 px-3" />
            </label>
            <button className="touch-target w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium">Save</button>
          </form>
        </Modal>
      )}

      {modal === "csv" && (
        <Modal title="Bulk import subscriptions (CSV)" onClose={() => setModal(null)}>
          <form onSubmit={handleCsvImport} className="space-y-3">
            <p className="text-xs text-slate-500">
              Paste CSV rows with header: <span className="font-mono">name,category,cost,billing_cycle,renewal_date,total_seats</span>. Duplicates are skipped automatically.
            </p>
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_CSV)}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Load sample CSV template
            </button>
            <textarea
              required
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={SAMPLE_CSV}
              className="w-full border border-slate-200 rounded-xl p-3 text-xs font-mono"
            />
            <button className="touch-target w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium">
              Import CSV
            </button>
          </form>
        </Modal>
      )}

      {modal === "depart" && (
        <Modal title="Offboard departed staff" onClose={() => setModal(null)}>
          <form onSubmit={submitDeparted} className="space-y-3">
            <p className="text-sm text-slate-500">
              Mark a team member departed to flag their paid seats and generate a revocation checklist in Seat Audit.
            </p>
            <input required list="employees-list" value={departName} onChange={(e) => setDepartName(e.target.value)} placeholder="Full name" className="w-full border border-slate-200 rounded-xl h-11 px-3" />
            <datalist id="employees-list">
              {employees.filter((e) => e.status === "Active").map((e) => (
                <option key={e.id} value={e.full_name} />
              ))}
            </datalist>
            <button className="touch-target w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium">
              Offboard & create checklist
            </button>
          </form>
        </Modal>
      )}
    </Layout>
  );
}
