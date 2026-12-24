const { VALID_BILLING, VALID_ROLES } = require("./core");

function isEmail(value) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validateSubscription(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (!name || name.length > 120) errors.push("Tool name is required (max 120 characters)");
    else data.name = name;
  }

  if (!partial || body.category !== undefined) {
    const category = String(body.category || "").trim();
    if (!category || category.length > 60) errors.push("Category is required");
    else data.category = category;
  }

  if (!partial || body.cost !== undefined) {
    const cost = Number(body.cost);
    if (body.cost === "" || body.cost == null || !Number.isFinite(cost) || cost < 0) {
      errors.push("Cost must be a non-negative number");
    } else {
      data.cost = Number(cost.toFixed(2));
    }
  }

  if (!partial || body.billing_cycle !== undefined) {
    if (!VALID_BILLING.has(body.billing_cycle)) errors.push("Billing must be Monthly or Annual");
    else data.billing_cycle = body.billing_cycle;
  }

  if (!partial || body.renewal_date !== undefined) {
    if (!isIsoDate(body.renewal_date)) errors.push("Renewal date must be YYYY-MM-DD");
    else data.renewal_date = body.renewal_date;
  }

  if (!partial || body.total_seats !== undefined) {
    const seats = body.total_seats == null || body.total_seats === "" ? 1 : Number(body.total_seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 100000) {
      errors.push("Total seats must be a whole number of at least 1");
    } else {
      data.total_seats = seats;
    }
  }

  if (body.canceling !== undefined) {
    data.canceling = Number(body.canceling) === 1 ? 1 : 0;
  }

  if (body.owner_email !== undefined) {
    const owner = String(body.owner_email || "").trim();
    if (owner && !isEmail(owner)) errors.push("Owner email is not valid");
    else data.owner_email = owner;
  }

  if (body.cancel_url !== undefined) {
    const url = String(body.cancel_url || "").trim();
    if (url && !/^https?:\/\//i.test(url)) errors.push("Cancellation URL must start with http:// or https://");
    else data.cancel_url = url.slice(0, 300);
  }

  if (body.notice_days !== undefined) {
    const nd = body.notice_days === "" || body.notice_days == null ? 0 : Number(body.notice_days);
    if (!Number.isInteger(nd) || nd < 0 || nd > 365) errors.push("Notice period must be 0–365 days");
    else data.notice_days = nd;
  }

  if (body.notes !== undefined) {
    data.notes = String(body.notes || "").trim().slice(0, 500);
  }

  return { ok: errors.length === 0, errors, data };
}

function validateEmployee(body) {
  const errors = [];
  const full_name = String(body.full_name || "").trim();
  const department = String(body.department || "").trim();
  const email = String(body.email || "").trim();

  if (!full_name || full_name.length > 120) errors.push("Full name is required");
  if (!department || department.length > 60) errors.push("Department is required");
  if (email && !isEmail(email)) errors.push("Employee email is not valid");

  return { ok: errors.length === 0, errors, data: { full_name, department, email } };
}

function validateRegister(body) {
  const errors = [];
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const company_name = String(body.company_name || "").trim();
  const currency_symbol = String(body.currency_symbol || "$").trim().slice(0, 4) || "$";

  if (!name) errors.push("Your name is required");
  if (!isEmail(email)) errors.push("A valid email address is required");
  if (password.length < 8) errors.push("Password must be at least 8 characters");
  if (!company_name) errors.push("Company or workspace name is required");

  return { ok: errors.length === 0, errors, data: { name, email, password, company_name, currency_symbol } };
}

function validateInvite(body) {
  const errors = [];
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const role = VALID_ROLES.has(body.role) ? body.role : "Viewer";

  if (!name) errors.push("Name is required");
  if (!isEmail(email)) errors.push("Valid email is required");
  if (password.length < 8) errors.push("Temporary password must be at least 8 characters");

  return { ok: errors.length === 0, errors, data: { name, email, password, role } };
}

module.exports = {
  isEmail,
  isIsoDate,
  validateSubscription,
  validateEmployee,
  validateRegister,
  validateInvite,
};
