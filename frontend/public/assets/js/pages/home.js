import { api } from "../api.js";
import { animateRevealBatch, initAnimations } from "../animations.js";
import { bindProductCardEvents, renderProductCard } from "../components.js";
import { getPublicSettings, initStorefrontLayout } from "../layout.js";
import { esc, renderStars, showToast } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout({ transparentHero: true });
  applyCmsContent();
  initAnimations();

  let wishlistIds = new Set();
  try {
    const wl = await api.wishlist.list();
    wishlistIds = new Set((wl.data || []).map((i) => i.product_id));
  } catch {
    // Guest visitor
  }

  await Promise.all([
    loadFeaturedCollections(),
    loadBestSellers(wishlistIds),
    loadNewArrivals(wishlistIds),
    loadVerifiedReviews(),
  ]);

  bindNewsletterForm();
});

function applyCmsContent() {
  const cms = getPublicSettings().homepage_cms || {};
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el && val) el.textContent = val;
  };
  const setImg = (id, val) => {
    const el = document.getElementById(id);
    if (el && val) el.src = val;
  };
  setTxt("hero-eyebrow", cms.hero_eyebrow);
  setTxt("hero-headline", cms.hero_headline);
  setTxt("hero-subtext", cms.hero_subtext);
  setImg("hero-image", cms.hero_image_url);
  setTxt("story-eyebrow", cms.story_eyebrow);
  setTxt("story-headline", cms.story_headline);
  setTxt("story-body", cms.story_body);
  setImg("story-image", cms.story_image_url);
  setTxt("campaign-eyebrow", cms.campaign_eyebrow);
  setTxt("campaign-headline", cms.campaign_headline);
  setTxt("campaign-subtext", cms.campaign_subtext);
  setImg("campaign-image", cms.campaign_image_url);
}

async function loadFeaturedCollections() {
  const host = document.getElementById("featured-collections-grid");
  if (!host) return;
  try {
    const res = await api.categories.list();
    const cats = (res.data || []).slice(0, 5);
    host.innerHTML = cats
      .map(
        (c, idx) => `
        <a
          href="/shop.html?category=${encodeURIComponent(c.slug)}"
          data-stagger-item
          class="group relative overflow-hidden bg-[#EFE8DD] ${idx === 0 ? "md:col-span-2 md:row-span-2 aspect-[4/5] md:aspect-auto md:min-h-[540px]" : "aspect-[4/5]"}"
        >
          <img
            src="${esc(c.image_url)}"
            alt="${esc(c.name)}"
            loading="lazy"
            class="w-full h-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-105"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-[#1D1A15]/75 via-[#1D1A15]/15 to-transparent flex flex-col justify-end p-7">
            <span class="text-[10px] uppercase tracking-[0.26em] text-[#D8C7B1] mb-1.5">${c.product_count} Piece${c.product_count === 1 ? "" : "s"}</span>
            <h3 class="font-serif text-2xl sm:text-3xl text-white font-normal">${esc(c.name)}</h3>
            <span class="mt-3 inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/85 group-hover:text-[#D8C7B1] transition-colors">
              Discover <span aria-hidden="true">&rarr;</span>
            </span>
          </div>
        </a>
      `
      )
      .join("");
    animateRevealBatch(host);
  } catch {
    host.innerHTML = `<p class="text-sm text-[#9B8065] col-span-full">Collections are currently loading. Please refresh shortly.</p>`;
  }
}

async function loadBestSellers(wishlistIds) {
  const host = document.getElementById("best-sellers-grid");
  if (!host) return;
  try {
    const res = await api.products.list({ best_seller: true, sort: "popularity", page_size: 4 });
    const items = res.data || [];
    if (!items.length) {
      host.innerHTML = `<p class="text-sm text-[#9B8065] col-span-full text-center py-8">No best sellers published yet.</p>`;
      return;
    }
    host.innerHTML = items.map((p) => renderProductCard(p, wishlistIds)).join("");
    bindProductCardEvents(host);
    animateRevealBatch(host);
  } catch {
    host.innerHTML = `<p class="text-sm text-[#9B8065] col-span-full">Unable to load products right now.</p>`;
  }
}

