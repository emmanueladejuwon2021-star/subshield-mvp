const express = require("express");
const cors = require("cors");
const { getClient, initDb } = require("./db");
const { hashPassword, verifyPassword, signToken, requireAuth, requireRole } = require("./auth");
const { monthlyCost, seatCost, daysUntil, renewalUrgency, parseSubscriptionsCsv, toCsv, parseAlertDays, computeDueAlerts, computeMomChange } = require("./core");
const { validateSubscription, validateEmployee, validateRegister, validateInvite } = require("./validate");

const app = express();

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowed =
      origin.includes("github.io") ||
      origin.includes("localhost") ||
      origin.includes("127.0.0.1") ||
      origin.includes("vercel.app");
    callback(null, allowed);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "2mb" }));

let ready;
function ensureDb(req, res, next) {
  if (!ready) ready = initDb();
  ready.then(() => next()).catch((err) => {
    console.error(err);
    res.status(500).json({ code: "DB_ERROR", message: "Unable to load data—please try again" });
  });
}

function resetDbReady() {
  ready = null;
}

app.use("/api", ensureDb);

app.get("/api/health", (req, res) => {
  res.json({ ok: true, product: "SubShield", version: "2.0.0" });
});

function formatAuthResponse(user, org) {
  const token = signToken({
    sub: user.id,
    orgId: org.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  return {
    token,
    user: { id: Number(user.id), name: user.name, email: user.email, role: user.role },
    organization: {
      id: Number(org.id),
      name: org.name,
      currency_symbol: org.currency_symbol,
      monthly_budget: Number(org.monthly_budget || 0),
    },
  };
}

// --- Auth Routes ---

app.post("/api/auth/register", async (req, res) => {
  try {
    const check = validateRegister(req.body || {});
    if (!check.ok) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: check.errors[0], errors: check.errors });
    }
    const { name, email, password, company_name, currency_symbol } = check.data;
    const db = getClient();
    const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [email] });
    if (existing.rows.length) {
      return res.status(409).json({ code: "EMAIL_EXISTS", message: "An account with this email already exists" });
    }
    const orgRes = await db.execute({
      sql: "INSERT INTO organizations (name, currency_symbol, monthly_budget) VALUES (?, ?, 0)",
      args: [company_name, currency_symbol],
    });
    const orgId = Number(orgRes.lastInsertRowid);
    const userRes = await db.execute({
      sql: "INSERT INTO users (organization_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'Admin')",
      args: [orgId, name, email, hashPassword(password)],
    });
    const user = { id: Number(userRes.lastInsertRowid), name, email, role: "Admin" };
    const org = { id: orgId, name: company_name, currency_symbol, monthly_budget: 0 };
    res.status(201).json(formatAuthResponse(user, org));
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not create workspace" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: "Email and password are required" });
    }
    const db = getClient();
    const userRes = await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: [email] });
    const user = userRes.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ code: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    }
    const orgRes = await db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [user.organization_id] });
    res.json(formatAuthResponse(user, orgRes.rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to sign in right now" });
  }
});

app.post("/api/auth/demo", async (req, res) => {
  try {
    const db = getClient();
    const userRes = await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: ["demo@northstar.studio"] });
    const user = userRes.rows[0];
    if (!user) {
      return res.status(404).json({ code: "NOT_FOUND", message: "Demo workspace is not available" });
    }
    const orgRes = await db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [user.organization_id] });
    res.json(formatAuthResponse(user, orgRes.rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to start demo session" });
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  try {
    const db = getClient();
    const orgRes = await db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [req.user.organization_id] });
    const org = orgRes.rows[0];
    res.json({
      user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role },
      organization: {
        id: Number(org.id),
        name: org.name,
        currency_symbol: org.currency_symbol,
        monthly_budget: Number(org.monthly_budget || 0),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load profile" });
  }
});

// --- All routes below require authentication ---
app.use("/api", requireAuth);

