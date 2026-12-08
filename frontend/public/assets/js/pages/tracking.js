import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { initStorefrontLayout } from "../layout.js";
import { esc, formatDate, formatPKR, getQueryParam, showToast, statusBadgeClass } from "../utils.js";

const STEPS = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const form = document.getElementById("tracking-form");
  const resultHost = document.getElementById("tracking-result");

  const preOrder = getQueryParam("order");
  const preEmail = getQueryParam("email");
  if (preOrder) form.order_number.value = preOrder;
  if (preEmail) form.email.value = preEmail;

  const lookup = async (orderNumber, email) => {
    resultHost.innerHTML = `<div class="p-10 text-center text-xs uppercase tracking-[0.2em] text-[#9B8065]">Locating shipment…</div>`;
    try {
      const res = await api.orders.track(orderNumber, email);
      renderOrderTimeline(resultHost, res.data);
    } catch (err) {
      resultHost.innerHTML = `<div class="bg-white border border-[#E2D7C8] p-8 text-center text-sm text-[#7D2B22]">${esc(err.message)}</div>`;
      showToast(err.message, "error");
    }
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    lookup(form.order_number.value.trim(), form.email.value.trim());
  });

  if (preOrder && preEmail) {
    lookup(preOrder, preEmail);
  }
});

function renderOrderTimeline(host, order) {
  const activeIndex = STEPS.findIndex((s) => s.key === order.status);
  const isTerminalAlt = ["cancelled", "returned", "refunded"].includes(order.status);

  host.innerHTML = `
    <div class="bg-white border border-[#E2D7C8] p-8 sm:p-10 space-y-8">
      <div class="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E2D7C8]">
        <div>
          <p class="hm-eyebrow">Order Reference</p>
          <h2 class="font-serif text-3xl mt-1">${esc(order.order_number)}</h2>
          <p class="text-xs text-[#9B8065] mt-1">Placed on ${formatDate(order.created_at)}</p>
        </div>
        <span class="hm-badge ${statusBadgeClass(order.status)} text-xs px-4 py-2">${esc(order.status.replace(/_/g, " "))}</span>
      </div>

      ${
        isTerminalAlt
          ? `<div class="bg-[#FAF7F2] border border-[#D8C7B1] p-5 text-sm">This order is currently marked as <strong class="uppercase">${esc(order.status)}</strong>.</div>`
          : `<div class="grid grid-cols-2 sm:grid-cols-6 gap-4">
              ${STEPS.map((s, idx) => {
                const done = idx <= activeIndex;
                return `
                  <div class="text-center space-y-2">
                    <div class="w-8 h-8 mx-auto rounded-full flex items-center justify-center text-xs ${done ? "bg-[#29251F] text-[#F5F0E8]" : "bg-[#EAE1D5] text-[#9B8065]"}">${idx + 1}</div>
                    <p class="text-[10px] uppercase tracking-[0.16em] ${done ? "text-[#29251F] font-semibold" : "text-[#9B8065]"}">${s.label}</p>
                  </div>
                `;
              }).join("")}
            </div>`
      }

      <div class="grid sm:grid-cols-3 gap-6 pt-4 border-t border-[#E2D7C8] text-xs">
        <div>
          <p class="hm-eyebrow mb-2">Courier &amp; Tracking</p>
          <p>Courier: <strong>${esc(order.courier_name || "Being assigned")}</strong></p>
          <p class="mt-1">Tracking #: <strong>${esc(order.tracking_number || "Pending dispatch")}</strong></p>
        </div>
        <div>
          <p class="hm-eyebrow mb-2">Destination</p>
          <p>${esc(order.shipping_address.line1)}</p>
          <p>${esc(order.shipping_address.city)}, ${esc(order.shipping_address.country)}</p>
        </div>
        <div>
          <p class="hm-eyebrow mb-2">Order Total</p>
          <p class="text-base font-medium text-[#75523B]">${formatPKR(order.total_amount)}</p>
          <p class="uppercase text-[#9B8065] mt-0.5">${esc(order.payments?.[0]?.method?.replace("_", " ") || "COD")}</p>
        </div>
      </div>

      <div class="pt-4 border-t border-[#E2D7C8] space-y-3">
        <p class="hm-eyebrow">Pieces in This Shipment</p>
        ${order.items
          .map(
            (i) => `
            <div class="flex items-center justify-between text-xs py-2 border-b border-[#E2D7C8]/50">
              <span>${esc(i.product_title)} · ${esc(i.color_name)} &times; ${i.quantity}</span>
              <span class="font-medium">${formatPKR(i.line_total)}</span>
            </div>
          `
          )
          .join("")}
      </div>
    </div>
  `;
}
