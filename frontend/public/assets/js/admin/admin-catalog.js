import { adminApi } from "./admin-api.js";
import { initAdminShell } from "./admin-layout.js";
import { esc, formatPKR, getQueryParam, showToast } from "../utils.js";

export async function initAdminProducts() {
  await initAdminShell("products", "Products Catalogue");
  const tbody = document.getElementById("products-tbody");
  const searchInput = document.getElementById("prod-search");

  const load = async () => {
    try {
      const res = await adminApi.products.list({ search: searchInput?.value.trim() || "" });
      const items = res.data || [];
      tbody.innerHTML = items.length
        ? items
            .map(
              (p) => `
              <tr class="border-b border-[#E2D7C8]/70 hover:bg-[#FAF7F2]">
                <td class="p-4 flex items-center gap-3">
                  <img src="${esc(p.primary_image)}" alt="" class="w-11 h-14 object-cover bg-[#EFE8DD]" />
                  <div>
                    <p class="font-medium text-sm">${esc(p.title)}</p>
                    <p class="text-[11px] text-[#9B8065]">${esc(p.sku)} · ${esc(p.category?.name || "")}</p>
                  </div>
                </td>
                <td class="p-4 text-sm">${formatPKR(p.effective_price)}</td>
                <td class="p-4 text-sm">${p.total_stock}</td>
                <td class="p-4">
                  <button type="button" data-toggle-pub="${p.id}" data-pub="${p.is_published}" class="hm-badge ${p.is_published ? "bg-[#DCEADF] text-[#1E4B28]" : "bg-[#EAE1D5] text-[#75523B]"}">
                    ${p.is_published ? "Published" : "Draft"}
                  </button>
                </td>
                <td class="p-4 text-right space-x-3 text-xs">
                  <a href="/admin/product-form.html?id=${p.id}" class="underline text-[#75523B]">Edit</a>
                  <button type="button" data-del-prod="${p.id}" class="underline text-[#7D2B22]">Archive</button>
                </td>
              </tr>
            `
            )
            .join("")
        : `<tr><td colspan="5" class="p-8 text-center text-xs text-[#9B8065]">No products found.</td></tr>`;

      tbody.querySelectorAll("[data-toggle-pub]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = Number(btn.dataset.togglePub);
          const next = btn.dataset.pub !== "true";
          await adminApi.products.update(id, { is_published: next });
          showToast(next ? "Product published." : "Product unpublished.", "success");
          await load();
        });
      });

      tbody.querySelectorAll("[data-del-prod]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!window.confirm("Archive this product?")) return;
          await adminApi.products.remove(Number(btn.dataset.delProd));
          showToast("Product archived.");
          await load();
        });
      });
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  searchInput?.addEventListener("input", load);
  await load();
}

