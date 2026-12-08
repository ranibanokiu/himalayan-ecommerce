import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { getSessionUser, initStorefrontLayout } from "../layout.js";
import { esc, formatDate, formatPKR, showToast, statusBadgeClass } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const user = getSessionUser();
  if (!user) {
    window.location.href = "/login.html?next=/account.html";
    return;
  }

  document.getElementById("account-user-name").textContent = user.full_name;
  document.getElementById("account-user-email").textContent = user.email;

  bindTabs();
  document.getElementById("account-logout-btn")?.addEventListener("click", async () => {
    await api.auth.logout();
    window.location.href = "/index.html";
  });

  await Promise.all([loadOrders(), loadAddresses(), loadReturns(), loadProfile(user), loadNotifications()]);
});

function bindTabs() {
  const buttons = document.querySelectorAll("[data-acc-tab]");
  const panels = document.querySelectorAll("[data-acc-panel]");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.accTab;
      buttons.forEach((b) => {
        b.classList.toggle("bg-[#29251F]", b === btn);
        b.classList.toggle("text-[#F5F0E8]", b === btn);
        b.classList.toggle("bg-white", b !== btn);
      });
      panels.forEach((p) => p.classList.toggle("hidden", p.dataset.accPanel !== target));
    });
  });
}

async function loadOrders() {
  const host = document.getElementById("account-orders-list");
  try {
    const res = await api.orders.list();
    const orders = res.data || [];
    if (!orders.length) {
      host.innerHTML = `<div class="bg-white border border-[#E2D7C8] p-10 text-center"><p class="font-serif text-2xl mb-2">No orders yet</p><p class="text-xs text-[#9B8065] mb-5">Your order history will appear here once you place an order.</p><a href="/shop.html" class="hm-btn-primary">Explore Collection</a></div>`;
      return;
    }

    host.innerHTML = orders
      .map(
        (o) => `
        <article class="bg-white border border-[#E2D7C8] p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2D7C8]">
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-[#9B8065]">Order ${esc(o.order_number)}</p>
              <p class="text-xs text-[#9B8065] mt-0.5">${formatDate(o.created_at)} · ${o.items.length} item(s)</p>
            </div>
            <div class="flex items-center gap-3">
              <span class="hm-badge ${statusBadgeClass(o.status)}">${esc(o.status.replace(/_/g, " "))}</span>
              <span class="text-sm font-medium">${formatPKR(o.total_amount)}</span>
            </div>
          </div>
          <div class="space-y-2.5">
            ${o.items
              .map(
                (i) => `
                <div class="flex items-center justify-between text-xs">
                  <span>${esc(i.product_title)} (${esc(i.color_name)}) &times; ${i.quantity}</span>
                  <span>${formatPKR(i.line_total)}</span>
                </div>
              `
              )
              .join("")}
          </div>
          ${o.tracking_number ? `<p class="text-xs text-[#75523B]">Courier: <strong>${esc(o.courier_name || "Assigned")}</strong> · Tracking: <strong>${esc(o.tracking_number)}</strong></p>` : ""}
          <div class="flex flex-wrap gap-3 pt-2">
            <a href="/order-tracking.html?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.customer_email)}" class="hm-btn-secondary px-4 py-2 text-[10px]">Track Shipment</a>
            ${["pending", "confirmed"].includes(o.status) ? `<button type="button" data-cancel-order="${esc(o.order_number)}" class="border border-[#7D2B22] text-[#7D2B22] px-4 py-2 text-[10px] uppercase tracking-[0.18em] hover:bg-[#7D2B22] hover:text-white">Cancel Order</button>` : ""}
            ${o.status === "delivered" ? `<button type="button" data-return-order="${o.id}" data-order-num="${esc(o.order_number)}" class="hm-btn-secondary px-4 py-2 text-[10px]">Request Return</button>` : ""}
          </div>
        </article>
      `
      )
      .join("");

    host.querySelectorAll("[data-cancel-order]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Cancel this order and restore inventory?")) return;
        try {
          await api.orders.cancel(btn.dataset.cancelOrder);
          showToast("Order cancelled.", "success");
          await loadOrders();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    host.querySelectorAll("[data-return-order]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const reason = window.prompt(`Reason for returning order ${btn.dataset.orderNum}:`);
        if (!reason || reason.trim().length < 4) return;
        try {
          await api.returns.create({ order_id: Number(btn.dataset.returnOrder), reason: reason.trim() });
          showToast("Return request submitted.", "success");
          await loadReturns();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  } catch (err) {
    host.innerHTML = `<p class="text-sm text-[#7D2B22]">${esc(err.message)}</p>`;
  }
}

async function loadAddresses() {
  const host = document.getElementById("account-addresses-list");
  const form = document.getElementById("address-form");

  const render = async () => {
    const res = await api.users.addresses();
    const list = res.data || [];
    host.innerHTML = list.length
      ? list
          .map(
            (a) => `
            <div class="bg-white border border-[#E2D7C8] p-5 flex justify-between gap-4">
              <div class="text-xs space-y-1">
                <p class="font-medium text-sm">${esc(a.label)} ${a.is_default ? '<span class="hm-badge bg-[#29251F] text-[#F5F0E8] ml-2">Default</span>' : ""}</p>
                <p>${esc(a.recipient_name)} · ${esc(a.phone)}</p>
                <p class="text-[#9B8065]">${esc(a.line1)} ${esc(a.line2 || "")}, ${esc(a.city)} ${esc(a.postal_code)}, ${esc(a.country)}</p>
              </div>
              <button type="button" data-del-addr="${a.id}" class="text-[11px] uppercase tracking-[0.16em] text-[#7D2B22] self-start">Delete</button>
            </div>
          `
          )
          .join("")
      : `<p class="text-xs text-[#9B8065]">No saved addresses yet.</p>`;

    host.querySelectorAll("[data-del-addr]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api.users.deleteAddress(Number(btn.dataset.delAddr));
        showToast("Address deleted.");
        await render();
      });
    });
  };

  await render();

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      await api.users.addAddress({
        label: fd.get("label") || "Home",
        recipient_name: fd.get("recipient_name"),
        phone: fd.get("phone"),
        line1: fd.get("line1"),
        line2: fd.get("line2") || null,
        city: fd.get("city"),
        state_province: fd.get("state_province") || null,
        postal_code: fd.get("postal_code"),
        country: fd.get("country") || "Pakistan",
        is_default: fd.get("is_default") === "on",
      });
      showToast("Address saved.", "success");
      form.reset();
      await render();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

