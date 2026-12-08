export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatPKR(amount) {
  const num = Number(amount || 0);
  return `PKR ${Math.round(num).toLocaleString("en-PK")}`;
}

export function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-PK", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function getQueryParam(key) {
  return new URLSearchParams(window.location.search).get(key);
}

export function setQueryParams(params) {
  const url = new URL(window.location.href);
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined || v === "") {
      url.searchParams.delete(k);
    } else {
      url.searchParams.set(k, String(v));
    }
  });
  window.history.replaceState({}, "", url.toString());
}

export function getCookie(name) {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function showToast(message, type = "info") {
  let stack = document.getElementById("hm-toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "hm-toast-stack";
    stack.className = "hm-toast-stack";
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }

  const palette = {
    success: "bg-[#29251F] text-[#F5F0E8] border-l-4 border-[#9B8065]",
    error: "bg-[#5C241B] text-[#FAF7F2] border-l-4 border-[#D8C7B1]",
    info: "bg-[#29251F] text-[#F5F0E8] border-l-4 border-[#D8C7B1]",
  };

  const toast = document.createElement("div");
  toast.className = `${palette[type] || palette.info} px-5 py-3.5 text-xs tracking-wider shadow-editorial flex items-center justify-between gap-4 transition-all duration-300`;
  toast.innerHTML = `<span>${esc(message)}</span><button type="button" aria-label="Dismiss" class="opacity-70 hover:opacity-100 text-sm">&times;</button>`;
  toast.querySelector("button").addEventListener("click", () => toast.remove());
  stack.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    window.setTimeout(() => toast.remove(), 300);
  }, 4200);
}

export function renderStars(rating) {
  const rounded = Math.round(Number(rating || 0));
  let html = '<span class="inline-flex items-center gap-0.5 text-[#9B8065]" aria-label="' + rounded + ' out of 5 stars">';
  for (let i = 1; i <= 5; i++) {
    html += `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="${i <= rounded ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.6"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  }
  html += "</span>";
  return html;
}

export function statusBadgeClass(status) {
  const map = {
    pending: "bg-[#EFE6D8] text-[#75523B]",
    confirmed: "bg-[#E3EBE4] text-[#2B5332]",
    processing: "bg-[#E5E9F2] text-[#2D406B]",
    shipped: "bg-[#E2ECEF] text-[#215463]",
    out_for_delivery: "bg-[#ECE3F0] text-[#553266]",
    delivered: "bg-[#DCEADF] text-[#1E4B28]",
    cancelled: "bg-[#F3E2DF] text-[#7D2B22]",
    returned: "bg-[#F2E9DB] text-[#7A541C]",
    refunded: "bg-[#E8E4DF] text-[#4C453D]",
    paid: "bg-[#DCEADF] text-[#1E4B28]",
    awaiting_verification: "bg-[#F2E9DB] text-[#7A541C]",
    failed: "bg-[#F3E2DF] text-[#7D2B22]",
  };
  return map[status] || "bg-[#EAE1D5] text-[#29251F]";
}
