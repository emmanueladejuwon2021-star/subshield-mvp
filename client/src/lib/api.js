const base = import.meta.env.VITE_API_URL || "";
const TOKEN_KEY = "subshield_auth_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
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
    throw new Error("Could not reach the SubShield API server. Please check your connection and try again.");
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

export const api = {
  // Auth
  login: (body) => request("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  register: (body) => request("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  me: () => request("/api/auth/me"),

  // Core
  overview: () => request("/api/overview"),
  subscriptions: () => request("/api/subscriptions"),
  addSubscription: (body) => request("/api/subscriptions", { method: "POST", body: JSON.stringify(body) }),
  importSubscriptions: (csv) => request("/api/subscriptions/import", { method: "POST", body: JSON.stringify({ csv }) }),
  updateSubscription: (id, body) => request(`/api/subscriptions/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteSubscription: (id) => request(`/api/subscriptions/${id}`, { method: "DELETE" }),
  employees: () => request("/api/employees"),
  addEmployee: (body) => request("/api/employees", { method: "POST", body: JSON.stringify(body) }),
  setEmployeeStatus: (id, status) => request(`/api/employees/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  offboarding: () => request("/api/offboarding"),
  revokeOffboarding: (id) => request(`/api/offboarding/${id}/revoke`, { method: "PATCH" }),
  seats: () => request("/api/seats"),
  assignSeat: (body) => request("/api/seats/assign", { method: "POST", body: JSON.stringify(body) }),
  toggleSeat: (id) => request(`/api/seats/${id}/toggle`, { method: "PATCH" }),
  renewals: () => request("/api/renewals"),
  insights: () => request("/api/insights"),
  settings: () => request("/api/settings"),
  saveSettings: (body) => request("/api/settings", { method: "PUT", body: JSON.stringify(body) }),
  alertsPreview: () => request("/api/alerts/preview"),
  dispatchAlerts: () => request("/api/alerts/dispatch", { method: "POST" }),
  captureSnapshot: () => request("/api/snapshots/capture", { method: "POST" }),
  team: () => request("/api/team"),
  inviteMember: (body) => request("/api/team/invite", { method: "POST", body: JSON.stringify(body) }),
  async downloadReportCsv() {
    const res = await fetch(`${base}/api/export/report.csv`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!res.ok) throw new Error("Could not export CSV report");
    const csv = await res.text();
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
