import { api } from "../api.js";
import { adminApi } from "./admin-api.js";
import { initAdminShell } from "./admin-layout.js";
import { esc, formatDate, getQueryParam, showToast } from "../utils.js";

export function initAdminLogin() {
  const form = document.getElementById("admin-login-form");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
      const res = await api.auth.login({
        email: form.email.value.trim(),
        password: form.password.value,
      });
      const user = res.data?.user;
      const allowed =
        user &&
        (user.roles.includes("super_admin") ||
          user.roles.includes("store_manager") ||
          user.roles.includes("order_manager"));
      if (!allowed) {
        await api.auth.logout();
        throw new Error("This account does not have Admin Dashboard privileges.");
      }
      window.location.href = getQueryParam("next") || "/admin/index.html";
    } catch (err) {
      showToast(err.message, "error");
      btn.disabled = false;
    }
  });
}

export async function initAdminCms() {
  await initAdminShell("cms", "Homepage CMS");
  const form = document.getElementById("cms-form");
  const res = await adminApi.settings.list();
  const cms = res.data?.homepage_cms?.value || {};
  Object.entries(cms).forEach(([k, v]) => {
    if (form.elements[k]) form.elements[k].value = v || "";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = {};
    new FormData(form).forEach((v, k) => (value[k] = String(v).trim()));
    try {
      await adminApi.settings.update("homepage_cms", { value, category: "cms", is_public: true });
      showToast("Homepage CMS content published.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

export async function initAdminNewsletter() {
  await initAdminShell("newsletter", "Newsletter Subscribers");
  const tbody = document.getElementById("newsletter-tbody");
  const load = async () => {
    const res = await adminApi.newsletter.list();
    const rows = res.data || [];
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (s) => `
            <tr class="border-b border-[#E2D7C8]/70 text-xs">
              <td class="p-4 font-medium">${esc(s.email)}</td>
              <td class="p-4">${esc(s.full_name || "—")}</td>
              <td class="p-4 uppercase text-[#9B8065]">${esc(s.source)}</td>
              <td class="p-4 text-[#9B8065]">${formatDate(s.created_at)}</td>
              <td class="p-4 text-right"><button type="button" data-del-sub="${s.id}" class="underline text-[#7D2B22]">Remove</button></td>
            </tr>
          `
          )
          .join("")
      : `<tr><td colspan="5" class="p-8 text-center text-xs text-[#9B8065]">No newsletter subscribers yet.</td></tr>`;
    tbody.querySelectorAll("[data-del-sub]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.newsletter.remove(Number(btn.dataset.delSub));
        showToast("Subscriber removed.");
        await load();
      })
    );
  };
  await load();
}

export async function initAdminUsers() {
  await initAdminShell("users", "Admin Users & Roles");
  const tbody = document.getElementById("admin-users-tbody");
  const form = document.getElementById("admin-user-form");
  const auditEl = document.getElementById("audit-logs-list");

  const load = async () => {
    try {
      const [res, auditRes] = await Promise.all([adminApi.users.list(), adminApi.users.auditLogs()]);
      const users = res.data.users || [];
      tbody.innerHTML = users
        .map(
          (u) => `
          <tr class="border-b border-[#E2D7C8]/70 text-xs">
            <td class="p-4 font-medium">${esc(u.full_name)}</td>
            <td class="p-4">${esc(u.email)}</td>
            <td class="p-4">
              <select data-role-select="${u.id}" class="hm-input text-xs py-1.5">
                ${["super_admin", "store_manager", "order_manager", "customer"]
                  .map((r) => `<option value="${r}" ${u.roles.includes(r) ? "selected" : ""}>${r.replace(/_/g, " ")}</option>`)
                  .join("")}
              </select>
            </td>
            <td class="p-4 text-right"><button type="button" data-save-role="${u.id}" class="hm-btn-secondary px-3 py-1.5 text-[10px]">Update Role</button></td>
          </tr>
        `
        )
        .join("");

      tbody.querySelectorAll("[data-save-role]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const id = Number(btn.dataset.saveRole);
          const role_name = tbody.querySelector(`[data-role-select='${id}']`).value;
          await adminApi.users.updateRole(id, { role_name });
          showToast("Role updated.", "success");
          await load();
        })
      );

      if (auditEl) {
        auditEl.innerHTML = (auditRes.data || [])
          .slice(0, 15)
          .map(
            (a) => `
            <div class="py-2.5 border-b border-[#E2D7C8]/60 text-xs flex justify-between gap-4">
              <span><strong>${esc(a.action)}</strong> · ${esc(a.entity_type)} #${esc(a.entity_id || "")}</span>
              <span class="text-[#9B8065]">${formatDate(a.created_at)}</span>
            </div>
          `
          )
          .join("");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await adminApi.users.create({
        full_name: form.full_name.value.trim(),
        email: form.email.value.trim(),
        password: form.password.value,
        role_name: form.role_name.value,
      });
      showToast("Admin user created.", "success");
      form.reset();
      await load();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  await load();
}

export async function initAdminSettings() {
  await initAdminShell("settings", "Store Settings");
  const form = document.getElementById("settings-form");
  const res = await adminApi.settings.list();
  const profile = res.data?.store_profile?.value || {};
  Object.entries(profile).forEach(([k, v]) => {
    const field = form.elements[k];
    if (!field) return;
    if (field.type === "checkbox") field.checked = Boolean(v);
    else field.value = v ?? "";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = {
      brand_name: form.brand_name.value.trim(),
      tagline: form.tagline.value.trim(),
      currency: form.currency.value.trim(),
      country: form.country.value.trim(),
      support_email: form.support_email.value.trim(),
      support_phone: form.support_phone.value.trim(),
      atelier_address: form.atelier_address.value.trim(),
      tax_rate_percent: Number(form.tax_rate_percent.value || 0),
      cod_enabled: form.cod_enabled.checked,
      bank_transfer_enabled: form.bank_transfer_enabled.checked,
      bank_transfer_instructions: form.bank_transfer_instructions.value.trim(),
    };
    try {
      await adminApi.settings.update("store_profile", { value, category: "general", is_public: true });
      showToast("Store settings saved.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
