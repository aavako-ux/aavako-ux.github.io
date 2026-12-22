(function () {
  "use strict";

  /* ======================================================================
     ПОЛИРА — клиентская логика магазина для Казахстана
     Полимеры СИБУР / Ставролен / ИЗП, совместимые мастербатчи, корзина, заявки
     ====================================================================== */

  const STEP = 25;
  const MIN_QTY = 25;
  const MAX_QTY = 100000;
  const CART_KEY = "polira_cart_kz_v2";
  const CATEGORY_LABELS = { polymer: "Полимеры", masterbatch: "Мастербатчи" };
  const CURRENCY = "₸";
  const PHONE_DISPLAY = "+7 (727) 350-12-34";
  const PHONE_HREF = "tel:+77273501234";
  const ORDER_EMAIL = "info@polira.kz";
  /* GitHub Pages — статический хостинг. В статической сборке флаг задан явно;
     на github.io режим включается автоматически. Локальный сервер работает с API. */
  const STATIC_MODE = window.POLIRA_STATIC_MODE === true
    || window.location.protocol === "file:"
    || /\.github\.io$/i.test(window.location.hostname);
  const SOURCE_CATEGORY = {
    sibur: "polymer",
    stavrolen: "polymer",
    izp: "polymer",
    vietnam: "masterbatch",
    uzbekistan: "masterbatch",
    russia: "masterbatch"
  };
  const numberFormat = new Intl.NumberFormat("ru-RU");

  const state = {
    products: [],
    productMap: new Map(),
    category: "all",
    source: "all",
    industry: "all",
    query: "",
    sort: "popular",
    visible: 8,
    cart: [],
    labColor: "mb-y1023",
    solution: "packaging",
    modalProductId: null,
    checkoutCompleted: false,
    staticDraftText: "",
    ready: false
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function formatNumber(value) {
    return numberFormat.format(Math.round(Number(value) || 0));
  }

  function icon(name, className) {
    return `<svg class="${className || "icon"}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function normalizeQty(value) {
    let qty = Number(String(value).replace(",", ".").replace(/\s/g, ""));
    if (!Number.isFinite(qty)) return MIN_QTY;
    qty = Math.round(qty / STEP) * STEP;
    return Math.min(MAX_QTY, Math.max(MIN_QTY, qty));
  }

  function getPageSize() {
    const width = window.innerWidth;
    if (width >= 1320) return 8;
    if (width > 900) return 9;
    if (width > 680) return 8;
    return 6;
  }

  /* ======================================================================
     Генеративная графика: глянцевые гранулы
     ====================================================================== */

  let artUid = 0;

  function mixHex(a, b, amount) {
    const parse = (hex) => {
      const clean = hex.replace("#", "");
      return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
    };
    const first = parse(a);
    const second = parse(b);
    return "#" + first.map((channel, index) => {
      const mixed = Math.round(channel + (second[index] - channel) * amount);
      return Math.min(255, Math.max(0, mixed)).toString(16).padStart(2, "0");
    }).join("");
  }

  const PILE_SHAPES = [
    { x: 156, y: 76, rx: 42, ry: 25, rot: -16, tone: 1 },
    { x: 207, y: 82, rx: 38, ry: 23, rot: 17, tone: 0 },
    { x: 113, y: 97, rx: 36, ry: 22, rot: -31, tone: 2 },
    { x: 247, y: 103, rx: 32, ry: 20, rot: 34, tone: 1 },
    { x: 175, y: 107, rx: 46, ry: 27, rot: 6, tone: 0 },
    { x: 222, y: 125, rx: 41, ry: 25, rot: -14, tone: 2 },
    { x: 84, y: 131, rx: 30, ry: 19, rot: -12, tone: 0 },
    { x: 132, y: 136, rx: 43, ry: 26, rot: 22, tone: 1 },
    { x: 273, y: 135, rx: 28, ry: 17, rot: 24, tone: 2 },
    { x: 181, y: 148, rx: 47, ry: 28, rot: -8, tone: 0 },
    { x: 239, y: 157, rx: 39, ry: 24, rot: 39, tone: 1 },
    { x: 102, y: 162, rx: 36, ry: 23, rot: 12, tone: 2 },
    { x: 149, y: 173, rx: 44, ry: 26, rot: -22, tone: 0 },
    { x: 203, y: 176, rx: 42, ry: 25, rot: 26, tone: 2 },
    { x: 263, y: 171, rx: 32, ry: 20, rot: -13, tone: 1 },
    { x: 70, y: 161, rx: 24, ry: 15, rot: -28, tone: 1 },
    { x: 295, y: 112, rx: 18, ry: 11, rot: 43, tone: 0 },
    { x: 303, y: 164, rx: 17, ry: 10, rot: -9, tone: 2 },
    { x: 53, y: 113, rx: 16, ry: 10, rot: 28, tone: 1 },
    { x: 120, y: 68, rx: 20, ry: 12, rot: 14, tone: 1 }
  ];

  function pelletPileSVG(product) {
    const uid = `pl${++artUid}`;
    const [light, base, dark] = product.art.pellets;
    const tones = [
      [light, base, dark],
      [light, mixHex(light, base, 0.62), base],
      [mixHex(light, base, 0.24), mixHex(base, dark, 0.18), dark]
    ];

    let defs = "<defs>";
    tones.forEach((tone, index) => {
      defs += `<radialGradient id="${uid}t${index}" cx="35%" cy="28%" r="76%"><stop offset="0" stop-color="${tone[0]}"/><stop offset=".47" stop-color="${tone[1]}"/><stop offset="1" stop-color="${tone[2]}"/></radialGradient>`;
    });
    defs += `<radialGradient id="${uid}g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffffff" stop-opacity=".92"/><stop offset=".55" stop-color="#ffffff" stop-opacity=".32"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`;
    defs += `<filter id="${uid}s" x="-40%" y="-80%" width="180%" height="260%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.4"/></filter></defs>`;

    const shapes = PILE_SHAPES.map((shape) => {
      const { x, y, rx, ry, rot, tone } = shape;
      return `<g transform="translate(${x} ${y}) rotate(${rot})">` +
        `<ellipse cx="${(rx * 0.06).toFixed(1)}" cy="${(ry * 0.7).toFixed(1)}" rx="${(rx * 1.02).toFixed(1)}" ry="${(ry * 0.82).toFixed(1)}" fill="#07110c" opacity=".3" filter="url(#${uid}s)"/>` +
        `<ellipse rx="${rx}" ry="${ry}" fill="url(#${uid}t${tone})"/>` +
        `<ellipse cx="${(-rx * 0.13).toFixed(1)}" cy="${(-ry * 0.29).toFixed(1)}" rx="${(rx * 0.56).toFixed(1)}" ry="${(ry * 0.38).toFixed(1)}" fill="url(#${uid}g)" opacity=".72"/>` +
        `<ellipse cx="${(-rx * 0.24).toFixed(1)}" cy="${(-ry * 0.37).toFixed(1)}" rx="${(rx * 0.15).toFixed(1)}" ry="${(ry * 0.085).toFixed(1)}" fill="#ffffff" opacity=".62"/>` +
        `<ellipse cx="${(rx * 0.04).toFixed(1)}" cy="${(ry * 0.47).toFixed(1)}" rx="${(rx * 0.52).toFixed(1)}" ry="${(ry * 0.17).toFixed(1)}" fill="#ffffff" opacity=".13"/>` +
        `<ellipse rx="${(rx * 0.984).toFixed(1)}" ry="${(ry * 0.974).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width="${Math.max(1, rx * 0.035).toFixed(2)}"/>` +
        "</g>";
    }).join("");

    return `<svg viewBox="0 0 340 220" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${defs}${shapes}</svg>`;
  }

  const HERO_COLORS = {
    lime: ["#F3FFAA", "#D3F653", "#72A01A"],
    orange: ["#FFD2B6", "#FF7940", "#B53810"],
    ivory: ["#FFFFFF", "#F4F0E4", "#A9A28F"],
    blue: ["#B8D9FF", "#4D90FF", "#16409B"],
    rose: ["#FFC2DA", "#FF639B", "#A81757"]
  };

  const HERO_SHAPES = [
    { x: 457, y: 116, rx: 38, ry: 23, rot: -22, color: "ivory" },
    { x: 384, y: 138, rx: 31, ry: 19, rot: 18, color: "blue" },
    { x: 506, y: 170, rx: 28, ry: 17, rot: 24, color: "orange" },
    { x: 279, y: 180, rx: 25, ry: 15, rot: -15, color: "rose" },
    { x: 432, y: 194, rx: 44, ry: 26, rot: -9, color: "ivory" },
    { x: 350, y: 214, rx: 40, ry: 24, rot: 25, color: "lime" },
    { x: 495, y: 242, rx: 48, ry: 29, rot: 15, color: "orange" },
    { x: 233, y: 256, rx: 32, ry: 19, rot: -34, color: "blue" },
    { x: 394, y: 269, rx: 45, ry: 27, rot: -21, color: "lime" },
    { x: 306, y: 300, rx: 47, ry: 28, rot: 12, color: "ivory" },
    { x: 490, y: 321, rx: 38, ry: 23, rot: -27, color: "rose" },
    { x: 192, y: 324, rx: 38, ry: 23, rot: 20, color: "orange" },
    { x: 424, y: 352, rx: 50, ry: 30, rot: 28, color: "orange" },
    { x: 259, y: 358, rx: 46, ry: 27, rot: -11, color: "lime" },
    { x: 350, y: 388, rx: 51, ry: 30, rot: -18, color: "ivory" },
    { x: 532, y: 374, rx: 29, ry: 18, rot: 40, color: "blue" },
    { x: 144, y: 382, rx: 28, ry: 17, rot: -28, color: "blue" },
    { x: 294, y: 428, rx: 44, ry: 26, rot: 21, color: "rose" },
    { x: 455, y: 438, rx: 48, ry: 28, rot: -23, color: "lime" },
    { x: 211, y: 453, rx: 46, ry: 27, rot: 16, color: "blue" },
    { x: 369, y: 476, rx: 47, ry: 28, rot: 6, color: "orange" },
    { x: 521, y: 474, rx: 31, ry: 19, rot: -18, color: "ivory" },
    { x: 121, y: 466, rx: 24, ry: 15, rot: 28, color: "rose" },
    { x: 286, y: 508, rx: 49, ry: 29, rot: -24, color: "ivory" },
    { x: 438, y: 528, rx: 41, ry: 25, rot: 19, color: "rose" },
    { x: 191, y: 533, rx: 35, ry: 21, rot: -12, color: "lime" },
    { x: 349, y: 555, rx: 45, ry: 27, rot: 25, color: "orange" },
    { x: 505, y: 558, rx: 28, ry: 17, rot: 10, color: "blue" },
    { x: 262, y: 565, rx: 32, ry: 19, rot: -7, color: "lime" },
    { x: 86, y: 408, rx: 18, ry: 11, rot: 34, color: "ivory" },
    { x: 574, y: 290, rx: 20, ry: 12, rot: -22, color: "lime" },
    { x: 79, y: 287, rx: 23, ry: 14, rot: 15, color: "rose" }
  ];

  function renderHeroArt() {
    const container = $("#heroPellets");
    if (!container) return;
    let defs = "<defs>";
    Object.entries(HERO_COLORS).forEach(([name, colors]) => {
      defs += `<radialGradient id="hg-${name}" cx="35%" cy="28%" r="76%"><stop offset="0" stop-color="${colors[0]}"/><stop offset=".46" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/></radialGradient>`;
    });
    defs += `<radialGradient id="hg-gloss" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".52" stop-color="#ffffff" stop-opacity=".34"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`;
    defs += `<filter id="hg-shadow" x="-45%" y="-100%" width="190%" height="320%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="9"/></filter></defs>`;

    const shapes = HERO_SHAPES.map((shape, index) => {
      const { x, y, rx, ry, rot, color } = shape;
      const delay = (-(index % 9) * 0.72 - (index % 3) * 0.22).toFixed(2);
      return `<g transform="translate(${x} ${y}) rotate(${rot})">` +
        `<ellipse cx="${(rx * 0.06).toFixed(1)}" cy="${(ry * 0.74).toFixed(1)}" rx="${(rx * 1.01).toFixed(1)}" ry="${(ry * 0.82).toFixed(1)}" fill="#04100b" opacity=".46" filter="url(#hg-shadow)"/>` +
        `<g class="pellet-float" style="--delay:${delay}s">` +
        `<ellipse rx="${rx}" ry="${ry}" fill="url(#hg-${color})"/>` +
        `<ellipse cx="${(-rx * 0.13).toFixed(1)}" cy="${(-ry * 0.29).toFixed(1)}" rx="${(rx * 0.56).toFixed(1)}" ry="${(ry * 0.38).toFixed(1)}" fill="url(#hg-gloss)" opacity=".76"/>` +
        `<ellipse cx="${(-rx * 0.24).toFixed(1)}" cy="${(-ry * 0.37).toFixed(1)}" rx="${(rx * 0.15).toFixed(1)}" ry="${(ry * 0.085).toFixed(1)}" fill="#ffffff" opacity=".78"/>` +
        `<ellipse cx="${(rx * 0.04).toFixed(1)}" cy="${(ry * 0.48).toFixed(1)}" rx="${(rx * 0.52).toFixed(1)}" ry="${(ry * 0.17).toFixed(1)}" fill="#ffffff" opacity=".14"/>` +
        `<ellipse rx="${(rx * 0.984).toFixed(1)}" ry="${(ry * 0.974).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity=".34" stroke-width="${Math.max(1.1, rx * 0.034).toFixed(2)}"/>` +
        "</g></g>";
    }).join("");

    container.innerHTML = defs + shapes;
  }

  /* ======================================================================
     Каталог: фильтры, поиск, сортировка
     ====================================================================== */

  const INDUSTRY_LABELS = {
    packaging: "Упаковка",
    automotive: "Автопром",
    construction: "Строительство и ЖКХ",
    logistics: "Логистика и тара",
    household: "Товары для дома",
    agriculture: "Агропром"
  };

  function normalizeText(value) {
    return String(value).toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  }

  function searchableText(product) {
    return normalizeText([
      product.name,
      product.sku,
      product.family,
      product.manufacturer,
      product.sourceLabel,
      product.origin,
      product.compatibility,
      CATEGORY_LABELS[product.category],
      product.short,
      product.description,
      product.applications.join(" "),
      product.industries.map((key) => INDUSTRY_LABELS[key] || key).join(" "),
      product.specs.map((spec) => `${spec.label} ${spec.value}`).join(" ")
    ].join(" "));
  }

  function getFilteredProducts() {
    const tokens = normalizeText(state.query).split(" ").filter(Boolean);
    const filtered = state.products.filter((product) => {
      if (state.category !== "all" && product.category !== state.category) return false;
      if (state.source !== "all" && product.source !== state.source) return false;
      if (state.industry !== "all" && !product.industries.includes(state.industry)) return false;
      if (tokens.length) {
        const haystack = searchableText(product);
        if (!tokens.every((token) => haystack.includes(token))) return false;
      }
      return true;
    });

    const sorted = filtered.slice();
    if (state.sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
    if (state.sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
    if (state.sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    return sorted;
  }

  function productCardHTML(product, index) {
    const { art } = product;
    const status = product.stock === "order" ? "stock--order" : "";
    const stockLabel = product.stock === "order" ? "Под заказ" : "В наличии";
    const badge = product.badge ? `<span class="product-card__badges"><span class="badge">${escapeHTML(product.badge)}</span></span>` : "";
    const sourceLabel = product.sourceLabel || "";
    const productNote = product.category === "masterbatch" && product.compatibility
      ? `<p class="product-card__note product-card__note--compat">${icon("shield")}<span>${escapeHTML(product.compatibility)}</span></p>`
      : `<p class="product-card__note product-card__note--maker">${icon("shield")}<span>Производитель: ${escapeHTML(product.manufacturer || product.sourceLabel || "")}</span></p>`;
    return `<article class="product-card" style="--i:${index};--art-bg:${art.bg};--art-ink:${art.ink}" data-id="${product.id}">
      <button class="product-card__art" type="button" data-product="${product.id}" aria-haspopup="dialog" aria-label="Открыть характеристики: ${escapeHTML(product.name)}, ${escapeHTML(product.sku)}">
        <span class="product-card__watermark" aria-hidden="true">${escapeHTML(art.label)}</span>
        ${badge}
        <span class="stock ${status}"><span class="stock__dot"></span>${stockLabel}</span>
        <span class="product-card__pile">${pelletPileSVG(product)}</span>
      </button>
      <div class="product-card__body">
        <div class="product-card__meta"><span>${CATEGORY_LABELS[product.category]} · ${escapeHTML(sourceLabel)}</span><span>${escapeHTML(product.sku)}</span></div>
        <h3 class="product-card__title"><button class="product-card__link" type="button" data-product="${product.id}" aria-haspopup="dialog">${escapeHTML(product.name)}</button></h3>
        <p class="product-card__short">${escapeHTML(product.short)}</p>
        ${productNote}
        <div class="product-card__footer">
          <span class="price"><span class="price__num">${formatNumber(product.price)}</span><span class="price__cur">${CURRENCY}/кг</span></span>
          <button class="card-add" type="button" data-add="${product.id}" aria-label="Добавить в спецификацию: ${escapeHTML(product.name)}, ${MIN_QTY} кг">
            ${icon("plus")}<span>В корзину</span>
          </button>
        </div>
      </div>
    </article>`;
  }

  function renderCatalog(options) {
    const opts = options || {};
    const grid = $("#catalogGrid");
    const empty = $("#catalogEmpty");
    const loadMore = $("#loadMore");
    const loadMoreLabel = $("#loadMoreLabel");
    const found = $("#catalogFound");
    if (!grid) return;

    const results = getFilteredProducts();
    state.filtered = results;
    if (opts.resetPaging !== false) state.visible = getPageSize();
    const visibleCount = Math.min(results.length, state.visible);
    grid.classList.toggle("catalog__grid--instant", opts.animate === false);
    grid.innerHTML = results.slice(0, visibleCount).map((product, index) => productCardHTML(product, index)).join("");
    grid.hidden = results.length === 0;
    empty.hidden = results.length !== 0;
    grid.setAttribute("aria-busy", "false");

    if (results.length === 0) {
      found.textContent = "Ничего не найдено";
    } else if (visibleCount < results.length) {
      found.textContent = `Показано ${visibleCount} из ${results.length}`;
    } else {
      found.textContent = results.length === 1 ? "Найден 1 материал" : `Показано ${results.length} ${pluralMaterials(results.length)}`;
    }

    const remaining = results.length - visibleCount;
    loadMore.hidden = remaining <= 0;
    loadMoreLabel.textContent = remaining > 0 ? String(Math.min(getPageSize(), remaining)) : "";
  }

  function pluralMaterials(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return "материал";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "материала";
    return "материалов";
  }

  function syncCatalogControls() {
    $$(".cat-tab").forEach((tab) => {
      const active = tab.dataset.category === state.category;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-pressed", active ? "true" : "false");
    });
    $$("#sourceFilters [data-source]").forEach((chip) => {
      const active = chip.dataset.source === state.source;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", active ? "true" : "false");
    });
    $$("#industryFilters .chip").forEach((chip) => {
      const active = chip.dataset.industry === state.industry;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", active ? "true" : "false");
    });
    const search = $("#catalogSearch");
    if (search) search.value = state.query;
    const sort = $("#catalogSort");
    if (sort) sort.value = state.sort;
  }

  function applyCatalogState(next, options) {
    Object.assign(state, next);
    syncCatalogControls();
    renderCatalog(Object.assign({ resetPaging: true }, options || {}));
  }

  function updateCounts() {
    const total = state.products.length;
    const polymers = state.products.filter((product) => product.category === "polymer").length;
    const masterbatches = state.products.filter((product) => product.category === "masterbatch").length;
    const countAll = $("#countAll");
    const countPolymers = $("#countPolymers");
    const countMasterbatches = $("#countMasterbatches");
    if (countAll) countAll.textContent = total;
    if (countPolymers) countPolymers.textContent = polymers;
    if (countMasterbatches) countMasterbatches.textContent = masterbatches;
  }

  function renderCatalogError() {
    const grid = $("#catalogGrid");
    const found = $("#catalogFound");
    if (grid) {
      grid.setAttribute("aria-busy", "false");
      grid.innerHTML = "";
    }
    if (found) found.textContent = "Каталог временно недоступен";
    const empty = $("#catalogEmpty");
    if (empty) {
      empty.hidden = false;
      empty.querySelector("h3").textContent = "Не удалось загрузить каталог";
      empty.querySelector("p").textContent = `Обновите страницу или позвоните нам — подскажем наличие и цены по телефону ${PHONE_DISPLAY}.`;
      const reset = $("#resetFilters");
      if (reset) reset.hidden = true;
    }
    const footer = $("#catalogFooter");
    if (footer) footer.hidden = true;
  }

  /* ======================================================================
     Корзина-спецификация
     ====================================================================== */

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const restored = [];
      parsed.forEach((entry) => {
        if (!entry || typeof entry.id !== "string") return;
        const product = state.productMap.get(entry.id);
        const qty = normalizeQty(entry.qty);
        if (!product) return;
        const existing = restored.find((item) => item.id === entry.id);
        if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
        else restored.push({ id: entry.id, qty });
      });
      return restored;
    } catch (error) {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    } catch (error) {
      /* Хранилище может быть недоступно в приватном режиме — корзина продолжит работать в памяти. */
    }
  }

  function getCartItems() {
    return state.cart.map((entry) => {
      const product = state.productMap.get(entry.id);
      return product ? { product, qty: entry.qty, sum: product.price * entry.qty } : null;
    }).filter(Boolean);
  }

  function getCartTotals() {
    const items = getCartItems();
    return {
      items,
      positions: items.length,
      weight: items.reduce((sum, item) => sum + item.qty, 0),
      total: items.reduce((sum, item) => sum + item.sum, 0)
    };
  }

  function updateCartBadge(bump) {
    const count = state.cart.length;
    const badge = $("#cartCount");
    const button = $("#openCart");
    if (badge) {
      badge.textContent = String(count);
      if (bump) {
        badge.classList.remove("is-bumping");
        void badge.offsetWidth;
        badge.classList.add("is-bumping");
      }
    }
    if (button) {
      button.setAttribute("aria-label", count ? `Открыть спецификацию, позиций: ${count}` : "Открыть спецификацию, пока пуста");
    }
  }

  function addToCart(productId, qty) {
    if (!state.productMap.has(productId)) return false;
    const amount = normalizeQty(qty);
    const existing = state.cart.find((item) => item.id === productId);
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + amount);
    else state.cart.push({ id: productId, qty: amount });
    saveCart();
    updateCartBadge(true);
    renderCart();
    return true;
  }

  function updateCartUI(options) {
    const opts = options || {};
    updateCartBadge(opts.bump);
    renderCart(opts);
  }

  function cartItemHTML(item) {
    const { product, qty, sum } = item;
    const nameAttr = escapeHTML(product.name);
    return `<div class="cart-item" data-id="${product.id}">
      <div class="cart-item__art" style="--art-bg:${product.art.bg};--art-ink:${product.art.ink}">${pelletPileSVG(product)}</div>
      <div class="cart-item__info">
        <p class="cart-item__name">${escapeHTML(product.name)}</p>
        <p class="cart-item__sku">${escapeHTML(product.sku)}${product.origin ? " · " + escapeHTML(product.origin) : ""} · ${formatNumber(product.price)} ${CURRENCY}/кг</p>
        <div class="cart-item__controls">
          <div class="stepper stepper--sm" role="group" aria-label="Количество: ${nameAttr}, кг">
            <button class="stepper__btn" type="button" data-cart-step="-${STEP}" aria-label="Уменьшить количество на ${STEP} кг" ${qty <= MIN_QTY ? "disabled" : ""}>${icon("minus")}</button>
            <input class="stepper__input" type="number" value="${qty}" min="${MIN_QTY}" max="${MAX_QTY}" step="${STEP}" inputmode="numeric" data-cart-input aria-label="Количество ${nameAttr}, кг">
            <span class="stepper__unit" aria-hidden="true">кг</span>
            <button class="stepper__btn" type="button" data-cart-step="${STEP}" aria-label="Увеличить количество на ${STEP} кг">${icon("plus")}</button>
          </div>
          <span class="cart-item__sum">${formatNumber(sum)} ${CURRENCY}</span>
        </div>
      </div>
      <button class="cart-item__remove" type="button" data-cart-remove aria-label="Удалить из спецификации: ${nameAttr}">${icon("trash")}</button>
    </div>`;
  }

  function renderCart(options) {
    const opts = options || {};
    const body = $("#cartBody");
    const foot = $("#cartFoot");
    const titleCount = $("#cartTitleCount");
    if (!body || !foot) return;
    const totals = getCartTotals();
    if (titleCount) titleCount.textContent = String(totals.positions);

    if (totals.positions === 0) {
      body.innerHTML = `<div class="cart-empty">
        <div class="cart-empty__icon" aria-hidden="true">${icon("bag")}</div>
        <h3>Спецификация пока пуста</h3>
        <p>Добавьте полимеры или мастербатчи из каталога. Проверим наличие и подготовим предложение под ваш объём.</p>
        <button class="btn btn--dark" type="button" id="cartToCatalog">Перейти в каталог ${icon("arrow-right")}</button>
      </div>`;
      foot.hidden = true;
      foot.innerHTML = "";
      return;
    }

    body.innerHTML = totals.items.map(cartItemHTML).join("");
    foot.hidden = false;
    foot.innerHTML = `<div class="cart-summary">
        <div class="cart-summary__row"><span>Позиций в спецификации</span><strong>${totals.positions}</strong></div>
        <div class="cart-summary__row"><span>Общий вес</span><strong>${formatNumber(totals.weight)} кг</strong></div>
        <div class="cart-summary__total"><span>Итого с НДС</span><strong>${formatNumber(totals.total)} ${CURRENCY}</strong></div>
      </div>
      <button class="btn btn--lime btn--lg btn--block" id="checkoutBtn" type="button">Оформить заявку ${icon("arrow-right")}</button>
      <button class="drawer__continue" type="button" data-close-dialog="cartDialog">Продолжить подбор</button>
      <p class="drawer__note">${icon("info")}<span>Это заявка на подбор и коммерческое предложение. Оплата на сайте не требуется.</span></p>`;

    if (opts.focusId) restoreCartFocus(opts.focusId, opts.focusControl);
  }

  function restoreCartFocus(productId, control) {
    const row = $(`.cart-item[data-id="${productId}"]`);
    if (!row) {
      const next = $(".cart-item__remove") || $("#checkoutBtn") || $("[data-close-dialog='cartDialog']");
      if (next) next.focus({ preventScroll: true });
      return;
    }
    let target = null;
    if (control === "input") target = row.querySelector("[data-cart-input]");
    else if (control === "plus") target = row.querySelector('[data-cart-step="25"]');
    else if (control === "minus") target = row.querySelector('[data-cart-step="-25"]:not(:disabled)') || row.querySelector("[data-cart-input]");
    else if (control === "remove") target = row.querySelector("[data-cart-remove]") || $(".cart-item__remove");
    if (target) target.focus({ preventScroll: true });
  }

  /* ======================================================================
     Диалоги
     ====================================================================== */

  const DIALOG_IDS = ["productDialog", "cartDialog", "checkoutDialog", "callbackDialog"];

  function syncModalState() {
    const anyOpen = DIALOG_IDS.some((id) => {
      const dialog = document.getElementById(id);
      return dialog && dialog.open;
    });
    document.documentElement.classList.toggle("modal-open", anyOpen);
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    document.documentElement.classList.add("modal-open");
  }

  function closeDialogById(id) {
    const dialog = document.getElementById(id);
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else {
      dialog.removeAttribute("open");
      syncModalState();
    }
  }

  function initDialogs() {
    DIALOG_IDS.forEach((id) => {
      const dialog = document.getElementById(id);
      if (!dialog) return;
      dialog.addEventListener("close", () => {
        syncModalState();
        if (id === "checkoutDialog" && state.checkoutCompleted) resetCheckoutView();
      });
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  /* ======================================================================
     Карточка товара
     ====================================================================== */

  function openProduct(productId) {
    const product = state.productMap.get(productId);
    if (!product) return;
    state.modalProductId = productId;
    const container = $("#productModalContent");
    const art = product.art;
    const statusClass = product.stock === "order" ? "stock--order" : "";
    const statusLabel = product.stock === "order" ? "Под заказ" : "В наличии";
    const badge = product.badge ? `<span class="badge">${escapeHTML(product.badge)}</span>` : "";
    const specs = product.specs.map((spec) => `<div><dt>${escapeHTML(spec.label)}</dt><dd>${escapeHTML(spec.value)}</dd></div>`).join("");
    const tags = product.applications.map((tag) => `<span>${escapeHTML(tag)}</span>`).join("");

    container.innerHTML = `<div class="product-modal__art" style="--art-bg:${art.bg};--art-ink:${art.ink}">
        <button class="icon-btn icon-btn--dark modal-close" type="button" data-close-dialog="productDialog" aria-label="Закрыть карточку материала">${icon("close")}</button>
        <span class="product-modal__watermark" aria-hidden="true">${escapeHTML(art.label)}</span>
        <div class="product-modal__badges">${badge}<span class="stock ${statusClass}"><span class="stock__dot"></span>${statusLabel}</span></div>
        <div class="product-modal__pile">${pelletPileSVG(product)}</div>
      </div>
      <div class="product-modal__info">
        <div class="product-modal__meta"><span>${CATEGORY_LABELS[product.category]} · ${escapeHTML(product.sourceLabel || "")}</span><span>${escapeHTML(product.family)} · ${escapeHTML(product.sku)}</span></div>
        <h2 id="productDialogTitle">${escapeHTML(product.name)}</h2>
        <p class="product-modal__lead">${escapeHTML(product.description)}</p>
        ${product.category === "masterbatch" && product.compatibility ? `<p class="product-modal__compat">${icon("shield")}<span>${escapeHTML(product.compatibility)}</span></p>` : ""}
        <p class="product-modal__subhead">Технические характеристики</p>
        <dl class="spec-list">${specs}</dl>
        <div class="product-modal__tags" aria-label="Области применения">${tags}</div>
        <div class="product-modal__buy">
          <div>
            <div class="price price--modal"><span class="price__num">${formatNumber(product.price)}</span><span class="price__cur">${CURRENCY}/кг</span></div>
            <span class="price__note">Цена с НДС · партия от ${MIN_QTY} кг</span>
          </div>
          <div class="stepper" role="group" aria-label="Количество, кг">
            <button class="stepper__btn" type="button" data-step="-${STEP}" aria-label="Уменьшить количество на ${STEP} кг" disabled>${icon("minus")}</button>
            <input class="stepper__input" id="modalQty" type="number" value="${MIN_QTY}" min="${MIN_QTY}" max="${MAX_QTY}" step="${STEP}" inputmode="numeric" aria-label="Количество в килограммах">
            <span class="stepper__unit" aria-hidden="true">кг</span>
            <button class="stepper__btn" type="button" data-step="${STEP}" aria-label="Увеличить количество на ${STEP} кг">${icon("plus")}</button>
          </div>
        </div>
        <div class="product-modal__actions">
          <button class="btn btn--dark btn--lg" id="modalAddBtn" type="button">${icon("bag")}В корзину · <span id="modalTotal">${formatNumber(product.price * MIN_QTY)}</span> ${CURRENCY}</button>
          <button class="btn btn--outline btn--lg" id="modalSampleBtn" type="button">${icon("flask")}Запросить образец</button>
        </div>
        <p class="product-modal__note">${icon("truck")}<span>${escapeHTML(product.lead)}. Стоимость доставки по Казахстану рассчитаем при оформлении заявки.</span></p>
      </div>`;
    openDialog($("#productDialog"));
  }

  function syncModalQty(raw, normalize) {
    const input = $("#modalQty");
    if (!input) return MIN_QTY;
    let qty = normalize ? normalizeQty(raw) : Number(String(raw).replace(",", "."));
    if (!Number.isFinite(qty) || qty < 0) qty = 0;
    if (normalize) input.value = String(qty);
    const product = state.productMap.get(state.modalProductId);
    const total = $("#modalTotal");
    if (total && product) total.textContent = formatNumber(Math.round(qty) * product.price);
    const minus = $('[data-step="-25"]', $("#productDialog"));
    if (minus) minus.disabled = qty <= MIN_QTY;
    return qty;
  }

  function initProductDialog() {
    const dialog = $("#productDialog");
    const content = $("#productModalContent");
    if (!dialog || !content) return;

    content.addEventListener("click", (event) => {
      const stepButton = event.target.closest("[data-step]");
      if (stepButton && !stepButton.disabled) {
        const input = $("#modalQty");
        const current = normalizeQty(input ? input.value : MIN_QTY);
        const next = Math.min(MAX_QTY, Math.max(MIN_QTY, current + Number(stepButton.dataset.step)));
        if (input) input.value = String(next);
        syncModalQty(next, false);
        return;
      }
      if (event.target.closest("#modalAddBtn")) {
        const qty = normalizeQty($("#modalQty") ? $("#modalQty").value : MIN_QTY);
        const id = state.modalProductId;
        if (!id) return;
        addToCart(id, qty);
        dialog.close();
        openCart();
        return;
      }
      if (event.target.closest("#modalSampleBtn")) {
        const product = state.productMap.get(state.modalProductId);
        dialog.close();
        if (product) openCallback("sample", product);
      }
    });

    content.addEventListener("input", (event) => {
      if (event.target && event.target.id === "modalQty") syncModalQty(event.target.value, false);
    });

    content.addEventListener("change", (event) => {
      if (event.target && event.target.id === "modalQty") syncModalQty(event.target.value, true);
    });
  }

  /* ======================================================================
     Toast-уведомления
     ====================================================================== */

  let toastTimer = null;

  function hideToast() {
    const region = $("#toastRegion");
    if (!region) return;
    const toast = region.querySelector(".toast");
    if (!toast) return;
    window.clearTimeout(toastTimer);
    toast.classList.remove("is-visible");
    window.setTimeout(() => {
      if (toast.parentNode === region && !toast.classList.contains("is-visible")) toast.remove();
    }, 380);
  }

  function showToast(html, action) {
    const region = $("#toastRegion");
    if (!region) return;
    window.clearTimeout(toastTimer);
    region.innerHTML = `<div class="toast"><span class="toast__icon" aria-hidden="true">${icon("check")}</span><span class="toast__text">${html}</span>${action ? `<button class="toast__btn" type="button">${escapeHTML(action.label)}</button>` : ""}</div>`;
    const toast = region.querySelector(".toast");
    const actionButton = toast.querySelector(".toast__btn");
    if (actionButton) {
      actionButton.addEventListener("click", () => {
        hideToast();
        action.onClick();
      });
    }
    window.requestAnimationFrame(() => toast.classList.add("is-visible"));
    toastTimer = window.setTimeout(hideToast, 3800);
  }

  /* ======================================================================
     Отрисовка корзины и переход к оформлению
     ====================================================================== */

  function openCart() {
    hideToast();
    renderCart();
    openDialog($("#cartDialog"));
  }

  function closeMenu() {
    const header = $("#siteHeader");
    const toggle = $("#menuToggle");
    const menu = $("#mobileMenu");
    if (!header || !toggle || !menu) return;
    header.classList.remove("is-menu-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Открыть меню");
    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("menu-open");
  }

  function scrollToCatalog() {
    const catalog = $("#catalog");
    if (!catalog) return;
    window.setTimeout(() => {
      catalog.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    }, 70);
  }

  function goToCatalogFromDialog(dialogId) {
    closeDialogById(dialogId);
    scrollToCatalog();
  }

  function initCart() {
    const cartBody = $("#cartBody");
    const cartFoot = $("#cartFoot");
    if (!cartBody || !cartFoot) return;

    cartBody.addEventListener("click", (event) => {
      if (event.target.closest("#cartToCatalog")) {
        goToCatalogFromDialog("cartDialog");
        return;
      }
      const row = event.target.closest(".cart-item");
      if (!row) return;
      const id = row.dataset.id;
      const entry = state.cart.find((item) => item.id === id);
      if (!entry) return;
      if (event.target.closest("[data-cart-remove]")) {
        state.cart = state.cart.filter((item) => item.id !== id);
        saveCart();
        updateCartUI({ focusId: id, focusControl: "remove" });
        return;
      }
      const stepButton = event.target.closest("[data-cart-step]");
      if (stepButton) {
        const delta = Number(stepButton.dataset.cartStep);
        entry.qty = Math.min(MAX_QTY, Math.max(MIN_QTY, entry.qty + delta));
        saveCart();
        updateCartUI({ bump: false, focusId: id, focusControl: delta > 0 ? "plus" : "minus" });
      }
    });

    cartBody.addEventListener("change", (event) => {
      const input = event.target.closest("[data-cart-input]");
      if (!input) return;
      const row = input.closest(".cart-item");
      const entry = state.cart.find((item) => item.id === row.dataset.id);
      if (!entry) return;
      entry.qty = normalizeQty(input.value);
      saveCart();
      updateCartUI({ bump: false, focusId: row.dataset.id, focusControl: "input" });
    });

    cartFoot.addEventListener("click", (event) => {
      if (event.target.closest("#checkoutBtn")) openCheckout();
    });

    $("#openCart").addEventListener("click", openCart);
  }

  /* ======================================================================
     Формы: валидация и отправка
     ====================================================================== */

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_DIGITS_RE = /^[\d\s()+\-.]{10,24}$/;

  function validatePhone(value) {
    if (!value.trim()) return "Укажите телефон для связи";
    const digits = value.replace(/\D/g, "");
    if (!PHONE_DIGITS_RE.test(value.trim()) || digits.length < 10 || digits.length > 15) return "Проверьте номер телефона — нужно от 10 до 15 цифр";
    return "";
  }

  function validateEmail(value) {
    if (!value.trim()) return "Укажите email";
    if (!EMAIL_RE.test(value.trim())) return "Проверьте формат email, например name@company.kz";
    return "";
  }

  function setFieldError(input, message) {
    if (!input) return;
    const field = input.closest(".field");
    if (!field) return;
    const errorNode = field.querySelector(".field__error");
    field.classList.toggle("has-error", Boolean(message));
    input.setAttribute("aria-invalid", message ? "true" : "false");
    if (errorNode) errorNode.textContent = message || "";
  }

  function clearFormErrors(form) {
    if (!form) return;
    $$(".field.has-error", form).forEach((field) => field.classList.remove("has-error"));
    $$("[aria-invalid]", form).forEach((input) => input.setAttribute("aria-invalid", "false"));
    $$(".field__error", form).forEach((node) => { node.textContent = ""; });
    const errorBox = form.querySelector(".form__error");
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = "";
    }
  }

  function showFormError(form, message) {
    const errorBox = form.querySelector(".form__error");
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function setButtonLoading(button, isLoading, loadingLabel) {
    if (!button) return;
    if (isLoading) {
      if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.classList.add("is-loading");
      const label = button.querySelector("span");
      if (label) label.textContent = loadingLabel;
      else button.textContent = loadingLabel;
    } else {
      button.disabled = false;
      button.classList.remove("is-loading");
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  async function postJSON(url, payload) {
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      throw new Error(`Нет связи с сервером. Проверьте подключение к интернету или позвоните нам: ${PHONE_DISPLAY}.`);
    }
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (!response.ok || !data || !data.ok) {
      const message = data && data.message ? data.message : `Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам: ${PHONE_DISPLAY}.`;
      const failure = new Error(message);
      failure.fields = data && data.fields ? data.fields : null;
      throw failure;
    }
    return data;
  }

  /* ======================================================================
     Статический режим GitHub Pages: заявка формируется как письмо.
     Серверные функции на Pages недоступны, поэтому данные не теряются молча:
     пользователь получает готовый текст заявки и кнопку открытия почты.
     ====================================================================== */

  function buildMailto(subject, text) {
    return `mailto:${ORDER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  }

  function buildOrderDraft(values, totals) {
    const lines = [
      "Заявка с сайта ПОЛИРА",
      "",
      `Компания: ${values.company}`,
      ...(values.bin ? [`БИН/ИИН: ${values.bin}`] : []),
      `Контактное лицо: ${values.name}`,
      `Телефон: ${values.phone}`,
      `Email: ${values.email}`,
      `Город доставки: ${values.city}`
    ];
    if (values.comment) lines.push(`Комментарий: ${values.comment}`);
    lines.push("", "Спецификация:");
    totals.items.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.product.name} (${item.product.sku}) — ${formatNumber(item.qty)} кг × ${formatNumber(item.product.price)} ${CURRENCY}/кг = ${formatNumber(item.sum)} ${CURRENCY}`);
    });
    lines.push(
      "",
      `Позиций: ${totals.positions}`,
      `Общий вес: ${formatNumber(totals.weight)} кг`,
      `Итого с НДС: ${formatNumber(totals.total)} ${CURRENCY}`,
      "",
      "Прошу подтвердить наличие, итоговую цену и срок поставки по Казахстану."
    );
    const subject = `Заявка с сайта ПОЛИРА — ${values.company}`;
    const text = lines.join("\r\n");
    return { subject, text, mailto: buildMailto(subject, text) };
  }

  function buildCallbackDraft(payload) {
    const isSample = payload.type === "sample";
    const lines = [
      isSample ? "Запрос образцов для испытаний — сайт ПОЛИРА" : "Обращение с сайта ПОЛИРА",
      "",
      `Имя: ${payload.name}`
    ];
    if (payload.company) lines.push(`Компания: ${payload.company}`);
    lines.push(`Контакт: ${payload.contact}`, `Интерес: ${payload.interest}`);
    if (payload.message) {
      lines.push("", isSample ? "Задача и комментарий:" : "Сообщение:", payload.message);
    }
    lines.push("", "Отправлено из статической версии сайта ПОЛИРА (GitHub Pages).");
    const subject = `${isSample ? "Запрос образцов" : "Обращение"} с сайта ПОЛИРА — ${payload.name}`;
    const text = lines.join("\r\n");
    return { subject, text, mailto: buildMailto(subject, text) };
  }

  function staticMailtoAttr(draft) {
    return draft.mailto.replace(/&/g, "&amp;");
  }

  function applyStaticModeUI() {
    if (!STATIC_MODE) return;
    document.documentElement.dataset.siteMode = "static";
    const coLabel = $("#checkoutSubmit span");
    if (coLabel) coLabel.textContent = "Сформировать заявку";
    const cbLabel = $("#callbackSubmit span");
    if (cbLabel) cbLabel.textContent = "Сформировать обращение";
    const coNote = $("#checkoutForm .form__note");
    if (coNote) coNote.innerHTML = `${icon("mail")}<span>Статическая версия для GitHub Pages: заявка откроется как письмо в вашем почтовом клиенте. Оплата не требуется.</span>`;
    const cbNote = $("#callbackForm .form__note");
    if (cbNote) cbNote.innerHTML = `${icon("mail")}<span>Статическая версия для GitHub Pages: обращение откроется как письмо в вашем почтовом клиенте.</span>`;
  }

  function showStaticCheckoutDraft(totals, values, draft) {
    state.checkoutCompleted = true;
    state.staticDraftText = draft.text;
    const formView = $("#checkoutFormView");
    const success = $("#checkoutSuccess");
    const dialog = $("#checkoutDialog");
    if (!success || !formView || !dialog) return;
    formView.hidden = true;
    success.hidden = false;
    success.innerHTML = `<div class="success success--static">
        <div class="success__icon" aria-hidden="true">${icon("mail")}</div>
        <p class="success__eyebrow">Черновик заявки готов</p>
        <h2 class="success__title" id="checkoutSuccessTitle">Осталось отправить письмо.</h2>
        <p class="success__text">Сайт работает в статическом режиме GitHub Pages, поэтому заявка не сохраняется на сервере. Нажмите «Открыть письмо» — почтовая программа подставит получателя, тему и состав заявки. Если почта не настроена, скопируйте текст и отправьте на <strong>${ORDER_EMAIL}</strong>.</p>
        <div class="success__order"><span>Получатель</span><strong>${ORDER_EMAIL}</strong></div>
        <div class="success__details">${totals.positions} ${pluralPositions(totals.positions)} · ${formatNumber(totals.weight)} кг · ${formatNumber(totals.total)} ${CURRENCY} с НДС<br>${escapeHTML(values.company)}, ${escapeHTML(values.city)}</div>
        <details class="draft-preview">
          <summary>Показать текст письма</summary>
          <pre id="staticDraftPreview">${escapeHTML(draft.text)}</pre>
        </details>
        <div class="success__actions">
          <a class="btn btn--dark btn--lg" href="${staticMailtoAttr(draft)}">${icon("mail")}Открыть письмо</a>
          <button class="btn btn--outline btn--lg js-copy-draft" type="button">Скопировать текст</button>
        </div>
        <button class="text-link success__back" type="button" id="successCatalog">Вернуться в каталог</button>
      </div>`;
    dialog.setAttribute("aria-labelledby", "checkoutSuccessTitle");
    const scrollArea = dialog.querySelector(".checkout");
    if (scrollArea) scrollArea.scrollTop = 0;
    const heading = $("#checkoutSuccessTitle");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      window.setTimeout(() => heading.focus({ preventScroll: true }), 80);
    }
  }

  function showStaticCallbackDraft(payload, draft) {
    state.staticDraftText = draft.text;
    const dialog = $("#callbackDialog");
    const formView = $("#callbackFormView");
    const success = $("#callbackSuccess");
    if (!dialog || !success || !formView) return;
    const isSample = payload.type === "sample";
    formView.hidden = true;
    success.hidden = false;
    success.innerHTML = `<div class="success success--static">
        <div class="success__icon" aria-hidden="true">${icon("mail")}</div>
        <p class="success__eyebrow">Черновик обращения готов</p>
        <h2 class="success__title" id="callbackSuccessTitle">${isSample ? "Осталось отправить запрос." : "Осталось отправить сообщение."}</h2>
        <p class="success__text">Сайт работает в статическом режиме GitHub Pages, поэтому обращение не сохраняется на сервере. Нажмите «Открыть письмо» — почтовая программа подставит получателя, тему и текст. Если почта не настроена, скопируйте текст и отправьте на <strong>${ORDER_EMAIL}</strong>.</p>
        <div class="success__order"><span>Получатель</span><strong>${ORDER_EMAIL}</strong></div>
        <details class="draft-preview">
          <summary>Показать текст письма</summary>
          <pre id="staticDraftPreview">${escapeHTML(draft.text)}</pre>
        </details>
        <div class="success__actions">
          <a class="btn btn--dark btn--lg" href="${staticMailtoAttr(draft)}">${icon("mail")}Открыть письмо</a>
          <button class="btn btn--outline btn--lg js-copy-draft" type="button">Скопировать текст</button>
        </div>
        <button class="text-link success__back" type="button" data-close-dialog="callbackDialog">Закрыть</button>
      </div>`;
    dialog.setAttribute("aria-labelledby", "callbackSuccessTitle");
    const scrollArea = dialog.querySelector(".callback");
    if (scrollArea) scrollArea.scrollTop = 0;
    const heading = $("#callbackSuccessTitle");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      window.setTimeout(() => heading.focus({ preventScroll: true }), 80);
    }
  }

  async function copyDraftText(button) {
    const text = state.staticDraftText || "";
    if (!text || !button) return;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        copied = await Promise.race([
          navigator.clipboard.writeText(text).then(() => true).catch(() => false),
          new Promise((resolve) => window.setTimeout(() => resolve(false), 700))
        ]);
      }
    } catch (error) {
      copied = false;
    }
    if (!copied) {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.left = "-9999px";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      helper.setSelectionRange(0, helper.value.length);
      try {
        copied = document.execCommand("copy");
      } catch (error) {
        copied = false;
      }
      helper.remove();
    }
    if (!copied) {
      const preview = $("#staticDraftPreview");
      if (preview) {
        const details = preview.closest("details");
        if (details) details.open = true;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(preview);
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Текст выделен — скопируйте";
        window.clearTimeout(button._copyTimer);
        button._copyTimer = window.setTimeout(() => {
          if (button.isConnected) button.textContent = "Скопировать текст";
        }, 3200);
      }
      return;
    }
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.textContent = "Текст скопирован";
    button.classList.add("is-copied");
    window.clearTimeout(button._copyTimer);
    button._copyTimer = window.setTimeout(() => {
      if (!button.isConnected) return;
      button.innerHTML = button.dataset.originalHtml;
      button.classList.remove("is-copied");
      delete button.dataset.originalHtml;
    }, 2400);
  }

  /* ======================================================================
     Оформление заявки
     ====================================================================== */

  function renderCheckoutSummary() {
    const totals = getCartTotals();
    const itemsNode = $("#checkoutItems");
    const totalsNode = $("#checkoutTotals");
    if (!itemsNode || !totalsNode) return;
    itemsNode.innerHTML = totals.items.map((item) => {
      return `<div class="checkout-item">
        <span><span class="checkout-item__name">${escapeHTML(item.product.name)}</span><span class="checkout-item__sub">${escapeHTML(item.product.sku)}${item.product.origin ? " · " + escapeHTML(item.product.origin) : ""} · ${formatNumber(item.qty)} кг × ${formatNumber(item.product.price)} ${CURRENCY}</span></span>
        <span class="checkout-item__sum">${formatNumber(item.sum)} ${CURRENCY}</span>
      </div>`;
    }).join("");
    totalsNode.innerHTML = `<div><span>Позиций</span><span>${totals.positions}</span></div>
      <div><span>Общий вес</span><span>${formatNumber(totals.weight)} кг</span></div>
      <div><span>Товары с НДС</span><span>${formatNumber(totals.total)} ${CURRENCY}</span></div>
      <div class="is-total"><span>Итого</span><span>${formatNumber(totals.total)} ${CURRENCY}</span></div>`;
  }

  function resetCheckoutView() {
    const dialog = $("#checkoutDialog");
    const form = $("#checkoutForm");
    const formView = $("#checkoutFormView");
    const success = $("#checkoutSuccess");
    if (form) form.reset();
    if (form) clearFormErrors(form);
    if (formView) formView.hidden = false;
    if (success) {
      success.hidden = true;
      success.innerHTML = "";
    }
    if (dialog) dialog.setAttribute("aria-labelledby", "checkoutTitle");
    state.checkoutCompleted = false;
    state.staticDraftText = "";
  }

  function openCheckout() {
    const totals = getCartTotals();
    if (!totals.positions) return;
    if (state.checkoutCompleted) resetCheckoutView();
    renderCheckoutSummary();
    closeDialogById("cartDialog");
    openDialog($("#checkoutDialog"));
    const scrollArea = $("#checkoutDialog .checkout");
    if (scrollArea) scrollArea.scrollTop = 0;
    window.setTimeout(() => {
      const first = $("#coCompany");
      if (first && document.activeElement && !document.activeElement.closest("#checkoutDialog")) first.focus({ preventScroll: true });
    }, 70);
  }

  function validateCheckout() {
    const form = $("#checkoutForm");
    const values = {
      company: $("#coCompany").value.trim(),
      bin: $("#coBin").value.trim(),
      name: $("#coName").value.trim(),
      phone: $("#coPhone").value.trim(),
      email: $("#coEmail").value.trim(),
      city: $("#coCity").value.trim(),
      comment: $("#coComment").value.trim(),
      consent: $("#coConsent").checked
    };
    let valid = true;
    let firstInvalid = null;
    const mark = (input, message) => {
      setFieldError(input, message);
      if (message) {
        valid = false;
        if (!firstInvalid) firstInvalid = input;
      }
    };
    mark($("#coCompany"), values.company ? "" : "Укажите название компании");
    if (values.bin && !/^\d{12}$/.test(values.bin)) mark($("#coBin"), "БИН/ИИН должен содержать 12 цифр");
    else mark($("#coBin"), "");
    mark($("#coName"), values.name ? "" : "Укажите контактное лицо");
    mark($("#coPhone"), validatePhone(values.phone));
    mark($("#coEmail"), validateEmail(values.email));
    mark($("#coCity"), values.city ? "" : "Укажите город доставки");
    if (!values.consent) mark($("#coConsent"), "Нужно согласие на обработку персональных данных");
    else mark($("#coConsent"), "");
    if (!valid && firstInvalid) {
      firstInvalid.focus({ preventScroll: false });
      if (firstInvalid.type === "checkbox") firstInvalid.focus();
    }
    return { valid, values, form };
  }

  async function handleCheckoutSubmit(event) {
    event.preventDefault();
    const form = $("#checkoutForm");
    if (!form) return;
    clearFormErrors(form);
    const { valid, values } = validateCheckout();
    if (!valid) return;
    const totals = getCartTotals();
    if (!totals.positions) {
      showFormError(form, "Спецификация пуста. Добавьте материалы из каталога и попробуйте снова.");
      return;
    }
    const payload = {
      company: values.company,
      bin: values.bin,
      name: values.name,
      phone: values.phone,
      email: values.email,
      city: values.city,
      comment: values.comment,
      consent: values.consent,
      items: state.cart.map((entry) => ({ id: entry.id, qty: entry.qty }))
    };
    if (STATIC_MODE) {
      showStaticCheckoutDraft(totals, values, buildOrderDraft(values, totals));
      return;
    }
    const button = $("#checkoutSubmit");
    setButtonLoading(button, true, "Отправляем заявку…");
    try {
      const result = await postJSON("/api/orders", payload);
      const orderId = result.id || result.orderId || "—";
      const snapshot = { positions: totals.positions, weight: totals.weight, total: totals.total };
      state.cart = [];
      saveCart();
      updateCartUI({ bump: false });
      showCheckoutSuccess(orderId, snapshot, values);
    } catch (error) {
      if (error.fields) {
        Object.keys(error.fields).forEach((name) => {
          const input = form.querySelector(`[name="${name}"]`);
          if (input) setFieldError(input, error.fields[name]);
        });
      }
      showFormError(form, error.message);
    } finally {
      setButtonLoading(button, false);
    }
  }

  function showCheckoutSuccess(orderId, totals, values) {
    state.checkoutCompleted = true;
    const formView = $("#checkoutFormView");
    const success = $("#checkoutSuccess");
    const dialog = $("#checkoutDialog");
    if (!success || !formView || !dialog) return;
    formView.hidden = true;
    success.hidden = false;
    success.innerHTML = `<div class="success">
        <div class="success__icon" aria-hidden="true">${icon("check")}</div>
        <p class="success__eyebrow">Заявка принята</p>
        <h2 class="success__title" id="checkoutSuccessTitle">Спасибо! Заявка у нас.</h2>
        <p class="success__text">Менеджер проверит наличие, рассчитает доставку и свяжется с вами в течение рабочего дня. Если вопрос срочный — позвоните нам.</p>
        <div class="success__order"><span>Номер заявки</span><strong>${escapeHTML(orderId)}</strong></div>
        <div class="success__details">${totals.positions} ${pluralPositions(totals.positions)} · ${formatNumber(totals.weight)} кг · ${formatNumber(totals.total)} ${CURRENCY} с НДС<br>${escapeHTML(values.company)}, ${escapeHTML(values.city)}</div>
        <div class="success__actions">
          <button class="btn btn--dark btn--lg" type="button" id="successCatalog">Вернуться в каталог ${icon("arrow-right")}</button>
          <a class="btn btn--outline btn--lg" href="${PHONE_HREF}">${icon("phone")}Позвонить</a>
        </div>
      </div>`;
    dialog.setAttribute("aria-labelledby", "checkoutSuccessTitle");
    const scrollArea = dialog.querySelector(".checkout");
    if (scrollArea) scrollArea.scrollTop = 0;
    const heading = $("#checkoutSuccessTitle");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      window.setTimeout(() => heading.focus({ preventScroll: true }), 80);
    }
  }

  function pluralPositions(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return "позиция";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "позиции";
    return "позиций";
  }

  function initCheckout() {
    const form = $("#checkoutForm");
    if (!form) return;
    form.addEventListener("submit", handleCheckoutSubmit);
    form.addEventListener("input", (event) => {
      const input = event.target;
      if (input && input.closest(".field.has-error")) setFieldError(input, "");
    });
    form.addEventListener("change", (event) => {
      const input = event.target;
      if (input && input.closest(".field.has-error")) setFieldError(input, "");
    });
    const success = $("#checkoutSuccess");
    if (success) {
      success.addEventListener("click", (event) => {
        if (event.target.closest("#successCatalog")) goToCatalogFromDialog("checkoutDialog");
      });
    }
  }

  /* ======================================================================
     Образцы и консультация
     ====================================================================== */

  const CALLBACK_COPY = {
    sample: {
      kicker: "Образцы для испытаний",
      title: "Получить образцы",
      subtitle: "Расскажите, что производите и какие свойства важны. Подберём материал и согласуем отправку образца.",
      icon: "flask",
      type: "sample",
      defaultInterest: "Полимеры СИБУР / Ставролен / ИЗП",
      loading: "Отправляем запрос…"
    },
    callback: {
      kicker: "Консультация технолога",
      title: "Обсудим вашу задачу",
      subtitle: "Оставьте контакты — уточним требования к изделию и поможем выбрать полимер, мастербатч или аналог.",
      icon: "headset",
      type: "callback",
      defaultInterest: "Подбор аналога импортной марки",
      loading: "Отправляем заявку…"
    }
  };

  function interestForProduct(product) {
    if (!product) return null;
    if (product.category === "polymer") return "Полимеры СИБУР / Ставролен / ИЗП";
    if (product.family === "Цветные") return "Цветные мастербатчи";
    if (product.family === "Белые" || product.family === "Чёрные") return "Белые и чёрные мастербатчи";
    return "Функциональные мастербатчи";
  }

  function openCallback(mode, prefill) {
    const config = CALLBACK_COPY[mode] || CALLBACK_COPY.callback;
    const dialog = $("#callbackDialog");
    const form = $("#callbackForm");
    const formView = $("#callbackFormView");
    const success = $("#callbackSuccess");
    if (!dialog || !form) return;
    closeMenu();
    form.reset();
    clearFormErrors(form);
    $("#cbType").value = config.type;
    $("#callbackKicker").textContent = config.kicker;
    $("#callbackTitle").textContent = config.title;
    $("#callbackSubtitle").textContent = config.subtitle;
    const iconUse = dialog.querySelector(".callback__icon use");
    if (iconUse) iconUse.setAttribute("href", `#i-${config.icon}`);
    const interest = $("#cbInterest");
    let selectedInterest = config.defaultInterest;
    let prefilledMessage = "";
    if (prefill && prefill.name) {
      selectedInterest = interestForProduct(prefill) || selectedInterest;
      const productLabel = prefill.name.includes(prefill.sku) ? prefill.name : `${prefill.name} (${prefill.sku})`;
      prefilledMessage = `Интересует образец: ${productLabel}.`;
      if (mode === "sample") {
        $("#callbackTitle").textContent = "Запросить образец";
        $("#callbackSubtitle").textContent = `Оформим запрос на образец: ${productLabel}. Уточним технологию переработки и согласуем доставку.`;
      }
    }
    if (prefill && prefill.interest) selectedInterest = prefill.interest;
    if (prefill && prefill.message) prefilledMessage = prefill.message;
    if (interest) {
      const options = Array.from(interest.options);
      if (!options.some((option) => option.value === selectedInterest)) {
        const custom = document.createElement("option");
        custom.value = selectedInterest;
        custom.textContent = selectedInterest;
        interest.appendChild(custom);
      }
      interest.value = selectedInterest;
    }
    $("#cbMessage").value = prefilledMessage;
    if (formView) formView.hidden = false;
    if (success) {
      success.hidden = true;
      success.innerHTML = "";
    }
    dialog.setAttribute("aria-labelledby", "callbackTitle");
    openDialog(dialog);
    const scrollArea = dialog.querySelector(".callback");
    if (scrollArea) scrollArea.scrollTop = 0;
    window.setTimeout(() => {
      const nameField = $("#cbName");
      if (nameField) nameField.focus({ preventScroll: true });
    }, 70);
  }

  function validateCallback() {
    const form = $("#callbackForm");
    const name = $("#cbName");
    const contact = $("#cbContact");
    const consent = $("#cbConsent");
    let valid = true;
    let firstInvalid = null;
    const mark = (input, message) => {
      setFieldError(input, message);
      if (message) {
        valid = false;
        if (!firstInvalid) firstInvalid = input;
      }
    };
    mark(name, name.value.trim() ? "" : "Укажите, как к вам обращаться");
    const contactValue = contact.value.trim();
    let contactError = "";
    if (!contactValue) contactError = "Укажите телефон или email для ответа";
    else if (contactValue.includes("@")) contactError = validateEmail(contactValue);
    else if (/[a-zа-яё]/i.test(contactValue)) contactError = "Проверьте телефон или email: номер — от 10 цифр, email — вида name@company.kz";
    else contactError = validatePhone(contactValue);
    mark(contact, contactError);
    mark(consent, consent.checked ? "" : "Нужно согласие на обработку персональных данных");
    if (!valid && firstInvalid) firstInvalid.focus({ preventScroll: false });
    return { valid, form };
  }

  async function handleCallbackSubmit(event) {
    event.preventDefault();
    const form = $("#callbackForm");
    if (!form) return;
    clearFormErrors(form);
    const { valid } = validateCallback();
    if (!valid) return;
    const payload = {
      type: $("#cbType").value,
      name: $("#cbName").value.trim(),
      company: $("#cbCompany").value.trim(),
      contact: $("#cbContact").value.trim(),
      interest: $("#cbInterest").value,
      message: $("#cbMessage").value.trim(),
      consent: $("#cbConsent").checked
    };
    if (STATIC_MODE) {
      showStaticCallbackDraft(payload, buildCallbackDraft(payload));
      return;
    }
    const button = $("#callbackSubmit");
    setButtonLoading(button, true, CALLBACK_COPY[payload.type] ? CALLBACK_COPY[payload.type].loading : "Отправляем…");
    try {
      const result = await postJSON("/api/callbacks", payload);
      showCallbackSuccess(result.id || "—", payload);
    } catch (error) {
      if (error.fields) {
        Object.keys(error.fields).forEach((fieldName) => {
          const input = form.querySelector(`[name="${fieldName}"]`);
          if (input) setFieldError(input, error.fields[fieldName]);
        });
      }
      showFormError(form, error.message);
    } finally {
      setButtonLoading(button, false);
    }
  }

  function showCallbackSuccess(requestId, payload) {
    const dialog = $("#callbackDialog");
    const formView = $("#callbackFormView");
    const success = $("#callbackSuccess");
    if (!dialog || !success || !formView) return;
    const isSample = payload.type === "sample";
    formView.hidden = true;
    success.hidden = false;
    success.innerHTML = `<div class="success">
        <div class="success__icon" aria-hidden="true">${icon("check")}</div>
        <p class="success__eyebrow">${isSample ? "Запрос на образцы принят" : "Обращение принято"}</p>
        <h2 class="success__title" id="callbackSuccessTitle">${isSample ? "Образцы уже в планах." : "Спасибо! Мы на связи."}</h2>
        <p class="success__text">${isSample ? "Уточним детали и согласуем отправку образца. Обычно связываемся в течение рабочего дня." : "Технолог изучит ваш запрос и свяжется с вами в течение рабочего дня, чтобы обсудить задачу и следующие шаги."}</p>
        <div class="success__order"><span>Номер обращения</span><strong>${escapeHTML(requestId)}</strong></div>
        <div class="success__actions">
          <button class="btn btn--dark btn--lg" type="button" data-close-dialog="callbackDialog">Хорошо</button>
          <a class="btn btn--outline btn--lg" href="${PHONE_HREF}">${icon("phone")}Позвонить</a>
        </div>
      </div>`;
    dialog.setAttribute("aria-labelledby", "callbackSuccessTitle");
    const scrollArea = dialog.querySelector(".callback");
    if (scrollArea) scrollArea.scrollTop = 0;
    const heading = $("#callbackSuccessTitle");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      window.setTimeout(() => heading.focus({ preventScroll: true }), 80);
    }
  }

  function initCallback() {
    const form = $("#callbackForm");
    if (!form) return;
    form.addEventListener("submit", handleCallbackSubmit);
    form.addEventListener("input", (event) => {
      if (event.target && event.target.closest(".field.has-error")) setFieldError(event.target, "");
    });
    form.addEventListener("change", (event) => {
      if (event.target && event.target.closest(".field.has-error")) setFieldError(event.target, "");
    });
  }

  /* ======================================================================
     Color Lab
     ====================================================================== */

  function specValue(product, label) {
    const spec = product.specs.find((item) => item.label === label);
    return spec ? spec.value : "";
  }

  function renderLabColor(productId, animate) {
    const product = state.productMap.get(productId);
    if (!product) return;
    state.labColor = productId;
    const preview = $("#labPreview");
    const artNode = $("#labPreviewArt");
    if (!preview || !artNode) return;
    preview.style.setProperty("--lab-bg", product.art.bg);
    preview.style.setProperty("--lab-ink", product.art.ink);
    artNode.classList.remove("is-swapping");
    artNode.innerHTML = `<span class="lab-preview__watermark" aria-hidden="true">${escapeHTML(product.art.label)}</span>${pelletPileSVG(product)}`;
    if (animate !== false) {
      void artNode.offsetWidth;
      artNode.classList.add("is-swapping");
    }
    const ralValue = specValue(product, "Цвет по RAL");
    const [ralCode, ...ralNameParts] = ralValue.split(" · ");
    const ralName = ralNameParts.join(" · ");
    const previewCode = $("#labPreviewCode");
    if (previewCode) previewCode.textContent = ralCode || product.sku;
    const previewFamily = $("#labPreviewFamily");
    if (previewFamily) previewFamily.textContent = product.family;
    const previewOrigin = $("#labPreviewOrigin");
    if (previewOrigin) previewOrigin.textContent = product.origin || product.sourceLabel || "";
    const overline = $("#labInfoOverline");
    if (overline) overline.textContent = `RAL ${ralCode || ""} · ${ralName}`;
    const title = $("#labInfoTitle");
    if (title) title.textContent = product.name.replace(/\s+RAL\s+\d+/i, "");
    const dose = $("#labDose");
    if (dose) dose.textContent = specValue(product, "Рекомендуемая доза") || "2–4 %";
    const temp = $("#labTemp");
    if (temp) temp.textContent = specValue(product, "Термостабильность") || "до 260 °C";
    $$("[data-lab-color]").forEach((button) => {
      const active = button.dataset.labColor === productId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function initLab() {
    const swatches = $("#labSwatches");
    if (!swatches) return;
    swatches.addEventListener("click", (event) => {
      const button = event.target.closest("[data-lab-color]");
      if (!button) return;
      renderLabColor(button.dataset.labColor, true);
    });
    const addButton = $("#labAdd");
    if (addButton) {
      addButton.addEventListener("click", () => {
        if (addToCart(state.labColor, MIN_QTY)) openCart();
      });
    }
    renderLabColor(state.labColor, false);
  }

  /* ======================================================================
     Отраслевые решения
     ====================================================================== */

  const SOLUTIONS = {
    packaging: {
      label: "Упаковка",
      title: "Упаковка, которая выглядит дорого и ведёт себя предсказуемо.",
      text: "Плёнки, контейнеры, крышки и ламинация. Подбираем полимер СИБУР, Ставролен или ИЗП и совместимый мастербатч так, чтобы линия работала на скорости, а тираж держал цвет и геометрию.",
      needs: ["Точная текучесть", "Прочность плёнки", "Стабильный цвет"],
      productIds: ["sibur-sibex-pp-h451-im2", "sibur-hd10500-fe", "izp-ll-18l01-fe", "mb-w70"]
    },
    automotive: {
      label: "Автопром",
      title: "Полиолефины для автокомпонентов и технических деталей.",
      text: "Литьевые ПП и ПЭВП для деталей, которые должны держать геометрию и выдерживать рабочие нагрузки. Для наружных элементов и окрашенных деталей подбираем УФ-стабилизацию и цвет.",
      needs: ["Стабильная усадка", "Жёсткость", "Стойкость к УФ"],
      productIds: ["sibur-sibex-pp-h552-im2", "stavrolen-ppg1350-21", "izp-hd-60l08-im-uv", "mb-uv622"]
    },
    construction: {
      label: "Стройка и ЖКХ",
      title: "Долговечные решения для труб, профилей и инженерных сетей.",
      text: "ПЭВП для напорных и безнапорных труб, листов и профилей. Для изделий на открытом воздухе и материалов с требованиями к огнестойкости подбираем совместимые функциональные мастербатчи.",
      needs: ["Длительная прочность", "Химстойкость", "Огнезащита"],
      productIds: ["stavrolen-pe6pp-32", "stavrolen-pe-273-83", "mb-b45", "mb-fr710"]
    },
    logistics: {
      label: "Логистика и тара",
      title: "Прочная тара и упаковка для складов, теплиц и перевозок.",
      text: "Ящики, лотки, паллеты, контейнеры и транспортная плёнка. ПЭВП и ЛПЭНП от ИЗП, СИБУР и Ставролена помогают получить нужный баланс жёсткости, ударной вязкости и стойкости к погодным нагрузкам.",
      needs: ["Ударная вязкость", "Жёсткость", "Стойкость к УФ"],
      productIds: ["izp-hd-63l08-im", "izp-hd-60l08-im-uv", "izp-ll-18l01-fe", "mb-b45"]
    },
    household: {
      label: "Товары для дома",
      title: "Материал для вещей, которыми пользуются каждый день.",
      text: "Контейнеры, стаканы, крышки, вёдра и хозяйственные товары. Осветлённые марки ПП и литьевые ПЭВП дают ровную поверхность и точную геометрию, а мастербатчи раскрывают задуманный цвет.",
      needs: ["Высокая текучесть", "Точный цвет", "Стабильность размеров"],
      productIds: ["sibur-sibex-pp-h451-im2", "stavrolen-ppg1350-21", "sibur-hd13570-im", "mb-nu10"]
    },
    agriculture: {
      label: "Агропром",
      title: "Плёнки, ящики и УФ-защита для полей и тепличных хозяйств.",
      text: "Сельхозплёнка, ящики для урожая, ёмкости и садовый инвентарь. ЛПЭНП ИЗП и УФ-стабилизированный ПЭВП в сочетании с чёрными и светостабилизирующими мастербатчами помогают пережить сезон.",
      needs: ["УФ-стабильность", "Эластичность", "Прочность"],
      productIds: ["izp-ll-18l01-fe", "izp-hd-60l08-im-uv", "mb-uv622", "mb-b45"]
    }
  };

  const SOLUTION_ORDER = ["packaging", "automotive", "construction", "logistics", "household", "agriculture"];

  function renderSolution(key, animate) {
    const data = SOLUTIONS[key];
    if (!data) return;
    state.solution = key;
    const panel = $("#solutionPanel");
    if (!panel) return;
    $$(".solution-tab").forEach((tab) => {
      const active = tab.dataset.industryTab === key;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });
    const number = String(SOLUTION_ORDER.indexOf(key) + 1).padStart(2, "0");
    panel.setAttribute("aria-labelledby", `tab-${key}`);
    $("#solutionEyebrow").textContent = `${number} / ${data.label}`;
    $("#solutionTitle").textContent = data.title;
    $("#solutionText").textContent = data.text;
    $("#solutionNeeds").innerHTML = data.needs.map((need) => `<span class="need-pill">${escapeHTML(need)}</span>`).join("");
    $("#solutionProducts").innerHTML = data.productIds.map((id) => {
      const product = state.productMap.get(id);
      if (!product) return "";
      return `<button class="solution-product" type="button" data-open-product="${product.id}" aria-label="Открыть материал: ${escapeHTML(product.name)}">
        <span class="solution-product__art" style="--art-bg:${product.art.bg};--art-ink:${product.art.ink}" aria-hidden="true">${pelletPileSVG(product)}</span>
        <span class="solution-product__info">
          <span class="solution-product__name">${escapeHTML(product.name)}</span>
          <span class="solution-product__meta"><strong>${formatNumber(product.price)} ${CURRENCY}/кг</strong><i></i><span>${escapeHTML(product.sourceLabel || product.sku)}</span></span>
        </span>
        ${icon("arrow-up-right", "icon solution-product__arrow")}
      </button>`;
    }).join("");
    const allButton = $("#solutionAll");
    if (allButton) allButton.dataset.industry = key;
    if (animate !== false) {
      panel.classList.remove("is-entering");
      void panel.offsetWidth;
      panel.classList.add("is-entering");
    }
  }

  function initSolutions() {
    const tabs = $("#solutionTabs");
    const panel = $("#solutionPanel");
    if (!tabs || !panel) return;
    tabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-industry-tab]");
      if (tab) renderSolution(tab.dataset.industryTab, true);
    });
    tabs.addEventListener("keydown", (event) => {
      const tab = event.target.closest("[data-industry-tab]");
      if (!tab) return;
      const currentIndex = SOLUTION_ORDER.indexOf(tab.dataset.industryTab);
      let nextIndex = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (currentIndex + 1) % SOLUTION_ORDER.length;
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + SOLUTION_ORDER.length) % SOLUTION_ORDER.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = SOLUTION_ORDER.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      const nextKey = SOLUTION_ORDER[nextIndex];
      renderSolution(nextKey, true);
      const nextTab = tabs.querySelector(`[data-industry-tab="${nextKey}"]`);
      if (nextTab) nextTab.focus();
    });
    panel.addEventListener("click", (event) => {
      const productButton = event.target.closest("[data-open-product]");
      if (productButton) openProduct(productButton.dataset.openProduct);
    });
    const allButton = $("#solutionAll");
    if (allButton) {
      allButton.addEventListener("click", () => {
        goToCatalogWithFilters({ category: "all", industry: state.solution, query: "", sort: "popular" });
      });
    }
    renderSolution(state.solution, false);
  }

  function goToCatalogWithFilters(next) {
    applyCatalogState({
      category: next.category || "all",
      source: "all",
      industry: next.industry || "all",
      query: next.query || "",
      sort: next.sort || "popular"
    }, { animate: true, resetPaging: true });
    scrollToCatalog();
  }

  /* ======================================================================
     Навигация, меню, поиск, плавные появления
     ====================================================================== */

  function initHeader() {
    const header = $("#siteHeader");
    const toggle = $("#menuToggle");
    const menu = $("#mobileMenu");
    if (!header || !toggle || !menu) return;
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 10);
    const fitMenuToViewport = () => {
      const headerBottom = Math.max(0, header.getBoundingClientRect().bottom);
      const available = Math.max(280, window.innerHeight - headerBottom);
      menu.style.height = `${available}px`;
      menu.style.maxHeight = `${available}px`;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    toggle.addEventListener("click", () => {
      const willOpen = !menu.classList.contains("is-open");
      if (willOpen) {
        fitMenuToViewport();
        menu.classList.add("is-open");
        menu.setAttribute("aria-hidden", "false");
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", "Закрыть меню");
        header.classList.add("is-menu-open");
        document.documentElement.classList.add("menu-open");
      } else {
        closeMenu();
      }
    });
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) closeMenu();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.classList.contains("is-open")) closeMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 1180) closeMenu();
      else if (menu.classList.contains("is-open")) fitMenuToViewport();
    });
    const headerSearch = $("#headerSearch");
    if (headerSearch) {
      headerSearch.addEventListener("click", () => {
        const search = $("#catalogSearch");
        const catalog = $("#catalog");
        if (catalog) catalog.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
        window.setTimeout(() => { if (search) search.focus({ preventScroll: true }); }, prefersReducedMotion ? 0 : 420);
      });
    }
  }

  function initReveal() {
    if (prefersReducedMotion || !("IntersectionObserver" in window)) return;
    const targets = $$(".section-head, .lab__copy, .lab__card-wrap, .solution-tabs, .process__head, .faq__intro, .cta-panel");
    targets.forEach((node) => node.classList.add("reveal"));
    const labCard = $(".lab__card-wrap");
    if (labCard) labCard.style.transitionDelay = "90ms";
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -36px 0px" });
    targets.forEach((node) => observer.observe(node));
  }

  function bindGlobalEvents() {
    document.addEventListener("click", (event) => {
      const copyButton = event.target.closest(".js-copy-draft");
      if (copyButton) {
        event.preventDefault();
        copyDraftText(copyButton);
        return;
      }
      const closer = event.target.closest("[data-close-dialog]");
      if (closer) {
        closeDialogById(closer.dataset.closeDialog);
        return;
      }
      const opener = event.target.closest("[data-open]");
      if (opener) {
        event.preventDefault();
        const mode = opener.dataset.open === "sample" ? "sample" : "callback";
        let prefill = null;
        if (mode === "sample" && opener.closest(".lab-swatches")) {
          prefill = {
            interest: "Цветные мастербатчи",
            message: "Хочу подобрать индивидуальный оттенок под мой продукт. Нужна консультация по выкраске."
          };
        }
        openCallback(mode, prefill);
        return;
      }
      const categoryLink = event.target.closest("[data-cat-link]");
      if (categoryLink) {
        closeMenu();
        const category = categoryLink.dataset.catLink;
        const family = categoryLink.dataset.chooseFamily || "";
        const source = categoryLink.dataset.chooseSource || "all";
        applyCatalogState({ category, source, industry: "all", query: family, sort: "popular" }, { animate: true, resetPaging: true });
      }
    });
  }

  function initCatalogEvents() {
    const tabs = $("#categoryTabs");
    const sourceFilters = $("#sourceFilters");
    const filters = $("#industryFilters");
    const search = $("#catalogSearch");
    const sort = $("#catalogSort");
    const loadMore = $("#loadMore");
    const reset = $("#resetFilters");
    const grid = $("#catalogGrid");

    if (tabs) {
      tabs.addEventListener("click", (event) => {
        const tab = event.target.closest("[data-category]");
        if (!tab) return;
        state.category = tab.dataset.category;
        state.source = "all";
        syncCatalogControls();
        renderCatalog({ resetPaging: true, animate: true });
      });
    }

    if (sourceFilters) {
      sourceFilters.addEventListener("click", (event) => {
        const chip = event.target.closest("[data-source]");
        if (!chip || chip.dataset.source === state.source) return;
        state.source = chip.dataset.source;
        state.industry = "all";
        const requiredCategory = SOURCE_CATEGORY[state.source];
        if (requiredCategory && state.category !== "all" && state.category !== requiredCategory) {
          state.category = requiredCategory;
        }
        syncCatalogControls();
        renderCatalog({ resetPaging: true, animate: true });
      });
    }

    if (filters) {
      filters.addEventListener("click", (event) => {
        const chip = event.target.closest("[data-industry]");
        if (!chip || chip.dataset.industry === state.industry) return;
        state.industry = chip.dataset.industry;
        syncCatalogControls();
        renderCatalog({ resetPaging: true, animate: true });
      });
    }

    let searchTimer = null;
    if (search) {
      search.addEventListener("input", () => {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
          state.query = search.value;
          renderCatalog({ resetPaging: true, animate: false });
        }, 140);
      });
      search.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && search.value) {
          search.value = "";
          state.query = "";
          renderCatalog({ resetPaging: true, animate: false });
        }
      });
    }

    if (sort) {
      sort.addEventListener("change", () => {
        state.sort = sort.value;
        renderCatalog({ resetPaging: true, animate: true });
      });
    }

    if (loadMore) {
      loadMore.addEventListener("click", () => {
        state.visible += getPageSize();
        renderCatalog({ resetPaging: false, animate: true });
      });
    }

    if (reset) {
      reset.addEventListener("click", () => {
        applyCatalogState({ category: "all", source: "all", industry: "all", query: "", sort: "popular" }, { animate: true, resetPaging: true });
        if (search) search.focus({ preventScroll: true });
      });
    }

    if (grid) {
      grid.addEventListener("click", (event) => {
        const addButton = event.target.closest("[data-add]");
        if (addButton) {
          const product = state.productMap.get(addButton.dataset.add);
          if (!product) return;
          addToCart(product.id, MIN_QTY);
          const original = `<span class="card-add__label">В корзину</span>`;
          if (!addButton.dataset.busy) {
            if (!addButton.dataset.original) addButton.dataset.original = addButton.innerHTML;
            addButton.dataset.busy = "1";
            addButton.classList.add("is-added");
            addButton.innerHTML = `${icon("check")}<span class="card-add__label">Добавлено</span>`;
            window.setTimeout(() => {
              if (!addButton.isConnected) return;
              addButton.classList.remove("is-added");
              addButton.innerHTML = addButton.dataset.original || original;
              delete addButton.dataset.busy;
            }, 1500);
          }
          showToast(`<strong>${escapeHTML(product.name)}</strong> · ${MIN_QTY} кг добавлено в спецификацию`, { label: "Открыть", onClick: openCart });
          return;
        }
        const productButton = event.target.closest("[data-product]");
        if (productButton) openProduct(productButton.dataset.product);
      });
    }
  }

  /* ======================================================================
     Запуск
     ====================================================================== */

  async function init() {
    renderHeroArt();
    initHeader();
    initDialogs();
    initProductDialog();
    initCart();
    initCheckout();
    initCallback();
    initCatalogEvents();
    bindGlobalEvents();
    initReveal();
    applyStaticModeUI();

    try {
      const response = await fetch("data/products.json", { headers: { "Accept": "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const products = await response.json();
      if (!Array.isArray(products) || !products.length) throw new Error("Каталог пуст");
      state.products = products;
      state.productMap = new Map(products.map((product) => [product.id, product]));
    } catch (error) {
      renderCatalogError();
      return;
    }

    state.ready = true;
    state.cart = loadCart();
    state.visible = getPageSize();
    updateCounts();
    updateCartBadge(false);
    syncCatalogControls();
    renderCatalog({ resetPaging: true, animate: true });
    renderCart();
    initLab();
    initSolutions();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