async function loadNewArrivals(wishlistIds) {
  const track = document.getElementById("new-arrivals-track");
  if (!track) return;
  try {
    const res = await api.products.list({ new_arrival: true, sort: "newest", page_size: 8 });
    const items = res.data || [];
    if (!items.length) {
      track.innerHTML = `<p class="text-sm text-[#9B8065] py-8">New seasonal arrivals will appear here once published.</p>`;
      return;
    }
    track.innerHTML = items
      .map((p) => `<div class="shrink-0 w-[280px] sm:w-[310px] lg:w-[325px]">${renderProductCard(p, wishlistIds)}</div>`)
      .join("");
    bindProductCardEvents(track);

    document.getElementById("carousel-prev")?.addEventListener("click", () => {
      track.scrollBy({ left: -350, behavior: "smooth" });
    });
    document.getElementById("carousel-next")?.addEventListener("click", () => {
      track.scrollBy({ left: 350, behavior: "smooth" });
    });
  } catch {
    track.innerHTML = `<p class="text-sm text-[#9B8065]">Unable to load new arrivals.</p>`;
  }
}

async function loadVerifiedReviews() {
  const host = document.getElementById("home-reviews-grid");
  if (!host) return;
  try {
    const res = await api.reviews.list(null, 6);
    const reviews = res.data || [];
    if (!reviews.length) {
      host.innerHTML = `
        <div class="col-span-full bg-white/80 border border-[#E2D7C8] p-10 text-center">
          <p class="hm-eyebrow mb-2">Verified Client Impressions</p>
          <p class="font-serif text-2xl text-[#29251F] mb-3">Authentic Reviews Only</p>
          <p class="text-sm text-[#29251F]/70 max-w-xl mx-auto">
            HIMALAYAN publishes only genuine client reviews submitted after purchase and approved through our atelier moderation process. Share your impression from any handbag product page.
          </p>
        </div>
      `;
      return;
    }

    host.innerHTML = reviews
      .slice(0, 3)
      .map(
        (r) => `
        <article class="bg-white border border-[#E2D7C8] p-8 flex flex-col justify-between gap-6">
          <div>
            <div class="flex items-center justify-between gap-2 mb-4">
              ${renderStars(r.rating)}
              ${
                r.is_verified_purchase
                  ? '<span class="text-[10px] uppercase tracking-[0.18em] text-[#75523B] bg-[#F5F0E8] px-2.5 py-1">Verified Purchase</span>'
                  : ""
              }
            </div>
            ${r.title ? `<h3 class="font-serif text-xl text-[#29251F] mb-2">${esc(r.title)}</h3>` : ""}
            <p class="text-sm text-[#29251F]/80 leading-relaxed">"${esc(r.comment)}"</p>
            ${r.image_url ? `<img src="${esc(r.image_url)}" alt="Client photo" loading="lazy" class="mt-4 w-20 h-20 object-cover border border-[#E2D7C8]" />` : ""}
          </div>
          <div class="pt-4 border-t border-[#E2D7C8]/70 flex items-center justify-between text-xs text-[#9B8065]">
            <span class="font-medium text-[#29251F]">${esc(r.author_name)}</span>
            ${r.product_slug ? `<a href="/product.html?slug=${encodeURIComponent(r.product_slug)}" class="hover:text-[#75523B]">${esc(r.product_title)}</a>` : ""}
          </div>
        </article>
      `
      )
      .join("");
  } catch {
    host.innerHTML = "";
  }
}

function bindNewsletterForm() {
  const form = document.getElementById("home-newsletter-form");
  if (!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const emailInput = form.querySelector("input[name='email']");
    const btn = form.querySelector("button[type='submit']");
    const email = emailInput.value.trim();
    if (!email) return;
    btn.disabled = true;
    try {
      const res = await api.public.subscribeNewsletter(email, null, "homepage");
      showToast(res.message || "Welcome to the HIMALAYAN Private List.", "success");
      form.reset();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
}
