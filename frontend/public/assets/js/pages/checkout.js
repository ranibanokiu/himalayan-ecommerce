import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { CONFIG } from "../config.js";
import { getSessionUser, initStorefrontLayout, refreshHeaderState } from "../layout.js";
import { esc, formatPKR, showToast } from "../utils.js";

let cartData = null;
let shippingMethods = [];
let paymentMethods = [];

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const [cartRes, shipRes, payRes] = await Promise.all([
    api.cart.get(),
    api.public.shippingMethods(),
    api.payments.methods(),
  ]);

  cartData = cartRes.data;
  shippingMethods = shipRes.data || [];
  paymentMethods = payRes.data || [];

  const root = document.getElementById("checkout-page-root");
  if (!cartData?.items?.length) {
    root.innerHTML = `
      <div class="bg-white border border-[#E2D7C8] p-14 text-center max-w-xl mx-auto">
        <h2 class="hm-heading-lg mb-3">Your shopping bag is empty</h2>
        <p class="text-sm text-[#9B8065] mb-6">Add a HIMALAYAN handbag to proceed to checkout.</p>
        <a href="/shop.html" class="hm-btn-primary">Return to Shop</a>
      </div>
    `;
    return;
  }

  let savedAddresses = [];
  const user = getSessionUser();
  if (user) {
    try {
      const addrRes = await api.users.addresses();
      savedAddresses = addrRes.data || [];
    } catch {
      savedAddresses = [];
    }
  }

  renderCheckout(root, user, savedAddresses);
});

