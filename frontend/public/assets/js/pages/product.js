import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { bindProductCardEvents, renderProductCard } from "../components.js";
import { initStorefrontLayout, refreshHeaderState } from "../layout.js";
import { esc, formatDate, formatPKR, getQueryParam, renderStars, showToast } from "../utils.js";
import { mountProduct3DViewer } from "../viewer3d.js";

let product = null;
let selectedVariant = null;
let quantity = 1;
let cleanup3D = null;

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const slug = getQueryParam("slug") || getQueryParam("id");
  const root = document.getElementById("product-detail-root");
  if (!slug) {
    root.innerHTML = `<div class="py-24 text-center"><p class="font-serif text-3xl mb-4">Product not specified</p><a href="/shop.html" class="hm-btn-primary">Return to Shop</a></div>`;
    return;
  }

  try {
    const res = await api.products.detail(slug);
    product = res.data;
    selectedVariant = product.variants?.[0] || null;
    document.title = `${product.title} — HIMALAYAN`;
    injectProductJsonLd(product);
    renderProductDetail();
    renderReviewsSection();
    renderRelatedProducts();
  } catch (err) {
    root.innerHTML = `<div class="py-24 text-center"><p class="font-serif text-3xl mb-3">Piece Unavailable</p><p class="text-sm text-[#9B8065] mb-6">${esc(err.message)}</p><a href="/shop.html" class="hm-btn-primary">Explore Collection</a></div>`;
  }
});

