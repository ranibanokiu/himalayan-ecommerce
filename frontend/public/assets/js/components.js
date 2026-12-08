import { api } from "./api.js";
import { esc, formatPKR, showToast } from "./utils.js";
import { refreshHeaderState } from "./layout.js";

const productCache = new Map();

export function renderProductCard(product, wishlistIds = new Set()) {
  productCache.set(product.id, product);
  const firstVariant = (product.variants && product.variants[0]) || null;
  const isWished = wishlistIds.has(product.id);
  const hasSale = product.sale_price !== null && product.sale_price !== undefined && product.sale_price < product.base_price;

  const badges = [];
  if (product.is_best_seller) badges.push('<span class="hm-badge bg-[#29251F] text-[#F5F0E8]">Best Seller</span>');
  else if (product.is_new_arrival) badges.push('<span class="hm-badge bg-[#F5F0E8] text-[#29251F] border border-[#D8C7B1]">New</span>');
  if (hasSale) badges.push('<span class="hm-badge bg-[#75523B] text-white">Sale</span>');
  if (!product.in_stock) badges.push('<span class="hm-badge bg-[#9B8065] text-white">Sold Out</span>');

  const swatches = (product.variants || [])
    .slice(0, 5)
    .map((v, idx) => {
      const variantImg = (product.images || []).find((i) => i.variant_id === v.id);
      return `
        <button
          type="button"
          class="hm-swatch w-4 h-4 rounded-full border ${idx === 0 ? "ring-1 ring-offset-2 ring-[#29251F]" : "border-[#29251F]/25"} transition-transform hover:scale-110"
          style="background-color: ${esc(v.color_hex)}"
          title="${esc(v.color_name)}"
          aria-label="Select ${esc(v.color_name)}"
          data-variant-id="${v.id}"
          data-variant-img="${esc(variantImg ? variantImg.url : product.primary_image)}"
        ></button>
      `;
    })
    .join("");

  return `
    <article class="hm-product-card group flex flex-col" data-product-id="${product.id}" data-active-variant="${firstVariant ? firstVariant.id : ""}">
      <div class="hm-product-media aspect-[4/5] relative mb-4">
        <a href="/product.html?slug=${encodeURIComponent(product.slug)}" class="block w-full h-full">
          <img
            src="${esc(product.primary_image)}"
            alt="${esc(product.title)}"
            loading="lazy"
            class="hm-img-primary w-full h-full object-cover"
          />
          <img
            src="${esc(product.secondary_image || product.primary_image)}"
            alt="${esc(product.title)} alternate view"
            loading="lazy"
            class="hm-img-secondary w-full h-full object-cover"
          />
        </a>
        <div class="absolute top-3 left-3 flex flex-col gap-1.5 z-10">${badges.join("")}</div>
        <button
          type="button"
          data-wishlist-btn="${product.id}"
          aria-label="Toggle wishlist"
          class="absolute top-3 right-3 z-10 w-9 h-9 flex items-center justify-center bg-white/85 backdrop-blur-sm text-[#29251F] hover:bg-[#29251F] hover:text-white transition-colors ${isWished ? "is-wished text-[#75523B]" : ""}"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="${isWished ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.6"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>

        <div class="absolute inset-x-3 bottom-3 z-10 flex gap-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
          <button
            type="button"
            data-quick-add="${product.id}"
            ${!product.in_stock ? "disabled" : ""}
            class="flex-1 bg-[#29251F]/95 text-[#F5F0E8] py-2.5 text-[10px] uppercase tracking-[0.2em] hover:bg-[#75523B] transition-colors disabled:opacity-50"
          >${product.in_stock ? "Add to Bag" : "Out of Stock"}</button>
          <button
            type="button"
            data-quick-view="${product.id}"
            class="bg-white/95 text-[#29251F] px-3.5 py-2.5 text-[10px] uppercase tracking-[0.18em] hover:bg-[#D8C7B1] transition-colors"
          >Quick View</button>
        </div>
      </div>

      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[10px] uppercase tracking-[0.2em] text-[#9B8065] mb-1">${esc(product.category?.name || "Handbag")}</p>
          <h3 class="font-serif text-lg leading-snug text-[#29251F] group-hover:text-[#75523B] transition-colors">
            <a href="/product.html?slug=${encodeURIComponent(product.slug)}">${esc(product.title)}</a>
          </h3>
        </div>
        <div class="text-right shrink-0">
          ${
            hasSale
              ? `<p class="text-sm font-medium text-[#75523B]">${formatPKR(product.sale_price)}</p>
                 <p class="text-xs text-[#9B8065] line-through">${formatPKR(product.base_price)}</p>`
              : `<p class="text-sm font-medium text-[#29251F]">${formatPKR(product.base_price)}</p>`
          }
        </div>
      </div>

      <div class="flex items-center gap-2 mt-3">${swatches}</div>
    </article>
  `;
}

