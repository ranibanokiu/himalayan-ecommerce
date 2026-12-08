import { api } from "../api.js";
import { esc } from "../utils.js";

const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", href: "/admin/index.html", perm: "analytics.view" },
  { key: "products", label: "Products", href: "/admin/products.html", perm: "products.manage" },
  { key: "product-form", label: "Add Product", href: "/admin/product-form.html", perm: "products.manage" },
  { key: "categories", label: "Categories", href: "/admin/categories.html", perm: "categories.manage" },
  { key: "collections", label: "Collections", href: "/admin/collections.html", perm: "collections.manage" },
  { key: "inventory", label: "Inventory", href: "/admin/inventory.html", perm: "inventory.manage" },
  { key: "orders", label: "Orders & Returns", href: "/admin/orders.html", perm: "orders.manage" },
  { key: "customers", label: "Customers", href: "/admin/customers.html", perm: "customers.view" },
  { key: "reviews", label: "Reviews", href: "/admin/reviews.html", perm: "reviews.moderate" },
  { key: "coupons", label: "Coupons", href: "/admin/coupons.html", perm: "coupons.manage" },
  { key: "cms", label: "Homepage CMS", href: "/admin/homepage-cms.html", perm: "cms.manage" },
  { key: "newsletter", label: "Newsletter", href: "/admin/newsletter.html", perm: "newsletter.manage" },
  { key: "analytics", label: "Sales Analytics", href: "/admin/analytics.html", perm: "analytics.view" },
  { key: "users", label: "Admin Users & Roles", href: "/admin/users.html", perm: "users.manage" },
  { key: "settings", label: "Store Settings", href: "/admin/settings.html", perm: "settings.manage" },
];

export async function initAdminShell(activeKey, pageTitle) {
  let user = null;
  try {
    const res = await api.auth.me();
    user = res.data?.user;
  } catch {
    user = null;
  }

  const isStaff =
    user &&
    (user.roles.includes("super_admin") ||
      user.roles.includes("store_manager") ||
      user.roles.includes("order_manager") ||
      user.permissions.includes("admin.access"));

  if (!isStaff) {
    window.location.href = `/admin/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new Error("Admin access required");
  }

  const isSuper = user.roles.includes("super_admin");
  const visibleNav = NAV_ITEMS.filter((n) => isSuper || user.permissions.includes(n.perm));

  const sidebarSlot = document.getElementById("admin-sidebar-slot");
  const topbarSlot = document.getElementById("admin-topbar-slot");

  if (sidebarSlot) {
    sidebarSlot.innerHTML = `
      <aside id="admin-sidebar" class="fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#29251F] text-[#F5F0E8] flex flex-col justify-between shrink-0 -translate-x-full lg:translate-x-0 transition-transform duration-300">
        <div class="overflow-y-auto">
          <div class="px-6 py-6 border-b border-white/10">
            <a href="/admin/index.html" class="font-serif text-xl tracking-[0.28em] uppercase block">HIMALAYAN</a>
            <p class="text-[10px] uppercase tracking-[0.22em] text-[#D8C7B1] mt-1">Atelier Admin Suite</p>
          </div>
          <nav class="py-4">
            ${visibleNav
              .map(
                (item) => `
                <a href="${item.href}" class="admin-nav-link ${item.key === activeKey ? "is-active" : ""}">
                  <span>${esc(item.label)}</span>
                </a>
              `
              )
              .join("")}
          </nav>
        </div>
        <div class="p-5 border-t border-white/10 space-y-2 text-xs">
          <a href="/index.html" target="_blank" class="block text-[#D8C7B1] hover:text-white">View Live Storefront &rarr;</a>
          <button type="button" id="admin-logout-btn" class="text-[#F5F0E8]/70 hover:text-white">Sign Out</button>
        </div>
      </aside>
      <div id="admin-sidebar-backdrop" class="hidden fixed inset-0 z-30 bg-black/50 lg:hidden"></div>
    `;
  }

  if (topbarSlot) {
    topbarSlot.innerHTML = `
      <header class="bg-white border-b border-[#E2D7C8] px-6 py-4 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div class="flex items-center gap-4">
          <button type="button" id="admin-menu-toggle" class="lg:hidden border border-[#D8C7B1] px-3 py-1.5 text-xs uppercase tracking-wider">Menu</button>
          <div>
            <p class="text-[10px] uppercase tracking-[0.22em] text-[#9B8065]">HIMALAYAN Operations</p>
            <h1 class="font-serif text-2xl text-[#29251F]">${esc(pageTitle)}</h1>
          </div>
        </div>
        <div class="flex items-center gap-4 text-right">
          <div>
            <p class="text-xs font-medium text-[#29251F]">${esc(user.full_name)}</p>
            <p class="text-[10px] uppercase tracking-[0.16em] text-[#75523B]">${esc(user.roles.join(", ").replace(/_/g, " "))}</p>
          </div>
        </div>
      </header>
    `;
  }

  const sidebar = document.getElementById("admin-sidebar");
  const backdrop = document.getElementById("admin-sidebar-backdrop");
  document.getElementById("admin-menu-toggle")?.addEventListener("click", () => {
    sidebar?.classList.toggle("-translate-x-full");
    backdrop?.classList.toggle("hidden");
  });
  backdrop?.addEventListener("click", () => {
    sidebar?.classList.add("-translate-x-full");
    backdrop?.classList.add("hidden");
  });
  document.getElementById("admin-logout-btn")?.addEventListener("click", async () => {
    await api.auth.logout();
    window.location.href = "/admin/login.html";
  });

  return user;
}
