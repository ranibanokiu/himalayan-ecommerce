import { prefersReducedMotion } from "./utils.js";

/**
 * Strategic GSAP animations for HIMALAYAN.
 * Gracefully degrades if GSAP fails to load or user prefers reduced motion.
 */
export function initAnimations() {
  initScrollProgress();
  initPageTransitions();

  if (prefersReducedMotion()) {
    document.querySelectorAll("[data-reveal]").forEach((el) => {
      el.style.opacity = "1";
      el.style.transform = "none";
    });
    return;
  }

  initMagneticButtons();

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  if (!gsap) return;

  if (ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  // Hero editorial staggered reveal
  const heroItems = document.querySelectorAll("[data-hero-reveal]");
  if (heroItems.length) {
    gsap.fromTo(
      heroItems,
      { y: 28, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 1.05,
        stagger: 0.14,
        ease: "power3.out",
        clearProps: "transform",
      }
    );
  }

  // Scroll-triggered reveals
  document.querySelectorAll("[data-reveal]").forEach((el) => {
    const delay = parseFloat(el.dataset.delay || "0");
    if (ScrollTrigger) {
      gsap.fromTo(
        el,
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.85,
          delay,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true,
          },
        }
      );
    }
  });

  // Subtle editorial parallax
  if (ScrollTrigger) {
    document.querySelectorAll("[data-parallax]").forEach((el) => {
      const speed = parseFloat(el.dataset.parallax || "18");
      gsap.to(el, {
        yPercent: speed * 0.6,
        ease: "none",
        scrollTrigger: {
          trigger: el.parentElement || el,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      });
    });
  }
}

export function animateRevealBatch(container) {
  if (prefersReducedMotion() || !window.gsap || !container) return;
  const items = container.querySelectorAll(".hm-product-card, [data-stagger-item]");
  if (!items.length) return;
  window.gsap.fromTo(
    items,
    { y: 22, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.7, stagger: 0.07, ease: "power2.out", clearProps: "transform" }
  );
}

function initScrollProgress() {
  let bar = document.getElementById("hm-scroll-progress");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "hm-scroll-progress";
    bar.className = "hm-scroll-progress";
    document.body.appendChild(bar);
  }
  const update = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const pct = scrollable > 0 ? Math.min(100, (window.scrollY / scrollable) * 100) : 0;
    bar.style.width = `${pct}%`;
  };
  window.addEventListener("scroll", update, { passive: true });
  update();
}

function initMagneticButtons() {
  if (window.innerWidth < 1024) return;
  document.querySelectorAll("[data-magnetic]").forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.16;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "translate3d(0, 0, 0)";
    });
  });
}

function initPageTransitions() {
  if (prefersReducedMotion()) return;
  let curtain = document.getElementById("hm-page-curtain");
  if (!curtain) {
    curtain = document.createElement("div");
    curtain.id = "hm-page-curtain";
    curtain.className = "hm-page-curtain";
    document.body.appendChild(curtain);
  }
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href");
    if (
      !href ||
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      link.target === "_blank" ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey
    ) {
      return;
    }
    const targetUrl = new URL(href, window.location.origin);
    if (targetUrl.origin !== window.location.origin) return;
    if (targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search) return;

    e.preventDefault();
    curtain.classList.add("is-active");
    window.setTimeout(() => {
      window.location.href = targetUrl.href;
    }, 180);
  });
}
