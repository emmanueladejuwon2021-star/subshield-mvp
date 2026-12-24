const VALID_BILLING = new Set(["Monthly", "Annual"]);
const VALID_CATEGORIES = new Set(["Design", "Engineering", "Marketing", "Operations", "Sales", "Security", "Finance", "Other"]);
const VALID_ROLES = new Set(["Admin", "Finance", "Viewer"]);

function monthlyCost(sub) {
  const cost = Number(sub.cost || 0);
  if (!Number.isFinite(cost) || cost < 0) return 0;
  return sub.billing_cycle === "Annual" ? cost / 12 : cost;
}

function seatCost(sub) {
  const seats = Math.max(1, Number(sub.total_seats || 1));
  return Number((monthlyCost(sub) / seats).toFixed(2));
}

function daysUntil(dateStr, nowDate = new Date()) {
  if (!dateStr || typeof dateStr !== "string") return NaN;
  const target = new Date(dateStr.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(target.getTime())) return NaN;
  const now = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
  return Math.round((target - now) / 86400000);
}

function renewalUrgency(days) {
  if (Number.isNaN(days)) return "later";
  if (days < 0) return "overdue";
  if (days <= 1) return "1d";
  if (days <= 7) return "7d";
  if (days <= 14) return "14d";
  if (days <= 30) return "30d";
  return "later";
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseSubscriptionsCsv(csvText) {
  const text = String(csvText || "").replace(/^\uFEFF/, "").trim();
  if (!text) return { rows: [], errors: [{ line: 1, message: "CSV file is empty" }] };
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], errors: [{ line: 1, message: "Include a header row and at least one data row" }] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, "_"));
  const col = (arr, keys) => {
    for (const k of keys) {
      const idx = headers.indexOf(k);
      if (idx !== -1 && arr[idx] !== undefined) return arr[idx];
    }
    return "";
  };

  const rows = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const name = col(values, ["name", "tool", "software", "vendor"]);
    const category = col(values, ["category", "group", "department"]) || "Operations";
    const costRaw = col(values, ["cost", "price", "amount"]).replace(/[$,€£₦\s]/g, "");
    const cost = Number(costRaw);
    const billingRaw = (col(values, ["billing_cycle", "billing", "cycle", "period"]) || "Monthly").toLowerCase();
    const billing_cycle = billingRaw.startsWith("a") || billingRaw.startsWith("y") ? "Annual" : billingRaw.startsWith("m") ? "Monthly" : "";
    const renewal_date = col(values, ["renewal_date", "renewal", "next_renewal", "due_date"]);
    const total_seats = Math.max(1, parseInt(col(values, ["total_seats", "seats"]) || "1", 10) || 1);
    const owner_email = col(values, ["owner_email", "owner", "email"]);
    const cancel_url = col(values, ["cancel_url", "url", "cancellation_link"]);
    const notice_days = Math.max(0, parseInt(col(values, ["notice_days", "notice"]) || "0", 10) || 0);

    if (!name) {
      errors.push({ line: i + 1, message: "Missing tool name" });
      continue;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      errors.push({ line: i + 1, message: `Invalid cost for "${name}"` });
      continue;
    }
    if (!billing_cycle) {
      errors.push({ line: i + 1, message: `Billing cycle must be Monthly or Annual for "${name}"` });
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(renewal_date)) {
      errors.push({ line: i + 1, message: `Renewal date must be YYYY-MM-DD for "${name}"` });
      continue;
    }

    rows.push({
      name: name.slice(0, 120),
      category: category.slice(0, 60),
      cost: Number(cost.toFixed(2)),
      billing_cycle,
      renewal_date,
      total_seats,
      owner_email: owner_email.slice(0, 160),
      cancel_url: cancel_url.slice(0, 300),
      notice_days,
    });
  }

  return { rows, errors };
}

function csvCell(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers, rows) {
  const headerLine = headers.map(csvCell).join(",");
  const dataLines = rows.map((row) => headers.map((h) => csvCell(row[h])).join(","));
  return [headerLine, ...dataLines].join("\n");
}

module.exports = {
  VALID_BILLING,
  VALID_CATEGORIES,
  VALID_ROLES,
  monthlyCost,
  seatCost,
  daysUntil,
  renewalUrgency,
  parseCsvLine,
  parseSubscriptionsCsv,
  toCsv,
};
