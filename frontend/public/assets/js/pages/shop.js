import { api } from "../api.js";
import { animateRevealBatch, initAnimations } from "../animations.js";
import { bindProductCardEvents, renderProductCard } from "../components.js";
import { initStorefrontLayout } from "../layout.js";
import { esc, getQueryParam, setQueryParams } from "../utils.js";

const state = {
  search: getQueryParam("search") || "",
  category: getQueryParam("category") || "",
  collection: getQueryParam("collection") || "",
  color: getQueryParam("color") || "",
  min_price: getQueryParam("min_price") || "",
  max_price: getQueryParam("max_price") || "",
  in_stock: getQueryParam("in_stock") || "",
  best_seller: getQueryParam("best_seller") || "",
  new_arrival: getQueryParam("new_arrival") || "",
  sort: getQueryParam("sort") || "newest",
  page: Number(getQueryParam("page") || 1),
};

let wishlistIds = new Set();

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  try {
    const wl = await api.wishlist.list();
    wishlistIds = new Set((wl.data || []).map((i) => i.product_id));
  } catch {
    // guest
  }

  await populateFilterOptions();
  syncControlsFromState();
  bindFilterEvents();
  await fetchAndRenderProducts();
});

async function populateFilterOptions() {
  const catHost = document.getElementById("filter-categories");
  if (!catHost) return;
  try {
    const res = await api.categories.list();
    const cats = res.data || [];
    catHost.innerHTML =
      `<button type="button" data-cat="" class="block text-left w-full py-1.5 text-xs tracking-[0.14em] ${!state.category ? "text-[#75523B] font-semibold" : "text-[#29251F]/80 hover:text-[#75523B]"}">All Handbags</button>` +
      cats
        .map(
          (c) => `
          <button type="button" data-cat="${esc(c.slug)}" class="flex items-center justify-between w-full py-1.5 text-xs tracking-[0.14em] ${state.category === c.slug ? "text-[#75523B] font-semibold" : "text-[#29251F]/80 hover:text-[#75523B]"}">
            <span>${esc(c.name)}</span>
            <span class="text-[10px] text-[#9B8065]">${c.product_count}</span>
          </button>
        `
        )
        .join("");

    catHost.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.cat;
        state.page = 1;
        populateFilterOptions();
        fetchAndRenderProducts();
      });
    });
  } catch {
    // ignore
  }
}

function syncControlsFromState() {
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || "";
  };
  setVal("shop-search", state.search);
  setVal("shop-min-price", state.min_price);
  setVal("shop-max-price", state.max_price);
  setVal("shop-sort", state.sort);
  const stockCb = document.getElementById("shop-in-stock");
  if (stockCb) stockCb.checked = state.in_stock === "true";
}

function bindFilterEvents() {
  let searchDebounce = null;
  document.getElementById("shop-search")?.addEventListener("input", (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.search = e.target.value.trim();
      state.page = 1;
      fetchAndRenderProducts();
    }, 300);
  });

  document.getElementById("shop-sort")?.addEventListener("change", (e) => {
    state.sort = e.target.value;
    state.page = 1;
    fetchAndRenderProducts();
  });

  document.getElementById("shop-price-apply")?.addEventListener("click", () => {
    state.min_price = document.getElementById("shop-min-price").value;
    state.max_price = document.getElementById("shop-max-price").value;
    state.page = 1;
    fetchAndRenderProducts();
  });

  document.getElementById("shop-in-stock")?.addEventListener("change", (e) => {
    state.in_stock = e.target.checked ? "true" : "";
    state.page = 1;
    fetchAndRenderProducts();
  });

  document.getElementById("shop-reset-filters")?.addEventListener("click", () => {
    Object.assign(state, {
      search: "",
      category: "",
      collection: "",
      color: "",
      min_price: "",
      max_price: "",
      in_stock: "",
      best_seller: "",
      new_arrival: "",
      sort: "newest",
      page: 1,
    });
    syncControlsFromState();
    populateFilterOptions();
    fetchAndRenderProducts();
  });
}

async function fetchAndRenderProducts() {
  const grid = document.getElementById("shop-grid");
  const countEl = document.getElementById("shop-count");
  const paginationEl = document.getElementById("shop-pagination");
  const colorHost = document.getElementById("filter-colors");

  setQueryParams(state);
  grid.innerHTML = Array.from({ length: 6 })
    .map(() => `<div class="space-y-3"><div class="aspect-[4/5] hm-skeleton"></div><div class="h-4 w-2/3 hm-skeleton"></div><div class="h-3 w-1/3 hm-skeleton"></div></div>`)
    .join("");

  try {
    const res = await api.products.list({ ...state, page_size: 12 });
    const products = res.data || [];
    const meta = res.meta || { page: 1, total_pages: 1, total: 0, available_colors: [] };

    if (countEl) {
      countEl.textContent = `${meta.total} Piece${meta.total === 1 ? "" : "s"}`;
    }

    if (colorHost && meta.available_colors) {
      colorHost.innerHTML =
        `<button type="button" data-color="" class="px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] border ${!state.color ? "border-[#29251F] bg-[#29251F] text-white" : "border-[#D8C7B1]"}">All</button>` +
        meta.available_colors
          .map(
            (c) => `
            <button type="button" data-color="${esc(c.name)}" class="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] border ${state.color.toLowerCase() === c.name.toLowerCase() ? "border-[#29251F] bg-[#29251F] text-white" : "border-[#D8C7B1] bg-white"}">
              <span class="w-2.5 h-2.5 rounded-full border border-black/20" style="background:${esc(c.hex)}"></span>
              ${esc(c.name)}
            </button>
          `
          )
          .join("");
      colorHost.querySelectorAll("[data-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.color = btn.dataset.color;
          state.page = 1;
          fetchAndRenderProducts();
        });
      });
    }

    if (!products.length) {
      grid.innerHTML = `
        <div class="col-span-full bg-white border border-[#E2D7C8] p-14 text-center">
          <p class="font-serif text-3xl text-[#29251F] mb-3">No Handbags Found</p>
          <p class="text-sm text-[#9B8065] mb-6">Adjust your filters or explore our full HIMALAYAN collection.</p>
          <button type="button" id="empty-reset-btn" class="hm-btn-secondary">Reset Filters</button>
        </div>
      `;
      document.getElementById("empty-reset-btn")?.addEventListener("click", () => {
        document.getElementById("shop-reset-filters")?.click();
      });
      paginationEl.innerHTML = "";
      return;
    }

    grid.innerHTML = products.map((p) => renderProductCard(p, wishlistIds)).join("");
    bindProductCardEvents(grid);
    animateRevealBatch(grid);

    if (paginationEl) {
      if (meta.total_pages <= 1) {
        paginationEl.innerHTML = "";
      } else {
        let html = "";
        for (let p = 1; p <= meta.total_pages; p++) {
          html += `<button type="button" data-page="${p}" class="w-10 h-10 text-xs border ${p === meta.page ? "bg-[#29251F] text-white border-[#29251F]" : "border-[#D8C7B1] bg-white hover:border-[#29251F]"}">${p}</button>`;
        }
        paginationEl.innerHTML = html;
        paginationEl.querySelectorAll("[data-page]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.page = Number(btn.dataset.page);
            fetchAndRenderProducts();
            window.scrollTo({ top: 0, behavior: "smooth" });
          });
        });
      }
    }
  } catch (err) {
    grid.innerHTML = `<p class="col-span-full text-sm text-[#7D2B22]">Failed to load catalog: ${esc(err.message)}</p>`;
  }
}
