import { CONFIG } from "./config.js";
import { getCookie } from "./utils.js";

function getCartSessionToken() {
  let token = localStorage.getItem(CONFIG.CART_SESSION_KEY);
  if (!token) {
    token = (crypto.randomUUID ? crypto.randomUUID() : `hm_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(CONFIG.CART_SESSION_KEY, token);
  }
  return token;
}

export async function request(path, options = {}) {
  const { method = "GET", body = null, isFormData = false, headers = {} } = options;
  const finalHeaders = {
    Accept: "application/json",
    "X-Cart-Session": getCartSessionToken(),
    ...headers,
  };

  if (body && !isFormData) {
    finalHeaders["Content-Type"] = "application/json";
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    const csrf = getCookie(CONFIG.CSRF_COOKIE);
    if (csrf) {
      finalHeaders["X-CSRF-Token"] = csrf;
    }
  }

  const res = await fetch(`${CONFIG.API_BASE}${path}`, {
    method,
    credentials: "include",
    headers: finalHeaders,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  let data = null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    const err = new Error((data && data.message) || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data && data.error_code;
    err.details = data && data.details;
    throw err;
  }

  if (data && data.data && data.data.session_token) {
    localStorage.setItem(CONFIG.CART_SESSION_KEY, data.data.session_token);
  }
  return data;
}

export const api = {
  getCartSessionToken,
  auth: {
    me: () => request("/auth/me"),
    register: (payload) => request("/auth/register", { method: "POST", body: { ...payload, guest_cart_token: getCartSessionToken() } }),
    login: (payload) => request("/auth/login", { method: "POST", body: { ...payload, guest_cart_token: getCartSessionToken() } }),
    logout: () => request("/auth/logout", { method: "POST" }),
    changePassword: (payload) => request("/auth/change-password", { method: "POST", body: payload }),
    forgotPassword: (email) => request("/auth/forgot-password", { method: "POST", body: { email } }),
    resetPassword: (payload) => request("/auth/reset-password", { method: "POST", body: payload }),
  },
  users: {
    profile: () => request("/users/profile"),
    updateProfile: (payload) => request("/users/profile", { method: "PATCH", body: payload }),
    addresses: () => request("/users/addresses"),
    addAddress: (payload) => request("/users/addresses", { method: "POST", body: payload }),
    updateAddress: (id, payload) => request(`/users/addresses/${id}`, { method: "PATCH", body: payload }),
    deleteAddress: (id) => request(`/users/addresses/${id}`, { method: "DELETE" }),
    notifications: () => request("/users/notifications"),
  },
  products: {
    list: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== null && v !== undefined && v !== "") qs.set(k, String(v));
      });
      const query = qs.toString() ? `?${qs.toString()}` : "";
      return request(`/products${query}`);
    },
    detail: (slugOrId) => request(`/products/${encodeURIComponent(slugOrId)}`),
  },
  categories: {
    list: () => request("/categories"),
  },
  collections: {
    list: () => request("/collections"),
  },
  cart: {
    get: () => request("/cart"),
    addItem: (product_id, variant_id, quantity = 1) =>
      request("/cart/items", { method: "POST", body: { product_id, variant_id, quantity } }),
    updateItem: (itemId, quantity) =>
      request(`/cart/items/${itemId}`, { method: "PATCH", body: { quantity } }),
    removeItem: (itemId) => request(`/cart/items/${itemId}`, { method: "DELETE" }),
    applyCoupon: (code) => request("/cart/coupon", { method: "POST", body: { code } }),
    removeCoupon: () => request("/cart/coupon", { method: "DELETE" }),
    selectShipping: (shipping_method_id) =>
      request("/cart/shipping", { method: "POST", body: { shipping_method_id } }),
  },
  wishlist: {
    list: () => request("/wishlist"),
    add: (product_id, variant_id = null) => request("/wishlist", { method: "POST", body: { product_id, variant_id } }),
    remove: (product_id) => request(`/wishlist/${product_id}`, { method: "DELETE" }),
  },
  orders: {
    create: (payload) => request("/orders", { method: "POST", body: payload }),
    list: () => request("/orders"),
    detail: (orderNumber) => request(`/orders/${encodeURIComponent(orderNumber)}`),
    track: (order_number, email) => request("/orders/track", { method: "POST", body: { order_number, email } }),
    cancel: (orderNumber) => request(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { method: "POST" }),
  },
  payments: {
    methods: () => request("/payments/methods"),
    submitBankTransfer: (order_number, transaction_reference) =>
      request("/payments/bank-transfer/reference", { method: "POST", body: { order_number, transaction_reference } }),
  },
  reviews: {
    list: (productId = null, limit = 12) =>
      request(`/reviews?limit=${limit}${productId ? `&product_id=${productId}` : ""}`),
    create: (payload) => request("/reviews", { method: "POST", body: payload }),
  },
  returns: {
    list: () => request("/returns"),
    create: (payload) => request("/returns", { method: "POST", body: payload }),
  },
  public: {
    shippingMethods: () => request("/public/shipping-methods"),
    settings: () => request("/public/settings"),
    subscribeNewsletter: (email, full_name = null, source = "website") =>
      request("/public/newsletter", { method: "POST", body: { email, full_name, source } }),
    submitContact: (payload) => request("/public/contact", { method: "POST", body: payload }),
  },
};
