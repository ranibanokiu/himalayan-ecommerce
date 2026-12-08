import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { getSessionUser, initStorefrontLayout, refreshHeaderState } from "../layout.js";
import { esc, formatPKR, showToast } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const root = document.getElementById("wishlist-root");
  if (!getSessionUser()) {
    root.innerHTML = `
      <div class="bg-white border border-[#E2D7C8] p-14 text-center max-w-xl mx-auto">
        <p class="hm-eyebrow mb-2">Private Curation</p>
        <h2 class="hm-heading-lg mb-3">Sign in to view your Wishlist</h2>
        <p class="text-sm text-[#9B8065] mb-6">Save your favourite HIMALAYAN silhouettes across devices.</p>
        <a href="/login.html?next=/wishlist.html" class="hm-btn-primary">Sign In</a>
      </div>
    `;
    return;
  }

  await renderWishlist(root);
});

async function renderWishlist(root) {
  try {
    const res = await api.wishlist.list();
    const items = res.data || [];
    if (!items.length) {
      root.innerHTML = `
        <div class="bg-white border border-[#E2D7C8] p-14 text-center max-w-xl mx-auto">
          <h2 class="hm-heading-lg mb-3">Your wishlist is empty</h2>
          <p class="text-sm text-[#9B8065] mb-6">Tap the heart icon on any handbag to curate your personal edit.</p>
          <a href="/shop.html" class="hm-btn-primary">Explore Collection</a>
        </div>
      `;
      return;
    }

    root.innerHTML = `
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
        ${items
          .map((item) => {
            const p = item.product;
            const firstVariant = p.variants?.[0];
            return `
              <article class="bg-white border border-[#E2D7C8] flex flex-col">
                <a href="/product.html?slug=${encodeURIComponent(p.slug)}" class="aspect-[4/5] bg-[#EFE8DD] overflow-hidden block">
                  <img src="${esc(p.primary_image)}" alt="${esc(p.title)}" class="w-full h-full object-cover hover:scale-105 transition-transform duration-700" />
                </a>
                <div class="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p class="hm-eyebrow mb-1">${esc(p.category?.name || "Handbag")}</p>
                    <h3 class="font-serif text-xl"><a href="/product.html?slug=${encodeURIComponent(p.slug)}">${esc(p.title)}</a></h3>
                    <p class="text-sm font-medium text-[#75523B] mt-1">${formatPKR(p.effective_price)}</p>
                  </div>
                  <div class="flex flex-col gap-2">
                    <button type="button" data-move-bag="${p.id}" data-var-id="${item.variant_id || firstVariant?.id || ""}" class="hm-btn-primary w-full py-2.5 text-[10px]" ${!p.in_stock ? "disabled" : ""}>${p.in_stock ? "Move to Bag" : "Out of Stock"}</button>
                    <button type="button" data-remove-wl="${p.id}" class="text-[10px] uppercase tracking-[0.18em] text-[#9B8065] hover:text-[#7D2B22] py-1">Remove</button>
                  </div>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;

    root.querySelectorAll("[data-move-bag]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api.cart.addItem(Number(btn.dataset.moveBag), Number(btn.dataset.varId), 1);
          await api.wishlist.remove(Number(btn.dataset.moveBag));
          showToast("Moved to your shopping bag.", "success");
          await refreshHeaderState({ openCart: true, popBadge: true });
          await renderWishlist(root);
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    root.querySelectorAll("[data-remove-wl]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api.wishlist.remove(Number(btn.dataset.removeWl));
        showToast("Removed from wishlist.");
        await refreshHeaderState();
        await renderWishlist(root);
      });
    });
  } catch (err) {
    root.innerHTML = `<p class="text-sm text-[#7D2B22]">${esc(err.message)}</p>`;
  }
}
