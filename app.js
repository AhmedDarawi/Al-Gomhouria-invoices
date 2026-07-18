const api = "/api";
const statusLabels = {
  pending: "قيد المراجعة",
  approved: "مقبولة",
  rejected: "مرفوضة",
};

const state = {
  adminToken: sessionStorage.getItem("invoiceAdminToken") || "",
  invoices: [],
};

const elements = {
  splash: document.querySelector("#splash"),
  pageTitle: document.querySelector("#pageTitle"),
  bottomNav: document.querySelector("#bottomNav"),
  invoiceForm: document.querySelector("#invoiceForm"),
  attachment: document.querySelector("#attachment"),
  uploadZone: document.querySelector("#uploadZone"),
  uploadTitle: document.querySelector("#uploadTitle"),
  uploadHint: document.querySelector("#uploadHint"),
  submitButton: document.querySelector("#submitButton"),
  successState: document.querySelector("#successState"),
  submittedNumber: document.querySelector("#submittedNumber"),
  trackNumber: document.querySelector("#trackNumber"),
  trackResult: document.querySelector("#trackResult"),
  adminPassword: document.querySelector("#adminPassword"),
  loginButton: document.querySelector("#loginButton"),
  invoiceList: document.querySelector("#invoiceList"),
  statsGrid: document.querySelector("#statsGrid"),
  statusFilter: document.querySelector("#statusFilter"),
  departmentFilter: document.querySelector("#departmentFilter"),
  adminSearch: document.querySelector("#adminSearch"),
  toastRegion: document.querySelector("#toastRegion"),
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  }[character]));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatMoney(value) {
  return new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 2 }).format(value || 0);
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  elements.toastRegion.replaceChildren(toast);
  window.setTimeout(() => toast.remove(), 3500);
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.adminToken) headers.set("Authorization", `Bearer ${state.adminToken}`);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const response = await fetch(`${api}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== "/admin/login") logout(false);
    throw new Error(data.error || "تعذر إكمال الطلب");
  }
  return data;
}

function switchPage(page) {
  document.querySelectorAll(".page").forEach((section) => section.classList.toggle("active", section.id === `page-${page}`));
  document.querySelectorAll(".nav-button").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  const activePage = document.querySelector(`#page-${page}`);
  elements.pageTitle.textContent = activePage?.dataset.title || "بوابة الاشتراكات";
  elements.bottomNav.classList.toggle("dashboard-hidden", page === "dashboard");
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (page === "dashboard") loadInvoices();
}

document.querySelectorAll(".nav-button").forEach((button) => {
  button.addEventListener("click", () => switchPage(button.dataset.page));
});

elements.attachment.addEventListener("change", () => {
  const file = elements.attachment.files[0];
  if (!file) return;
  elements.uploadZone.classList.add("has-file");
  elements.uploadTitle.textContent = file.name;
  elements.uploadHint.textContent = `${(file.size / 1024 / 1024).toFixed(2)} ميجابايت — جاهز للإرسال`;
});

elements.invoiceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!elements.invoiceForm.reportValidity()) return;

  const file = elements.attachment.files[0];
  if (!file || file.size > 5 * 1024 * 1024) {
    showToast("اختر ملفاً مدعوماً لا يتجاوز 5 ميجابايت", "warning");
    return;
  }

  elements.submitButton.disabled = true;
  elements.submitButton.innerHTML = '<span class="spinner"></span><span>جارٍ الإرسال</span>';
  try {
    const invoice = await request("/invoices", { method: "POST", body: new FormData(elements.invoiceForm) });
    elements.invoiceForm.hidden = true;
    elements.successState.hidden = false;
    elements.submittedNumber.textContent = invoice.subscriptionNumber;
    showToast("تم استلام الفاتورة بنجاح");
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    elements.submitButton.disabled = false;
    elements.submitButton.innerHTML = "<span>إرسال للمراجعة</span><span aria-hidden=\"true\">←</span>";
  }
});

document.querySelector("#trackSubmitted").addEventListener("click", () => {
  elements.trackNumber.value = elements.submittedNumber.textContent;
  switchPage("track");
  trackInvoice();
});

document.querySelector("#submitAnother").addEventListener("click", () => {
  elements.invoiceForm.reset();
  elements.invoiceForm.hidden = false;
  elements.successState.hidden = true;
  elements.uploadZone.classList.remove("has-file");
  elements.uploadTitle.textContent = "اضغط لاختيار الملف";
  elements.uploadHint.textContent = "JPG أو PNG أو WEBP أو PDF — بحد أقصى 5 ميجابايت";
});