export async function initAdminProductForm() {
  const editId = getQueryParam("id");
  await initAdminShell("product-form", editId ? "Edit Product" : "Add New Handbag");

  const [catRes, colRes] = await Promise.all([adminApi.categories.list(), adminApi.collections.list()]);
  const catSel = document.getElementById("pf-category");
  const colSel = document.getElementById("pf-collection");
  catSel.innerHTML = (catRes.data || []).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
  colSel.innerHTML = `<option value="">None</option>` + (colRes.data || []).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");

  const variantsHost = document.getElementById("pf-variants");
  const imagesHost = document.getElementById("pf-images");

  const addVariantRow = (v = {}) => {
    const row = document.createElement("div");
    row.className = "grid sm:grid-cols-6 gap-2 p-3 bg-[#FAF7F2] border border-[#E2D7C8] items-center variant-row";
    row.innerHTML = `
      <input type="hidden" name="v_id" value="${v.id || ""}" />
      <input name="v_sku" required placeholder="Variant SKU" value="${esc(v.sku || "")}" class="hm-input text-xs py-2" />
      <input name="v_color" required placeholder="Color Name" value="${esc(v.color_name || "Leather Brown")}" class="hm-input text-xs py-2" />
      <input name="v_hex" type="color" value="${esc(v.color_hex || "#75523B")}" class="h-9 w-full border border-[#D8C7B1] bg-white px-1" />
      <input name="v_size" placeholder="Size" value="${esc(v.size || "Standard")}" class="hm-input text-xs py-2" />
      <input name="v_stock" type="number" min="0" value="${v.stock_quantity ?? 10}" class="hm-input text-xs py-2" placeholder="Stock" />
      <button type="button" class="text-xs text-[#7D2B22] underline remove-row">Remove</button>
    `;
    row.querySelector(".remove-row").addEventListener("click", () => row.remove());
    variantsHost.appendChild(row);
  };

  const addImageRow = (img = {}) => {
    const row = document.createElement("div");
    row.className = "grid sm:grid-cols-4 gap-2 p-3 bg-[#FAF7F2] border border-[#E2D7C8] items-center image-row";
    row.innerHTML = `
      <input name="img_url" required placeholder="/uploads/... or /assets/images/..." value="${esc(img.url || "")}" class="hm-input text-xs py-2 sm:col-span-2" />
      <input name="img_alt" required placeholder="Alt description" value="${esc(img.alt_text || "HIMALAYAN Handbag")}" class="hm-input text-xs py-2" />
      <button type="button" class="text-xs text-[#7D2B22] underline remove-row">Remove</button>
    `;
    row.querySelector(".remove-row").addEventListener("click", () => row.remove());
    imagesHost.appendChild(row);
  };

  document.getElementById("add-variant-btn")?.addEventListener("click", () => addVariantRow());
  document.getElementById("add-image-btn")?.addEventListener("click", () => addImageRow());

  document.getElementById("media-upload-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await adminApi.upload(file);
      const url = res.data.url;
      if (url.endsWith(".glb") || url.endsWith(".gltf")) {
        document.querySelector("input[name='model_3d_url']").value = url;
        showToast("3D GLB/GLTF model uploaded and linked.", "success");
      } else {
        addImageRow({ url, alt_text: file.name });
        showToast("Image uploaded and added to gallery.", "success");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
    e.target.value = "";
  });

  const form = document.getElementById("product-form");
  if (editId) {
    const res = await adminApi.products.get(editId);
    const p = res.data;
    form.title.value = p.title;
    form.slug.value = p.slug;
    form.sku.value = p.sku;
    form.category_id.value = p.category?.id || "";
    form.collection_id.value = p.collection?.id || "";
    form.base_price.value = p.base_price;
    form.sale_price.value = p.sale_price || "";
    form.short_description.value = p.short_description || "";
    form.description.value = p.description;
    form.material.value = p.material || "";
    form.dimensions.value = p.dimensions || "";
    form.weight_grams.value = p.weight_grams || "";
    form.model_3d_url.value = p.model_3d_url || "";
    form.video_url.value = p.video_url || "";
    form.is_published.checked = p.is_published;
    form.is_best_seller.checked = p.is_best_seller;
    form.is_new_arrival.checked = p.is_new_arrival;
    (p.variants || []).forEach(addVariantRow);
    (p.images || []).forEach(addImageRow);
  } else {
    addVariantRow({ sku: "HML-NEW-01-BRN", color_name: "Leather Brown", color_hex: "#75523B", size: "Standard", stock_quantity: 10 });
    addImageRow({ url: "/assets/images/cat-tote.svg", alt_text: "HIMALAYAN Handbag Placeholder" });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const variants = [...variantsHost.querySelectorAll(".variant-row")].map((r) => ({
      id: r.querySelector("[name='v_id']").value ? Number(r.querySelector("[name='v_id']").value) : null,
      sku: r.querySelector("[name='v_sku']").value.trim(),
      color_name: r.querySelector("[name='v_color']").value.trim(),
      color_hex: r.querySelector("[name='v_hex']").value.trim(),
      size: r.querySelector("[name='v_size']").value.trim() || "Standard",
      stock_quantity: Number(r.querySelector("[name='v_stock']").value || 0),
    }));
    const images = [...imagesHost.querySelectorAll(".image-row")].map((r, idx) => ({
      url: r.querySelector("[name='img_url']").value.trim(),
      alt_text: r.querySelector("[name='img_alt']").value.trim(),
      is_primary: idx === 0,
      sort_order: idx,
    }));

    const payload = {
      title: form.title.value.trim(),
      slug: form.slug.value.trim().toLowerCase(),
      sku: form.sku.value.trim(),
      category_id: Number(form.category_id.value),
      collection_id: form.collection_id.value ? Number(form.collection_id.value) : null,
      base_price: Number(form.base_price.value),
      sale_price: form.sale_price.value ? Number(form.sale_price.value) : null,
      short_description: form.short_description.value.trim() || null,
      description: form.description.value.trim(),
      material: form.material.value.trim() || null,
      dimensions: form.dimensions.value.trim() || null,
      weight_grams: form.weight_grams.value ? Number(form.weight_grams.value) : null,
      model_3d_url: form.model_3d_url.value.trim() || null,
      video_url: form.video_url.value.trim() || null,
      is_published: form.is_published.checked,
      is_best_seller: form.is_best_seller.checked,
      is_new_arrival: form.is_new_arrival.checked,
      variants,
      images,
    };

    try {
      if (editId) {
        await adminApi.products.update(editId, payload);
        showToast("Product updated.", "success");
      } else {
        await adminApi.products.create(payload);
        showToast("Product created.", "success");
        window.location.href = "/admin/products.html";
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

export async function initAdminCategories() {
  await initAdminShell("categories", "Categories");
  const listEl = document.getElementById("categories-list");
  const form = document.getElementById("category-form");

  const load = async () => {
    const res = await adminApi.categories.list();
    listEl.innerHTML = (res.data || [])
      .map(
        (c) => `
        <tr class="border-b border-[#E2D7C8]/70">
          <td class="p-4 font-medium">${esc(c.name)}</td>
          <td class="p-4 text-xs text-[#9B8065]">${esc(c.slug)}</td>
          <td class="p-4 text-xs">${c.sort_order}</td>
          <td class="p-4 text-right"><button type="button" data-del-cat="${c.id}" class="text-xs underline text-[#7D2B22]">Archive</button></td>
        </tr>
      `
      )
      .join("");
    listEl.querySelectorAll("[data-del-cat]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.categories.remove(Number(btn.dataset.delCat));
        showToast("Category archived.");
        await load();
      })
    );
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await adminApi.categories.create({
        name: form.name.value.trim(),
        slug: form.slug.value.trim().toLowerCase(),
        description: form.description.value.trim() || null,
        image_url: form.image_url.value.trim() || "/assets/images/cat-tote.svg",
        sort_order: Number(form.sort_order.value || 0),
      });
      showToast("Category created.", "success");
      form.reset();
      await load();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  await load();
}

export async function initAdminCollections() {
  await initAdminShell("collections", "Collections");
  const listEl = document.getElementById("collections-list");
  const form = document.getElementById("collection-form");

  const load = async () => {
    const res = await adminApi.collections.list();
    listEl.innerHTML = (res.data || [])
      .map(
        (c) => `
        <tr class="border-b border-[#E2D7C8]/70">
          <td class="p-4 font-medium">${esc(c.name)}</td>
          <td class="p-4 text-xs text-[#9B8065]">${esc(c.slug)}</td>
          <td class="p-4 text-xs">${esc(c.tagline || "—")}</td>
          <td class="p-4 text-right"><button type="button" data-del-col="${c.id}" class="text-xs underline text-[#7D2B22]">Archive</button></td>
        </tr>
      `
      )
      .join("");
    listEl.querySelectorAll("[data-del-col]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await adminApi.collections.remove(Number(btn.dataset.delCol));
        showToast("Collection archived.");
        await load();
      })
    );
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await adminApi.collections.create({
        name: form.name.value.trim(),
        slug: form.slug.value.trim().toLowerCase(),
        tagline: form.tagline.value.trim() || null,
        description: form.description.value.trim() || null,
        hero_image_url: form.hero_image_url.value.trim() || "/assets/images/hero-editorial.svg",
        is_featured: form.is_featured.checked,
      });
      showToast("Collection created.", "success");
      form.reset();
      await load();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  await load();
}

export async function initAdminInventory() {
  await initAdminShell("inventory", "Inventory & Stock Ledger");
  const tbody = document.getElementById("inventory-tbody");
  const lowToggle = document.getElementById("inv-low-only");

  const load = async () => {
    const res = await adminApi.inventory.list(lowToggle?.checked);
    const rows = res.data || [];
    tbody.innerHTML = rows
      .map(
        (i) => `
        <tr class="border-b border-[#E2D7C8]/70">
          <td class="p-4">
            <p class="font-medium text-sm">${esc(i.product_title)}</p>
            <p class="text-xs text-[#9B8065]">${esc(i.sku)} · ${esc(i.color_name)} (${esc(i.size)})</p>
          </td>
          <td class="p-4 text-sm font-medium ${i.available_quantity <= i.low_stock_threshold ? "text-[#7D2B22]" : "text-[#2B5332]"}">${i.available_quantity}</td>
          <td class="p-4 text-xs text-[#9B8065]">${i.low_stock_threshold}</td>
          <td class="p-4 text-right">
            <div class="inline-flex items-center gap-2">
              <button type="button" data-adj="${i.id}" data-delta="5" class="border border-[#D8C7B1] px-2.5 py-1 text-xs hover:bg-[#29251F] hover:text-white">+5</button>
              <button type="button" data-adj="${i.id}" data-delta="-1" class="border border-[#D8C7B1] px-2.5 py-1 text-xs hover:bg-[#7D2B22] hover:text-white">−1</button>
              <button type="button" data-custom-adj="${i.id}" class="underline text-xs text-[#75523B]">Adjust</button>
            </div>
          </td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("[data-adj]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        try {
          await adminApi.inventory.adjust(Number(btn.dataset.adj), {
            delta: Number(btn.dataset.delta),
            reason: Number(btn.dataset.delta) > 0 ? "restock" : "manual_adjustment",
          });
          showToast("Stock updated.", "success");
          await load();
        } catch (err) {
          showToast(err.message, "error");
        }
      })
    );

    tbody.querySelectorAll("[data-custom-adj]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const val = window.prompt("Enter stock delta (e.g. +10 or -2):");
        if (!val || isNaN(Number(val))) return;
        try {
          await adminApi.inventory.adjust(Number(btn.dataset.customAdj), { delta: Number(val), reason: "manual_adjustment" });
          showToast("Stock adjusted.", "success");
          await load();
        } catch (err) {
          showToast(err.message, "error");
        }
      })
    );
  };

  lowToggle?.addEventListener("change", load);
  await load();
}
