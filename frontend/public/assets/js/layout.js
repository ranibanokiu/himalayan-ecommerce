import { api } from "./api.js";
import { esc, formatPKR, showToast } from "./utils.js";

let currentUser = null;
let currentCart = null;
let publicSettings = {};

export function getSessionUser() {
  return currentUser;
}

export function getPublicSettings() {
  return publicSettings;
}

export async function initStorefrontLayout({ transparentHero = false } = {}) {
  const headerSlot = document.getElementById("hm-header-slot");
  const footerSlot = document.getElementById("hm-footer-slot");

  try {
    const res = await api.public.settings();
    publicSettings = res.data || {};
  } catch {
    publicSettings = {};
  }

  const cms = publicSettings.homepage_cms || {};
  const profile = publicSettings.store_profile || {};

  if (headerSlot) {
    headerSlot.innerHTML = `
      <div class="bg-[#29251F] text-[#F5F0E8] text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-center py-2.5 px-4">
        ${esc(cms.announcement_bar || "Complimentary Nationwide Delivery Across Pakistan on Orders Above PKR 25,000")}
      </div>
      <header id="hm-navbar" class="hm-header sticky top-0 z-50 ${transparentHero ? "is-transparent -mb-[76px]" : "is-solid"}">
        <div class="hm-container h-[76px] flex items-center justify-between gap-6">
          <div class="flex items-center gap-4 lg:gap-8">
            <button type="button" id="hm-mobile-open" aria-label="Open menu" class="lg:hidden p-1.5">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
            <a href="/index.html" class="font-serif text-2xl sm:text-[26px] tracking-[0.3em] uppercase font-normal">HIMALAYAN</a>
          </div>

          <nav class="hidden lg:flex items-center gap-8 text-[11px] uppercase tracking-[0.22em]" aria-label="Primary navigation">
            <a href="/index.html" class="hm-link-underline">Home</a>
            <a href="/shop.html" class="hm-link-underline">Shop</a>
            <div class="hm-mega-trigger relative py-6 -my-6">
              <a href="/collections.html" class="hm-link-underline inline-flex items-center gap-1">
                Collections
                <svg class="w-3 h-3 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="6 9 12 15 18 9"/></svg>
              </a>
              <div class="hm-mega-menu fixed left-0 right-0 top-[112px] bg-[#FAF7F2] text-[#29251F] border-b border-[#E2D7C8] shadow-editorial">
                <div class="hm-container py-10 grid grid-cols-12 gap-8">
                  <div class="col-span-3 space-y-3">
                    <p class="hm-eyebrow mb-4">By Silhouette</p>
                    <a href="/shop.html?category=tote-bags" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Tote Bags</a>
                    <a href="/shop.html?category=shoulder-bags" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Shoulder Bags</a>
                    <a href="/shop.html?category=crossbody-bags" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Crossbody Bags</a>
                    <a href="/shop.html?category=mini-bags" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Mini Bags</a>
                    <a href="/shop.html?category=evening-bags" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Evening Bags</a>
                  </div>
                  <div class="col-span-3 space-y-3">
                    <p class="hm-eyebrow mb-4">Curated Edits</p>
                    <a href="/shop.html?new_arrival=true" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">New Arrivals</a>
                    <a href="/shop.html?best_seller=true" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Best Sellers</a>
                    <a href="/collections.html" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">All Collections</a>
                    <a href="/order-tracking.html" class="block text-xs tracking-[0.14em] hover:text-[#75523B]">Track Your Order</a>
                  </div>
                  <div class="col-span-6 grid grid-cols-2 gap-5">
                    <a href="/shop.html?category=tote-bags" class="group relative overflow-hidden aspect-[16/10] bg-[#EFE8DD]">
                      <img src="/assets/images/cat-tote.svg" alt="Tote Collection" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                      <div class="absolute inset-0 bg-gradient-to-t from-[#1D1A15]/60 to-transparent flex items-end p-4">
                        <span class="text-white text-[11px] uppercase tracking-[0.2em]">Architectural Totes</span>
                      </div>
                    </a>
                    <a href="/shop.html?category=evening-bags" class="group relative overflow-hidden aspect-[16/10] bg-[#EFE8DD]">
                      <img src="/assets/images/cat-evening.svg" alt="Evening Edit" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                      <div class="absolute inset-0 bg-gradient-to-t from-[#1D1A15]/60 to-transparent flex items-end p-4">
                        <span class="text-white text-[11px] uppercase tracking-[0.2em]">The Evening Edit</span>
                      </div>
                    </a>
                  </div>
                </div>
              </div>
            </div>
            <a href="/our-story.html" class="hm-link-underline">Our Story</a>
            <a href="/journal.html" class="hm-link-underline">Journal</a>
          </nav>

          <div class="flex items-center gap-4 sm:gap-5">
            <button type="button" id="hm-search-open" aria-label="Search handbags" class="p-1.5 hover:opacity-70 transition-opacity">
              <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </button>
            <a href="/wishlist.html" aria-label="Wishlist" class="relative p-1.5 hover:opacity-70 transition-opacity">
              <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              <span id="hm-wishlist-count" class="hidden absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#75523B] text-white text-[9px] flex items-center justify-center">0</span>
            </a>
            <a id="hm-account-link" href="/login.html" aria-label="Account" class="p-1.5 hover:opacity-70 transition-opacity inline-flex items-center gap-1.5">
              <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <span id="hm-account-label" class="hidden xl:inline text-[10px] uppercase tracking-[0.18em]"></span>
            </a>
            <button type="button" id="hm-bag-open" aria-label="Shopping Bag" class="relative p-1.5 hover:opacity-70 transition-opacity">
              <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
              <span id="hm-bag-count" class="absolute -top-1 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#29251F] text-[#F5F0E8] text-[9px] font-medium flex items-center justify-center">0</span>
            </button>
          </div>
        </div>
      </header>
    `;

    injectDrawers();
    bindHeaderControls(transparentHero);
  }

  if (footerSlot) {
    footerSlot.innerHTML = `
      <footer class="relative overflow-hidden bg-[#1D1A15] text-[#F5F0E8] pt-24 pb-12 mt-20 border-t border-[#D8C7B1]/15">
        <div class="hm-container relative z-10">
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-16 border-b border-white/10">
            <div class="lg:col-span-4 space-y-5">
              <p class="font-serif text-3xl tracking-[0.34em] uppercase font-light">HIMALAYAN</p>
              <p class="font-serif italic text-xl text-[#D8C7B1]">"${esc(profile.tagline || "Carry Your Identity.")}"</p>
              <p class="text-xs leading-relaxed text-[#F5F0E8]/68 max-w-sm font-light">
                Contemporary luxury handbags crafted with quiet architectural restraint. Rooted in Pakistan, designed for the world.
              </p>
              <div class="text-xs text-[#D8C7B1]/85 space-y-1.5 pt-2">
                <p>${esc(profile.atelier_address || "Gulberg III, Lahore, Pakistan")}</p>
                <p>${esc(profile.support_email || "concierge@himalayan.pk")}</p>
              </div>
            </div>
            <div class="lg:col-span-2 space-y-3.5">
              <p class="text-[10px] uppercase tracking-[0.28em] text-[#D8C7B1] mb-4">Maison</p>
              <a href="/shop.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Shop All</a>
              <a href="/collections.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Collections</a>
              <a href="/our-story.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Our Story</a>
              <a href="/journal.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Journal</a>
            </div>
            <div class="lg:col-span-3 space-y-3.5">
              <p class="text-[10px] uppercase tracking-[0.28em] text-[#D8C7B1] mb-4">Client Concierge</p>
              <a href="/contact.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Contact Us</a>
              <a href="/order-tracking.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Order Tracking</a>
              <a href="/faq.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Frequently Asked Questions</a>
              <a href="/shipping-returns.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Shipping &amp; Returns</a>
            </div>
            <div class="lg:col-span-3 space-y-3.5">
              <p class="text-[10px] uppercase tracking-[0.28em] text-[#D8C7B1] mb-4">Legal &amp; Payments</p>
              <a href="/privacy-policy.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Privacy Policy</a>
              <a href="/terms.html" class="block text-xs text-[#F5F0E8]/75 hover:text-white transition-colors">Terms &amp; Conditions</a>
              <a href="/admin/login.html" class="block text-xs text-[#D8C7B1]/75 hover:text-white transition-colors">Atelier Admin Portal</a>
              <div class="pt-4">
                <p class="text-[10px] uppercase tracking-[0.24em] text-[#9B8065] mb-2.5">Accepted Payments</p>
                <div class="flex flex-wrap gap-2 text-[10px] tracking-[0.16em] uppercase">
                  <span class="border border-white/20 px-3 py-1.5 text-[#F5F0E8]/85">Cash on Delivery</span>
                  <span class="border border-white/20 px-3 py-1.5 text-[#F5F0E8]/85">Bank Transfer</span>
                </div>
              </div>
            </div>
          </div>

          <div class="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-[#F5F0E8]/55 tracking-wider">
            <p>&copy; ${new Date().getFullYear()} HIMALAYAN. All rights reserved.</p>
            <div class="flex items-center gap-6">
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" class="hover:text-[#D8C7B1] transition-colors">Instagram</a>
              <a href="https://pinterest.com" target="_blank" rel="noopener noreferrer" class="hover:text-[#D8C7B1] transition-colors">Pinterest</a>
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" class="hover:text-[#D8C7B1] transition-colors">Facebook</a>
            </div>
          </div>
        </div>
      </footer>
    `;
  }

  await refreshHeaderState();
}

