const SCORE_MAX = 240;
const AUTH_KEY = "sie_authenticated";
const SETTINGS_KEY = "sie_settings";

const publicShell = document.getElementById("publicShell");
const appShell = document.getElementById("appShell");
const drawer = document.getElementById("drawer");
const drawerBody = document.getElementById("drawerBody");
const toast = document.getElementById("toast");
const viewLabel = document.getElementById("viewLabel");
const dashboardTableBody = document.getElementById("dashboardTableBody");
const invoiceTableBody = document.getElementById("invoiceTableBody");
const confidenceFilter = document.getElementById("confidenceFilter");
const confidenceValue = document.getElementById("confidenceValue");
const matchingLogs = document.getElementById("matchingLogs");

let allRows = [];
let filteredRows = [];

function notify(message) {
  toast.textContent = message;
  toast.classList.remove("opacity-0");
  setTimeout(() => toast.classList.add("opacity-0"), 1800);
}

function isAuthenticated() {
  return localStorage.getItem(AUTH_KEY) === "1";
}

function setAuthenticated(value) {
  localStorage.setItem(AUTH_KEY, value ? "1" : "0");
}

function navigate(path, replace = false) {
  if (replace) {
    window.history.replaceState({}, "", path);
  } else {
    window.history.pushState({}, "", path);
  }
  renderRoute();
}

function apiHeaders() {
  const headers = {};
  const key = document.getElementById("apiKey").value.trim();
  if (key) headers["X-API-Key"] = key;
  return headers;
}

function toAmount(value) {
  const parsed = parseFloat(value || "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function toISODate(value) {
  return value ? value.slice(0, 10) : "";
}

function addDays(isoDate, days) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatMoney(value, currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function badge(status) {
  if (status === "PAID") return `<span class="inline-flex rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-1 text-xs font-semibold">PAID</span>`;
  if (status === "PARTIAL") return `<span class="inline-flex rounded-full bg-amber-100 text-amber-700 px-2.5 py-1 text-xs font-semibold">PARTIAL</span>`;
  return `<span class="inline-flex rounded-full bg-rose-100 text-rose-700 px-2.5 py-1 text-xs font-semibold">UNPAID</span>`;
}

function mapRow(row) {
  const score = parseInt(row.confidence_score || "0", 10) || 0;
  const confidencePct = Math.round((Math.max(0, Math.min(SCORE_MAX, score)) / SCORE_MAX) * 100);
  const issueDate = toISODate(row.issue_date);
  const status = row.status || "UNPAID";
  const paidDate = status === "PAID" || status === "PARTIAL" ? toISODate(row.last_matched_at) : "";
  const customer = row.buyer_name || row.supplier_name || "-";
  const invoiceAmount = toAmount(row.invoice_amount);
  const matchedAmount = toAmount(row.matched_amount);

  return {
    invoice_id: row.invoice_id,
    customer,
    amount: invoiceAmount,
    amount_display: formatMoney(invoiceAmount, row.currency),
    status,
    confidence_pct: confidencePct,
    issue_date: issueDate,
    paid_date: paidDate || "-",
    due_date: addDays(issueDate, 30) || "-",
    matched_amount: matchedAmount,
  };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ""));
}

function csvToObjects(csvText) {
  const parsed = parseCsv(csvText);
  if (parsed.length < 2) return [];
  const headers = parsed[0];
  return parsed.slice(1).map((line) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = line[i] || "";
    });
    return obj;
  });
}

async function callApi(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...apiHeaders(), ...(options.headers || {}) },
  });
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    const detail = payload && payload.detail ? payload.detail : payload;
    throw new Error(`${response.status} ${response.statusText}: ${detail}`);
  }
  return payload;
}

function setKpis(rows) {
  const total = rows.length;
  const collected = rows.reduce((acc, row) => {
    if (row.status === "PAID") return acc + row.amount;
    if (row.status === "PARTIAL") return acc + row.matched_amount;
    return acc;
  }, 0);
  const totalAmount = rows.reduce((acc, row) => acc + row.amount, 0);
  const outstanding = Math.max(totalAmount - collected, 0);
  const matchRate = total ? Math.round((rows.filter((r) => r.status !== "UNPAID").length / total) * 100) : 0;
  const avgConfidence = total ? Math.round(rows.reduce((acc, row) => acc + row.confidence_pct, 0) / total) : 0;

  document.getElementById("kpiTotal").textContent = String(total);
  document.getElementById("kpiCollected").textContent = formatMoney(collected, "USD");
  document.getElementById("kpiOutstanding").textContent = formatMoney(outstanding, "USD");
  document.getElementById("kpiMatchRate").textContent = `${matchRate}%`;
  document.getElementById("kpiAvgConfidence").textContent = `${avgConfidence}%`;
}