async function loadReturns() {
  const host = document.getElementById("account-returns-list");
  try {
    const res = await api.returns.list();
    const list = res.data || [];
    host.innerHTML = list.length
      ? list
          .map(
            (r) => `
            <div class="bg-white border border-[#E2D7C8] p-5 flex items-center justify-between gap-4 text-xs">
              <div>
                <p class="font-medium text-sm">Order ${esc(r.order_number)}</p>
                <p class="text-[#9B8065] mt-1">${esc(r.reason)}</p>
                ${r.admin_response ? `<p class="text-[#75523B] mt-1">Atelier Note: ${esc(r.admin_response)}</p>` : ""}
              </div>
              <span class="hm-badge ${statusBadgeClass(r.status)}">${esc(r.status)}</span>
            </div>
          `
          )
          .join("")
      : `<p class="text-xs text-[#9B8065]">No return requests submitted.</p>`;
  } catch {
    host.innerHTML = "";
  }
}

async function loadProfile(user) {
  const form = document.getElementById("profile-form");
  if (form) {
    form.full_name.value = user.full_name || "";
    form.phone.value = user.phone || "";
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api.users.updateProfile({
          full_name: form.full_name.value.trim(),
          phone: form.phone.value.trim(),
        });
        showToast("Profile updated.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  document.getElementById("password-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.new_password.value !== f.confirm_password.value) {
      showToast("New passwords do not match.", "error");
      return;
    }
    try {
      await api.auth.changePassword({
        current_password: f.current_password.value,
        new_password: f.new_password.value,
      });
      showToast("Password changed successfully.", "success");
      f.reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

async function loadNotifications() {
  const host = document.getElementById("account-notifications");
  if (!host) return;
  try {
    const res = await api.users.notifications();
    const list = res.data || [];
    host.innerHTML = list.length
      ? list
          .map(
            (n) => `
            <div class="bg-white border border-[#E2D7C8] p-4 text-xs">
              <div class="flex justify-between gap-2"><strong class="text-[#29251F]">${esc(n.title)}</strong><span class="text-[#9B8065]">${formatDate(n.created_at)}</span></div>
              <p class="text-[#29251F]/75 mt-1">${esc(n.message)}</p>
            </div>
          `
          )
          .join("")
      : `<p class="text-xs text-[#9B8065]">No notifications yet.</p>`;
  } catch {
    host.innerHTML = "";
  }
}