function renderCheckout(root, user, savedAddresses) {
  const defaultAddr = savedAddresses.find((a) => a.is_default) || savedAddresses[0] || null;

  root.innerHTML = `
    <div class="grid lg:grid-cols-12 gap-10 items-start">
      <form id="checkout-form" class="lg:col-span-7 space-y-8">
        ${
          !user
            ? `<div class="bg-[#EFE8DD] border border-[#D8C7B1] px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>Checking out as a <strong>Guest</strong>. Already have a HIMALAYAN account?</span>
                <a href="/login.html?next=/checkout.html" class="underline uppercase tracking-[0.18em] text-[#75523B]">Sign In</a>
              </div>`
            : savedAddresses.length
            ? `<div class="bg-white border border-[#E2D7C8] p-6 space-y-3">
                <p class="hm-eyebrow">Saved Addresses</p>
                <div class="grid sm:grid-cols-2 gap-3">
                  ${savedAddresses
                    .map(
                      (a) => `
                      <button type="button" data-fill-addr='${esc(JSON.stringify(a))}' class="text-left p-4 border border-[#D8C7B1] hover:border-[#29251F] text-xs space-y-1">
                        <p class="font-medium text-[#29251F]">${esc(a.label)} — ${esc(a.recipient_name)}</p>
                        <p class="text-[#9B8065]">${esc(a.line1)}, ${esc(a.city)}</p>
                      </button>
                    `
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }

        <section class="bg-white border border-[#E2D7C8] p-7 sm:p-9 space-y-5">
          <h2 class="font-serif text-2xl">1. Client &amp; Shipping Details</h2>
          <div class="grid sm:grid-cols-2 gap-5">
            <div class="sm:col-span-2">
              <label class="hm-label">Full Name *</label>
              <input name="customer_name" required value="${esc(defaultAddr?.recipient_name || user?.full_name || "")}" class="hm-input" />
            </div>
            <div>
              <label class="hm-label">Email Address *</label>
              <input name="customer_email" type="email" required value="${esc(user?.email || "")}" class="hm-input" />
            </div>
            <div>
              <label class="hm-label">Phone Number *</label>
              <input name="customer_phone" required placeholder="+92 3XX XXXXXXX" value="${esc(defaultAddr?.phone || user?.phone || "")}" class="hm-input" />
            </div>
            <div class="sm:col-span-2">
              <label class="hm-label">Street Address *</label>
              <input name="shipping_address_line1" required placeholder="House / Apartment / Street / Sector" value="${esc(defaultAddr?.line1 || "")}" class="hm-input" />
            </div>
            <div class="sm:col-span-2">
              <label class="hm-label">Landmark / Apartment (Optional)</label>
              <input name="shipping_address_line2" value="${esc(defaultAddr?.line2 || "")}" class="hm-input" />
            </div>
            <div>
              <label class="hm-label">City *</label>
              <input name="shipping_city" list="pk-cities-list" required value="${esc(defaultAddr?.city || "Lahore")}" class="hm-input" />
              <datalist id="pk-cities-list">${CONFIG.PAKISTAN_CITIES.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist>
            </div>
            <div>
              <label class="hm-label">Postal Code *</label>
              <input name="shipping_postal_code" required value="${esc(defaultAddr?.postal_code || "54000")}" class="hm-input" />
            </div>
            <div>
              <label class="hm-label">Province / State</label>
              <input name="shipping_province" value="${esc(defaultAddr?.state_province || "Punjab")}" class="hm-input" />
            </div>
            <div>
              <label class="hm-label">Country *</label>
              <select name="shipping_country" class="hm-input">
                <option value="Pakistan" selected>Pakistan</option>
                <option value="United Arab Emirates">United Arab Emirates</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="United States">United States</option>
                <option value="Saudi Arabia">Saudi Arabia</option>
                <option value="Canada">Canada</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label class="hm-label">Delivery Notes (Optional)</label>
              <textarea name="customer_notes" rows="2" placeholder="Gate instructions, gift note, preferred delivery time…" class="hm-input"></textarea>
            </div>
          </div>
        </section>

        <section class="bg-white border border-[#E2D7C8] p-7 sm:p-9 space-y-4">
          <h2 class="font-serif text-2xl">2. Delivery Method</h2>
          <div class="space-y-3">
            ${shippingMethods
              .map(
                (m, idx) => `
                <label class="flex items-start gap-4 p-4 border border-[#D8C7B1] cursor-pointer hover:border-[#29251F]">
                  <input type="radio" name="shipping_method_id" value="${m.id}" ${cartData.shipping_method?.id === m.id || (!cartData.shipping_method && idx === 0) ? "checked" : ""} class="mt-1 accent-[#29251F]" />
                  <div class="flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-sm font-medium text-[#29251F]">${esc(m.name)}</span>
                      <span class="text-xs font-medium text-[#75523B]">${m.base_rate > 0 ? formatPKR(m.base_rate) : "Free"}</span>
                    </div>
                    <p class="text-xs text-[#9B8065] mt-1">${esc(m.description || "")}</p>
                  </div>
                </label>
              `
              )
              .join("")}
          </div>
        </section>

        <section class="bg-white border border-[#E2D7C8] p-7 sm:p-9 space-y-4">
          <h2 class="font-serif text-2xl">3. Payment Method</h2>
          <div class="space-y-3">
            ${paymentMethods
              .map(
                (pm) => `
                <label class="flex items-start gap-4 p-4 border ${pm.enabled ? "border-[#D8C7B1] cursor-pointer hover:border-[#29251F]" : "border-[#E2D7C8] bg-[#FAF7F2] opacity-65 cursor-not-allowed"}">
                  <input type="radio" name="payment_method" value="${esc(pm.code)}" ${pm.code === "cod" ? "checked" : ""} ${!pm.enabled ? "disabled" : ""} class="mt-1 accent-[#29251F]" />
                  <div class="flex-1">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-medium text-[#29251F]">${esc(pm.name)}</span>
                      ${pm.recommended ? '<span class="hm-badge bg-[#29251F] text-[#F5F0E8]">Recommended</span>' : ""}
                      ${!pm.enabled ? '<span class="hm-badge bg-[#EAE1D5] text-[#75523B]">Configuration Pending</span>' : ""}
                    </div>
                    <p class="text-xs text-[#9B8065] mt-1">${esc(pm.description)}</p>
                  </div>
                </label>
              `
              )
              .join("")}
          </div>
        </section>

        <button type="submit" id="place-order-btn" class="hm-btn-primary w-full py-4">Confirm &amp; Place Order</button>
      </form>

      <aside id="checkout-summary-box" class="lg:col-span-5 bg-white border border-[#E2D7C8] p-7 sm:p-9 space-y-6 lg:sticky lg:top-28"></aside>
    </div>
  `;

  renderSummaryBox();

  root.querySelectorAll("[data-fill-addr]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const a = JSON.parse(btn.dataset.fillAddr);
      const form = document.getElementById("checkout-form");
      form.customer_name.value = a.recipient_name || "";
      form.customer_phone.value = a.phone || "";
      form.shipping_address_line1.value = a.line1 || "";
      form.shipping_address_line2.value = a.line2 || "";
      form.shipping_city.value = a.city || "";
      form.shipping_province.value = a.state_province || "";
      form.shipping_postal_code.value = a.postal_code || "";
      form.shipping_country.value = a.country || "Pakistan";
    });
  });

  root.querySelectorAll("input[name='shipping_method_id']").forEach((radio) => {
    radio.addEventListener("change", async () => {
      const res = await api.cart.selectShipping(Number(radio.value));
      cartData = res.data;
      renderSummaryBox();
    });
  });

  document.getElementById("checkout-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = document.getElementById("place-order-btn");
    btn.disabled = true;
    btn.textContent = "Confirming Order…";

    try {
      const fd = new FormData(form);
      const payload = {
        customer_name: fd.get("customer_name"),
        customer_email: fd.get("customer_email"),
        customer_phone: fd.get("customer_phone"),
        shipping_address_line1: fd.get("shipping_address_line1"),
        shipping_address_line2: fd.get("shipping_address_line2") || null,
        shipping_city: fd.get("shipping_city"),
        shipping_province: fd.get("shipping_province") || null,
        shipping_postal_code: fd.get("shipping_postal_code"),
        shipping_country: fd.get("shipping_country"),
        shipping_method_id: Number(fd.get("shipping_method_id")) || null,
        coupon_code: cartData.coupon?.code || null,
        payment_method: fd.get("payment_method"),
        customer_notes: fd.get("customer_notes") || null,
      };
      const res = await api.orders.create(payload);
      await refreshHeaderState();
      renderOrderConfirmation(root, res.data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showToast(err.message, "error");
      btn.disabled = false;
      btn.textContent = "Confirm & Place Order";
    }
  });
}

function renderSummaryBox() {
  const box = document.getElementById("checkout-summary-box");
  if (!box || !cartData) return;

  box.innerHTML = `
    <h2 class="font-serif text-2xl pb-4 border-b border-[#E2D7C8]">Order Summary</h2>
    <div class="space-y-4 max-h-80 overflow-y-auto pr-1">
      ${cartData.items
        .map(
          (i) => `
          <div class="flex gap-4">
            <img src="${esc(i.image_url)}" alt="${esc(i.product_title)}" class="w-16 h-20 object-cover bg-[#EFE8DD]" />
            <div class="flex-1 text-xs">
              <p class="font-serif text-base text-[#29251F]">${esc(i.product_title)}</p>
              <p class="text-[#9B8065]">${esc(i.color_name)} · Qty ${i.quantity}</p>
            </div>
            <p class="text-xs font-medium">${formatPKR(i.line_total)}</p>
          </div>
        `
        )
        .join("")}
    </div>

    <form id="checkout-coupon-form" class="flex gap-2 pt-3 border-t border-[#E2D7C8]">
      <input name="code" value="${esc(cartData.coupon?.code || "")}" placeholder="Coupon code" class="hm-input flex-1 uppercase text-xs" />
      <button type="submit" class="hm-btn-secondary px-4 py-2">Apply</button>
    </form>

    <dl class="space-y-2.5 text-sm pt-3 border-t border-[#E2D7C8]">
      <div class="flex justify-between"><dt class="text-[#9B8065]">Subtotal</dt><dd>${formatPKR(cartData.subtotal)}</dd></div>
      ${cartData.discount_amount > 0 ? `<div class="flex justify-between text-[#2B5332]"><dt>Coupon (${esc(cartData.coupon?.code || "")})</dt><dd>−${formatPKR(cartData.discount_amount)}</dd></div>` : ""}
      <div class="flex justify-between"><dt class="text-[#9B8065]">Shipping</dt><dd>${cartData.shipping_cost === 0 ? "Complimentary" : formatPKR(cartData.shipping_cost)}</dd></div>
      <div class="flex justify-between text-base font-medium pt-3 border-t border-[#E2D7C8]"><dt>Total Payable</dt><dd>${formatPKR(cartData.total)}</dd></div>
    </dl>
  `;

  document.getElementById("checkout-coupon-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = e.target.code.value.trim();
    if (!code) return;
    try {
      const res = await api.cart.applyCoupon(code);
      cartData = res.data;
      showToast(res.message, "success");
      renderSummaryBox();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

function renderOrderConfirmation(root, order) {
  const isBank = order.payments?.[0]?.method === "bank_transfer";
  root.innerHTML = `
    <div class="max-w-2xl mx-auto bg-white border border-[#E2D7C8] p-10 sm:p-12 space-y-6">
      <div class="text-center space-y-3 pb-6 border-b border-[#E2D7C8]">
        <p class="hm-eyebrow text-[#75523B]">Order Confirmed</p>
        <h2 class="hm-heading-lg">Thank you, ${esc(order.customer_name)}.</h2>
        <p class="text-sm text-[#29251F]/75">Your HIMALAYAN order reference is <strong class="text-[#29251F] tracking-wider">${esc(order.order_number)}</strong>.</p>
      </div>

      <div class="grid sm:grid-cols-2 gap-6 text-xs">
        <div>
          <p class="hm-eyebrow mb-2">Delivery Address</p>
          <p>${esc(order.shipping_address.line1)}</p>
          <p>${esc(order.shipping_address.city)}, ${esc(order.shipping_address.postal_code)}</p>
          <p>${esc(order.shipping_address.country)}</p>
        </div>
        <div>
          <p class="hm-eyebrow mb-2">Payment &amp; Total</p>
          <p class="uppercase">${esc(order.payments?.[0]?.method?.replace("_", " ") || "COD")}</p>
          <p class="text-base font-medium text-[#75523B] mt-1">${formatPKR(order.total_amount)}</p>
        </div>
      </div>

      ${
        isBank
          ? `<form id="bank-ref-form" class="bg-[#FAF7F2] border border-[#D8C7B1] p-5 space-y-3">
              <p class="hm-eyebrow">Bank Transfer Verification</p>
              <p class="text-xs text-[#29251F]/75">Once your transfer is completed, submit your transaction reference below so our team can verify and dispatch your order.</p>
              <div class="flex gap-2">
                <input name="tx_ref" required placeholder="Bank Transaction / IBFT Reference" class="hm-input flex-1 text-xs" />
                <button type="submit" class="hm-btn-primary px-5">Submit Reference</button>
              </div>
            </form>`
          : ""
      }

      <div class="flex flex-wrap gap-3 pt-4">
        <a href="/order-tracking.html?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.customer_email)}" class="hm-btn-primary">Track Order</a>
        <a href="/shop.html" class="hm-btn-secondary">Continue Shopping</a>
      </div>
    </div>
  `;

  document.getElementById("bank-ref-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await api.payments.submitBankTransfer(order.order_number, e.target.tx_ref.value.trim());
      showToast(res.message, "success");
      e.target.innerHTML = `<p class="text-xs text-[#2B5332]">${esc(res.message)}</p>`;
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