document.querySelector("#trackForm").addEventListener("submit", (event) => {
  event.preventDefault();
  trackInvoice();
});

async function trackInvoice() {
  const number = elements.trackNumber.value.trim();
  if (!number) return;
  elements.trackResult.innerHTML = '<div class="loading-row">جارٍ البحث…</div>';
  try {
    const invoice = await request(`/invoices?subscriptionNumber=${encodeURIComponent(number)}`);
    const reason = invoice.rejectionReason
      ? `<div class="reason-box"><strong>سبب الرفض:</strong> ${escapeHtml(invoice.rejectionReason)}</div>`
      : "";
    elements.trackResult.innerHTML = `
      <article class="track-card">
        <div class="track-status ${invoice.status}">
          <span>حالة الفاتورة</span><strong>${statusLabels[invoice.status]}</strong>
        </div>
        <div class="track-details">
          <div class="detail"><span>اسم المشترك</span><strong>${escapeHtml(invoice.fullName)}</strong></div>
          <div class="detail"><span>رقم الاشتراك</span><strong>${escapeHtml(invoice.subscriptionNumber)}</strong></div>
          <div class="detail"><span>الإدارة</span><strong>${escapeHtml(invoice.department)}</strong></div>
          <div class="detail"><span>تاريخ الإرسال</span><strong>${formatDate(invoice.createdAt)}</strong></div>
          ${invoice.amount != null ? `<div class="detail"><span>المبلغ المعتمد</span><strong>${formatMoney(invoice.amount)}</strong></div>` : ""}
          ${reason}
        </div>
      </article>`;
  } catch (error) {
    elements.trackResult.innerHTML = `<div class="empty-state"><span>!</span><p>${escapeHtml(error.message)}</p></div>`;
  }
}

document.querySelector("#adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.loginButton.disabled = true;
  elements.loginButton.textContent = "جارٍ التحقق…";
  try {
    const data = await request("/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: elements.adminPassword.value }),
    });
    state.adminToken = data.token;
    sessionStorage.setItem("invoiceAdminToken", data.token);
    elements.adminPassword.value = "";
    switchPage("dashboard");
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    elements.loginButton.disabled = false;
    elements.loginButton.textContent = "دخول آمن";
  }
});

async function loadInvoices() {
  if (!state.adminToken) return switchPage("admin");
  elements.invoiceList.innerHTML = '<div class="loading-row">جارٍ تحميل الفواتير…</div>';
  try {
    state.invoices = await request("/invoices");
    renderDashboard();
  } catch (error) {
    showToast(error.message, "error");
  }
}

function renderDashboard() {
  renderStats();
  renderInvoices();
}

function renderStats() {
  const approved = state.invoices.filter((invoice) => invoice.status === "approved");
  const pending = state.invoices.filter((invoice) => invoice.status === "pending");
  const totalAmount = approved.reduce((sum, invoice) => sum + (invoice.amount || 0), 0);
  elements.statsGrid.innerHTML = `
    <div class="stat-card"><span>إجمالي الفواتير</span><strong>${state.invoices.length}</strong></div>
    <div class="stat-card success"><span>الفواتير المقبولة</span><strong>${approved.length}</strong></div>
    <div class="stat-card warning"><span>بانتظار المراجعة</span><strong>${pending.length}</strong></div>
    <div class="stat-card light"><span>إجمالي التحصيل</span><strong>${formatMoney(totalAmount)}</strong></div>`;
}

function filteredInvoices() {
  const status = elements.statusFilter.value;
  const department = elements.departmentFilter.value;
  const search = elements.adminSearch.value.trim().toLocaleLowerCase("ar");
  return state.invoices.filter((invoice) => {
    const statusMatch = status === "all" || invoice.status === status;
    const departmentMatch = department === "all" || invoice.department === department;
    const searchMatch = !search || invoice.fullName.toLocaleLowerCase("ar").includes(search) || invoice.subscriptionNumber.includes(search);
    return statusMatch && departmentMatch && searchMatch;
  });
}