app.get("/api/overview", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const [orgRes, subs, seats, employees, savings, offboarding] = await Promise.all([
      db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM seat_assignments WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM employees WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT COALESCE(SUM(monthly_amount), 0) AS total FROM savings_events WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT COUNT(*) AS n FROM offboarding_tasks WHERE organization_id = ? AND status = 'Pending'", args: [orgId] }),
    ]);
    const org = orgRes.rows[0];
    const monthlyBurn = subs.rows.reduce((sum, s) => sum + monthlyCost(s), 0);
    const wastedSeatCost = seats.rows
      .filter((s) => Number(s.is_active) === 0)
      .reduce((sum, s) => sum + Number(s.cost_per_seat), 0);
    const upcomingAll = subs.rows
      .map((s) => ({
        ...s,
        monthlyCost: Number(monthlyCost(s).toFixed(2)),
        days: daysUntil(s.renewal_date),
        urgency: renewalUrgency(daysUntil(s.renewal_date)),
      }))
      .filter((s) => s.days >= 0 && s.days <= 30)
      .sort((a, b) => a.days - b.days);
    const upcoming7 = upcomingAll.filter((s) => s.days <= 7);
    const budget = Number(org?.monthly_budget || 0);
    const budgetUtilization = budget > 0 ? Number(((monthlyBurn / budget) * 100).toFixed(1)) : 0;

    res.json({
      companyName: org?.name || "My Company",
      currency: org?.currency_symbol || "$",
      monthlyBurnRate: Number(monthlyBurn.toFixed(2)),
      annualSpending: Number((monthlyBurn * 12).toFixed(2)),
      wastedSeatCost: Number(wastedSeatCost.toFixed(2)),
      monthlySavingsReclaimed: Number(Number(savings.rows[0]?.total || 0).toFixed(2)),
      monthlyBudget: budget,
      budgetUtilization,
      softwareCount: subs.rows.length,
      employeeCount: employees.rows.length,
      pendingOffboardingCount: Number(offboarding.rows[0]?.n || 0),
      upcomingRenewals: upcomingAll,
      upcomingCount: upcoming7.length,
      upcoming30Count: upcomingAll.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.get("/api/subscriptions", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const subs = await db.execute({
      sql: "SELECT * FROM subscriptions WHERE organization_id = ? ORDER BY name",
      args: [orgId],
    });
    const seats = await db.execute({
      sql: "SELECT subscription_id, COUNT(*) AS assigned, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_seats FROM seat_assignments WHERE organization_id = ? GROUP BY subscription_id",
      args: [orgId],
    });
    const seatMap = Object.fromEntries(seats.rows.map((r) => [r.subscription_id, r]));
    const rows = subs.rows.map((s) => {
      const stats = seatMap[s.id] || { assigned: 0, active_seats: 0 };
      const days = daysUntil(s.renewal_date);
      return {
        ...s,
        monthlyCost: Number(monthlyCost(s).toFixed(2)),
        costPerSeat: seatCost(s),
        assignedSeats: Number(stats.assigned || 0),
        activeSeats: Number(stats.active_seats || 0),
        daysUntilRenewal: days,
        urgency: renewalUrgency(days),
      };
    });
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.post("/api/subscriptions", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const check = validateSubscription(req.body || {});
    if (!check.ok) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: check.errors[0], errors: check.errors });
    }
    const d = check.data;
    const db = getClient();
    const result = await db.execute({
      sql: `INSERT INTO subscriptions (organization_id, name, category, cost, billing_cycle, renewal_date, total_seats, owner_email, cancel_url, notice_days, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        req.user.organization_id,
        d.name,
        d.category,
        d.cost,
        d.billing_cycle,
        d.renewal_date,
        d.total_seats,
        d.owner_email || "",
        d.cancel_url || "",
        d.notice_days || 0,
        d.notes || "",
      ],
    });
    res.status(201).json({ id: Number(result.lastInsertRowid), message: "Subscription added!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.post("/api/subscriptions/import", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const csv = req.body?.csv;
    const parsed = parseSubscriptionsCsv(csv);
    if (!parsed.rows.length) {
      return res.status(400).json({
        code: "INVALID_CSV",
        message: parsed.errors[0]?.message || "No valid rows found in CSV",
        errors: parsed.errors,
      });
    }
    const orgId = req.user.organization_id;
    const db = getClient();
    const existingRes = await db.execute({
      sql: "SELECT LOWER(name) AS lname FROM subscriptions WHERE organization_id = ?",
      args: [orgId],
    });
    const existingNames = new Set(existingRes.rows.map((r) => r.lname));

    let imported = 0;
    let skipped = 0;
    const skippedNames = [];

    for (const row of parsed.rows) {
      const key = row.name.toLowerCase();
      if (existingNames.has(key)) {
        skipped++;
        skippedNames.push(row.name);
        continue;
      }
      await db.execute({
        sql: `INSERT INTO subscriptions (organization_id, name, category, cost, billing_cycle, renewal_date, total_seats, owner_email, cancel_url, notice_days)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [orgId, row.name, row.category, row.cost, row.billing_cycle, row.renewal_date, row.total_seats, row.owner_email, row.cancel_url, row.notice_days],
      });
      existingNames.add(key);
      imported++;
    }

    res.status(201).json({
      imported,
      skipped,
      skippedNames,
      errors: parsed.errors,
      message: `Imported ${imported} tool${imported === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} duplicate${skipped === 1 ? "" : "s"}` : ""}`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "CSV import failed" });
  }
});

app.put("/api/subscriptions/:id", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const orgId = req.user.organization_id;
    const check = validateSubscription(req.body || {}, { partial: true });
    if (!check.ok) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: check.errors[0], errors: check.errors });
    }
    const db = getClient();
    const existingRes = await db.execute({
      sql: "SELECT * FROM subscriptions WHERE id = ? AND organization_id = ?",
      args: [id, orgId],
    });
    const existing = existingRes.rows[0];
    if (!existing) return res.status(404).json({ code: "NOT_FOUND", message: "Software not found" });

    const d = check.data;
    await db.execute({
      sql: `UPDATE subscriptions
            SET name = ?, category = ?, cost = ?, billing_cycle = ?, renewal_date = ?, total_seats = ?, canceling = ?, owner_email = ?, cancel_url = ?, notice_days = ?, notes = ?
            WHERE id = ? AND organization_id = ?`,
      args: [
        d.name ?? existing.name,
        d.category ?? existing.category,
        d.cost ?? existing.cost,
        d.billing_cycle ?? existing.billing_cycle,
        d.renewal_date ?? existing.renewal_date,
        d.total_seats ?? existing.total_seats,
        d.canceling ?? existing.canceling,
        d.owner_email ?? existing.owner_email ?? "",
        d.cancel_url ?? existing.cancel_url ?? "",
        d.notice_days ?? existing.notice_days ?? 0,
        d.notes ?? existing.notes ?? "",
        id,
        orgId,
      ],
    });

    if (d.canceling === 1 && Number(existing.canceling) === 0) {
      await db.execute({
        sql: "INSERT INTO savings_events (organization_id, event_type, label, monthly_amount) VALUES (?, 'subscription_canceled', ?, ?)",
        args: [orgId, `Marked ${existing.name} canceling before renewal`, Number(monthlyCost(existing).toFixed(2))],
      });
    }

    res.json({ message: "Changes saved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.delete("/api/subscriptions/:id", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const orgId = req.user.organization_id;
    const db = getClient();
    const existing = await db.execute({ sql: "SELECT id FROM subscriptions WHERE id = ? AND organization_id = ?", args: [id, orgId] });
    if (!existing.rows[0]) return res.status(404).json({ code: "NOT_FOUND", message: "Software not found" });
    await db.execute({ sql: "DELETE FROM offboarding_tasks WHERE subscription_id = ? AND organization_id = ?", args: [id, orgId] });
    await db.execute({ sql: "DELETE FROM seat_assignments WHERE subscription_id = ? AND organization_id = ?", args: [id, orgId] });
    await db.execute({ sql: "DELETE FROM subscriptions WHERE id = ? AND organization_id = ?", args: [id, orgId] });
    res.json({ message: "Software removed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.get("/api/employees", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const emps = await db.execute({ sql: "SELECT * FROM employees WHERE organization_id = ? ORDER BY full_name", args: [orgId] });
    const seats = await db.execute({
      sql: `SELECT sa.*, s.name AS software_name FROM seat_assignments sa JOIN subscriptions s ON s.id = sa.subscription_id WHERE sa.organization_id = ?`,
      args: [orgId],
    });
    const byEmp = {};
    for (const row of seats.rows) {
      if (!byEmp[row.employee_id]) byEmp[row.employee_id] = [];
      byEmp[row.employee_id].push(row);
    }
    res.json(emps.rows.map((e) => ({ ...e, seats: byEmp[e.id] || [] })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.post("/api/employees", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const check = validateEmployee(req.body || {});
    if (!check.ok) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: check.errors[0], errors: check.errors });
    }
    const db = getClient();
    const result = await db.execute({
      sql: "INSERT INTO employees (organization_id, full_name, email, department, status) VALUES (?, ?, ?, ?, 'Active')",
      args: [req.user.organization_id, check.data.full_name, check.data.email, check.data.department],
    });
    res.status(201).json({ id: Number(result.lastInsertRowid), message: "Team member added" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.patch("/api/employees/:id/status", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const empId = Number(req.params.id);
    const orgId = req.user.organization_id;
    const status = req.body?.status === "Departed" ? "Departed" : "Active";
    const db = getClient();
    const empRes = await db.execute({ sql: "SELECT * FROM employees WHERE id = ? AND organization_id = ?", args: [empId, orgId] });
    if (!empRes.rows[0]) return res.status(404).json({ code: "NOT_FOUND", message: "Team member not found" });

    await db.execute({ sql: "UPDATE employees SET status = ? WHERE id = ? AND organization_id = ?", args: [status, empId, orgId] });
    let createdTasks = 0;
    if (status === "Departed") {
      const seatRows = await db.execute({
        sql: "SELECT * FROM seat_assignments WHERE employee_id = ? AND organization_id = ?",
        args: [empId, orgId],
      });
      await db.execute({ sql: "UPDATE seat_assignments SET is_active = 0 WHERE employee_id = ? AND organization_id = ?", args: [empId, orgId] });
      for (const sr of seatRows.rows) {
        const existingTask = await db.execute({
          sql: "SELECT id FROM offboarding_tasks WHERE organization_id = ? AND employee_id = ? AND subscription_id = ? AND status = 'Pending'",
          args: [orgId, empId, sr.subscription_id],
        });
        if (!existingTask.rows.length) {
          await db.execute({
            sql: "INSERT INTO offboarding_tasks (organization_id, employee_id, subscription_id, monthly_amount, status) VALUES (?, ?, ?, ?, 'Pending')",
            args: [orgId, empId, sr.subscription_id, Number(sr.cost_per_seat)],
          });
          createdTasks++;
        }
      }
    }
    res.json({
      createdTasks,
      message:
        status === "Departed"
          ? createdTasks
            ? `Marked departed — ${createdTasks} offboarding task${createdTasks === 1 ? "" : "s"} created`
            : "Team member marked as departed"
          : "Team member marked as active",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.get("/api/offboarding", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const rows = await db.execute({
      sql: `
        SELECT t.*, e.full_name, e.department, s.name AS software_name, s.cancel_url
        FROM offboarding_tasks t
        JOIN employees e ON e.id = t.employee_id
        JOIN subscriptions s ON s.id = t.subscription_id
        WHERE t.organization_id = ?
        ORDER BY CASE WHEN t.status = 'Pending' THEN 0 ELSE 1 END, t.created_at DESC
      `,
      args: [orgId],
    });
    res.json(rows.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load offboarding checklist" });
  }
});

app.patch("/api/offboarding/:id/revoke", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const orgId = req.user.organization_id;
    const db = getClient();
    const taskRes = await db.execute({
      sql: `SELECT t.*, e.full_name, s.name AS software_name
            FROM offboarding_tasks t
            JOIN employees e ON e.id = t.employee_id
            JOIN subscriptions s ON s.id = t.subscription_id
            WHERE t.id = ? AND t.organization_id = ?`,
      args: [taskId, orgId],
    });
    const task = taskRes.rows[0];
    if (!task) return res.status(404).json({ code: "NOT_FOUND", message: "Offboarding task not found" });
    if (task.status === "Revoked") return res.json({ message: "Seat already revoked" });

    await db.execute({
      sql: "UPDATE offboarding_tasks SET status = 'Revoked', revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?",
      args: [taskId, orgId],
    });
    await db.execute({
      sql: "DELETE FROM seat_assignments WHERE organization_id = ? AND employee_id = ? AND subscription_id = ?",
      args: [orgId, task.employee_id, task.subscription_id],
    });
    await db.execute({
      sql: "INSERT INTO savings_events (organization_id, event_type, label, monthly_amount) VALUES (?, 'offboarding_revoked', ?, ?)",
      args: [orgId, `Revoked ${task.software_name} seat from ${task.full_name}`, Number(task.monthly_amount)],
    });
    res.json({ message: `Revoked ${task.software_name} seat and logged savings` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not revoke seat" });
  }
});

app.get("/api/seats", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const rows = await db.execute({
      sql: `
        SELECT sa.id, sa.subscription_id, sa.employee_id, sa.cost_per_seat, sa.is_active,
          s.name AS software_name, s.category, s.billing_cycle,
          e.full_name, e.department, e.status AS employee_status
        FROM seat_assignments sa
        JOIN subscriptions s ON s.id = sa.subscription_id
        JOIN employees e ON e.id = sa.employee_id
        WHERE sa.organization_id = ?
        ORDER BY s.name, e.full_name
      `,
      args: [orgId],
    });
    res.json(rows.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.post("/api/seats/assign", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const subscription_id = Number(req.body?.subscription_id);
    const employee_id = Number(req.body?.employee_id);
    if (!subscription_id || !employee_id) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: "Choose both a tool and a team member" });
    }
    const db = getClient();
    const existing = await db.execute({
      sql: "SELECT id FROM seat_assignments WHERE organization_id = ? AND subscription_id = ? AND employee_id = ?",
      args: [orgId, subscription_id, employee_id],
    });
    if (existing.rows.length) {
      return res.status(400).json({ code: "DUPLICATE_SEAT", message: "This person already has a seat on that tool" });
    }
    const sub = await db.execute({
      sql: "SELECT cost, billing_cycle, total_seats FROM subscriptions WHERE id = ? AND organization_id = ?",
      args: [subscription_id, orgId],
    });
    const emp = await db.execute({
      sql: "SELECT id FROM employees WHERE id = ? AND organization_id = ?",
      args: [employee_id, orgId],
    });
    if (!sub.rows[0] || !emp.rows[0]) {
      return res.status(404).json({ code: "NOT_FOUND", message: "Software or team member not found" });
    }
    const costPerSeat = seatCost(sub.rows[0]);
    const result = await db.execute({
      sql: "INSERT INTO seat_assignments (organization_id, subscription_id, employee_id, cost_per_seat, is_active) VALUES (?, ?, ?, ?, 1)",
      args: [orgId, subscription_id, employee_id, costPerSeat],
    });
    res.status(201).json({ id: Number(result.lastInsertRowid), message: "Seat assigned" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.patch("/api/seats/:id/toggle", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const orgId = req.user.organization_id;
    const db = getClient();
    const current = await db.execute({
      sql: `SELECT sa.*, s.name AS software_name, e.full_name
            FROM seat_assignments sa
            JOIN subscriptions s ON s.id = sa.subscription_id
            JOIN employees e ON e.id = sa.employee_id
            WHERE sa.id = ? AND sa.organization_id = ?`,
      args: [id, orgId],
    });
    const row = current.rows[0];
    if (!row) return res.status(404).json({ code: "NOT_FOUND", message: "Seat not found" });
    const next = Number(row.is_active) === 1 ? 0 : 1;
    await db.execute({ sql: "UPDATE seat_assignments SET is_active = ? WHERE id = ? AND organization_id = ?", args: [next, id, orgId] });
    if (next === 0) {
      await db.execute({
        sql: "INSERT INTO savings_events (organization_id, event_type, label, monthly_amount) VALUES (?, 'seat_flagged_inactive', ?, ?)",
        args: [orgId, `Flagged inactive ${row.software_name} seat (${row.full_name})`, Number(row.cost_per_seat)],
      });
    }
    res.json({ is_active: next, message: next ? "Seat marked as active" : "Seat marked as inactive" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.get("/api/renewals", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const subs = await db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] });
    const rows = subs.rows
      .map((s) => {
        const days = daysUntil(s.renewal_date);
        return {
          ...s,
          monthlyCost: Number(monthlyCost(s).toFixed(2)),
          daysUntilRenewal: days,
          urgency: renewalUrgency(days),
          noticeDeadlinePassed: Number(s.notice_days || 0) > 0 && days >= 0 && days < Number(s.notice_days),
        };
      })
      .sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.get("/api/settings", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const result = await db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [orgId] });
    const org = result.rows[0];
    res.json({
      company_name: org?.name || "My Company",
      currency_symbol: org?.currency_symbol || "$",
      monthly_budget: Number(org?.monthly_budget || 0),
      alert_email: org?.alert_email || "",
      alert_webhook_url: org?.alert_webhook_url || "",
      alert_days: org?.alert_days || "30,14,7,1",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.put("/api/settings", requireRole("Admin"), async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const company_name = req.body?.company_name ? String(req.body.company_name).trim().slice(0, 120) : null;
    const currency_symbol = req.body?.currency_symbol ? String(req.body.currency_symbol).trim().slice(0, 4) : null;
    const monthly_budget = req.body?.monthly_budget !== undefined && req.body?.monthly_budget !== "" ? Math.max(0, Number(req.body.monthly_budget)) : null;
    const alert_email = req.body?.alert_email !== undefined ? String(req.body.alert_email || "").trim().slice(0, 160) : null;
    const alert_webhook_url = req.body?.alert_webhook_url !== undefined ? String(req.body.alert_webhook_url || "").trim().slice(0, 300) : null;
    const alert_days = req.body?.alert_days !== undefined ? parseAlertDays(req.body.alert_days).join(",") || "30,14,7,1" : null;

    if (alert_webhook_url && !/^https?:\/\//i.test(alert_webhook_url)) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: "Webhook URL must start with http:// or https://" });
    }

    const db = getClient();
    await db.execute({
      sql: `UPDATE organizations
            SET name = COALESCE(?, name),
                currency_symbol = COALESCE(?, currency_symbol),
                monthly_budget = COALESCE(?, monthly_budget),
                alert_email = COALESCE(?, alert_email),
                alert_webhook_url = COALESCE(?, alert_webhook_url),
                alert_days = COALESCE(?, alert_days)
            WHERE id = ?`,
      args: [
        company_name,
        currency_symbol,
        Number.isFinite(monthly_budget) ? monthly_budget : null,
        alert_email,
        alert_webhook_url,
        alert_days,
        orgId,
      ],
    });
    res.json({ message: "Workspace settings saved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Something went wrong. Changes were not saved." });
  }
});

app.get("/api/alerts/preview", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const [orgRes, subs, logs] = await Promise.all([
      db.execute({ sql: "SELECT alert_email, alert_webhook_url, alert_days FROM organizations WHERE id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM alert_logs WHERE organization_id = ? ORDER BY created_at DESC, id DESC LIMIT 20", args: [orgId] }),
    ]);
    const org = orgRes.rows[0] || {};
    const due = computeDueAlerts(subs.rows, org.alert_days || "30,14,7,1");
    res.json({
      alert_email: org.alert_email || "",
      alert_webhook_url: org.alert_webhook_url || "",
      alert_days: org.alert_days || "30,14,7,1",
      due,
      logs: logs.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load renewal alerts" });
  }
});

app.post("/api/alerts/dispatch", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const [orgRes, subs] = await Promise.all([
      db.execute({ sql: "SELECT name, currency_symbol, alert_email, alert_webhook_url, alert_days FROM organizations WHERE id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] }),
    ]);
    const org = orgRes.rows[0] || {};
    const due = computeDueAlerts(subs.rows, org.alert_days || "30,14,7,1");
    if (!due.length) {
      return res.json({ dispatched: 0, delivery_status: "none", message: "No renewal alerts due in your configured windows" });
    }

    let webhookStatus = "logged";
    const webhookUrl = String(org.alert_webhook_url || "").trim();
    if (webhookUrl) {
      try {
        const text = `SubShield renewal alerts for ${org.name}:\n` + due.map((a) => `• ${a.message} — ${org.currency_symbol || "$"}${a.amount_due.toFixed(2)}`).join("\n");
        const resp = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, workspace: org.name, alerts: due }),
        });
        webhookStatus = resp.ok ? "sent_webhook" : "webhook_failed";
      } catch {
        webhookStatus = "webhook_failed";
      }
    }

    const channel = webhookUrl ? "webhook" : org.alert_email ? "email_queued" : "in_app_log";
    for (const a of due) {
      await db.execute({
        sql: "INSERT INTO alert_logs (organization_id, subscription_id, subscription_name, channel, window_days, message, delivery_status) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [orgId, a.subscription_id, a.subscription_name, channel, a.window_days, a.message, webhookStatus],
      });
    }

    res.status(201).json({
      dispatched: due.length,
      channel,
      delivery_status: webhookStatus,
      message:
        webhookStatus === "sent_webhook"
          ? `Sent ${due.length} renewal alert${due.length === 1 ? "" : "s"} to webhook`
          : `Logged ${due.length} renewal alert${due.length === 1 ? "" : "s"} (${channel === "email_queued" ? "email queued" : "configure webhook for live push"})`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not dispatch renewal alerts" });
  }
});

app.post("/api/snapshots/capture", requireRole("Admin", "Finance"), async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const month = new Date().toISOString().slice(0, 7);
    const [subs, seats, savings] = await Promise.all([
      db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM seat_assignments WHERE organization_id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT COALESCE(SUM(monthly_amount), 0) AS total FROM savings_events WHERE organization_id = ?", args: [orgId] }),
    ]);
    const burn = Number(subs.rows.reduce((sum, s) => sum + monthlyCost(s), 0).toFixed(2));
    const waste = Number(seats.rows.filter((s) => Number(s.is_active) === 0).reduce((sum, s) => sum + Number(s.cost_per_seat), 0).toFixed(2));
    const saved = Number(Number(savings.rows[0]?.total || 0).toFixed(2));

    await db.execute({
      sql: `INSERT INTO spend_snapshots (organization_id, month, monthly_burn, wasted_seat_cost, savings_reclaimed, software_count)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(organization_id, month) DO UPDATE SET
              monthly_burn = excluded.monthly_burn,
              wasted_seat_cost = excluded.wasted_seat_cost,
              savings_reclaimed = excluded.savings_reclaimed,
              software_count = excluded.software_count,
              created_at = CURRENT_TIMESTAMP`,
      args: [orgId, month, burn, waste, saved, subs.rows.length],
    });
    res.status(201).json({ month, monthly_burn: burn, wasted_seat_cost: waste, savings_reclaimed: saved, message: `Captured snapshot for ${month}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not capture spend snapshot" });
  }
});