function renderRows(targetBody, rows) {
  if (!rows.length) {
    targetBody.innerHTML = `<tr><td colspan="7" class="px-4 py-6 text-sm text-slate-500">No invoices found.</td></tr>`;
    return;
  }
  targetBody.innerHTML = rows
    .map(
      (row) => `
      <tr class="hover:bg-slate-50 cursor-pointer" data-invoice-id="${row.invoice_id}">
        <td class="px-4 py-3 text-sm font-medium text-slate-900">${row.invoice_id}</td>
        <td class="px-4 py-3 text-sm text-slate-700">${row.customer}</td>
        <td class="px-4 py-3 text-sm text-slate-700">${row.amount_display}</td>
        <td class="px-4 py-3 text-sm">${badge(row.status)}</td>
        <td class="px-4 py-3 text-sm text-slate-700">${row.confidence_pct}%</td>
        <td class="px-4 py-3 text-sm text-slate-700">${row.paid_date}</td>
        <td class="px-4 py-3 text-sm text-slate-700">${row.due_date}</td>
      </tr>`
    )
    .join("");
}

function addMatchingLog(message) {
  const li = document.createElement("li");
  const ts = new Date().toISOString();
  li.textContent = `${ts} - ${message}`;
  matchingLogs.prepend(li);
}

async function showInvoiceDetails(invoiceId) {
  try {
    const detail = await callApi(`/invoice/${encodeURIComponent(invoiceId)}/status`);
    drawerBody.textContent = JSON.stringify(detail, null, 2);
    drawer.classList.remove("translate-x-full");
  } catch (err) {
    notify(err.message);
  }
}