function injectDrawers() {
  if (document.getElementById("hm-drawers-root")) return;
  const root = document.createElement("div");
  root.id = "hm-drawers-root";
  root.innerHTML = `
    <!-- Mobile Nav Drawer -->
    <div id="hm-mobile-drawer" class="fixed inset-0 z-[80] hidden">
      <div data-close-mobile class="absolute inset-0 bg-[#1D1A15]/60 backdrop-blur-sm"></div>
      <div class="relative w-80 max-w-[85vw] h-full bg-[#FAF7F2] text-[#29251F] p-8 flex flex-col justify-between overflow-y-auto">
        <div>
          <div class="flex items-center justify-between pb-6 border-b border-[#E2D7C8]">
            <span class="font-serif text-xl tracking-[0.28em]">HIMALAYAN</span>
            <button type="button" data-close-mobile aria-label="Close menu" class="text-2xl">&times;</button>
          </div>
          <nav class="py-8 flex flex-col gap-5 text-xs uppercase tracking-[0.22em]">
            <a href="/index.html">Home</a>
            <a href="/shop.html">Shop All</a>
            <a href="/collections.html">Collections</a>
            <a href="/shop.html?category=tote-bags" class="pl-4 text-[#9B8065]">Tote Bags</a>
            <a href="/shop.html?category=shoulder-bags" class="pl-4 text-[#9B8065]">Shoulder Bags</a>
            <a href="/shop.html?category=crossbody-bags" class="pl-4 text-[#9B8065]">Crossbody Bags</a>
            <a href="/shop.html?category=mini-bags" class="pl-4 text-[#9B8065]">Mini Bags</a>
            <a href="/shop.html?category=evening-bags" class="pl-4 text-[#9B8065]">Evening Bags</a>
            <a href="/our-story.html">Our Story</a>
            <a href="/journal.html">Journal</a>
            <a href="/contact.html">Contact</a>
            <a href="/order-tracking.html">Order Tracking</a>
          </nav>
        </div>
        <div class="pt-6 border-t border-[#E2D7C8] flex flex-col gap-3 text-xs uppercase tracking-[0.18em]">
          <a href="/account.html" class="hm-btn-secondary w-full text-center">My Account</a>
          <a href="/cart.html" class="hm-btn-primary w-full text-center">Shopping Bag</a>
        </div>
      </div>
    </div>

    <!-- Search Overlay -->
    <div id="hm-search-overlay" class="fixed inset-0 z-[85] hidden bg-[#1D1A15]/70 backdrop-blur-sm">
      <div class="bg-[#FAF7F2] border-b border-[#E2D7C8] py-10">
        <div class="hm-container max-w-4xl">
          <div class="flex items-center justify-between mb-6">
            <p class="hm-eyebrow">Search HIMALAYAN</p>
            <button type="button" id="hm-search-close" aria-label="Close search" class="text-2xl text-[#29251F]">&times;</button>
          </div>
          <form id="hm-search-form" class="flex gap-3">
            <input type="search" id="hm-search-input" placeholder="Search totes, shoulder bags, leather brown, evening…" class="hm-input flex-1 text-base" autocomplete="off" />
            <button type="submit" class="hm-btn-primary">Search</button>
          </form>
          <div id="hm-search-results" class="grid sm:grid-cols-2 gap-4 mt-6"></div>
        </div>
      </div>
    </div>

    <!-- Mini Bag Drawer -->
    <div id="hm-bag-drawer" class="fixed inset-0 z-[85] hidden">
      <div data-close-bag class="absolute inset-0 bg-[#1D1A15]/60 backdrop-blur-sm"></div>
      <aside class="absolute right-0 top-0 bottom-0 w-full max-w-md bg-[#FAF7F2] text-[#29251F] shadow-editorial flex flex-col">
        <div class="px-7 py-6 border-b border-[#E2D7C8] flex items-center justify-between">
          <div>
            <p class="hm-eyebrow">Your Selection</p>
            <h3 class="font-serif text-2xl">Shopping Bag</h3>
          </div>
          <button type="button" data-close-bag aria-label="Close shopping bag" class="text-2xl">&times;</button>
        </div>
        <div id="hm-bag-items" class="flex-1 overflow-y-auto p-7 space-y-5"></div>
        <div id="hm-bag-footer" class="p-7 border-t border-[#E2D7C8] bg-[#F5F0E8] space-y-4"></div>
      </aside>
    </div>
  `;
  document.body.appendChild(root);
}

