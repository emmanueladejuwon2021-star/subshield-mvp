const { createClient } = require("@libsql/client");
const { hashPassword } = require("./auth");
const { seatCost } = require("./core");

let client;
let currentUrl;

function getClient() {
  const url = process.env.TURSO_DATABASE_URL || "file:api/local.db";
  if (client && currentUrl === url) return client;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  client = createClient(authToken ? { url, authToken } : { url });
  currentUrl = url;
  return client;
}

function resetClient() {
  client = null;
  currentUrl = null;
}

async function addColumnIfMissing(db, table, column, definition) {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((r) => r.name === column);
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function migrate() {
  const db = getClient();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      currency_symbol TEXT NOT NULL DEFAULT '$',
      monthly_budget REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT CHECK(role IN ('Admin', 'Finance', 'Viewer')) NOT NULL DEFAULT 'Admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      cost REAL NOT NULL,
      billing_cycle TEXT CHECK(billing_cycle IN ('Monthly', 'Annual')) NOT NULL,
      renewal_date TEXT NOT NULL,
      total_seats INTEGER DEFAULT 1,
      canceling INTEGER DEFAULT 0,
      owner_email TEXT DEFAULT '',
      cancel_url TEXT DEFAULT '',
      notice_days INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL DEFAULT 1,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      department TEXT NOT NULL,
      status TEXT CHECK(status IN ('Active', 'Departed')) DEFAULT 'Active',
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS seat_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL DEFAULT 1,
      subscription_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      cost_per_seat REAL NOT NULL,
      is_active INTEGER DEFAULT 1,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS offboarding_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      subscription_id INTEGER NOT NULL,
      monthly_amount REAL NOT NULL DEFAULT 0,
      status TEXT CHECK(status IN ('Pending', 'Revoked')) NOT NULL DEFAULT 'Pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      revoked_at DATETIME,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS savings_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      label TEXT NOT NULL,
      monthly_amount REAL NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS spend_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      monthly_burn REAL NOT NULL DEFAULT 0,
      wasted_seat_cost REAL NOT NULL DEFAULT 0,
      savings_reclaimed REAL NOT NULL DEFAULT 0,
      software_count INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(organization_id, month),
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS alert_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      subscription_id INTEGER NOT NULL,
      subscription_name TEXT NOT NULL,
      channel TEXT NOT NULL,
      window_days INTEGER NOT NULL DEFAULT 7,
      message TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'logged',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `);

  // Safe upgrade path for pre-MVP databases
  await addColumnIfMissing(db, "organizations", "alert_email", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "organizations", "alert_webhook_url", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "organizations", "alert_days", "TEXT DEFAULT '30,14,7,1'");
  await addColumnIfMissing(db, "subscriptions", "organization_id", "INTEGER NOT NULL DEFAULT 1");
  await addColumnIfMissing(db, "subscriptions", "owner_email", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "subscriptions", "cancel_url", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "subscriptions", "notice_days", "INTEGER DEFAULT 0");
  await addColumnIfMissing(db, "subscriptions", "notes", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "employees", "organization_id", "INTEGER NOT NULL DEFAULT 1");
  await addColumnIfMissing(db, "employees", "email", "TEXT DEFAULT ''");
  await addColumnIfMissing(db, "seat_assignments", "organization_id", "INTEGER NOT NULL DEFAULT 1");
}

async function seedIfEmpty() {
  const db = getClient();
  const orgCount = await db.execute("SELECT COUNT(*) AS n FROM organizations");
  if (Number(orgCount.rows[0].n) > 0) return;

  const orgRes = await db.execute({
    sql: "INSERT INTO organizations (name, currency_symbol, monthly_budget) VALUES (?, ?, ?)",
    args: ["Northstar Studio", "$", 350],
  });
  const orgId = Number(orgRes.lastInsertRowid);

  await db.execute({
    sql: "INSERT INTO users (organization_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
    args: [orgId, "Ada Okonkwo", "demo@northstar.studio", hashPassword("subshield123"), "Admin"],
  });

  await db.execute({
    sql: `
      INSERT INTO subscriptions (organization_id, name, category, cost, billing_cycle, renewal_date, total_seats, canceling, owner_email, cancel_url, notice_days, notes)
      VALUES
        (?, 'Slack', 'Operations', 64.00, 'Monthly', date('now', '+4 days'), 8, 0, 'ada@northstar.studio', 'https://slack.com/account/settings', 0, 'Core team chat'),
        (?, 'Figma', 'Design', 180.00, 'Annual', date('now', '+18 days'), 5, 0, 'james@northstar.studio', 'https://www.figma.com/billing', 7, 'Product design org'),
        (?, 'Google Workspace', 'Operations', 72.00, 'Monthly', date('now', '+2 days'), 6, 0, 'ada@northstar.studio', 'https://admin.google.com', 0, 'Email & Drive'),
        (?, 'GitHub Team', 'Engineering', 48.00, 'Monthly', date('now', '+12 days'), 12, 0, 'ada@northstar.studio', 'https://github.com/settings/billing', 0, 'Source control & CI'),
        (?, 'HubSpot Starter', 'Marketing', 90.00, 'Monthly', date('now', '+26 days'), 3, 0, 'priya@northstar.studio', 'https://app.hubspot.com/billing', 14, 'CRM & email sequences')
    `,
    args: [orgId, orgId, orgId, orgId, orgId],
  });

  await db.execute({
    sql: `
      INSERT INTO employees (organization_id, full_name, email, department, status)
      VALUES
        (?, 'Ada Okonkwo', 'ada@northstar.studio', 'Engineering', 'Active'),
        (?, 'James Mensah', 'james@northstar.studio', 'Design', 'Active'),
        (?, 'Priya Shah', 'priya@northstar.studio', 'Marketing', 'Active'),
        (?, 'Chinedu Bello', 'chinedu@northstar.studio', 'Operations', 'Departed')
    `,
    args: [orgId, orgId, orgId, orgId],
  });

  const subs = await db.execute({ sql: "SELECT id, name, cost, billing_cycle, total_seats FROM subscriptions WHERE organization_id = ?", args: [orgId] });
  const emps = await db.execute({ sql: "SELECT id, full_name, status FROM employees WHERE organization_id = ?", args: [orgId] });
  const subByName = Object.fromEntries(subs.rows.map((s) => [s.name, s]));
  const empByName = Object.fromEntries(emps.rows.map((e) => [e.full_name, e]));

  const assignments = [
    ["Slack", "Ada Okonkwo", 1],
    ["Slack", "James Mensah", 1],
    ["Slack", "Priya Shah", 1],
    ["Slack", "Chinedu Bello", 0],
    ["Figma", "James Mensah", 1],
    ["Figma", "Ada Okonkwo", 1],
    ["Figma", "Chinedu Bello", 0],
    ["Google Workspace", "Ada Okonkwo", 1],
    ["Google Workspace", "James Mensah", 1],
    ["Google Workspace", "Priya Shah", 1],
    ["Google Workspace", "Chinedu Bello", 0],
    ["GitHub Team", "Ada Okonkwo", 1],
    ["GitHub Team", "James Mensah", 1],
    ["HubSpot Starter", "Priya Shah", 1],
  ];

  for (const [tool, person, active] of assignments) {
    const sub = subByName[tool];
    const emp = empByName[person];
    const perSeat = seatCost(sub);
    await db.execute({
      sql: "INSERT INTO seat_assignments (organization_id, subscription_id, employee_id, cost_per_seat, is_active) VALUES (?, ?, ?, ?, ?)",
      args: [orgId, sub.id, emp.id, perSeat, active],
    });
    if (emp.status === "Departed" && active === 0) {
      await db.execute({
        sql: "INSERT INTO offboarding_tasks (organization_id, employee_id, subscription_id, monthly_amount, status) VALUES (?, ?, ?, ?, 'Pending')",
        args: [orgId, emp.id, sub.id, perSeat],
      });
    }
  }

  await db.execute({
    sql: "INSERT INTO savings_events (organization_id, event_type, label, monthly_amount) VALUES (?, 'seat_reclaimed', 'Reclaimed unused Adobe seat', 29.00)",
    args: [orgId],
  });

  const now = new Date();
  const demoTrend = [
    { offset: -5, burn: 342, waste: 48, saved: 0, count: 6 },
    { offset: -4, burn: 336, waste: 42, saved: 12, count: 6 },
    { offset: -3, burn: 318, waste: 35, saved: 20, count: 5 },
    { offset: -2, burn: 304, waste: 29, saved: 29, count: 5 },
    { offset: -1, burn: 295, waste: 26, saved: 29, count: 5 },
    { offset: 0, burn: 289, waste: 23, saved: 29, count: 5 },
  ];
  for (const row of demoTrend) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + row.offset, 1));
    const ym = d.toISOString().slice(0, 7);
    await db.execute({
      sql: "INSERT OR IGNORE INTO spend_snapshots (organization_id, month, monthly_burn, wasted_seat_cost, savings_reclaimed, software_count) VALUES (?, ?, ?, ?, ?, ?)",
      args: [orgId, ym, row.burn, row.waste, row.saved, row.count],
    });
  }
}

async function initDb() {
  await migrate();
  await seedIfEmpty();
  return getClient();
}

module.exports = { getClient, initDb, resetClient };