app.get("/api/team", async (req, res) => {
  try {
    const db = getClient();
    const users = await db.execute({
      sql: "SELECT id, name, email, role, created_at FROM users WHERE organization_id = ? ORDER BY created_at ASC",
      args: [req.user.organization_id],
    });
    res.json(users.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load team members" });
  }
});

app.post("/api/team/invite", requireRole("Admin"), async (req, res) => {
  try {
    const check = validateInvite(req.body || {});
    if (!check.ok) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: check.errors[0], errors: check.errors });
    }
    const db = getClient();
    const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [check.data.email] });
    if (existing.rows.length) {
      return res.status(409).json({ code: "EMAIL_EXISTS", message: "That email already belongs to an account" });
    }
    const resInsert = await db.execute({
      sql: "INSERT INTO users (organization_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
      args: [req.user.organization_id, check.data.name, check.data.email, hashPassword(check.data.password), check.data.role],
    });
    res.status(201).json({ id: Number(resInsert.lastInsertRowid), message: `${check.data.name} added as ${check.data.role}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not add teammate" });
  }
});

app.get("/api/insights", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const [orgRes, subs, seats, savings, snapshots] = await Promise.all([
      db.execute({ sql: "SELECT * FROM organizations WHERE id = ?", args: [orgId] }),
      db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ?", args: [orgId] }),
      db.execute({
        sql: `SELECT sa.cost_per_seat, sa.is_active, e.department
              FROM seat_assignments sa
              JOIN employees e ON e.id = sa.employee_id
              WHERE sa.organization_id = ?`,
        args: [orgId],
      }),
      db.execute({
        sql: "SELECT id, event_type, label, monthly_amount, created_at FROM savings_events WHERE organization_id = ? ORDER BY created_at DESC, id DESC LIMIT 20",
        args: [orgId],
      }),
      db.execute({
        sql: "SELECT month, monthly_burn, wasted_seat_cost, savings_reclaimed, software_count FROM spend_snapshots WHERE organization_id = ? ORDER BY month ASC LIMIT 12",
        args: [orgId],
      }),
    ]);

    const byCategory = {};
    let total = 0;
    for (const s of subs.rows) {
      const m = monthlyCost(s);
      total += m;
      byCategory[s.category] = (byCategory[s.category] || 0) + m;
    }
    const breakdown = Object.entries(byCategory)
      .map(([category, monthly]) => ({
        category,
        monthly: Number(monthly.toFixed(2)),
        share: total ? Number(((monthly / total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.monthly - a.monthly);

    const byDept = {};
    let deptTotal = 0;
    for (const row of seats.rows) {
      const amt = Number(row.cost_per_seat || 0);
      deptTotal += amt;
      byDept[row.department] = (byDept[row.department] || 0) + amt;
    }
    const departmentBreakdown = Object.entries(byDept)
      .map(([department, monthly]) => ({
        department,
        monthly: Number(monthly.toFixed(2)),
        share: deptTotal ? Number(((monthly / deptTotal) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.monthly - a.monthly);

    const totalSavedMonthly = savings.rows.reduce((sum, r) => sum + Number(r.monthly_amount || 0), 0);
    const budget = Number(orgRes.rows[0]?.monthly_budget || 0);
    const spendHistory = snapshots.rows;
    const momChangePct = computeMomChange(spendHistory);

    res.json({
      total: Number(total.toFixed(2)),
      monthlyBudget: budget,
      budgetRemaining: budget > 0 ? Number((budget - total).toFixed(2)) : 0,
      breakdown,
      departmentBreakdown,
      totalSavedMonthly: Number(totalSavedMonthly.toFixed(2)),
      totalSavedAnnual: Number((totalSavedMonthly * 12).toFixed(2)),
      savingsLedger: savings.rows,
      spendHistory,
      momChangePct,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Unable to load data—please try again" });
  }
});

app.get("/api/export/report.csv", async (req, res) => {
  try {
    const orgId = req.user.organization_id;
    const db = getClient();
    const subs = await db.execute({ sql: "SELECT * FROM subscriptions WHERE organization_id = ? ORDER BY name", args: [orgId] });
    const seats = await db.execute({
      sql: "SELECT subscription_id, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_seats, SUM(CASE WHEN is_active = 0 THEN cost_per_seat ELSE 0 END) AS wasted_cost FROM seat_assignments WHERE organization_id = ? GROUP BY subscription_id",
      args: [orgId],
    });
    const seatMap = Object.fromEntries(seats.rows.map((r) => [r.subscription_id, r]));
    const rows = subs.rows.map((s) => {
      const stats = seatMap[s.id] || { active_seats: 0, wasted_cost: 0 };
      return {
        name: s.name,
        category: s.category,
        billing_cycle: s.billing_cycle,
        cost: Number(s.cost).toFixed(2),
        monthly_cost: monthlyCost(s).toFixed(2),
        total_seats: s.total_seats,
        active_seats: Number(stats.active_seats || 0),
        wasted_monthly_cost: Number(stats.wasted_cost || 0).toFixed(2),
        renewal_date: s.renewal_date,
        notice_days: s.notice_days || 0,
        canceling: Number(s.canceling) === 1 ? "Yes" : "No",
        owner_email: s.owner_email || "",
      };
    });
    const csv = toCsv(
      ["name", "category", "billing_cycle", "cost", "monthly_cost", "total_seats", "active_seats", "wasted_monthly_cost", "renewal_date", "notice_days", "canceling", "owner_email"],
      rows
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="subshield-spend-report.csv"');
    res.send(csv);
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: "SERVER_ERROR", message: "Could not export report" });
  }
});

app.use((req, res) => {
  res.status(404).json({ code: "NOT_FOUND", message: "That endpoint could not be found" });
});

const PORT = process.env.PORT || 3001;
if (require.main === module) {
  initDb()
    .then(() => {
      app.listen(PORT, () => console.log(`SubShield API v2 running on ${PORT}`));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

app.resetDbReady = resetDbReady;
module.exports = app;