function bindHeaderControls(transparentHero) {
  const nav = document.getElementById("hm-navbar");
  if (transparentHero && nav) {
    const onScroll = () => {
      if (window.scrollY > 40) {
        nav.classList.remove("is-transparent");
        nav.classList.add("is-solid");
      } else {
        nav.classList.add("is-transparent");
        nav.classList.remove("is-solid");
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  const mobileDrawer = document.getElementById("hm-mobile-drawer");
  document.getElementById("hm-mobile-open")?.addEventListener("click", () => mobileDrawer.classList.remove("hidden"));
  mobileDrawer?.querySelectorAll("[data-close-mobile]").forEach((el) =>
    el.addEventListener("click", () => mobileDrawer.classList.add("hidden"))
  );

  const searchOverlay = document.getElementById("hm-search-overlay");
  const searchInput = document.getElementById("hm-search-input");
  const searchResults = document.getElementById("hm-search-results");
  document.getElementById("hm-search-open")?.addEventListener("click", () => {
    searchOverlay.classList.remove("hidden");
    searchInput.focus();
  });
  document.getElementById("hm-search-close")?.addEventListener("click", () => searchOverlay.classList.add("hidden"));
  searchOverlay?.addEventListener("click", (e) => {
    if (e.target === searchOverlay) searchOverlay.classList.add("hidden");
  });

  document.getElementById("hm-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q) window.location.href = `/shop.html?search=${encodeURIComponent(q)}`;
  });

  let searchTimer = null;
  searchInput?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (q.length < 2) {
      searchResults.innerHTML = "";
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        const res = await api.products.list({ search: q, page_size: 4 });
        const items = res.data || [];
        if (!items.length) {
          searchResults.innerHTML = `<p class="text-xs text-[#9B8065] col-span-2">No handbags matched "${esc(q)}".</p>`;
          return;
        }
        searchResults.innerHTML = items
          .map(
            (p) => `
            <a href="/product.html?slug=${encodeURIComponent(p.slug)}" class="flex items-center gap-4 p-3 bg-white border border-[#E2D7C8] hover:border-[#75523B] transition-colors">
              <img src="${esc(p.primary_image)}" alt="${esc(p.title)}" class="w-16 h-20 object-cover bg-[#EFE8DD]" />
              <div>
                <p class="font-serif text-base text-[#29251F]">${esc(p.title)}</p>
                <p class="text-xs text-[#75523B] mt-0.5">${formatPKR(p.effective_price)}</p>
              </div>
            </a>
          `
          )
          .join("");
      } catch {
        searchResults.innerHTML = "";
      }
    }, 260);
  });

  const bagDrawer = document.getElementById("hm-bag-drawer");
  document.getElementById("hm-bag-open")?.addEventListener("click", () => {
    bagDrawer.classList.remove("hidden");
    renderMiniBag(currentCart);
  });
  bagDrawer?.querySelectorAll("[data-close-bag]").forEach((el) =>
    el.addEventListener("click", () => bagDrawer.classList.add("hidden"))
  );
}

