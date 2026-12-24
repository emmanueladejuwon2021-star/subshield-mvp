const KEY = "subshield_mvp_store_v2";

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function monthlyCost(sub) {
  const cost = Number(sub.cost || 0);
  return sub.billing_cycle === "Annual" ? cost / 12 : cost;
}

function seatCost(sub) {
  return Number((monthlyCost(sub) / Math.max(1, Number(sub.total_seats || 1))).toFixed(2));
}

function daysUntil(dateStr) {
  const target = new Date(String(dateStr).slice(0, 10) + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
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

function seed() {
  const subscriptions = [
    { id: 1, name: "Slack", category: "Operations", cost: 64, billing_cycle: "Monthly", renewal_date: addDays(4), total_seats: 8, canceling: 0, owner_email: "ada@northstar.studio", cancel_url: "https://slack.com/account/settings", notice_days: 0, notes: "Core team chat" },
    { id: 2, name: "Figma", category: "Design", cost: 180, billing_cycle: "Annual", renewal_date: addDays(18), total_seats: 5, canceling: 0, owner_email: "james@northstar.studio", cancel_url: "https://www.figma.com/billing", notice_days: 7, notes: "Product design org" },
    { id: 3, name: "Google Workspace", category: "Operations", cost: 72, billing_cycle: "Monthly", renewal_date: addDays(2), total_seats: 6, canceling: 0, owner_email: "ada@northstar.studio", cancel_url: "https://admin.google.com", notice_days: 0, notes: "Email & Drive" },
    { id: 4, name: "GitHub Team", category: "Engineering", cost: 48, billing_cycle: "Monthly", renewal_date: addDays(12), total_seats: 12, canceling: 0, owner_email: "ada@northstar.studio", cancel_url: "https://github.com/settings/billing", notice_days: 0, notes: "Source control & CI" },
    { id: 5, name: "HubSpot Starter", category: "Marketing", cost: 90, billing_cycle: "Monthly", renewal_date: addDays(26), total_seats: 3, canceling: 0, owner_email: "priya@northstar.studio", cancel_url: "https://app.hubspot.com/billing", notice_days: 14, notes: "CRM & email sequences" },
  ];
  const employees = [
    { id: 1, full_name: "Ada Okonkwo", email: "ada@northstar.studio", department: "Engineering", status: "Active" },
    { id: 2, full_name: "James Mensah", email: "james@northstar.studio", department: "Design", status: "Active" },
    { id: 3, full_name: "Priya Shah", email: "priya@northstar.studio", department: "Marketing", status: "Active" },
    { id: 4, full_name: "Chinedu Bello", email: "chinedu@northstar.studio", department: "Operations", status: "Departed" },
  ];
  const pairs = [
    [1, 1, 1], [1, 2, 1], [1, 3, 1], [1, 4, 0],
    [2, 2, 1], [2, 1, 1], [2, 4, 0],
    [3, 1, 1], [3, 2, 1], [3, 3, 1], [3, 4, 0],
    [4, 1, 1], [4, 2, 1],
    [5, 3, 1],
  ];
  const seat_assignments = pairs.map(([subscription_id, employee_id, is_active], i) => {
    const sub = subscriptions.find((s) => s.id === subscription_id);
    return { id: i + 1, subscription_id, employee_id, cost_per_seat: seatCost(sub), is_active };
  });
  const offboarding_tasks = seat_assignments
    .filter((sa) => sa.employee_id === 4 && sa.is_active === 0)
    .map((sa, i) => ({
      id: i + 1,
      employee_id: sa.employee_id,
      subscription_id: sa.subscription_id,
      monthly_amount: sa.cost_per_seat,
      status: "Pending",
      created_at: new Date().toISOString(),
    }));
  return {
    settings: { company_name: "Northstar Studio", currency_symbol: "$", monthly_budget: 350 },
    team: [{ id: 1, name: "Ada Okonkwo", email: "demo@northstar.studio", role: "Admin" }],
    subscriptions,
    employees,
    seat_assignments,
    offboarding_tasks,
    savings_events: [
      { id: 1, event_type: "seat_reclaimed", label: "Reclaimed unused Adobe seat", monthly_amount: 29, created_at: new Date().toISOString() },
    ],
    nextId: 100,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const data = seed();
      save(data);
      return data;
    }
    return JSON.parse(raw);
  } catch {
    return seed();
  }
}

function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export const localApi = {
  overview() {
    const db = load();
    const monthlyBurn = db.subscriptions.reduce((sum, s) => sum + monthlyCost(s), 0);
    const wastedSeatCost = db.seat_assignments.filter((s) => Number(s.is_active) === 0).reduce((sum, s) => sum + Number(s.cost_per_seat), 0);
    const saved = db.savings_events.reduce((sum, e) => sum + Number(e.monthly_amount || 0), 0);
    const upcomingAll = db.subscriptions
      .map((s) => ({ ...s, monthlyCost: Number(monthlyCost(s).toFixed(2)), days: daysUntil(s.renewal_date), urgency: renewalUrgency(daysUntil(s.renewal_date)) }))
      .filter((s) => s.days >= 0 && s.days <= 30)
      .sort((a, b) => a.days - b.days);
    const budget = Number(db.settings.monthly_budget || 0);
    return {
      companyName: db.settings.company_name,
      currency: db.settings.currency_symbol,
      monthlyBurnRate: Number(monthlyBurn.toFixed(2)),
      annualSpending: Number((monthlyBurn * 12).toFixed(2)),
      wastedSeatCost: Number(wastedSeatCost.toFixed(2)),
      monthlySavingsReclaimed: Number(saved.toFixed(2)),
      monthlyBudget: budget,
      budgetUtilization: budget > 0 ? Number(((monthlyBurn / budget) * 100).toFixed(1)) : 0,
      softwareCount: db.subscriptions.length,
      employeeCount: db.employees.length,
      pendingOffboardingCount: db.offboarding_tasks.filter((t) => t.status === "Pending").length,
      upcomingRenewals: upcomingAll,
      upcomingCount: upcomingAll.filter((s) => s.days <= 7).length,
      upcoming30Count: upcomingAll.length,
    };
  },
  subscriptions() {
    const db = load();
    return [...db.subscriptions]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => {
        const assigned = db.seat_assignments.filter((x) => x.subscription_id === s.id);
        const active = assigned.filter((x) => Number(x.is_active) === 1).length;
        const days = daysUntil(s.renewal_date);
        return {
          ...s,
          monthlyCost: Number(monthlyCost(s).toFixed(2)),
          costPerSeat: seatCost(s),
          assignedSeats: assigned.length,
          activeSeats: active,
          daysUntilRenewal: days,
          urgency: renewalUrgency(days),
        };
      });
  },
  addSubscription(body) {
    const db = load();
    if (!body.name || !body.category || body.cost == null || !body.billing_cycle || !body.renewal_date) {
      throw new Error("Please fill in every required field");
    }
    const id = db.nextId++;
    db.subscriptions.push({
      id,
      name: String(body.name).trim(),
      category: String(body.category).trim(),
      cost: Number(body.cost),
      billing_cycle: body.billing_cycle,
      renewal_date: body.renewal_date,
      total_seats: Number(body.total_seats || 1),
      canceling: 0,
      owner_email: body.owner_email || "",
      cancel_url: body.cancel_url || "",
      notice_days: Number(body.notice_days || 0),
      notes: body.notes || "",
    });
    save(db);
    return { id, message: "Subscription added!" };
  },
  importSubscriptions(csvText) {
    const db = load();
    const lines = String(csvText || "").trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new Error("Include a header row and at least one data row");
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (names) => names.map((n) => headers.indexOf(n)).find((i) => i !== -1) ?? -1;
    const existing = new Set(db.subscriptions.map((s) => s.name.toLowerCase()));
    let imported = 0;
    let skipped = 0;
    const errors = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i]);
      const name = vals[idx(["name", "tool", "software", "vendor"])] || "";
      const category = vals[idx(["category", "group"])] || "Operations";
      const cost = Number((vals[idx(["cost", "price", "amount"])] || "0").replace(/[$,€£₦\s]/g, ""));
      const billRaw = (vals[idx(["billing_cycle", "billing", "cycle"])] || "Monthly").toLowerCase();
      const billing_cycle = billRaw.startsWith("a") ? "Annual" : "Monthly";
      const renewal_date = vals[idx(["renewal_date", "renewal", "due_date"])] || addDays(30);
      const total_seats = Math.max(1, parseInt(vals[idx(["total_seats", "seats"])] || "1", 10) || 1);
      if (!name || !Number.isFinite(cost)) { errors.push({ line: i + 1, message: "Invalid row" }); continue; }
      if (existing.has(name.toLowerCase())) { skipped++; continue; }
      db.subscriptions.push({ id: db.nextId++, name, category, cost, billing_cycle, renewal_date, total_seats, canceling: 0, owner_email: "", cancel_url: "", notice_days: 0, notes: "" });
      existing.add(name.toLowerCase());
      imported++;
    }
    save(db);
    return { imported, skipped, errors, message: `Imported ${imported} tools${skipped ? `, skipped ${skipped} duplicates` : ""}` };
  },
  updateSubscription(id, body) {
    const db = load();
    const s = db.subscriptions.find((x) => x.id === Number(id));
    if (!s) throw new Error("Software not found");
    if (body.canceling === 1 && Number(s.canceling) === 0) {
      db.savings_events.unshift({ id: db.nextId++, event_type: "subscription_canceled", label: `Marked ${s.name} canceling before renewal`, monthly_amount: Number(monthlyCost(s).toFixed(2)), created_at: new Date().toISOString() });
    }
    Object.assign(s, body, { id: s.id });
    save(db);
    return { message: "Changes saved" };
  },
  deleteSubscription(id) {
    const db = load();
    db.subscriptions = db.subscriptions.filter((x) => x.id !== Number(id));
    db.seat_assignments = db.seat_assignments.filter((x) => x.subscription_id !== Number(id));
    db.offboarding_tasks = db.offboarding_tasks.filter((x) => x.subscription_id !== Number(id));
    save(db);
    return { message: "Software removed" };
  },
  employees() {
    const db = load();
    return [...db.employees]
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
      .map((e) => ({
        ...e,
        seats: db.seat_assignments
          .filter((sa) => sa.employee_id === e.id)
          .map((sa) => ({ ...sa, software_name: db.subscriptions.find((s) => s.id === sa.subscription_id)?.name || "" })),
      }));
  },
  addEmployee(body) {
    const db = load();
    if (!body.full_name) throw new Error("Please add a name and department");
    const id = db.nextId++;
    db.employees.push({ id, full_name: String(body.full_name).trim(), email: body.email || "", department: body.department || "Operations", status: "Active" });
    save(db);
    return { id, message: "Team member added" };
  },
  setEmployeeStatus(id, status) {
    const db = load();
    const e = db.employees.find((x) => x.id === Number(id));
    if (!e) throw new Error("Team member not found");
    e.status = status === "Departed" ? "Departed" : "Active";
    let createdTasks = 0;
    if (e.status === "Departed") {
      db.seat_assignments.forEach((sa) => {
        if (sa.employee_id === e.id) {
          sa.is_active = 0;
          const exists = db.offboarding_tasks.some((t) => t.employee_id === e.id && t.subscription_id === sa.subscription_id && t.status === "Pending");
          if (!exists) {
            db.offboarding_tasks.push({ id: db.nextId++, employee_id: e.id, subscription_id: sa.subscription_id, monthly_amount: sa.cost_per_seat, status: "Pending", created_at: new Date().toISOString() });
            createdTasks++;
          }
        }
      });
    }
    save(db);
    return { createdTasks, message: e.status === "Departed" ? `Team member marked departed${createdTasks ? ` — ${createdTasks} revocation tasks queued` : ""}` : "Team member marked as active" };
  },
  offboarding() {
    const db = load();
    return db.offboarding_tasks
      .map((t) => {
        const emp = db.employees.find((e) => e.id === t.employee_id);
        const sub = db.subscriptions.find((s) => s.id === t.subscription_id);
        return { ...t, full_name: emp?.full_name || "Former staff", department: emp?.department || "", software_name: sub?.name || "Tool", cancel_url: sub?.cancel_url || "" };
      })
      .sort((a, b) => (a.status === "Pending" ? 0 : 1) - (b.status === "Pending" ? 0 : 1));
  },
  revokeOffboarding(id) {
    const db = load();
    const t = db.offboarding_tasks.find((x) => x.id === Number(id));
    if (!t) throw new Error("Task not found");
    t.status = "Revoked";
    t.revoked_at = new Date().toISOString();
    const emp = db.employees.find((e) => e.id === t.employee_id);
    const sub = db.subscriptions.find((s) => s.id === t.subscription_id);
    db.seat_assignments = db.seat_assignments.filter((sa) => !(sa.employee_id === t.employee_id && sa.subscription_id === t.subscription_id));
    db.savings_events.unshift({ id: db.nextId++, event_type: "offboarding_revoked", label: `Revoked ${sub?.name || "tool"} seat from ${emp?.full_name || "staff"}`, monthly_amount: Number(t.monthly_amount), created_at: new Date().toISOString() });
    save(db);
    return { message: `Revoked ${sub?.name || "seat"} and logged savings` };
  },
  seats() {
    const db = load();
    return db.seat_assignments
      .map((sa) => {
        const s = db.subscriptions.find((x) => x.id === sa.subscription_id);
        const e = db.employees.find((x) => x.id === sa.employee_id);
        return { ...sa, software_name: s?.name || "", category: s?.category || "", billing_cycle: s?.billing_cycle || "", full_name: e?.full_name || "", department: e?.department || "", employee_status: e?.status || "Active" };
      })
      .sort((a, b) => a.software_name.localeCompare(b.software_name));
  },
  assignSeat(body) {
    const db = load();
    const sid = Number(body.subscription_id);
    const eid = Number(body.employee_id);
    if (db.seat_assignments.some((sa) => sa.subscription_id === sid && sa.employee_id === eid)) {
      throw new Error("This person already has a seat on that tool");
    }
    const sub = db.subscriptions.find((s) => s.id === sid);
    if (!sub) throw new Error("Software not found");
    const id = db.nextId++;
    db.seat_assignments.push({ id, subscription_id: sid, employee_id: eid, cost_per_seat: seatCost(sub), is_active: 1 });
    save(db);
    return { id, message: "Seat assigned" };
  },
  toggleSeat(id) {
    const db = load();
    const sa = db.seat_assignments.find((x) => x.id === Number(id));
    if (!sa) throw new Error("Seat not found");
    sa.is_active = Number(sa.is_active) === 1 ? 0 : 1;
    if (sa.is_active === 0) {
      const sub = db.subscriptions.find((s) => s.id === sa.subscription_id);
      const emp = db.employees.find((e) => e.id === sa.employee_id);
      db.savings_events.unshift({ id: db.nextId++, event_type: "seat_flagged_inactive", label: `Flagged inactive ${sub?.name || "tool"} seat (${emp?.full_name || "user"})`, monthly_amount: Number(sa.cost_per_seat), created_at: new Date().toISOString() });
    }
    save(db);
    return { is_active: sa.is_active, message: sa.is_active ? "Seat marked as active" : "Seat marked as inactive" };
  },
  renewals() {
    const db = load();
    return db.subscriptions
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
  },
  insights() {
    const db = load();
    const byCategory = {};
    let total = 0;
    for (const s of db.subscriptions) {
      const m = monthlyCost(s);
      total += m;
      byCategory[s.category] = (byCategory[s.category] || 0) + m;
    }
    const breakdown = Object.entries(byCategory)
      .map(([category, monthly]) => ({ category, monthly: Number(monthly.toFixed(2)), share: total ? Number(((monthly / total) * 100).toFixed(1)) : 0 }))
      .sort((a, b) => b.monthly - a.monthly);

    const byDept = {};
    let deptTotal = 0;
    for (const sa of db.seat_assignments) {
      const emp = db.employees.find((e) => e.id === sa.employee_id);
      if (!emp) continue;
      deptTotal += Number(sa.cost_per_seat);
      byDept[emp.department] = (byDept[emp.department] || 0) + Number(sa.cost_per_seat);
    }
    const departmentBreakdown = Object.entries(byDept)
      .map(([department, monthly]) => ({ department, monthly: Number(monthly.toFixed(2)), share: deptTotal ? Number(((monthly / deptTotal) * 100).toFixed(1)) : 0 }))
      .sort((a, b) => b.monthly - a.monthly);

    const totalSavedMonthly = db.savings_events.reduce((sum, e) => sum + Number(e.monthly_amount || 0), 0);
    const budget = Number(db.settings.monthly_budget || 0);
    const now = new Date();
    const defaultHistory = [
      { offset: -5, monthly_burn: 342, wasted_seat_cost: 48, savings_reclaimed: 0 },
      { offset: -4, monthly_burn: 336, wasted_seat_cost: 42, savings_reclaimed: 12 },
      { offset: -3, monthly_burn: 318, wasted_seat_cost: 35, savings_reclaimed: 20 },
      { offset: -2, monthly_burn: 304, wasted_seat_cost: 29, savings_reclaimed: 29 },
      { offset: -1, monthly_burn: 295, wasted_seat_cost: 26, savings_reclaimed: 29 },
      { offset: 0, monthly_burn: Number(total.toFixed(2)), wasted_seat_cost: Number(db.seat_assignments.filter((s) => Number(s.is_active) === 0).reduce((s, r) => s + Number(r.cost_per_seat), 0).toFixed(2)), savings_reclaimed: Number(totalSavedMonthly.toFixed(2)) },
    ].map((r) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + r.offset, 1));
      return { month: d.toISOString().slice(0, 7), monthly_burn: r.monthly_burn, wasted_seat_cost: r.wasted_seat_cost, savings_reclaimed: r.savings_reclaimed };
    });
    const spendHistory = db.spend_snapshots?.length ? db.spend_snapshots : defaultHistory;
    const prev = spendHistory.length >= 2 ? Number(spendHistory[spendHistory.length - 2].monthly_burn || 0) : 0;
    const curr = spendHistory.length >= 1 ? Number(spendHistory[spendHistory.length - 1].monthly_burn || 0) : 0;
    const momChangePct = prev > 0 ? Number((((curr - prev) / prev) * 100).toFixed(1)) : 0;

    return {
      total: Number(total.toFixed(2)),
      monthlyBudget: budget,
      budgetRemaining: budget > 0 ? Number((budget - total).toFixed(2)) : 0,
      breakdown,
      departmentBreakdown,
      totalSavedMonthly: Number(totalSavedMonthly.toFixed(2)),
      totalSavedAnnual: Number((totalSavedMonthly * 12).toFixed(2)),
      savingsLedger: db.savings_events.slice(0, 20),
      spendHistory,
      momChangePct,
    };
  },
  settings() {
    const s = load().settings;
    return {
      alert_email: "",
      alert_webhook_url: "",
      alert_days: "30,14,7,1",
      ...s,
    };
  },
  saveSettings(body) {
    const db = load();
    db.settings = {
      company_name: body.company_name || db.settings.company_name,
      currency_symbol: body.currency_symbol || db.settings.currency_symbol,
      monthly_budget: body.monthly_budget !== undefined ? Number(body.monthly_budget || 0) : db.settings.monthly_budget,
      alert_email: body.alert_email !== undefined ? body.alert_email : (db.settings.alert_email || ""),
      alert_webhook_url: body.alert_webhook_url !== undefined ? body.alert_webhook_url : (db.settings.alert_webhook_url || ""),
      alert_days: body.alert_days !== undefined ? body.alert_days : (db.settings.alert_days || "30,14,7,1"),
    };
    save(db);
    return { message: "Workspace settings saved" };
  },
  alertsPreview() {
    const db = load();
    const alertDays = db.settings.alert_days || "30,14,7,1";
    const windows = String(alertDays).split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => Number.isInteger(n) && n >= 0).sort((a, b) => a - b);
    const maxW = windows.length ? windows[windows.length - 1] : 30;
    const due = db.subscriptions
      .filter((s) => Number(s.canceling) !== 1)
      .map((s) => {
        const days = daysUntil(s.renewal_date);
        const noticeRisk = Number(s.notice_days || 0) > 0 && days >= 0 && days < Number(s.notice_days);
        return { s, days, noticeRisk };
      })
      .filter((x) => x.days >= 0 && (x.days <= maxW || x.noticeRisk))
      .map(({ s, days, noticeRisk }) => ({
        subscription_id: s.id,
        subscription_name: s.name,
        category: s.category,
        billing_cycle: s.billing_cycle,
        renewal_date: s.renewal_date,
        days_until_renewal: days,
        window_days: windows.find((w) => days <= w) ?? maxW,
        notice_risk: noticeRisk,
        amount_due: Number(s.cost || 0),
        monthly_cost: Number(monthlyCost(s).toFixed(2)),
        message: noticeRisk ? `${s.name} renews in ${days}d (inside ${s.notice_days}d notice window)` : `${s.name} renews in ${days}d (${s.billing_cycle})`,
      }))
      .sort((a, b) => a.days_until_renewal - b.days_until_renewal);
    return {
      alert_email: db.settings.alert_email || "",
      alert_webhook_url: db.settings.alert_webhook_url || "",
      alert_days: alertDays,
      due,
      logs: db.alert_logs || [],
    };
  },
  dispatchAlerts() {
    const db = load();
    const preview = this.alertsPreview();
    if (!preview.due.length) return { dispatched: 0, message: "No renewal alerts due in your configured windows" };
    db.alert_logs = db.alert_logs || [];
    const channel = preview.alert_webhook_url ? "webhook" : preview.alert_email ? "email_queued" : "in_app_log";
    for (const a of preview.due) {
      db.alert_logs.unshift({
        id: db.nextId++,
        subscription_id: a.subscription_id,
        subscription_name: a.subscription_name,
        channel,
        window_days: a.window_days,
        message: a.message,
        delivery_status: "logged",
        created_at: new Date().toISOString(),
      });
    }
    db.alert_logs = db.alert_logs.slice(0, 20);
    save(db);
    return { dispatched: preview.due.length, channel, delivery_status: "logged", message: `Logged ${preview.due.length} renewal alert${preview.due.length === 1 ? "" : "s"}` };
  },
  captureSnapshot() {
    const db = load();
    const month = new Date().toISOString().slice(0, 7);
    const burn = Number(db.subscriptions.reduce((sum, s) => sum + monthlyCost(s), 0).toFixed(2));
    const waste = Number(db.seat_assignments.filter((s) => Number(s.is_active) === 0).reduce((sum, s) => sum + Number(s.cost_per_seat), 0).toFixed(2));
    const saved = Number(db.savings_events.reduce((sum, e) => sum + Number(e.monthly_amount || 0), 0).toFixed(2));
    const ins = this.insights();
    const list = [...ins.spendHistory];
    const idx = list.findIndex((r) => r.month === month);
    const entry = { month, monthly_burn: burn, wasted_seat_cost: waste, savings_reclaimed: saved, software_count: db.subscriptions.length };
    if (idx !== -1) list[idx] = entry;
    else list.push(entry);
    db.spend_snapshots = list;
    save(db);
    return { ...entry, message: `Captured snapshot for ${month}` };
  },
  team() {
    return load().team || [];
  },
  inviteMember(body) {
    const db = load();
    const id = db.nextId++;
    db.team.push({ id, name: body.name, email: body.email, role: body.role || "Viewer" });
    save(db);
    return { id, message: `${body.name} added as ${body.role || "Viewer"}` };
  },
  exportCsv() {
    const subs = this.subscriptions();
    const header = "name,category,billing_cycle,cost,monthly_cost,total_seats,active_seats,renewal_date,canceling,owner_email";
    const lines = subs.map((s) =>
      [s.name, s.category, s.billing_cycle, s.cost, s.monthlyCost, s.total_seats, s.activeSeats, s.renewal_date, s.canceling ? "Yes" : "No", s.owner_email || ""]
        .map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v))
        .join(",")
    );
    return [header, ...lines].join("\n");
  },
};
