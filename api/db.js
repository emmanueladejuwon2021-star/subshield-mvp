const { createClient } = require("@libsql/client");

let client;
let currentUrl;

function getClient() {
  const isHosted = Boolean(process.env.NETLIFY || process.env.CONTEXT === "production");
  const url = process.env.TURSO_DATABASE_URL || (isHosted ? "" : "file:api/local.db");
  if (!url) {
    throw new Error("TURSO_DATABASE_URL is required in production. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in your Netlify environment variables.");
  }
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
      alert_email TEXT DEFAULT '',
      alert_webhook_url TEXT DEFAULT '',
      alert_days TEXT DEFAULT '30,14,7,1',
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
      organization_id INTEGER NOT NULL,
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
      organization_id INTEGER NOT NULL,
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
      organization_id INTEGER NOT NULL,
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

  // Safe migrations for existing Turso databases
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

async function initDb() {
  await migrate();
  return getClient();
}

module.exports = { getClient, initDb, resetClient };