export function bindProductCardEvents(container) {
  if (!container || container.dataset.cardsBound === "1") return;
  container.dataset.cardsBound = "1";

  container.addEventListener("click", async (e) => {
    const swatch = e.target.closest(".hm-swatch");
    if (swatch) {
      const card = swatch.closest(".hm-product-card");
      const variantId = swatch.dataset.variantId;
      const imgUrl = swatch.dataset.variantImg;
      card.dataset.activeVariant = variantId;
      card.querySelectorAll(".hm-swatch").forEach((s) => s.classList.remove("ring-1", "ring-offset-2", "ring-[#29251F]"));
      swatch.classList.add("ring-1", "ring-offset-2", "ring-[#29251F]");
      const primary = card.querySelector(".hm-img-primary");
      if (primary && imgUrl) {
        primary.style.opacity = "0.4";
        window.setTimeout(() => {
          primary.src = imgUrl;
          primary.style.opacity = "1";
        }, 120);
      }
      return;
    }

    const addBtn = e.target.closest("[data-quick-add]");
    if (addBtn) {
      const card = addBtn.closest(".hm-product-card");
      const productId = Number(addBtn.dataset.quickAdd);
      const product = productCache.get(productId);
      const variantId = Number(card.dataset.activeVariant || product?.variants?.[0]?.id);
      if (!variantId) return;

      addBtn.disabled = true;
      const prevText = addBtn.textContent;
      addBtn.textContent = "Adding…";
      try {
        await api.cart.addItem(productId, variantId, 1);
        showToast("Added to your shopping bag.", "success");
        await refreshHeaderState({ openCart: true, popBadge: true });
      } catch (err) {
        showToast(err.message || "Could not add item.", "error");
      } finally {
        addBtn.disabled = false;
        addBtn.textContent = prevText;
      }
      return;
    }

    const wishBtn = e.target.closest("[data-wishlist-btn]");
    if (wishBtn) {
      const productId = Number(wishBtn.dataset.wishlistBtn);
      const isWished = wishBtn.classList.contains("is-wished");
      try {
        if (isWished) {
          await api.wishlist.remove(productId);
          wishBtn.classList.remove("is-wished", "text-[#75523B]");
          wishBtn.querySelector("svg").setAttribute("fill", "none");
          showToast("Removed from wishlist.");
        } else {
          await api.wishlist.add(productId);
          wishBtn.classList.add("is-wished", "text-[#75523B]");
          wishBtn.querySelector("svg").setAttribute("fill", "currentColor");
          showToast("Saved to wishlist.", "success");
        }
        await refreshHeaderState();
      } catch (err) {
        if (err.status === 401) {
          showToast("Please sign in to save pieces to your wishlist.", "info");
          window.location.href = `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        } else {
          showToast(err.message, "error");
        }
      }
      return;
    }

    const qvBtn = e.target.closest("[data-quick-view]");
    if (qvBtn) {
      const product = productCache.get(Number(qvBtn.dataset.quickView));
      if (product) openQuickViewModal(product);
    }
  });
}

export function openQuickViewModal(product) {
  document.getElementById("hm-quickview-modal")?.remove();
  let selectedVariant = product.variants?.[0] || null;

  const modal = document.createElement("div");
  modal.id = "hm-quickview-modal";
  modal.className = "fixed inset-0 z-[100] bg-[#1D1A15]/65 backdrop-blur-sm flex items-center justify-center p-4";
  modal.innerHTML = `
    <div class="bg-[#FAF7F2] w-full max-w-3xl grid md:grid-cols-2 overflow-hidden shadow-editorial relative max-h-[90vh] overflow-y-auto">
      <button type="button" data-close-qv aria-label="Close quick view" class="absolute top-4 right-4 z-10 w-9 h-9 bg-white/90 flex items-center justify-center text-lg hover:bg-[#29251F] hover:text-white">&times;</button>
      <div class="bg-[#EFE8DD] aspect-[4/5] md:aspect-auto">
        <img id="qv-img" src="${esc(product.primary_image)}" alt="${esc(product.title)}" class="w-full h-full object-cover" />
      </div>
      <div class="p-7 sm:p-9 flex flex-col justify-between gap-6">
        <div>
          <p class="hm-eyebrow mb-2">${esc(product.category?.name || "HIMALAYAN")}</p>
          <h3 class="font-serif text-3xl text-[#29251F] mb-2">${esc(product.title)}</h3>
          <p id="qv-price" class="text-base font-medium text-[#75523B] mb-4">${formatPKR(product.effective_price)}</p>
          <p class="text-sm text-[#29251F]/75 leading-relaxed mb-6">${esc(product.short_description || product.description)}</p>
          <div class="mb-5">
            <p class="hm-label">Color: <span id="qv-color-name">${esc(selectedVariant?.color_name || "Standard")}</span></p>
            <div class="flex flex-wrap gap-2.5" id="qv-swatches">
              ${(product.variants || [])
                .map(
                  (v, idx) => `
                  <button type="button" data-qv-var="${v.id}" class="w-7 h-7 rounded-full border ${idx === 0 ? "ring-2 ring-offset-2 ring-[#29251F]" : "border-[#29251F]/30"}" style="background:${esc(v.color_hex)}" title="${esc(v.color_name)}"></button>
                `
                )
                .join("")}
            </div>
          </div>
          <p id="qv-stock" class="text-xs uppercase tracking-[0.16em] text-[#9B8065]">${selectedVariant && selectedVariant.stock_quantity > 0 ? `${selectedVariant.stock_quantity} in stock` : "Out of stock"}</p>
        </div>
        <div class="flex flex-col gap-3">
          <button type="button" id="qv-add-btn" class="hm-btn-primary w-full" ${!selectedVariant || selectedVariant.stock_quantity <= 0 ? "disabled" : ""}>Add to Shopping Bag</button>
          <a href="/product.html?slug=${encodeURIComponent(product.slug)}" class="hm-btn-secondary w-full text-center">View Full Details</a>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest("[data-close-qv]")) modal.remove();
  });

  modal.querySelectorAll("[data-qv-var]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = Number(btn.dataset.qvVar);
      selectedVariant = product.variants.find((v) => v.id === vid);
      modal.querySelectorAll("[data-qv-var]").forEach((b) => b.classList.remove("ring-2", "ring-offset-2", "ring-[#29251F]"));
      btn.classList.add("ring-2", "ring-offset-2", "ring-[#29251F]");
      modal.querySelector("#qv-color-name").textContent = selectedVariant.color_name;
      modal.querySelector("#qv-price").textContent = formatPKR(selectedVariant.effective_price);
      modal.querySelector("#qv-stock").textContent =
        selectedVariant.stock_quantity > 0 ? `${selectedVariant.stock_quantity} in stock` : "Out of stock";
      modal.querySelector("#qv-add-btn").disabled = selectedVariant.stock_quantity <= 0;
      const img = (product.images || []).find((i) => i.variant_id === vid);
      if (img) modal.querySelector("#qv-img").src = img.url;
    });
  });

  modal.querySelector("#qv-add-btn").addEventListener("click", async () => {
    if (!selectedVariant) return;
    try {
      await api.cart.addItem(product.id, selectedVariant.id, 1);
      showToast("Added to your shopping bag.", "success");
      modal.remove();
      await refreshHeaderState({ openCart: true, popBadge: true });
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
