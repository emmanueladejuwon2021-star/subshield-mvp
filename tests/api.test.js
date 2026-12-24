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

test("protects private endpoints, has zero mock data, and runs full workflow", async () => {
  const unauth = await api("/api/overview");
  assert.equal(unauth.status, 401);

  // Confirm demo endpoint is removed (hits requireAuth)
  const demoCheck = await api("/api/auth/demo", { method: "POST" });
  assert.equal(demoCheck.status, 401);

  // Register a real workspace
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

  // Starts completely empty (no mock/seed data)
  const overviewStart = await api("/api/overview", { token });
  assert.equal(overviewStart.status, 200);
  assert.equal(overviewStart.data.softwareCount, 0);
  assert.equal(overviewStart.data.employeeCount, 0);
  assert.equal(overviewStart.data.monthlyBurnRate, 0);

  // Bulk import CSV with a renewal 3 days from now
  const soonDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const csv = `name,category,cost,billing_cycle,renewal_date,total_seats\nNotion,Operations,100,Monthly,${soonDate},10`;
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

  // Preview and dispatch renewal alerts against real subscription
  const preview = await api("/api/alerts/preview", { token });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.due.length, 1);
  const dispatched = await api("/api/alerts/dispatch", { method: "POST", token });
  assert.equal(dispatched.status, 201);
  assert.equal(dispatched.data.dispatched, 1);
  const previewAfter = await api("/api/alerts/preview", { token });
  assert.equal(previewAfter.data.logs.length, 1);
});
