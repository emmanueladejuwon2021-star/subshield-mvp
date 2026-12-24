const test = require("node:test");
const assert = require("node:assert/strict");
const { monthlyCost, seatCost, daysUntil, renewalUrgency, parseSubscriptionsCsv, toCsv } = require("../api/core");
const { hashPassword, verifyPassword, signToken, verifyToken } = require("../api/auth");
const { validateSubscription, validateRegister } = require("../api/validate");

test("monthlyCost normalizes Monthly and Annual plans", () => {
  assert.equal(monthlyCost({ cost: 64, billing_cycle: "Monthly" }), 64);
  assert.equal(monthlyCost({ cost: 180, billing_cycle: "Annual" }), 15);
  assert.equal(monthlyCost({ cost: -10, billing_cycle: "Monthly" }), 0);
});

test("seatCost computes per-seat monthly price safely", () => {
  assert.equal(seatCost({ cost: 64, billing_cycle: "Monthly", total_seats: 8 }), 8);
  assert.equal(seatCost({ cost: 180, billing_cycle: "Annual", total_seats: 5 }), 3);
  assert.equal(seatCost({ cost: 50, billing_cycle: "Monthly", total_seats: 0 }), 50);
});

test("daysUntil and renewalUrgency bucket dates correctly", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  assert.equal(daysUntil("2026-12-24", now), 0);
  assert.equal(daysUntil("2026-12-26", now), 2);
  assert.equal(daysUntil("2026-12-20", now), -4);
  assert.equal(renewalUrgency(-1), "overdue");
  assert.equal(renewalUrgency(1), "1d");
  assert.equal(renewalUrgency(7), "7d");
  assert.equal(renewalUrgency(14), "14d");
  assert.equal(renewalUrgency(30), "30d");
  assert.equal(renewalUrgency(60), "later");
});

test("parseSubscriptionsCsv parses valid rows and reports invalid rows", () => {
  const csv = [
    "name,category,cost,billing_cycle,renewal_date,total_seats,owner_email",
    "Notion,Operations,$120,Annual,2027-02-01,10,ada@co.com",
    "\"Bad, Tool\",Engineering,not-a-number,Monthly,2027-02-01,2,",
    "Linear,Engineering,48,Monthly,2027-01-15,6,dev@co.com",
  ].join("\n");
  const parsed = parseSubscriptionsCsv(csv);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, "Notion");
  assert.equal(parsed.rows[0].cost, 120);
  assert.equal(parsed.rows[1].billing_cycle, "Monthly");
  assert.equal(parsed.errors.length, 1);
});

test("toCsv quotes cells containing commas and quotes", () => {
  const out = toCsv(["name", "note"], [{ name: 'Acme "Pro", Inc', note: "ok" }]);
  assert.equal(out, 'name,note\n"Acme ""Pro"", Inc",ok');
});

test("password hashing and token verification work end-to-end", () => {
  const hash = hashPassword("supersecret123");
  assert.equal(verifyPassword("supersecret123", hash), true);
  assert.equal(verifyPassword("wrong", hash), false);
  const tok = signToken({ sub: 7, orgId: 2, email: "a@b.com", role: "Admin" });
  const payload = verifyToken(tok);
  assert.equal(payload.sub, 7);
  assert.equal(payload.orgId, 2);
  assert.equal(verifyToken(tok + "x"), null);
});

test("validators catch bad subscription and registration payloads", () => {
  assert.equal(validateSubscription({ name: "", cost: -5, billing_cycle: "Weekly", renewal_date: "bad" }).ok, false);
  assert.equal(validateSubscription({ name: "Slack", category: "Operations", cost: 64, billing_cycle: "Monthly", renewal_date: "2027-01-15", total_seats: 8 }).ok, true);
  assert.equal(validateRegister({ name: "A", email: "bad", password: "123", company_name: "" }).ok, false);
});