export async function refreshHeaderState({ openCart = false, popBadge = false } = {}) {
  try {
    const me = await api.auth.me();
    currentUser = me.data?.user || null;
  } catch {
    currentUser = null;
  }

  const accLink = document.getElementById("hm-account-link");
  const accLabel = document.getElementById("hm-account-label");
  if (accLink) {
    if (currentUser) {
      accLink.href = "/account.html";
      if (accLabel) accLabel.textContent = currentUser.full_name.split(" ")[0];
    } else {
      accLink.href = "/login.html";
      if (accLabel) accLabel.textContent = "";
    }
  }

  try {
    const cartRes = await api.cart.get();
    currentCart = cartRes.data;
    const badge = document.getElementById("hm-bag-count");
    if (badge) {
      badge.textContent = String(currentCart?.item_count || 0);
      if (popBadge) {
        badge.classList.remove("hm-badge-pop");
        void badge.offsetWidth;
        badge.classList.add("hm-badge-pop");
      }
    }
    renderMiniBag(currentCart);
    if (openCart) {
      document.getElementById("hm-bag-drawer")?.classList.remove("hidden");
    }
  } catch {
    // Cart API unavailable
  }

  if (currentUser) {
    try {
      const wl = await api.wishlist.list();
      const count = (wl.data || []).length;
      const wlBadge = document.getElementById("hm-wishlist-count");
      if (wlBadge) {
        wlBadge.textContent = String(count);
        wlBadge.classList.toggle("hidden", count === 0);
      }
    } catch {
      // ignore
    }
  }
}

