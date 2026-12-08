import { request } from "../api.js";

export const adminApi = {
  analytics: () => request("/analytics/dashboard"),
  upload: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return request("/admin/uploads", { method: "POST", body: fd, isFormData: true });
  },
  products: {
    list: (params = {}) => {
      const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined));
      return request(`/admin/products${qs.toString() ? `?${qs}` : ""}`);
    },
    get: (id) => request(`/admin/products/${id}`),
    create: (payload) => request("/admin/products", { method: "POST", body: payload }),
    update: (id, payload) => request(`/admin/products/${id}`, { method: "PUT", body: payload }),
    remove: (id) => request(`/admin/products/${id}`, { method: "DELETE" }),
  },
  categories: {
    list: () => request("/admin/categories"),
    create: (payload) => request("/admin/categories", { method: "POST", body: payload }),
    update: (id, payload) => request(`/admin/categories/${id}`, { method: "PUT", body: payload }),
    remove: (id) => request(`/admin/categories/${id}`, { method: "DELETE" }),
  },
  collections: {
    list: () => request("/admin/collections"),
    create: (payload) => request("/admin/collections", { method: "POST", body: payload }),
    update: (id, payload) => request(`/admin/collections/${id}`, { method: "PUT", body: payload }),
    remove: (id) => request(`/admin/collections/${id}`, { method: "DELETE" }),
  },
  inventory: {
    list: (lowOnly = false) => request(`/admin/inventory${lowOnly ? "?low_only=true" : ""}`),
    adjust: (id, payload) => request(`/admin/inventory/${id}/adjust`, { method: "POST", body: payload }),
  },
  orders: {
    list: (params = {}) => {
      const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined));
      return request(`/admin/orders${qs.toString() ? `?${qs}` : ""}`);
    },
    update: (id, payload) => request(`/admin/orders/${id}`, { method: "PATCH", body: payload }),
  },
  returns: {
    list: () => request("/admin/returns"),
    update: (id, payload) => request(`/admin/returns/${id}`, { method: "PATCH", body: payload }),
  },
  customers: {
    list: (search = "") => request(`/admin/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  },
  reviews: {
    list: () => request("/admin/reviews"),
    moderate: (id, isApproved) => request(`/admin/reviews/${id}?is_approved=${isApproved}`, { method: "PATCH" }),
    remove: (id) => request(`/admin/reviews/${id}`, { method: "DELETE" }),
  },
  coupons: {
    list: () => request("/admin/coupons"),
    create: (payload) => request("/admin/coupons", { method: "POST", body: payload }),
    update: (id, payload) => request(`/admin/coupons/${id}`, { method: "PUT", body: payload }),
    remove: (id) => request(`/admin/coupons/${id}`, { method: "DELETE" }),
  },
  newsletter: {
    list: () => request("/admin/newsletter"),
    remove: (id) => request(`/admin/newsletter/${id}`, { method: "DELETE" }),
  },
  settings: {
    list: () => request("/admin/settings"),
    update: (key, payload) => request(`/admin/settings/${encodeURIComponent(key)}`, { method: "PUT", body: payload }),
  },
  users: {
    list: () => request("/admin/users"),
    create: (payload) => request("/admin/users", { method: "POST", body: payload }),
    updateRole: (id, payload) => request(`/admin/users/${id}/role`, { method: "PATCH", body: payload }),
    auditLogs: () => request("/admin/audit-logs"),
  },
};
