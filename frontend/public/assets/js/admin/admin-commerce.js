import { adminApi } from "./admin-api.js";
import { renderMonthlySalesChart } from "./admin-charts.js";
import { initAdminShell } from "./admin-layout.js";
import { esc, formatDate, formatPKR, renderStars, showToast, statusBadgeClass } from "../utils.js";

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled", "returned", "refunded"];

export async function initAdminDashboard() {
  await initAdminShell("dashboard", "Executive Dashboard");
  const res = await adminApi.analytics();
  const data = res.data;
  const k = data.kpis;

  document.getElementById("kpi-cards").innerHTML = [
    ["Total Revenue", formatPKR(k.total_revenue), "Confirmed & Active"],
    ["Total Orders", k.total_orders, `${k.pending_orders} Pending · ${k.delivered_orders} Delivered`],
    ["Customers", k.total_customers, "Registered Accounts"],
    ["Active Products", k.total_products, `${k.low_stock_count} Low Stock Alerts`],
  ]
    .map(
      ([label, val, sub]) => `
      <div class="bg-white border border-[#E2D7C8] p-6">
        <p class="hm-eyebrow mb-2">${esc(label)}</p>
        <p class="font-serif text-3xl text-[#29251F]">${esc(val)}</p>
        <p class="text-[11px] text-[#9B8065] mt-2">${esc(sub)}</p>
      </div>
    `
    )
    .join("");

  renderMonthlySalesChart(document.getElementById("sales-chart"), data.monthly_sales);

  document.getElementById("low-stock-list").innerHTML = data.low_stock_items.length
    ? data.low_stock_items
        .map(
          (i) => `
          <div class="flex items-center justify-between py-2.5 border-b border-[#E2D7C8]/60 text-xs">
            <div><p class="font-medium">${esc(i.product_title)}</p><p class="text-[#9B8065]">${esc(i.sku)} · ${esc(i.color_name)}</p></div>
            <span class="hm-badge bg-[#F3E2DF] text-[#7D2B22]">${i.available} left</span>
          </div>
        `
        )
        .join("")
    : `<p class="text-xs text-[#9B8065]">All SKUs are above low-stock thresholds.</p>`;

  document.getElementById("best-sellers-list").innerHTML = data.best_selling_products.length
    ? data.best_selling_products
        .map(
          (p) => `
          <div class="flex items-center justify-between py-2.5 border-b border-[#E2D7C8]/60 text-xs">
            <span class="font-medium">${esc(p.product_title)}</span>
            <span class="text-[#75523B]">${p.units_sold} sold · ${formatPKR(p.revenue)}</span>
          </div>
        `
        )
        .join("")
    : `<p class="text-xs text-[#9B8065]">No completed orders recorded yet.</p>`;

  document.getElementById("recent-orders-tbody").innerHTML = data.recent_orders.length
    ? data.recent_orders
        .map(
          (o) => `
          <tr class="border-b border-[#E2D7C8]/60">
            <td class="p-3.5 font-medium text-xs">${esc(o.order_number)}</td>
            <td class="p-3.5 text-xs">${esc(o.customer_name)}</td>
            <td class="p-3.5"><span class="hm-badge ${statusBadgeClass(o.status)}">${esc(o.status.replace(/_/g, " "))}</span></td>
            <td class="p-3.5 text-xs">${formatPKR(o.total_amount)}</td>
            <td class="p-3.5 text-xs text-[#9B8065]">${formatDate(o.created_at)}</td>
          </tr>
        `
        )
        .join("")
    : `<tr><td colspan="5" class="p-6 text-center text-xs text-[#9B8065]">No orders placed yet.</td></tr>`;
}