function injectProductJsonLd(p) {
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    sku: p.sku,
    description: p.short_description || p.description,
    image: (p.images || []).map((i) => new URL(i.url, window.location.origin).href),
    brand: { "@type": "Brand", name: "HIMALAYAN" },
    offers: {
      "@type": "Offer",
      priceCurrency: p.currency || "PKR",
      price: p.effective_price,
      availability: p.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(ld);
  document.head.appendChild(script);
}

function renderProductDetail() {
  const root = document.getElementById("product-detail-root");
  const images = product.images?.length ? product.images : [{ url: product.primary_image, alt_text: product.title }];

  root.innerHTML = `
    <nav class="text-[11px] uppercase tracking-[0.2em] text-[#9B8065] mb-8 flex items-center gap-2">
      <a href="/index.html" class="hover:text-[#29251F]">Home</a> /
      <a href="/shop.html" class="hover:text-[#29251F]">Shop</a> /
      ${product.category ? `<a href="/shop.html?category=${encodeURIComponent(product.category.slug)}" class="hover:text-[#29251F]">${esc(product.category.name)}</a> /` : ""}
      <span class="text-[#29251F]">${esc(product.title)}</span>
    </nav>

    <div class="grid lg:grid-cols-12 gap-10 lg:gap-16 items-start">
      <!-- Left Media Column -->
      <div class="lg:col-span-7 space-y-4">
        <div class="flex items-center justify-between border-b border-[#E2D7C8] pb-3">
          <div class="flex gap-5 text-[11px] uppercase tracking-[0.22em]">
            <button type="button" data-media-tab="gallery" class="pb-2 border-b-2 border-[#29251F] text-[#29251F]">Photography</button>
            ${product.video_url ? `<button type="button" data-media-tab="video" class="pb-2 border-b-2 border-transparent text-[#9B8065] hover:text-[#29251F]">Film</button>` : ""}
            <button type="button" data-media-tab="3d" class="pb-2 border-b-2 border-transparent text-[#9B8065] hover:text-[#29251F]">360° 3D Studio</button>
          </div>
          <span class="text-[10px] uppercase tracking-[0.18em] text-[#9B8065]">Click image to zoom</span>
        </div>

        <div id="pdp-stage-gallery">
          <div id="pdp-zoom-stage" class="hm-zoom-stage bg-[#EFE8DD] aspect-[4/5] relative">
            <img id="pdp-main-img" src="${esc(images[0].url)}" alt="${esc(images[0].alt_text)}" class="w-full h-full object-cover" />
          </div>
          <div class="grid grid-cols-4 sm:grid-cols-5 gap-3 mt-4" id="pdp-thumbs">
            ${images
              .map(
                (img, idx) => `
                <button type="button" data-thumb-url="${esc(img.url)}" class="aspect-[4/5] bg-[#EFE8DD] overflow-hidden border ${idx === 0 ? "border-[#29251F]" : "border-transparent hover:border-[#9B8065]"}">
                  <img src="${esc(img.url)}" alt="${esc(img.alt_text)}" class="w-full h-full object-cover" />
                </button>
              `
              )
              .join("")}
          </div>
        </div>

        ${
          product.video_url
            ? `<div id="pdp-stage-video" class="hidden bg-[#1D1A15] aspect-[4/5]"><video src="${esc(product.video_url)}" controls playsinline class="w-full h-full object-cover"></video></div>`
            : ""
        }

        <div id="pdp-stage-3d" class="hidden border border-[#E2D7C8]"></div>
      </div>

      <!-- Right Product Info Column -->
      <div class="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
        <div>
          <div class="flex items-center gap-2 mb-3">
            ${product.is_best_seller ? '<span class="hm-badge bg-[#29251F] text-[#F5F0E8]">Best Seller</span>' : ""}
            ${product.is_new_arrival ? '<span class="hm-badge bg-[#EFE6D8] text-[#75523B]">New Arrival</span>' : ""}
          </div>
          <p class="hm-eyebrow mb-2">${esc(product.category?.name || "HIMALAYAN")}</p>
          <h1 class="font-serif text-3xl sm:text-4xl text-[#29251F] leading-tight">${esc(product.title)}</h1>
          <div class="flex items-baseline gap-3 mt-4" id="pdp-price-block"></div>
          <p class="text-[11px] uppercase tracking-[0.18em] text-[#9B8065] mt-2">SKU: <span id="pdp-sku">${esc(selectedVariant?.sku || product.sku)}</span></p>
        </div>

        <p class="text-sm text-[#29251F]/80 leading-relaxed">${esc(product.description)}</p>

        <!-- Color & Variant Selector -->
        <div class="pt-2 space-y-4">
          <div>
            <p class="hm-label">Color: <span id="pdp-color-label" class="text-[#29251F]">${esc(selectedVariant?.color_name || "—")}</span></p>
            <div class="flex flex-wrap gap-3" id="pdp-variant-swatches">
              ${(product.variants || [])
                .map(
                  (v, idx) => `
                  <button
                    type="button"
                    data-variant-btn="${v.id}"
                    title="${esc(v.color_name)} (${esc(v.size)})"
                    class="flex items-center gap-2 px-3 py-2 border text-xs transition-colors ${idx === 0 ? "border-[#29251F] bg-white" : "border-[#D8C7B1] bg-transparent hover:border-[#75523B]"}"
                  >
                    <span class="w-4 h-4 rounded-full border border-black/20" style="background:${esc(v.color_hex)}"></span>
                    <span>${esc(v.color_name)}</span>
                  </button>
                `
                )
                .join("")}
            </div>
          </div>

          <div class="flex items-center justify-between text-xs pt-1">
            <span class="uppercase tracking-[0.16em] text-[#9B8065]">Size: <strong id="pdp-size-label" class="text-[#29251F] font-medium">${esc(selectedVariant?.size || "Standard")}</strong></span>
            <span id="pdp-stock-badge" class="uppercase tracking-[0.16em]"></span>
          </div>
        </div>

        <!-- Quantity & Actions -->
        <div class="space-y-3 pt-2">
          <div class="flex items-center gap-3">
            <div class="inline-flex items-center border border-[#29251F]/30 bg-white">
              <button type="button" id="pdp-qty-dec" class="px-4 py-3 text-sm hover:bg-[#EFE8DD]">−</button>
              <span id="pdp-qty-val" class="px-5 text-sm font-medium">1</span>
              <button type="button" id="pdp-qty-inc" class="px-4 py-3 text-sm hover:bg-[#EFE8DD]">+</button>
            </div>
            <button type="button" id="pdp-add-bag" data-magnetic class="hm-btn-primary flex-1">Add to Shopping Bag</button>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <button type="button" id="pdp-buy-now" class="hm-btn-secondary w-full">Buy Now</button>
            <button type="button" id="pdp-wishlist" class="hm-btn-secondary w-full">Save to Wishlist</button>
          </div>
        </div>

        <!-- Specifications Accordion -->
        <div class="border-t border-[#E2D7C8] divide-y divide-[#E2D7C8] pt-2 text-sm">
          <details open class="py-4">
            <summary class="cursor-pointer list-none flex items-center justify-between text-xs uppercase tracking-[0.2em] font-medium">
              Specifications &amp; Dimensions <span>+</span>
            </summary>
            <dl class="mt-4 grid grid-cols-2 gap-y-2.5 text-xs text-[#29251F]/80">
              <dt class="text-[#9B8065]">Material</dt><dd>${esc(product.material || "Crafted leather specification")}</dd>
              <dt class="text-[#9B8065]">Dimensions</dt><dd>${esc(product.dimensions || "—")}</dd>
              <dt class="text-[#9B8065]">Weight</dt><dd>${product.weight_grams ? `${product.weight_grams} g` : "—"}</dd>
              <dt class="text-[#9B8065]">Care</dt><dd>${esc(product.care_instructions || "Store in cotton dust bag.")}</dd>
            </dl>
          </details>
          <details class="py-4">
            <summary class="cursor-pointer list-none flex items-center justify-between text-xs uppercase tracking-[0.2em] font-medium">
              Shipping &amp; Returns <span>+</span>
            </summary>
            <p class="mt-3 text-xs text-[#29251F]/75 leading-relaxed">
              Complimentary insured delivery across Pakistan on orders above PKR 25,000. Cash on Delivery &amp; Bank Transfer accepted. Returns accepted within 14 days of delivery in unworn condition with dust bag and tags.
            </p>
          </details>
        </div>
      </div>
    </div>
  `;

  updateVariantUI();
  bindProductInteractions();
}

function updateVariantUI() {
  if (!selectedVariant) return;
  const hasSale = selectedVariant.sale_price !== null && selectedVariant.sale_price < selectedVariant.regular_price;
  document.getElementById("pdp-price-block").innerHTML = hasSale
    ? `<span class="text-2xl font-medium text-[#75523B]">${formatPKR(selectedVariant.sale_price)}</span>
       <span class="text-base text-[#9B8065] line-through">${formatPKR(selectedVariant.regular_price)}</span>`
    : `<span class="text-2xl font-medium text-[#29251F]">${formatPKR(selectedVariant.regular_price)}</span>`;

  document.getElementById("pdp-sku").textContent = selectedVariant.sku;
  document.getElementById("pdp-color-label").textContent = selectedVariant.color_name;
  document.getElementById("pdp-size-label").textContent = selectedVariant.size;

  const stockEl = document.getElementById("pdp-stock-badge");
  const addBtn = document.getElementById("pdp-add-bag");
  const buyBtn = document.getElementById("pdp-buy-now");
  if (selectedVariant.stock_quantity <= 0) {
    stockEl.textContent = "Out of Stock";
    stockEl.className = "uppercase tracking-[0.16em] text-[#7D2B22]";
    addBtn.disabled = true;
    buyBtn.disabled = true;
  } else if (selectedVariant.stock_status === "low_stock") {
    stockEl.textContent = `Low Stock — Only ${selectedVariant.stock_quantity} left`;
    stockEl.className = "uppercase tracking-[0.16em] text-[#75523B]";
    addBtn.disabled = false;
    buyBtn.disabled = false;
  } else {
    stockEl.textContent = `In Stock (${selectedVariant.stock_quantity} available)`;
    stockEl.className = "uppercase tracking-[0.16em] text-[#2B5332]";
    addBtn.disabled = false;
    buyBtn.disabled = false;
  }

  const matchingImg = (product.images || []).find((i) => i.variant_id === selectedVariant.id);
  if (matchingImg) {
    const mainImg = document.getElementById("pdp-main-img");
    mainImg.style.opacity = "0.35";
    window.setTimeout(() => {
      mainImg.src = matchingImg.url;
      mainImg.alt = matchingImg.alt_text;
      mainImg.style.opacity = "1";
    }, 120);
  }
}

function bindProductInteractions() {
  // Media tabs including lazy-loaded Three.js 3D viewer
  document.querySelectorAll("[data-media-tab]").forEach((tab) => {
    tab.addEventListener("click", async () => {
      const target = tab.dataset.mediaTab;
      document.querySelectorAll("[data-media-tab]").forEach((t) => {
        t.classList.toggle("border-[#29251F]", t === tab);
        t.classList.toggle("text-[#29251F]", t === tab);
        t.classList.toggle("border-transparent", t !== tab);
        t.classList.toggle("text-[#9B8065]", t !== tab);
      });
      document.getElementById("pdp-stage-gallery")?.classList.toggle("hidden", target !== "gallery");
      document.getElementById("pdp-stage-video")?.classList.toggle("hidden", target !== "video");
      const stage3d = document.getElementById("pdp-stage-3d");
      stage3d?.classList.toggle("hidden", target !== "3d");

      if (target === "3d" && stage3d && !stage3d.dataset.mounted) {
        stage3d.dataset.mounted = "1";
        cleanup3D = await mountProduct3DViewer(stage3d, {
          modelUrl: product.model_3d_url,
          fallbackImage: product.primary_image,
          productTitle: product.title,
        });
      }
    });
  });

  // Image thumbnails & zoom
  const mainImg = document.getElementById("pdp-main-img");
  const zoomStage = document.getElementById("pdp-zoom-stage");
  document.querySelectorAll("[data-thumb-url]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mainImg.src = btn.dataset.thumbUrl;
      document.querySelectorAll("[data-thumb-url]").forEach((b) => b.classList.replace("border-[#29251F]", "border-transparent"));
      btn.classList.replace("border-transparent", "border-[#29251F]");
    });
  });

  let zoomed = false;
  zoomStage?.addEventListener("click", (e) => {
    zoomed = !zoomed;
    zoomStage.classList.toggle("is-zoomed", zoomed);
    if (!zoomed) {
      mainImg.style.transform = "scale(1)";
    } else {
      const rect = zoomStage.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      mainImg.style.transformOrigin = `${x}% ${y}%`;
      mainImg.style.transform = "scale(1.85)";
    }
  });
  zoomStage?.addEventListener("mousemove", (e) => {
    if (!zoomed) return;
    const rect = zoomStage.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    mainImg.style.transformOrigin = `${x}% ${y}%`;
  });

  // Variant buttons
  document.querySelectorAll("[data-variant-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = Number(btn.dataset.variantBtn);
      selectedVariant = product.variants.find((v) => v.id === vid);
      document.querySelectorAll("[data-variant-btn]").forEach((b) => {
        b.classList.toggle("border-[#29251F]", b === btn);
        b.classList.toggle("bg-white", b === btn);
        b.classList.toggle("border-[#D8C7B1]", b !== btn);
      });
      quantity = 1;
      document.getElementById("pdp-qty-val").textContent = "1";
      updateVariantUI();
    });
  });

  document.getElementById("pdp-qty-dec")?.addEventListener("click", () => {
    quantity = Math.max(1, quantity - 1);
    document.getElementById("pdp-qty-val").textContent = String(quantity);
  });
  document.getElementById("pdp-qty-inc")?.addEventListener("click", () => {
    const maxStock = selectedVariant ? selectedVariant.stock_quantity : 1;
    quantity = Math.min(Math.max(1, maxStock), quantity + 1);
    document.getElementById("pdp-qty-val").textContent = String(quantity);
  });

  document.getElementById("pdp-add-bag")?.addEventListener("click", async () => {
    if (!selectedVariant) return;
    try {
      await api.cart.addItem(product.id, selectedVariant.id, quantity);
      showToast("Added to your shopping bag.", "success");
      await refreshHeaderState({ openCart: true, popBadge: true });
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("pdp-buy-now")?.addEventListener("click", async () => {
    if (!selectedVariant) return;
    try {
      await api.cart.addItem(product.id, selectedVariant.id, quantity);
      window.location.href = "/checkout.html";
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("pdp-wishlist")?.addEventListener("click", async () => {
    try {
      await api.wishlist.add(product.id, selectedVariant?.id || null);
      showToast("Saved to your wishlist.", "success");
      await refreshHeaderState();
    } catch (err) {
      if (err.status === 401) {
        window.location.href = `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      } else {
        showToast(err.message, "error");
      }
    }
  });
}

function renderReviewsSection() {
  const listEl = document.getElementById("pdp-reviews-list");
  const form = document.getElementById("pdp-review-form");
  const reviews = product.reviews || [];

  if (listEl) {
    if (!reviews.length) {
      listEl.innerHTML = `<p class="text-sm text-[#9B8065] py-6">No approved reviews for this piece yet. Be the first to share your impression.</p>`;
    } else {
      listEl.innerHTML = reviews
        .map(
          (r) => `
          <article class="bg-white border border-[#E2D7C8] p-6 space-y-2.5">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                ${renderStars(r.rating)}
                <span class="text-xs font-medium">${esc(r.author_name)}</span>
                ${r.is_verified_purchase ? '<span class="text-[10px] uppercase tracking-[0.16em] bg-[#F5F0E8] text-[#75523B] px-2 py-0.5">Verified Purchase</span>' : ""}
              </div>
              <span class="text-[11px] text-[#9B8065]">${formatDate(r.created_at)}</span>
            </div>
            ${r.title ? `<h4 class="font-serif text-lg">${esc(r.title)}</h4>` : ""}
            <p class="text-sm text-[#29251F]/80 leading-relaxed">${esc(r.comment)}</p>
          </article>
        `
        )
        .join("");
    }
  }

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      const res = await api.reviews.create({
        product_id: product.id,
        author_name: fd.get("author_name"),
        rating: Number(fd.get("rating")),
        title: fd.get("title"),
        comment: fd.get("comment"),
      });
      showToast(res.message, "success");
      form.reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

function renderRelatedProducts() {
  const host = document.getElementById("pdp-related-grid");
  if (!host) return;
  const related = product.related_products || [];
  if (!related.length) {
    host.parentElement?.classList.add("hidden");
    return;
  }
  host.innerHTML = related.map((p) => renderProductCard(p)).join("");
  bindProductCardEvents(host);
}