function applyInvoiceFilters() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;
  const customer = document.getElementById("customerFilter").value.trim().toLowerCase();
  const dateFrom = document.getElementById("dateFromFilter").value;
  const dateTo = document.getElementById("dateToFilter").value;
  const minConfidence = parseInt(confidenceFilter.value, 10) || 0;
  confidenceValue.textContent = `${minConfidence}%`;

  filteredRows = allRows.filter((row) => {
    if (status && row.status !== status) return false;
    if (customer && !row.customer.toLowerCase().includes(customer)) return false;
    if (search) {
      const hay = `${row.invoice_id} ${row.customer}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (dateFrom && row.issue_date < dateFrom) return false;
    if (dateTo && row.issue_date > dateTo) return false;
    if (row.confidence_pct < minConfidence) return false;
    return true;
  });

  renderRows(invoiceTableBody, filteredRows);
}

async function loadSettlementData() {
  const response = await fetch("/export/settlement-status", { headers: apiHeaders() });
  if (!response.ok) throw new Error(await response.text());
  const csv = await response.text();
  allRows = csvToObjects(csv).map(mapRow);
  filteredRows = [...allRows];
  setKpis(allRows);
  renderRows(dashboardTableBody, allRows.slice(0, 8));
  applyInvoiceFilters();
}

function loadSettings() {
  const defaults = { confidence: 0 };
  const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || JSON.stringify(defaults));
  document.getElementById("defaultConfidence").value = settings.confidence ?? 0;
  confidenceFilter.value = String(settings.confidence ?? 0);
  applyInvoiceFilters();
}

function saveSettings() {
  const confidence = parseInt(document.getElementById("defaultConfidence").value || "0", 10);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ confidence: Math.max(0, Math.min(100, confidence)) }));
  loadSettings();
  notify("Settings saved");
}

function setPublicView(path) {
  publicShell.classList.remove("hidden");
  appShell.classList.add("hidden");
  document.getElementById("publicViewLanding").classList.add("hidden");
  document.getElementById("publicViewPrivacy").classList.add("hidden");
  document.getElementById("publicViewTerms").classList.add("hidden");

  if (path === "/privacy") document.getElementById("publicViewPrivacy").classList.remove("hidden");
  else if (path === "/terms") document.getElementById("publicViewTerms").classList.remove("hidden");
  else document.getElementById("publicViewLanding").classList.remove("hidden");
}

function setAppView(path) {
  publicShell.classList.add("hidden");
  appShell.classList.remove("hidden");

  document.querySelectorAll(".app-view").forEach((v) => v.classList.add("hidden"));
  const views = {
    "/app/dashboard": "appViewDashboard",
    "/app/invoices": "appViewInvoices",
    "/app/upload": "appViewUpload",
    "/app/matching": "appViewMatching",
    "/app/settings": "appViewSettings",
  };
  const labels = {
    "/app/dashboard": "Dashboard",
    "/app/invoices": "Invoices",
    "/app/upload": "Upload Data",
    "/app/matching": "Matching Engine",
    "/app/settings": "Settings",
  };
  const target = views[path] || views["/app/dashboard"];
  document.getElementById(target).classList.remove("hidden");
  viewLabel.textContent = labels[path] || labels["/app/dashboard"];

  document.querySelectorAll(".app-nav-item").forEach((a) => {
    const isActive = a.getAttribute("href") === path;
    a.className = isActive
      ? "app-nav-item block w-full text-left px-4 py-2.5 rounded-xl border text-sm font-medium transition bg-slate-900 text-white border-slate-900"
      : "app-nav-item block w-full text-left px-4 py-2.5 rounded-xl border text-sm font-medium transition bg-white text-slate-600 border-slate-200 hover:border-slate-300";
  });
}

async function renderRoute() {
  let path = window.location.pathname;

  if (path === "/app" || path === "/app/") {
    navigate("/app/dashboard", true);
    return;
  }

  const isPublic = path === "/" || path === "/privacy" || path === "/terms";
  if (isPublic) {
    setPublicView(path);
    return;
  }

  if (!path.startsWith("/app/")) {
    navigate("/", true);
    return;
  }

  if (!isAuthenticated()) {
    navigate("/", true);
    notify("Please open the app from landing page.");
    return;
  }

  setAppView(path);

  if (!allRows.length) {
    try {
      await loadSettlementData();
      loadSettings();
    } catch (err) {
      notify(err.message);
    }
  } else if (path === "/app/invoices") {
    applyInvoiceFilters();
  }
}

document.addEventListener("click", (event) => {
  const anchor = event.target.closest("a[data-route]");
  if (!anchor) return;
  event.preventDefault();
  navigate(anchor.getAttribute("href"));
});

window.addEventListener("popstate", renderRoute);

document.getElementById("landingCta").addEventListener("click", () => {
  setAuthenticated(true);
  navigate("/app/dashboard");
});

document.getElementById("signOutBtn").addEventListener("click", () => {
  setAuthenticated(false);
  allRows = [];
  filteredRows = [];
  navigate("/");
});

document.getElementById("closeDrawer").addEventListener("click", () => {
  drawer.classList.add("translate-x-full");
});

document.getElementById("openInvoicesFromDashboard").addEventListener("click", () => {
  navigate("/app/invoices");
});

dashboardTableBody.addEventListener("click", (e) => {
  const row = e.target.closest("tr[data-invoice-id]");
  if (!row) return;
  showInvoiceDetails(row.dataset.invoiceId);
});

invoiceTableBody.addEventListener("click", (e) => {
  const row = e.target.closest("tr[data-invoice-id]");
  if (!row) return;
  showInvoiceDetails(row.dataset.invoiceId);
});

document.getElementById("refreshBtn").addEventListener("click", async () => {
  try {
    await loadSettlementData();
    notify("Data refreshed");
  } catch (err) {
    notify(err.message);
  }
});

["searchInput", "statusFilter", "customerFilter", "dateFromFilter", "dateToFilter"].forEach((id) => {
  document.getElementById(id).addEventListener("input", applyInvoiceFilters);
});
confidenceFilter.addEventListener("input", applyInvoiceFilters);

document.getElementById("clearFiltersBtn").addEventListener("click", (e) => {
  e.preventDefault();
  document.getElementById("searchInput").value = "";
  document.getElementById("statusFilter").value = "";
  document.getElementById("customerFilter").value = "";
  document.getElementById("dateFromFilter").value = "";
  document.getElementById("dateToFilter").value = "";
  confidenceFilter.value = "0";
  applyInvoiceFilters();
});

document.getElementById("saveSettingsBtn").addEventListener("click", saveSettings);

document.getElementById("invoiceForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = document.getElementById("invoiceFile").files[0];
  if (!file) return;
  const form = new FormData();
  form.append("file", file);
  try {
    await callApi("/ingest/invoices", { method: "POST", body: form });
    notify("Invoices uploaded");
    addMatchingLog("Invoices ingestion completed.");
    await loadSettlementData();
  } catch (err) {
    notify(err.message);
  }
});

document.getElementById("txnForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = document.getElementById("txnFile").files[0];
  if (!file) return;
  const form = new FormData();
  form.append("file", file);
  try {
    await callApi("/ingest/transactions", { method: "POST", body: form });
    notify("Transactions uploaded");
    addMatchingLog("Bank transactions ingestion completed.");
    await loadSettlementData();
  } catch (err) {
    notify(err.message);
  }
});

document.getElementById("matchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const params = new URLSearchParams();
  const from = document.getElementById("dateFrom").value;
  const to = document.getElementById("dateTo").value;
  if (from) params.set("date_from", from);
  if (to) params.set("date_to", to);
  const endpoint = params.toString() ? `/match/run?${params}` : "/match/run";
  try {
    await callApi(endpoint, { method: "POST" });
    notify("Matching run completed");
    addMatchingLog(`Matching run executed${from || to ? ` (${from || "start"} to ${to || "today"})` : ""}.`);
    await loadSettlementData();
  } catch (err) {
    notify(err.message);
  }
});

document.getElementById("exportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const params = new URLSearchParams();
  const status = document.getElementById("exportStatusFilter").value;
  const from = document.getElementById("exportFrom").value;
  const to = document.getElementById("exportTo").value;
  if (status) params.set("status", status);
  if (from) params.set("date_from", from);
  if (to) params.set("date_to", to);
  const endpoint = params.toString() ? `/export/settlement-status?${params}` : "/export/settlement-status";

  try {
    const response = await fetch(endpoint, { headers: apiHeaders() });
    if (!response.ok) throw new Error(await response.text());
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const fileName = (disposition.match(/filename="?([^"]+)"?/) || [])[1] || "settlement_status.csv";
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`Downloaded ${fileName}`);
    addMatchingLog(`Export generated: ${fileName}.`);
  } catch (err) {
    notify(err.message);
  }
});

renderRoute();