export async function initAdminOrders() {
  await initAdminShell("orders", "Orders & Returns Management");
  const tbody = document.getElementById("orders-tbody");
  const statusFilter = document.getElementById("orders-status-filter");
  const searchInput = document.getElementById("orders-search");
  const returnsHost = document.getElementById("admin-returns-tbody");

  const loadOrders = async () => {
    const res = await adminApi.orders.list({ status: statusFilter.value, search: searchInput.value.trim() });
    const orders = res.data || [];
    tbody.innerHTML = orders.length
      ? orders
          .map(
            (o) => `
            <tr class="border-b border-[#E2D7C8]/70 align-top">
              <td class="p-4 text-xs">
                <p class="font-medium text-sm">${esc(o.order_number)}</p>
                <p class="text-[#9B8065]">${formatDate(o.created_at)}</p>
                <p class="uppercase text-[10px] text-[#75523B] mt-1">${esc(o.payments?.[0]?.method || "cod")} (${esc(o.payments?.[0]?.status || "pending")})</p>
              </td>
              <td class="p-4 text-xs">
                <p class="font-medium">${esc(o.customer_name)}</p>
                <p class="text-[#9B8065]">${esc(o.customer_email)} · ${esc(o.customer_phone)}</p>
                <p class="text-[#9B8065]">${esc(o.shipping_address.city)}, ${esc(o.shipping_address.country)}</p>
              </td>
              <td class="p-4 text-xs font-medium">${formatPKR(o.total_amount)}</td>
              <td class="p-4">
                <select data-order-status="${o.id}" class="hm-input text-xs py-1.5 px-2">
                  ${ORDER_STATUSES.map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s.replace(/_/g, " ")}</option>`).join("")}
                </select>
              </td>
              <td class="p-4 text-xs space-y-1.5">
                <input data-courier="${o.id}" value="${esc(o.courier_name || "")}" placeholder="Courier (TCS, Leopards…)" class="hm-input text-xs py-1.5 px-2" />
                <input data-tracking="${o.id}" value="${esc(o.tracking_number || "")}" placeholder="Tracking #" class="hm-input text-xs py-1.5 px-2" />
              </td>
              <td class="p-4 text-right">
                <button type="button" data-save-order="${o.id}" class="hm-btn-primary px-4 py-2 text-[10px]">Save</button>
              </td>
            </tr>
          `
          )
          .join("")
      : `<tr><td colspan="6" class="p-8 text-center text-xs text-[#9B8065]">No orders found.</td></tr>`;

    tbody.querySelectorAll("[data-save-order]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.dataset.saveOrder);
        try {
          await adminApi.orders.update(id, {
            status: tbody.querySelector(`[data-order-status='${id}']`).value,
            courier_name: tbody.querySelector(`[data-courier='${id}']`).value.trim(),
            tracking_number: tbody.querySelector(`[data-tracking='${id}']`).value.trim(),
          });
          showToast("Order updated and client notified.", "success");
          await loadOrders();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  };

  const loadReturns = async () => {
    if (!returnsHost) return;
    const res = await adminApi.returns.list();
    const rows = res.data || [];
    returnsHost.innerHTML = rows.length
      ? rows
          .map(
            (r) => `
            <tr class="border-b border-[#E2D7C8]/70 text-xs">
              <td class="p-3.5 font-medium">${esc(r.order_number)}</td>
              <td class="p-3.5">${esc(r.reason)}</td>
              <td class="p-3.5"><span class="hm-badge ${statusBadgeClass(r.status)}">${esc(r.status)}</span></td>
              <td class="p-3.5 text-right space-x-2">
                <button type="button" data-ret-act="${r.id}" data-st="approved" class="underline text-[#2B5332]">Approve</button>
                <button type="button" data-ret-act="${r.id}" data-st="received" class="underline text-[#75523B]">Restock</button>
                <button type="button" data-ret-act="${r.id}" data-st="refunded" class="underline text-[#29251F]">Refunded</button>
              </td>
            </tr>
          `
          )
          .join("")
      : `<tr><td colspan="4" class="p-6 text-center text-xs text-[#9B8065]">No return requests.</td></tr>`;

    returnsHost.querySelectorAll("[data-ret-act]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.returns.update(Number(btn.dataset.retAct), { status: btn.dataset.st });
        showToast("Return status updated.", "success");
        await loadReturns();
      })
    );
  };

  statusFilter?.addEventListener("change", loadOrders);
  searchInput?.addEventListener("input", loadOrders);
  await Promise.all([loadOrders(), loadReturns()]);
}

export async function initAdminCustomers() {
  await initAdminShell("customers", "Customers");
  const tbody = document.getElementById("customers-tbody");
  const search = document.getElementById("cust-search");
  const load = async () => {
    const res = await adminApi.customers.list(search.value.trim());
    tbody.innerHTML = (res.data || [])
      .map(
        (c) => `
        <tr class="border-b border-[#E2D7C8]/70 text-xs">
          <td class="p-4 font-medium">${esc(c.full_name)}</td>
          <td class="p-4">${esc(c.email)}</td>
          <td class="p-4">${esc(c.phone || "—")}</td>
          <td class="p-4">${c.order_count}</td>
          <td class="p-4 font-medium">${formatPKR(c.total_spent)}</td>
          <td class="p-4 text-[#9B8065]">${formatDate(c.created_at)}</td>
        </tr>
      `
      )
      .join("");
  };
  search?.addEventListener("input", load);
  await load();
}

export async function initAdminReviews() {
  await initAdminShell("reviews", "Reviews Moderation");
  const tbody = document.getElementById("reviews-tbody");
  const load = async () => {
    const res = await adminApi.reviews.list();
    const list = res.data || [];
    tbody.innerHTML = list.length
      ? list
          .map(
            (r) => `
            <tr class="border-b border-[#E2D7C8]/70 text-xs">
              <td class="p-4 font-medium">${esc(r.product_title)}</td>
              <td class="p-4">${esc(r.author_name)} ${r.is_verified_purchase ? '<span class="hm-badge bg-[#F5F0E8] text-[#75523B]">Verified</span>' : ""}</td>
              <td class="p-4">${renderStars(r.rating)}</td>
              <td class="p-4 max-w-md">${esc(r.comment)}</td>
              <td class="p-4"><span class="hm-badge ${r.is_approved ? "bg-[#DCEADF] text-[#1E4B28]" : "bg-[#EFE6D8] text-[#75523B]"}">${r.is_approved ? "Approved" : "Pending"}</span></td>
              <td class="p-4 text-right space-x-2">
                <button type="button" data-mod="${r.id}" data-app="${!r.is_approved}" class="underline text-[#75523B]">${r.is_approved ? "Hide" : "Approve"}</button>
                <button type="button" data-del-rev="${r.id}" class="underline text-[#7D2B22]">Delete</button>
              </td>
            </tr>
          `
          )
          .join("")
      : `<tr><td colspan="6" class="p-8 text-center text-xs text-[#9B8065]">No client reviews submitted yet.</td></tr>`;

    tbody.querySelectorAll("[data-mod]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.reviews.moderate(Number(btn.dataset.mod), btn.dataset.app === "true");
        showToast("Review moderation updated.", "success");
        await load();
      })
    );
    tbody.querySelectorAll("[data-del-rev]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.reviews.remove(Number(btn.dataset.delRev));
        showToast("Review removed.");
        await load();
      })
    );
  };
  await load();
}

export async function initAdminCoupons() {
  await initAdminShell("coupons", "Coupons & Promotions");
  const tbody = document.getElementById("coupons-tbody");
  const form = document.getElementById("coupon-form");

  const load = async () => {
    const res = await adminApi.coupons.list();
    tbody.innerHTML = (res.data || [])
      .map(
        (c) => `
        <tr class="border-b border-[#E2D7C8]/70 text-xs">
          <td class="p-4 font-semibold tracking-wider">${esc(c.code)}</td>
          <td class="p-4">${c.discount_type === "percentage" ? `${c.discount_value}%` : formatPKR(c.discount_value)}</td>
          <td class="p-4">${formatPKR(c.min_order_amount)}</td>
          <td class="p-4">${c.usage_count}${c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
          <td class="p-4"><span class="hm-badge ${c.is_active ? "bg-[#DCEADF] text-[#1E4B28]" : "bg-[#EAE1D5] text-[#75523B]"}">${c.is_active ? "Active" : "Inactive"}</span></td>
          <td class="p-4 text-right"><button type="button" data-del-cp="${c.id}" class="underline text-[#7D2B22]">Delete</button></td>
        </tr>
      `
      )
      .join("");
    tbody.querySelectorAll("[data-del-cp]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.coupons.remove(Number(btn.dataset.delCp));
        showToast("Coupon deleted.");
        await load();
      })
    );
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await adminApi.coupons.create({
        code: form.code.value.trim().toUpperCase(),
        description: form.description.value.trim() || null,
        discount_type: form.discount_type.value,
        discount_value: Number(form.discount_value.value),
        min_order_amount: Number(form.min_order_amount.value || 0),
        max_discount_amount: form.max_discount_amount.value ? Number(form.max_discount_amount.value) : null,
        usage_limit: form.usage_limit.value ? Number(form.usage_limit.value) : null,
        is_active: true,
      });
      showToast("Coupon created.", "success");
      form.reset();
      await load();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  await load();
}

export async function initAdminAnalytics() {
  await initAdminShell("analytics", "Sales Analytics");
  const res = await adminApi.analytics();
  const data = res.data;
  const k = data.kpis;
  document.getElementById("analytics-kpis").innerHTML = [
    ["Total Revenue", formatPKR(k.total_revenue)],
    ["Average Order Value", formatPKR(k.average_order_value)],
    ["Delivered Orders", k.delivered_orders],
    ["Pending Orders", k.pending_orders],
  ]
    .map(([l, v]) => `<div class="bg-white border border-[#E2D7C8] p-6"><p class="hm-eyebrow mb-2">${esc(l)}</p><p class="font-serif text-3xl">${esc(v)}</p></div>`)
    .join("");

  renderMonthlySalesChart(document.getElementById("analytics-sales-chart"), data.monthly_sales);

  document.getElementById("analytics-categories").innerHTML = data.revenue_by_category.length
    ? data.revenue_by_category
        .map(
          (c) => `
          <div class="flex items-center justify-between py-3 border-b border-[#E2D7C8]/60 text-xs">
            <span class="font-medium">${esc(c.category)}</span>
            <span>${c.units} units · <strong>${formatPKR(c.revenue)}</strong></span>
          </div>
        `
        )
        .join("")
    : `<p class="text-xs text-[#9B8065]">Category revenue breakdown will appear once orders are placed.</p>`;

  document.getElementById("analytics-statuses").innerHTML = Object.entries(data.orders_by_status || {}).length
    ? Object.entries(data.orders_by_status)
        .map(
          ([st, count]) => `
          <div class="flex items-center justify-between py-2.5 border-b border-[#E2D7C8]/60 text-xs">
            <span class="hm-badge ${statusBadgeClass(st)}">${esc(st.replace(/_/g, " "))}</span>
            <span class="font-medium">${count}</span>
          </div>
        `
        )
        .join("")
    : `<p class="text-xs text-[#9B8065]">No orders recorded yet.</p>`;
}
