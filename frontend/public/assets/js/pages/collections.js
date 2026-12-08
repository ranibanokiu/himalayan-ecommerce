import { api } from "../api.js";
import { animateRevealBatch, initAnimations } from "../animations.js";
import { initStorefrontLayout } from "../layout.js";
import { esc } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const colHost = document.getElementById("collections-editorial-list");
  const catHost = document.getElementById("silhouettes-grid");

  try {
    const [colRes, catRes] = await Promise.all([api.collections.list(), api.categories.list()]);
    const collections = colRes.data || [];
    const categories = catRes.data || [];

    if (colHost) {
      colHost.innerHTML = collections
        .map(
          (col, idx) => `
          <article data-stagger-item class="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center ${idx % 2 === 1 ? "lg:[&>div:first-child]:order-2" : ""}">
            <div class="lg:col-span-7 overflow-hidden bg-[#EFE8DD] aspect-[16/10]">
              <img src="${esc(col.hero_image_url)}" alt="${esc(col.name)}" loading="lazy" class="w-full h-full object-cover hover:scale-105 transition-transform duration-700" />
            </div>
            <div class="lg:col-span-5 space-y-5">
              <p class="hm-eyebrow">Collection 0${idx + 1} · ${col.product_count} Pieces</p>
              <h2 class="hm-heading-lg">${esc(col.name)}</h2>
              ${col.tagline ? `<p class="font-serif italic text-xl text-[#75523B]">"${esc(col.tagline)}"</p>` : ""}
              <p class="text-sm text-[#29251F]/75 leading-relaxed">${esc(col.description || "")}</p>
              <div class="pt-2">
                <a href="/shop.html?collection=${encodeURIComponent(col.slug)}" class="hm-btn-primary">Explore ${esc(col.name)}</a>
              </div>
            </div>
          </article>
        `
        )
        .join("");
      animateRevealBatch(colHost);
    }

    if (catHost) {
      catHost.innerHTML = categories
        .map(
          (c) => `
          <a href="/shop.html?category=${encodeURIComponent(c.slug)}" class="group block bg-white border border-[#E2D7C8] overflow-hidden">
            <div class="aspect-[4/5] overflow-hidden bg-[#EFE8DD]">
              <img src="${esc(c.image_url)}" alt="${esc(c.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
            </div>
            <div class="p-6">
              <p class="hm-eyebrow mb-1">${c.product_count} Pieces</p>
              <h3 class="font-serif text-2xl text-[#29251F] group-hover:text-[#75523B] transition-colors">${esc(c.name)}</h3>
              <p class="text-xs text-[#29251F]/70 mt-2 leading-relaxed">${esc(c.description || "")}</p>
            </div>
          </a>
        `
        )
        .join("");
    }
  } catch (err) {
    if (colHost) colHost.innerHTML = `<p class="text-sm text-[#7D2B22]">${esc(err.message)}</p>`;
  }
});
