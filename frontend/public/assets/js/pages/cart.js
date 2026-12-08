import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { initStorefrontLayout, refreshHeaderState } from "../layout.js";
import { esc, formatPKR, showToast } from "../utils.js";

let shippingMethods = [];

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  try {
    const sm = await api.public.shippingMethods();
    shippingMethods = sm.data || [];
  } catch {
    shippingMethods = [];
  }

  await loadCart();
});

async function loadCart() {
  const root = document.getElementById("cart-page-root");
  try {
    const res = await api.cart.get();
    const cart = res.data;
    renderCart(root, cart);
  } catch (err) {
    root.innerHTML = `<p class="text-sm text-[#7D2B22]">${esc(err.message)}</p>`;
  }
}

function renderCart(root, cart) {
  const items = cart?.items || [];
  if (!items.length) {
    root.innerHTML = `
      <div class="bg-white border border-[#E2D7C8] p-16 text-center max-w-2xl mx-auto">
        <p class="hm-eyebrow mb-3">Shopping Bag</p>
        <h2 class="hm-heading-lg mb-4">Your bag is currently empty.</h2>
        <p class="text-sm text-[#29251F]/70 mb-8">Discover sculptural handbags designed for enduring elegance.</p>
        <a href="/shop.html" class="hm-btn-primary">Explore Collection</a>
      </div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="grid lg:grid-cols-12 gap-10 items-start">
      <div class="lg:col-span-8 bg-white border border-[#E2D7C8] divide-y divide-[#E2D7C8]">
        ${items
          .map(
            (i) => `
            <div class="p-6 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
              <a href="/product.html?slug=${encodeURIComponent(i.product_slug)}" class="w-28 h-36 bg-[#EFE8DD] shrink-0 overflow-hidden">
                <img src="${esc(i.image_url)}" alt="${esc(i.product_title)}" class="w-full h-full object-cover" />
              </a>
              <div class="flex-1 min-w-0">
                <a href="/product.html?slug=${encodeURIComponent(i.product_slug)}" class="font-serif text-2xl text-[#29251F] hover:text-[#75523B]">${esc(i.product_title)}</a>
                <div class="flex items-center gap-2 text-xs text-[#9B8065] mt-1">
                  <span class="w-3 h-3 rounded-full border border-black/20" style="background:${esc(i.color_hex)}"></span>
                  <span>${esc(i.color_name)}</span> · <span>${esc(i.size)}</span> · <span>SKU: ${esc(i.sku)}</span>
                </div>
                <p class="text-sm font-medium text-[#75523B] mt-3">${formatPKR(i.unit_price)} each</p>
                <div class="flex items-center gap-5 mt-4">
                  <div class="inline-flex items-center border border-[#D8C7B1]">
                    <button type="button" data-qty-btn="${i.id}" data-qty="${i.quantity - 1}" class="px-3 py-1.5 text-sm hover:bg-[#F5F0E8]">−</button>
                    <span class="px-4 text-sm">${i.quantity}</span>
                    <button type="button" data-qty-btn="${i.id}" data-qty="${i.quantity + 1}" class="px-3 py-1.5 text-sm hover:bg-[#F5F0E8]">+</button>
                  </div>
                  <button type="button" data-remove-btn="${i.id}" class="text-xs uppercase tracking-[0.16em] text-[#9B8065] hover:text-[#7D2B22]">Remove</button>
                </div>
              </div>
              <div class="sm:text-right">
                <p class="text-base font-medium text-[#29251F]">${formatPKR(i.line_total)}</p>
              </div>
            </div>
          `
          )
          .join("")}
      </div>

      <aside class="lg:col-span-4 bg-white border border-[#E2D7C8] p-7 space-y-6 lg:sticky lg:top-28">
        <h2 class="font-serif text-2xl pb-4 border-b border-[#E2D7C8]">Order Summary</h2>

        <form id="cart-coupon-form" class="space-y-2">
          <label class="hm-label">Promo / Coupon Code</label>
          <div class="flex gap-2">
            <input type="text" name="code" value="${esc(cart.coupon?.code || "")}" placeholder="Enter code" class="hm-input flex-1 uppercase" />
            <button type="submit" class="hm-btn-secondary px-4 py-2">Apply</button>
          </div>
          ${
            cart.coupon
              ? `<div class="flex items-center justify-between text-xs text-[#2B5332] pt-1">
                  <span>Applied: <strong>${esc(cart.coupon.code)}</strong> (−${formatPKR(cart.coupon.discount_amount)})</span>
                  <button type="button" id="remove-coupon-btn" class="underline text-[#7D2B22]">Remove</button>
                </div>`
              : ""
          }
          ${cart.coupon_warning ? `<p class="text-xs text-[#7D2B22]">${esc(cart.coupon_warning)}</p>` : ""}
        </form>

        <div>
          <label class="hm-label" for="cart-shipping-select">Delivery Method</label>
          <select id="cart-shipping-select" class="hm-input">
            ${shippingMethods
              .map(
                (m) => `
                <option value="${m.id}" ${cart.shipping_method && cart.shipping_method.id === m.id ? "selected" : ""}>
                  ${esc(m.name)} (${m.base_rate > 0 ? formatPKR(m.base_rate) : "Free"})
                </option>
              `
              )
              .join("")}
          </select>
        </div>

        <dl class="space-y-3 text-sm pt-2 border-t border-[#E2D7C8]">
          <div class="flex justify-between"><dt class="text-[#9B8065]">Subtotal</dt><dd>${formatPKR(cart.subtotal)}</dd></div>
          ${cart.discount_amount > 0 ? `<div class="flex justify-between text-[#2B5332]"><dt>Discount</dt><dd>−${formatPKR(cart.discount_amount)}</dd></div>` : ""}
          <div class="flex justify-between"><dt class="text-[#9B8065]">Shipping</dt><dd>${cart.shipping_cost === 0 ? "Complimentary" : formatPKR(cart.shipping_cost)}</dd></div>
          <div class="flex justify-between text-base font-medium pt-3 border-t border-[#E2D7C8]"><dt>Total</dt><dd>${formatPKR(cart.total)}</dd></div>
        </dl>

        <a href="/checkout.html" class="hm-btn-primary w-full text-center">Proceed to Checkout</a>
        <a href="/shop.html" class="hm-btn-ghost w-full justify-center">Continue Shopping</a>
      </aside>
    </div>
  `;

  root.querySelectorAll("[data-qty-btn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.cart.updateItem(Number(btn.dataset.qtyBtn), Number(btn.dataset.qty));
        await Promise.all([loadCart(), refreshHeaderState()]);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  root.querySelectorAll("[data-remove-btn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.cart.removeItem(Number(btn.dataset.removeBtn));
        await Promise.all([loadCart(), refreshHeaderState()]);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  document.getElementById("cart-coupon-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = e.target.code.value.trim();
    if (!code) return;
    try {
      const res = await api.cart.applyCoupon(code);
      showToast(res.message, "success");
      await loadCart();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("remove-coupon-btn")?.addEventListener("click", async () => {
    await api.cart.removeCoupon();
    await loadCart();
  });

  document.getElementById("cart-shipping-select")?.addEventListener("change", async (e) => {
    try {
      await api.cart.selectShipping(Number(e.target.value));
      await loadCart();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