function renderMiniBag(cart) {
  const itemsEl = document.getElementById("hm-bag-items");
  const footerEl = document.getElementById("hm-bag-footer");
  if (!itemsEl || !footerEl) return;

  const items = cart?.items || [];
  if (!items.length) {
    itemsEl.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center py-16">
        <p class="font-serif text-2xl text-[#29251F] mb-2">Your bag is empty</p>
        <p class="text-xs text-[#9B8065] mb-6 max-w-xs">Explore architectural totes, sculpted shoulder bags, and evening pieces.</p>
        <a href="/shop.html" class="hm-btn-primary">Explore Collection</a>
      </div>
    `;
    footerEl.innerHTML = "";
    return;
  }

  itemsEl.innerHTML = items
    .map(
      (i) => `
      <div class="flex gap-4 pb-5 border-b border-[#E2D7C8]/70">
        <img src="${esc(i.image_url)}" alt="${esc(i.product_title)}" class="w-20 h-24 object-cover bg-[#EFE8DD] shrink-0" />
        <div class="flex-1 min-w-0">
          <p class="font-serif text-base text-[#29251F] truncate">${esc(i.product_title)}</p>
          <p class="text-[11px] text-[#9B8065] uppercase tracking-[0.14em] mt-0.5">${esc(i.color_name)} · ${esc(i.size)}</p>
          <p class="text-xs font-medium text-[#75523B] mt-2">${formatPKR(i.line_total)}</p>
          <div class="flex items-center justify-between mt-3">
            <div class="inline-flex items-center border border-[#D8C7B1]">
              <button type="button" data-mini-qty="${i.id}" data-next="${i.quantity - 1}" class="px-2.5 py-1 text-xs hover:bg-[#EAE1D5]">−</button>
              <span class="px-3 text-xs">${i.quantity}</span>
              <button type="button" data-mini-qty="${i.id}" data-next="${i.quantity + 1}" class="px-2.5 py-1 text-xs hover:bg-[#EAE1D5]">+</button>
            </div>
            <button type="button" data-mini-remove="${i.id}" class="text-[11px] uppercase tracking-[0.14em] text-[#9B8065] hover:text-[#75523B]">Remove</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  footerEl.innerHTML = `
    <div class="flex items-center justify-between text-sm">
      <span class="uppercase tracking-[0.18em] text-xs text-[#9B8065]">Subtotal</span>
      <span class="font-medium text-[#29251F]">${formatPKR(cart.subtotal)}</span>
    </div>
    <p class="text-[11px] text-[#9B8065]">Shipping and coupon codes calculated at checkout. Cash on Delivery available nationwide.</p>
    <div class="grid grid-cols-2 gap-3 pt-1">
      <a href="/cart.html" class="hm-btn-secondary text-center">View Bag</a>
      <a href="/checkout.html" class="hm-btn-primary text-center">Checkout</a>
    </div>
  `;

  itemsEl.querySelectorAll("[data-mini-qty]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.cart.updateItem(Number(btn.dataset.miniQty), Number(btn.dataset.next));
        await refreshHeaderState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  itemsEl.querySelectorAll("[data-mini-remove]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.cart.removeItem(Number(btn.dataset.miniRemove));
        await refreshHeaderState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}