function renderInvoices() {
  const rows = filteredInvoices();
  if (!rows.length) {
    elements.invoiceList.innerHTML = '<div class="loading-row">لا توجد فواتير مطابقة</div>';
    return;
  }

  elements.invoiceList.innerHTML = rows.map((invoice) => `
    <article class="invoice-card ${invoice.status}" data-id="${invoice.id}">
      <div class="invoice-top">
        <div>
          <h3 class="invoice-name">${escapeHtml(invoice.fullName)}</h3>
          <p class="invoice-meta">${escapeHtml(invoice.subscriptionNumber)} · ${escapeHtml(invoice.department)} · ${formatDate(invoice.createdAt)}</p>
        </div>
        <span class="status-pill ${invoice.status}">${statusLabels[invoice.status]}</span>
      </div>
      ${invoice.rejectionReason ? `<p class="reason-box">${escapeHtml(invoice.rejectionReason)}</p>` : ""}
      <div class="invoice-controls">
        <div class="field amount-field">
          <label>المبلغ بالجنيه</label>
          <input class="amount-input" type="number" min="0" step="0.01" value="${invoice.amount ?? ""}" placeholder="0.00">
        </div>
        <div class="card-actions">
          <button class="small-button secondary" data-action="attachment">عرض المرفق</button>
          ${invoice.status === "pending" ? `
            <button class="small-button approve" data-action="approve">قبول</button>
            <button class="small-button reject" data-action="reject">رفض</button>` : `
            <button class="small-button" data-action="reset">إعادة للمراجعة</button>`}
          <button class="small-button delete" data-action="delete">حذف</button>
          <a class="small-button approve" href="https://wa.me/2${escapeHtml(invoice.phone.replace(/^0/, ""))}" target="_blank" rel="noopener">واتساب</a>
        </div>
      </div>
    </article>`).join("");
}

elements.invoiceList.addEventListener("change", async (event) => {
  if (!event.target.matches(".amount-input")) return;
  const card = event.target.closest(".invoice-card");
  await updateInvoice(card.dataset.id, { amount: event.target.value });
});

elements.invoiceList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const card = button.closest(".invoice-card");
  const id = card.dataset.id;
  const action = button.dataset.action;

  if (action === "attachment") return openAttachment(id);
  if (action === "delete") {
    if (!window.confirm("هل تريد حذف هذه الفاتورة نهائياً؟")) return;
    try {
      await request(`/invoices?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      state.invoices = state.invoices.filter((invoice) => invoice.id !== id);
      renderDashboard();
      showToast("تم حذف الفاتورة");
    } catch (error) { showToast(error.message, "error"); }
    return;
  }

  let rejectionReason;
  const status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending";
  if (status === "rejected") {
    rejectionReason = window.prompt("اكتب سبب الرفض ليظهر للمشترك:");
    if (rejectionReason === null) return;
  }
  await updateInvoice(id, { status, rejectionReason });
});

async function updateInvoice(id, changes) {
  try {
    const updated = await request("/invoices", { method: "PATCH", body: JSON.stringify({ id, ...changes }) });
    state.invoices = state.invoices.map((invoice) => invoice.id === id ? updated : invoice);
    renderDashboard();
    showToast("تم حفظ التعديل");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function openAttachment(id) {
  try {
    const response = await fetch(`${api}/invoices/${encodeURIComponent(id)}/attachment`, {
      headers: { Authorization: `Bearer ${state.adminToken}` },
    });
    if (!response.ok) throw new Error("تعذر فتح المرفق");
    const url = URL.createObjectURL(await response.blob());
    window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) { showToast(error.message, "error"); }
}

[elements.statusFilter, elements.departmentFilter].forEach((element) => element.addEventListener("change", renderInvoices));
elements.adminSearch.addEventListener("input", renderInvoices);

document.querySelector("#exportButton").addEventListener("click", () => {
  const approved = state.invoices.filter((invoice) => invoice.status === "approved");
  if (!approved.length) return showToast("لا توجد فواتير مقبولة للتصدير", "warning");
  const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [["الاسم", "رقم الاشتراك", "الهاتف", "الإدارة", "المبلغ", "التاريخ"]];
  approved.forEach((invoice) => rows.push([invoice.fullName, invoice.subscriptionNumber, invoice.phone, invoice.department, invoice.amount || 0, formatDate(invoice.createdAt)]));
  rows.push(["", "", "", "الإجمالي", approved.reduce((sum, invoice) => sum + (invoice.amount || 0), 0), ""]);
  const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "تقرير_التحصيلات.csv";
  link.click();
  URL.revokeObjectURL(link.href);
});

function logout(showMessage = true) {
  state.adminToken = "";
  state.invoices = [];
  sessionStorage.removeItem("invoiceAdminToken");
  switchPage("submit");
  if (showMessage) showToast("تم تسجيل الخروج");
}

document.querySelector("#logoutButton").addEventListener("click", () => logout());

window.addEventListener("load", () => {
  window.setTimeout(() => elements.splash.classList.add("hidden"), 550);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
