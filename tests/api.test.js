const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tmpDbPath = path.join(os.tmpdir(), `subshield-test-${Date.now()}.db`);
process.env.TURSO_DATABASE_URL = `file:${tmpDbPath}`;

const app = require("../api/index");
const { initDb, resetClient } = require("../api/db");

let server;
let baseUrl;

test.before(async () => {
  resetClient();
  app.resetDbReady();
  await initDb();
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(() => {
  if (server) server.close();
  if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
});

async function api(route, { method = "GET", token, body } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json, headers: res.headers };
}

test("protects private endpoints and isolates tenant workspaces", async () => {
  const unauth = await api("/api/overview");
  assert.equal(unauth.status, 401);

  const demo = await api("/api/auth/demo", { method: "POST" });
  assert.equal(demo.status, 200);
  assert.ok(demo.data.token);

  const demoOverview = await api("/api/overview", { token: demo.data.token });
  assert.equal(demoOverview.status, 200);
  assert.equal(demoOverview.data.companyName, "Northstar Studio");
  assert.ok(demoOverview.data.pendingOffboardingCount >= 1);

  // Register a brand new isolated workspace
  const reg = await api("/api/auth/register", {
    method: "POST",
    body: {
      name: "Test Owner",
      email: "owner@acme-test.io",
      password: "password123",
      company_name: "Acme Test",
      currency_symbol: "£",
    },
  });
  assert.equal(reg.status, 201);
  const token = reg.data.token;

  // Verify tenant isolation: new workspace starts empty
  const acmeSubs = await api("/api/subscriptions", { token });
  assert.equal(acmeSubs.status, 200);
  assert.equal(acmeSubs.data.length, 0);

  // Bulk import CSV and skip duplicate on second import
  const csv = "name,category,cost,billing_cycle,renewal_date,total_seats\nNotion,Operations,100,Monthly,2027-02-01,10";
  const imp1 = await api("/api/subscriptions/import", { method: "POST", token, body: { csv } });
  assert.equal(imp1.status, 201);
  assert.equal(imp1.data.imported, 1);

  const imp2 = await api("/api/subscriptions/import", { method: "POST", token, body: { csv } });
  assert.equal(imp2.data.imported, 0);
  assert.equal(imp2.data.skipped, 1);

  // Create employee, assign seat, offboard, revoke, and verify savings event logged
  const emp = await api("/api/employees", { method: "POST", token, body: { full_name: "Jane Doe", department: "Engineering" } });
  assert.equal(emp.status, 201);
  const subList = await api("/api/subscriptions", { token });
  const subId = subList.data[0].id;

  const seat = await api("/api/seats/assign", { method: "POST", token, body: { subscription_id: subId, employee_id: emp.data.id } });
  assert.equal(seat.status, 201);

  const dep = await api(`/api/employees/${emp.data.id}/status`, { method: "PATCH", token, body: { status: "Departed" } });
  assert.equal(dep.data.createdTasks, 1);

  const tasks = await api("/api/offboarding", { token });
  assert.equal(tasks.data.length, 1);

  const revoked = await api(`/api/offboarding/${tasks.data[0].id}/revoke`, { method: "PATCH", token });
  assert.equal(revoked.status, 200);

  const insights = await api("/api/insights", { token });
  assert.equal(insights.data.totalSavedMonthly, 10);

  // Export CSV report
  const exp = await api("/api/export/report.csv", { token });
  assert.equal(exp.status, 200);
  assert.ok(String(exp.data).includes("Notion"));

  // Capture spend snapshot & verify in insights
  const snap = await api("/api/snapshots/capture", { method: "POST", token });
  assert.equal(snap.status, 201);
  assert.equal(snap.data.monthly_burn, 100);
  const insAfter = await api("/api/insights", { token });
  assert.equal(insAfter.data.spendHistory.length, 1);

  // Preview and dispatch renewal alerts for demo workspace
  const preview = await api("/api/alerts/preview", { token: demo.data.token });
  assert.equal(preview.status, 200);
  assert.ok(preview.data.due.length >= 1);
  const dispatched = await api("/api/alerts/dispatch", { method: "POST", token: demo.data.token });
  assert.equal(dispatched.status, 201);
  assert.ok(dispatched.data.dispatched >= 1);
  const previewAfter = await api("/api/alerts/preview", { token: demo.data.token });
  assert.ok(previewAfter.data.logs.length >= 1);
});
