import { localApi } from "./store.js";

const base = import.meta.env.VITE_API_URL || "";
const TOKEN_KEY = "subshield_auth_token";
const MODE_KEY = "subshield_demo_mode";

const isGitHubPages = typeof window !== "undefined" && window.location.hostname.endsWith("github.io");
const forceLocal = import.meta.env.VITE_USE_LOCAL === "true" || isGitHubPages;

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function isDemoMode() {
  return forceLocal || localStorage.getItem(MODE_KEY) === "true";
}

export function setDemoMode(enabled) {
  if (enabled) localStorage.setItem(MODE_KEY, "true");
  else localStorage.removeItem(MODE_KEY);
}

async function request(path, options = {}, { allowLocalFallback = false } = {}) {
  if (isDemoMode() || (allowLocalFallback && forceLocal)) {
    return localHandle(path, options);
  }
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(`${base}${path}`, { ...options, headers });
  } catch {
    throw new Error("Could not reach the SubShield server. Switch to Demo Workspace or check your connection.");
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const err = new Error(data.message || "Something went wrong. Changes were not saved.");
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

function localHandle(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const subMatch = path.match(/^\/api\/subscriptions\/(\d+)$/);
  const empMatch = path.match(/^\/api\/employees\/(\d+)\/status$/);
  const seatMatch = path.match(/^\/api\/seats\/(\d+)\/toggle$/);
  const offMatch = path.match(/^\/api\/offboarding\/(\d+)\/revoke$/);

  if (path === "/api/overview") return localApi.overview();
  if (path === "/api/subscriptions" && method === "GET") return localApi.subscriptions();
  if (path === "/api/subscriptions" && method === "POST") return localApi.addSubscription(body);
  if (path === "/api/subscriptions/import" && method === "POST") return localApi.importSubscriptions(body.csv);
  if (subMatch && method === "PUT") return localApi.updateSubscription(subMatch[1], body);
  if (subMatch && method === "DELETE") return localApi.deleteSubscription(subMatch[1]);
  if (path === "/api/employees" && method === "GET") return localApi.employees();
  if (path === "/api/employees" && method === "POST") return localApi.addEmployee(body);
  if (empMatch && method === "PATCH") return localApi.setEmployeeStatus(empMatch[1], body.status);
  if (path === "/api/offboarding" && method === "GET") return localApi.offboarding();
  if (offMatch && method === "PATCH") return localApi.revokeOffboarding(offMatch[1]);
  if (path === "/api/seats" && method === "GET") return localApi.seats();
  if (path === "/api/seats/assign" && method === "POST") return localApi.assignSeat(body);
  if (seatMatch && method === "PATCH") return localApi.toggleSeat(seatMatch[1]);
  if (path === "/api/renewals") return localApi.renewals();
  if (path === "/api/insights") return localApi.insights();
  if (path === "/api/settings" && method === "GET") return localApi.settings();
  if (path === "/api/settings" && method === "PUT") return localApi.saveSettings(body);
  if (path === "/api/alerts/preview" && method === "GET") return localApi.alertsPreview();
  if (path === "/api/alerts/dispatch" && method === "POST") return localApi.dispatchAlerts();
  if (path === "/api/snapshots/capture" && method === "POST") return localApi.captureSnapshot();
  if (path === "/api/team" && method === "GET") return localApi.team();
  if (path === "/api/team/invite" && method === "POST") return localApi.inviteMember(body);
  throw new Error("Unable to load data—please try again");
}

export const api = {
  // Auth
  login: (body) => request("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  register: (body) => request("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  demoLogin: () => request("/api/auth/demo", { method: "POST" }),
  me: () => {
    if (isDemoMode()) {
      const s = localApi.settings();
      return Promise.resolve({
        user: { id: 1, name: "Ada Okonkwo", email: "demo@northstar.studio", role: "Admin" },
        organization: { id: 1, name: s.company_name, currency_symbol: s.currency_symbol, monthly_budget: s.monthly_budget || 0 },
      });
    }
    return request("/api/auth/me");
  },
  // Core
  overview: () => Promise.resolve(request("/api/overview")),
  subscriptions: () => Promise.resolve(request("/api/subscriptions")),
  addSubscription: (body) => Promise.resolve(request("/api/subscriptions", { method: "POST", body: JSON.stringify(body) })),
  importSubscriptions: (csv) => Promise.resolve(request("/api/subscriptions/import", { method: "POST", body: JSON.stringify({ csv }) })),
  updateSubscription: (id, body) => Promise.resolve(request(`/api/subscriptions/${id}`, { method: "PUT", body: JSON.stringify(body) })),
  deleteSubscription: (id) => Promise.resolve(request(`/api/subscriptions/${id}`, { method: "DELETE" })),
  employees: () => Promise.resolve(request("/api/employees")),
  addEmployee: (body) => Promise.resolve(request("/api/employees", { method: "POST", body: JSON.stringify(body) })),
  setEmployeeStatus: (id, status) => Promise.resolve(request(`/api/employees/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) })),
  offboarding: () => Promise.resolve(request("/api/offboarding")),
  revokeOffboarding: (id) => Promise.resolve(request(`/api/offboarding/${id}/revoke`, { method: "PATCH" })),
  seats: () => Promise.resolve(request("/api/seats")),
  assignSeat: (body) => Promise.resolve(request("/api/seats/assign", { method: "POST", body: JSON.stringify(body) })),
  toggleSeat: (id) => Promise.resolve(request(`/api/seats/${id}/toggle`, { method: "PATCH" })),
  renewals: () => Promise.resolve(request("/api/renewals")),
  insights: () => Promise.resolve(request("/api/insights")),
  settings: () => Promise.resolve(request("/api/settings")),
  saveSettings: (body) => Promise.resolve(request("/api/settings", { method: "PUT", body: JSON.stringify(body) })),
  alertsPreview: () => Promise.resolve(request("/api/alerts/preview")),
  dispatchAlerts: () => Promise.resolve(request("/api/alerts/dispatch", { method: "POST" })),
  captureSnapshot: () => Promise.resolve(request("/api/snapshots/capture", { method: "POST" })),
  team: () => Promise.resolve(request("/api/team")),
  inviteMember: (body) => Promise.resolve(request("/api/team/invite", { method: "POST", body: JSON.stringify(body) })),
  async downloadReportCsv() {
    let csv;
    if (isDemoMode()) {
      csv = localApi.exportCsv();
    } else {
      const res = await fetch(`${base}/api/export/report.csv`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Could not export CSV report");
      csv = await res.text();
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "subshield-spend-report.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
