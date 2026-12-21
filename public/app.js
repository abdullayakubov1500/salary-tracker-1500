(() => {
  "use strict";

  // =========================================================================
  // Константы и справочники
  // =========================================================================
  const STORAGE_KEYS = {
    operations: "finance.operations.v1",
    views: "finance.views.v1",
    settings: "finance.settings.v1",
    seeded: "finance.seeded.v1"
  };

  const CURRENCIES = {
    RUB: { symbol: "₽", name: "Российский рубль" },
    USD: { symbol: "$", name: "Доллар США" },
    EUR: { symbol: "€", name: "Евро" },
    KZT: { symbol: "₸", name: "Тенге" }
  };

  const CATEGORIES = {
    expense: [
      { name: "Аренда", icon: "home" },
      { name: "Коммуналка", icon: "bolt" },
      { name: "Продукты", icon: "cart" },
      { name: "Подписки", icon: "repeat" },
      { name: "Транспорт", icon: "bus" },
      { name: "Связь", icon: "phone" },
      { name: "Здоровье", icon: "heart" },
      { name: "Развлечения", icon: "film" },
      { name: "Одежда", icon: "shirt" },
      { name: "Образование", icon: "book" },
      { name: "Кафе и рестораны", icon: "coffee" },
      { name: "Прочие расходы", icon: "dots" }
    ],
    income: [
      { name: "Зарплата", icon: "briefcase" },
      { name: "Подработка", icon: "laptop" },
      { name: "Премия", icon: "star" },
      { name: "Фриланс", icon: "code" },
      { name: "Подарок", icon: "gift" },
      { name: "Возврат долга", icon: "undo" },
      { name: "Инвестиции", icon: "chart" },
      { name: "Прочие доходы", icon: "dots" }
    ]
  };

  const CHART_PALETTE = [
    "#0066FF",
    "#3B82F6",
    "#60A5FA",
    "#93C5FD",
    "#F05252",
    "#64748B",
    "#94A3B8"
  ];

  const NUMBER_FORMATTER = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });

  const MONTH_LONG_FMT = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" });
  const MONTH_SHORT_FMT = new Intl.DateTimeFormat("ru-RU", { month: "short" });
  const DATE_GROUP_FMT = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", weekday: "short" });
  const DATE_FULL_FMT = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
  const TIME_FMT = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const DATETIME_FMT = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  // =========================================================================
  // Утилиты
  // =========================================================================
  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function toLocalISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseISODate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addMonthsToISO(ym, delta) {
    const [y, m] = ym.split("-").map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
  }

  function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split("-").map(Number);
    const label = MONTH_LONG_FMT.format(new Date(y, m - 1, 1)).replace(/\s*г\.?$/, "");
    return capitalize(label);
  }

  function getCurrencySymbol(code = state.settings.currency) {
    return (CURRENCIES[code] || CURRENCIES.RUB).symbol;
  }

  function formatMoney(minorUnits, currencyCode = state.settings.currency) {
    const sign = minorUnits < 0 ? "−" : "";
    const absMajor = Math.abs(minorUnits) / 100;
    return `${sign}${NUMBER_FORMATTER.format(absMajor)} ${getCurrencySymbol(currencyCode)}`;
  }

  function formatSignedMoney(minorUnits, type, currencyCode = state.settings.currency) {
    const prefix = type === "income" ? "+" : "−";
    const absMajor = Math.abs(minorUnits) / 100;
    return `${prefix}${NUMBER_FORMATTER.format(absMajor)} ${getCurrencySymbol(currencyCode)}`;
  }

  function getCategoryIcon(type, name) {
    const list = CATEGORIES[type] || [];
    const found = list.find((c) => c.name === name);
    return found ? found.icon : "dots";
  }

  function isValidISODate(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const [y, m, d] = str.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function createSvgUse(iconName, className = "icon") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#icon-${iconName}`);
    svg.appendChild(use);
    return svg;
  }

  function appendHighlightedText(container, text, query) {
    if (!query) {
      container.textContent = text;
      return;
    }
    const lowerText = text.toLowerCase();
    const lowerQuery = query.toLowerCase();
    let idx = 0;
    let matchIdx = lowerText.indexOf(lowerQuery, idx);
    if (matchIdx === -1) {
      container.textContent = text;
      return;
    }
    while (matchIdx !== -1) {
      if (matchIdx > idx) {
        container.appendChild(document.createTextNode(text.slice(idx, matchIdx)));
      }
      const mark = document.createElement("mark");
      mark.textContent = text.slice(matchIdx, matchIdx + query.length);
      container.appendChild(mark);
      idx = matchIdx + query.length;
      matchIdx = lowerText.indexOf(lowerQuery, idx);
    }
    if (idx < text.length) {
      container.appendChild(document.createTextNode(text.slice(idx)));
    }
  }

  // =========================================================================
  // Слой хранения (localStorage + fallback in-memory)
  // =========================================================================
  let storageAvailable = true;
  let backendEnabled = false;
  let lastSavedAt = null;

  async function apiRequest(url, method = "GET", body = null) {
    try {
      const opts = { method, headers: {} };
      if (body !== null) {
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(url, opts);
      if (res.status === 401 && backendEnabled) {
        showAuthScreen();
        throw new Error("Требуется авторизация");
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      lastSavedAt = new Date();
      updateFooterMeta();
      return await res.json();
    } catch (err) {
      showToast(`Ошибка синхронизации с сервером: ${err.message}`, "danger");
      throw err;
    }
  }

  function setStorageBanner(visible) {
    const banner = document.getElementById("storage-banner");
    if (banner) banner.hidden = !visible;
  }

  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      storageAvailable = false;
      setStorageBanner(true);
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      storageAvailable = true;
      setStorageBanner(false);
      return true;
    } catch {
      storageAvailable = false;
      setStorageBanner(true);
      return false;
    }
  }

  function loadJsonKey(key, fallback, onCorrupt) {
    const raw = safeStorageGet(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      if (onCorrupt) onCorrupt();
      return fallback;
    }
  }

  function persistAll({ operations = false, views = false, settings = false } = {}) {
    if (operations) {
      safeStorageSet(STORAGE_KEYS.operations, JSON.stringify(state.operations));
    }
    if (views) {
      safeStorageSet(STORAGE_KEYS.views, JSON.stringify(state.views));
    }
    if (settings) {
      safeStorageSet(STORAGE_KEYS.settings, JSON.stringify(state.settings));
    }
    lastSavedAt = new Date();
    updateFooterMeta();
  }

  // =========================================================================
  // Демо-данные (Seed, ~36 операций за 3 месяца)
  // =========================================================================
  function buildSeedOperations() {
    const now = new Date();
    const todayDay = now.getDate();
    const baseTs = now.getTime() - 1000 * 60 * 60 * 24;

    const specs = [
      // Текущий месяц (offset 0)
      { offset: 0, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
      { offset: 0, day: 3, type: "expense", category: "Коммуналка", amount: 6200, comment: "Электричество, вода, отопление" },
      { offset: 0, day: 4, type: "expense", category: "Подписки", amount: 299, comment: "Яндекс Плюс" },
      { offset: 0, day: 4, type: "expense", category: "Подписки", amount: 199, comment: "iCloud 200 ГБ" },
      { offset: 0, day: 5, type: "expense", category: "Продукты", amount: 3420, comment: "Пятёрочка, закупка на неделю" },
      { offset: 0, day: 6, type: "expense", category: "Транспорт", amount: 1200, comment: "Пополнение тройки" },
      { offset: 0, day: 7, type: "expense", category: "Кафе и рестораны", amount: 890, comment: "Обед с коллегами" },
      { offset: 0, day: 8, type: "expense", category: "Продукты", amount: 2180, comment: "ВкусВилл" },
      { offset: 0, day: 9, type: "income", category: "Фриланс", amount: 25000, comment: "Лендинг для кофейни" },
      { offset: 0, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
      { offset: 0, day: 11, type: "expense", category: "Связь", amount: 650, comment: "Мобильная связь" },
      { offset: 0, day: 12, type: "expense", category: "Развлечения", amount: 1500, comment: "Кино" },
      { offset: 0, day: 13, type: "expense", category: "Продукты", amount: 2760, comment: "Рынок, овощи и фрукты" },
      { offset: 0, day: Math.min(14, todayDay), type: "expense", category: "Здоровье", amount: 1800, comment: "Аптека" },

      // Прошлый месяц (offset -1)
      { offset: -1, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
      { offset: -1, day: 3, type: "expense", category: "Коммуналка", amount: 5900, comment: "Ноябрь" },
      { offset: -1, day: 4, type: "expense", category: "Подписки", amount: 299, comment: "Яндекс Плюс" },
      { offset: -1, day: 4, type: "expense", category: "Подписки", amount: 199, comment: "iCloud" },
      { offset: -1, day: 5, type: "expense", category: "Продукты", amount: 3150, comment: "Закупка" },
      { offset: -1, day: 8, type: "expense", category: "Одежда", amount: 4900, comment: "Зимняя куртка" },
      { offset: -1, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
      { offset: -1, day: 12, type: "expense", category: "Транспорт", amount: 1200, comment: "Проездной" },
      { offset: -1, day: 15, type: "expense", category: "Продукты", amount: 2890, comment: "Супермаркет" },
      { offset: -1, day: 18, type: "income", category: "Премия", amount: 20000, comment: "Квартальная премия" },
      { offset: -1, day: 20, type: "expense", category: "Образование", amount: 3500, comment: "Курс английского" },
      { offset: -1, day: 22, type: "expense", category: "Кафе и рестораны", amount: 1240, comment: "Ужин" },
      { offset: -1, day: 25, type: "income", category: "Зарплата", amount: 95000, comment: "Зарплата" },
      { offset: -1, day: 27, type: "expense", category: "Продукты", amount: 3310, comment: "Закупка" },

      // Два месяца назад (offset -2)
      { offset: -2, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
      { offset: -2, day: 3, type: "expense", category: "Коммуналка", amount: 5400, comment: "Октябрь" },
      { offset: -2, day: 5, type: "expense", category: "Продукты", amount: 2980, comment: "Закупка" },
      { offset: -2, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
      { offset: -2, day: 14, type: "income", category: "Подработка", amount: 12000, comment: "Сборка мебели" },
      { offset: -2, day: 16, type: "expense", category: "Здоровье", amount: 2600, comment: "Стоматолог" },
      { offset: -2, day: 20, type: "expense", category: "Продукты", amount: 3050, comment: "Супермаркет" },
      { offset: -2, day: 25, type: "income", category: "Зарплата", amount: 95000, comment: "Зарплата" },
      { offset: -2, day: 28, type: "income", category: "Подарок", amount: 5000, comment: "День рождения" }
    ];

    const result = [];
    specs.forEach((item, idx) => {
      if (item.offset === 0 && item.day > todayDay) {
        return; // пропускаем дни будущего в текущем месяце
      }
      const targetMonth = new Date(now.getFullYear(), now.getMonth() + item.offset, 1);
      const daysInMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
      const clampedDay = Math.min(item.day, daysInMonth);
      const dt = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), clampedDay);
      const ts = baseTs + idx * 1000;

      result.push({
        id: generateId(),
        type: item.type,
        amountMinor: item.amount * 100,
        category: item.category,
        date: toLocalISODate(dt),
        comment: item.comment,
        createdAt: ts,
        updatedAt: ts
      });
    });

    return result;
  }

  // =========================================================================
  // Центральное состояние
  // =========================================================================
  const state = {
    user: null,
    currentPage: "home",
    operations: [],
    views: [],
    settings: {
      theme: "light",
      currency: "RUB"
    },
    filters: {
      type: "all",
      category: "all",
      month: "all",
      query: ""
    },
    sort: {
      key: "date",
      dir: "desc"
    },
    activeViewId: null,
    selectedIds: new Set(),
    flashId: null,
    removingIds: new Set(),
    formDefaults: {
      type: "expense",
      date: toLocalISODate(new Date())
    }
  };

  let undoState = null; // { kind: "ops" | "view", payload, timerId, remainingMs, startedAt, toastEl, paused }
  let pendingImportOps = null;
  let searchDebounceTimer = null;
  let lastTriggerEl = null;
  const countUpAnimations = new Map();

  // =========================================================================
  // Фильтрация, сортировка и расчёты (§9)
  // =========================================================================
  function getFilteredOperations() {
    const { type, category, month, query } = state.filters;
    const q = query.trim().toLowerCase();

    return state.operations.filter((op) => {
      if (type !== "all" && op.type !== type) return false;
      if (category !== "all" && op.category !== category) return false;
      if (month !== "all" && op.date.slice(0, 7) !== month) return false;
      if (q) {
        const inCat = op.category.toLowerCase().includes(q);
        const inComment = (op.comment || "").toLowerCase().includes(q);
        if (!inCat && !inComment) return false;
      }
      return true;
    });
  }

  function sortOperations(list) {
    const { key, dir } = state.sort;
    const mul = dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (key === "date") {
        if (a.date !== b.date) return a.date < b.date ? -mul : mul;
        return (a.createdAt - b.createdAt) * mul;
      }
      if (key === "category") {
        const cmp = a.category.localeCompare(b.category, "ru");
        if (cmp !== 0) return cmp * mul;
        return b.date.localeCompare(a.date);
      }
      if (key === "amount") {
        if (a.amountMinor !== b.amountMinor) return (a.amountMinor - b.amountMinor) * mul;
        return b.date.localeCompare(a.date);
      }
      return 0;
    });
  }

  function computeSummary(filtered) {
    let totalIncomeAll = 0;
    let totalExpenseAll = 0;
    for (const op of state.operations) {
      if (op.type === "income") totalIncomeAll += op.amountMinor;
      else totalExpenseAll += op.amountMinor;
    }
    const balanceMinor = totalIncomeAll - totalExpenseAll;

    let periodIncome = 0;
    let periodExpense = 0;
    for (const op of filtered) {
      if (op.type === "income") periodIncome += op.amountMinor;
      else periodExpense += op.amountMinor;
    }

    const savingsRate = periodIncome > 0
      ? ((periodIncome - periodExpense) / periodIncome) * 100
      : null;

    // Дельта месяц-к-месяцу
    const refMonth = state.filters.month !== "all"
      ? state.filters.month
      : toLocalISODate(new Date()).slice(0, 7);
    const prevMonth = addMonthsToISO(refMonth, -1);

    let refInc = 0, refExp = 0, prevInc = 0, prevExp = 0;
    for (const op of state.operations) {
      const m = op.date.slice(0, 7);
      if (m === refMonth) {
        if (op.type === "income") refInc += op.amountMinor;
        else refExp += op.amountMinor;
      } else if (m === prevMonth) {
        if (op.type === "income") prevInc += op.amountMinor;
        else prevExp += op.amountMinor;
      }
    }

    const incomeDelta = prevInc > 0 ? ((refInc - prevInc) / prevInc) * 100 : null;
    const expenseDelta = prevExp > 0 ? ((refExp - prevExp) / prevExp) * 100 : null;

    return {
      balanceMinor,
      periodIncome,
      periodExpense,
      savingsRate,
      incomeDelta,
      expenseDelta,
      refMonth
    };
  }

  function hasActiveFilters() {
    const { type, category, month, query } = state.filters;
    return type !== "all" || category !== "all" || month !== "all" || query.trim() !== "";
  }

  // =========================================================================
  // Count-up анимация для карточек сводки
  // =========================================================================
  function animateNumber(el, targetValue, formatter, key) {
    if (countUpAnimations.has(key)) {
      cancelAnimationFrame(countUpAnimations.get(key).rafId);
    }

    const prevValue = countUpAnimations.has(key) ? countUpAnimations.get(key).current : targetValue;
    if (prefersReducedMotion() || prevValue === targetValue) {
      countUpAnimations.set(key, { current: targetValue, rafId: null });
      el.textContent = formatter(targetValue);
      return;
    }

    const duration = 500;
    const startTime = performance.now();
    const diff = targetValue - prevValue;

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(prevValue + diff * eased);
      el.textContent = formatter(current);
      if (t < 1) {
        const rafId = requestAnimationFrame(step);
        countUpAnimations.set(key, { current, rafId });
      } else {
        countUpAnimations.set(key, { current: targetValue, rafId: null });
        el.textContent = formatter(targetValue);
      }
    };

    const rafId = requestAnimationFrame(step);
    countUpAnimations.set(key, { current: prevValue, rafId });
  }

  // =========================================================================
  // Рендеринг (единый pipeline: сводка -> фильтры/чипы -> таблица -> графики)
  // =========================================================================
  function render() {
    const filtered = getFilteredOperations();
    const sorted = sortOperations(filtered);
    const summary = computeSummary(filtered);

    renderSummary(summary, filtered.length);
    renderKpiVisuals(summary);
    renderSidebarSlicers();
    renderHomeRecent();
    renderFilterControls();
    renderSavedViews();
    renderBulkBar(sorted);
    renderTable(sorted);
    renderDonutAndTop(filtered);
    renderBarChart();
    updateFooterMeta();
  }

  function drawSparkline(svgId, values, strokeColor) {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    svg.innerHTML = "";
    if (!values || values.length < 2) return;

    const w = 88;
    const h = 36;
    const pad = 4;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    const pts = values.map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return [x, y];
    });

    // Пунктирная линия тренда
    const trend = document.createElementNS("http://www.w3.org/2000/svg", "line");
    trend.setAttribute("x1", pts[0][0].toFixed(1));
    trend.setAttribute("y1", pts[0][1].toFixed(1));
    trend.setAttribute("x2", pts[pts.length - 1][0].toFixed(1));
    trend.setAttribute("y2", pts[pts.length - 1][1].toFixed(1));
    trend.setAttribute("stroke", strokeColor);
    trend.setAttribute("stroke-width", "1");
    trend.setAttribute("stroke-dasharray", "2 2");
    trend.setAttribute("opacity", "0.65");
    svg.appendChild(trend);

    const path = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", strokeColor);
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("points", pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "));
    svg.appendChild(path);
  }

  function renderKpiVisuals(summary) {
    const now = new Date();
    const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const months = [];
    for (let i = 5; i >= 0; i--) {
      months.push(addMonthsToISO(currentYM, -i));
    }
    const buckets = new Map(months.map((ym) => [ym, { inc: 0, exp: 0 }]));
    for (const op of state.operations) {
      const b = buckets.get(op.date.slice(0, 7));
      if (b) {
        if (op.type === "income") b.inc += op.amountMinor;
        else b.exp += op.amountMinor;
      }
    }

    const balSeries = months.map((ym) => {
      const b = buckets.get(ym);
      return b.inc - b.exp;
    });
    const expSeries = months.map((ym) => buckets.get(ym).exp);
    const savSeries = months.map((ym) => {
      const b = buckets.get(ym);
      return b.inc > 0 ? ((b.inc - b.exp) / b.inc) * 100 : 0;
    });

    const blue = "#0066FF";
    const coral = "#F05252";
    drawSparkline("kpi-spark-balance", balSeries, summary.balanceMinor >= 0 ? blue : coral);
    drawSparkline("kpi-spark-expense", expSeries, blue);
    drawSparkline("kpi-spark-savings", savSeries, (summary.savingsRate ?? 0) >= 0 ? blue : coral);

    // Мини-кольцо на карточке «Доходы»
    const ringSvg = document.getElementById("kpi-ring-income");
    if (ringSvg) {
      ringSvg.innerHTML = "";
      const r = 17;
      const circ = 2 * Math.PI * r;
      const pct = summary.savingsRate !== null ? Math.max(0, Math.min(100, Math.round(summary.savingsRate))) : 0;

      const bgCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      bgCircle.setAttribute("cx", "22");
      bgCircle.setAttribute("cy", "22");
      bgCircle.setAttribute("r", String(r));
      bgCircle.setAttribute("fill", "none");
      bgCircle.setAttribute("stroke", "var(--track-gray)");
      bgCircle.setAttribute("stroke-width", "4");

      const fgCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      fgCircle.setAttribute("cx", "22");
      fgCircle.setAttribute("cy", "22");
      fgCircle.setAttribute("r", String(r));
      fgCircle.setAttribute("fill", "none");
      fgCircle.setAttribute("stroke", blue);
      fgCircle.setAttribute("stroke-width", "4");
      fgCircle.setAttribute("stroke-linecap", "round");
      fgCircle.setAttribute("stroke-dasharray", `${(circ * pct) / 100} ${circ}`);

      ringSvg.append(bgCircle, fgCircle);
    }
  }

  function renderSidebarSlicers() {
    const typeWrap = document.getElementById("sidebar-type-slicers");
    if (typeWrap) {
      typeWrap.querySelectorAll("[data-sidebar-type]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.sidebarType === state.filters.type);
      });
    }

    const monthWrap = document.getElementById("sidebar-month-slicers");
    if (!monthWrap) return;
    monthWrap.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `slicer-btn slicer-btn-compact${state.filters.month === "all" ? " is-active" : ""}`;
    allBtn.dataset.sidebarMonth = "all";
    allBtn.textContent = "Все";
    monthWrap.appendChild(allBtn);

    const monthsSet = new Set(state.operations.map((o) => o.date.slice(0, 7)));
    if (state.filters.month !== "all") monthsSet.add(state.filters.month);
    const months = Array.from(monthsSet).sort().reverse().slice(0, 7);

    for (const ym of months) {
      const [y, m] = ym.split("-").map(Number);
      const shortM = MONTH_SHORT_FMT.format(new Date(y, m - 1, 1)).replace(".", "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `slicer-btn slicer-btn-compact${state.filters.month === ym ? " is-active" : ""}`;
      btn.dataset.sidebarMonth = ym;
      btn.textContent = `${shortM} ${String(y).slice(-2)}`;
      monthWrap.appendChild(btn);
    }
  }

  function renderHomeRecent() {
    const listEl = document.getElementById("home-recent-list");
    const emptyEl = document.getElementById("home-recent-empty");
    if (!listEl || !emptyEl) return;

    listEl.innerHTML = "";
    if (state.operations.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    listEl.hidden = false;
    emptyEl.hidden = true;

    const recent = [...state.operations]
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt - a.createdAt))
      .slice(0, 5);

    const frag = document.createDocumentFragment();
    for (const op of recent) {
      const li = document.createElement("li");
      li.className = "home-recent-item";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.addEventListener("click", () => openDrawerDetails(op.id, li));
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDrawerDetails(op.id, li);
        }
      });

      const left = document.createElement("div");
      left.className = "home-recent-left";

      const iconBox = document.createElement("span");
      iconBox.className = `cat-icon is-${op.type}`;
      iconBox.appendChild(createSvgUse(getCategoryIcon(op.type, op.category), "icon icon-sm"));

      const meta = document.createElement("div");
      meta.className = "home-recent-meta";

      const title = document.createElement("span");
      title.className = "home-recent-title";
      title.textContent = op.category;

      const sub = document.createElement("span");
      sub.className = "home-recent-sub";
      const dateStr = parseISODate(op.date).toLocaleDateString("ru-RU");
      sub.textContent = op.comment ? `${dateStr} · ${op.comment}` : dateStr;

      meta.append(title, sub);
      left.append(iconBox, meta);

      const amount = document.createElement("span");
      amount.className = `amount-cell is-${op.type} tabular-nums`;
      amount.textContent = formatSignedMoney(op.amountMinor, op.type);

      li.append(left, amount);
      frag.appendChild(li);
    }
    listEl.appendChild(frag);
  }

  function renderSummary(summary, filteredCount) {
    const balEl = document.getElementById("card-balance-value");
    const incEl = document.getElementById("card-income-value");
    const expEl = document.getElementById("card-expense-value");
    const savEl = document.getElementById("card-savings-value");
    const savBar = document.getElementById("card-savings-bar");

    balEl.classList.toggle("is-expense", summary.balanceMinor < 0);
    animateNumber(balEl, summary.balanceMinor, (v) => formatMoney(v), "balance");
    animateNumber(incEl, summary.periodIncome, (v) => formatMoney(v), "income");
    animateNumber(expEl, summary.periodExpense, (v) => formatMoney(v), "expense");

    const incDeltaEl = document.getElementById("card-income-delta");
    const expDeltaEl = document.getElementById("card-expense-delta");
    if (incDeltaEl) {
      incDeltaEl.textContent = summary.incomeDelta === null ? "—" : `${Math.round(summary.incomeDelta)}%`;
    }
    if (expDeltaEl) {
      expDeltaEl.textContent = summary.expenseDelta === null
        ? "—"
        : `${summary.expenseDelta > 0 ? "▲" : "▼"} ${Math.abs(Math.round(summary.expenseDelta))}%`;
    }

    if (summary.savingsRate === null) {
      savEl.textContent = "—";
      savEl.classList.remove("is-expense");
      savBar.style.width = "0%";
    } else {
      const rounded = Math.round(summary.savingsRate);
      savEl.textContent = `${rounded}%`;
      savEl.classList.toggle("is-expense", rounded < 0);
      const clamped = Math.max(0, Math.min(100, rounded));
      savBar.style.width = `${clamped}%`;
      savBar.style.backgroundColor = rounded >= 0 ? "var(--blue)" : "var(--expense)";
    }

    const periodText = state.filters.month === "all"
      ? "за всё время"
      : formatMonthLabel(state.filters.month);
    const statusEl = document.getElementById("summary-status");
    statusEl.textContent = `${filteredCount} ${pluralizeOps(filteredCount)} · период: ${periodText}`;
  }

  function renderDeltaBadge(el, delta, higherIsGood) {
    el.classList.remove("is-good", "is-bad");
    if (delta === null || !Number.isFinite(delta)) {
      el.textContent = "—";
      return;
    }
    const rounded = Math.round(delta);
    if (rounded === 0) {
      el.textContent = "0%";
      return;
    }
    const arrow = rounded > 0 ? "▲" : "▼";
    el.textContent = `${arrow} ${Math.abs(rounded)}%`;
    const isGood = higherIsGood ? rounded > 0 : rounded < 0;
    el.classList.add(isGood ? "is-good" : "is-bad");
  }

  function pluralizeOps(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "операция";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "операции";
    return "операций";
  }

  function renderFilterControls() {
    // Сегмент типа
    const typeGroup = document.getElementById("filter-type-group");
    typeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      const active = btn.dataset.type === state.filters.type;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // Селект категорий
    const catSelect = document.getElementById("filter-category");
    const currentCat = state.filters.category;
    let cats = [];
    if (state.filters.type === "income") {
      cats = CATEGORIES.income.map((c) => c.name);
    } else if (state.filters.type === "expense") {
      cats = CATEGORIES.expense.map((c) => c.name);
    } else {
      cats = [...CATEGORIES.expense.map((c) => c.name), ...CATEGORIES.income.map((c) => c.name)];
    }

    catSelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Все категории";
    catSelect.appendChild(allOpt);

    for (const name of cats) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      catSelect.appendChild(opt);
    }
    catSelect.value = cats.includes(currentCat) ? currentCat : "all";
    if (catSelect.value !== currentCat) state.filters.category = "all";

    // Селект месяцев
    const monthSelect = document.getElementById("filter-month");
    const monthsSet = new Set(state.operations.map((o) => o.date.slice(0, 7)));
    if (state.filters.month !== "all") monthsSet.add(state.filters.month);
    const months = Array.from(monthsSet).sort().reverse();

    monthSelect.innerHTML = "";
    const allM = document.createElement("option");
    allM.value = "all";
    allM.textContent = "Все месяцы";
    monthSelect.appendChild(allM);
    for (const ym of months) {
      const opt = document.createElement("option");
      opt.value = ym;
      opt.textContent = formatMonthLabel(ym);
      monthSelect.appendChild(opt);
    }
    monthSelect.value = state.filters.month;

    // Кнопка сброса и крестик поиска
    document.getElementById("reset-filters-btn").hidden = !hasActiveFilters();
    document.getElementById("search-clear-btn").hidden = state.filters.query.trim() === "";

    // Индикаторы сортировки
    document.querySelectorAll(".ledger-table thead th[aria-sort]").forEach((th) => {
      const btn = th.querySelector(".sort-btn");
      const key = btn.dataset.sort;
      const isActive = state.sort.key === key;
      btn.classList.toggle("is-active", isActive);
      const ind = btn.querySelector(".sort-ind");
      if (isActive) {
        th.setAttribute("aria-sort", state.sort.dir === "asc" ? "ascending" : "descending");
        ind.textContent = state.sort.dir === "asc" ? "▲" : "▼";
      } else {
        th.setAttribute("aria-sort", "none");
        ind.textContent = "";
      }
    });
  }

  function renderSavedViews() {
    const container = document.getElementById("saved-views-list");
    container.innerHTML = "";
    const frag = document.createDocumentFragment();

    state.views.forEach((view, idx) => {
      const chip = document.createElement("div");
      chip.className = `chip${state.activeViewId === view.id ? " is-active" : ""}`;
      chip.dataset.viewId = view.id;
      chip.draggable = true;

      const handle = document.createElement("span");
      handle.className = "chip-handle";
      handle.title = "Перетащить для изменения порядка";
      handle.appendChild(createSvgUse("grip", "icon icon-sm"));

      const labelBtn = document.createElement("button");
      labelBtn.type = "button";
      labelBtn.className = "chip-btn";
      labelBtn.dataset.action = "apply-view";
      labelBtn.textContent = view.name;
      labelBtn.setAttribute("aria-pressed", String(state.activeViewId === view.id));

      const leftBtn = document.createElement("button");
      leftBtn.type = "button";
      leftBtn.className = "chip-icon-btn";
      leftBtn.dataset.action = "move-left";
      leftBtn.title = "Сдвинуть влево";
      leftBtn.setAttribute("aria-label", `Сдвинуть вид «${view.name}» влево`);
      leftBtn.disabled = idx === 0;
      leftBtn.appendChild(createSvgUse("arrow-left", "icon icon-sm"));

      const rightBtn = document.createElement("button");
      rightBtn.type = "button";
      rightBtn.className = "chip-icon-btn";
      rightBtn.dataset.action = "move-right";
      rightBtn.title = "Сдвинуть вправо";
      rightBtn.setAttribute("aria-label", `Сдвинуть вид «${view.name}» вправо`);
      rightBtn.disabled = idx === state.views.length - 1;
      rightBtn.appendChild(createSvgUse("arrow-right", "icon icon-sm"));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chip-icon-btn";
      delBtn.dataset.action = "delete-view";
      delBtn.title = "Удалить вид";
      delBtn.setAttribute("aria-label", `Удалить вид «${view.name}»`);
      delBtn.appendChild(createSvgUse("x", "icon icon-sm"));

      chip.append(handle, labelBtn, leftBtn, rightBtn, delBtn);
      frag.appendChild(chip);
    });

    container.appendChild(frag);
  }

  function renderBulkBar(sorted) {
    const visibleIds = new Set(sorted.map((o) => o.id));
    for (const id of Array.from(state.selectedIds)) {
      if (!visibleIds.has(id)) state.selectedIds.delete(id);
    }

    const selectedCount = state.selectedIds.size;
    const bulkBar = document.getElementById("bulk-bar");
    bulkBar.hidden = selectedCount === 0;
    document.getElementById("bulk-count").textContent = `Выбрано: ${selectedCount}`;

    const master = document.getElementById("select-all-checkbox");
    if (sorted.length === 0) {
      master.checked = false;
      master.indeterminate = false;
      master.disabled = true;
    } else {
      master.disabled = false;
      master.checked = selectedCount === sorted.length;
      master.indeterminate = selectedCount > 0 && selectedCount < sorted.length;
    }
  }

  function formatDateGroupLabel(isoDate, todayISO, yesterdayISO) {
    if (isoDate === todayISO) return "Сегодня";
    if (isoDate === yesterdayISO) return "Вчера";
    const dt = parseISODate(isoDate);
    return DATE_GROUP_FMT.format(dt);
  }

  function renderTable(sorted) {
    const tbody = document.getElementById("tx-tbody");
    const tableWrap = document.getElementById("ledger-table-wrap");
    const emptyNoData = document.getElementById("empty-no-data");
    const emptyNoResults = document.getElementById("empty-no-results");

    tbody.innerHTML = "";

    if (state.operations.length === 0) {
      tableWrap.hidden = true;
      emptyNoData.hidden = false;
      emptyNoResults.hidden = true;
      return;
    }

    if (sorted.length === 0) {
      tableWrap.hidden = true;
      emptyNoData.hidden = true;
      emptyNoResults.hidden = false;
      return;
    }

    tableWrap.hidden = false;
    emptyNoData.hidden = true;
    emptyNoResults.hidden = true;

    const now = new Date();
    const todayISO = toLocalISODate(now);
    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayISO = toLocalISODate(yesterdayDate);

    const groupByDate = state.sort.key === "date";
    const query = state.filters.query.trim();
    const frag = document.createDocumentFragment();
    let lastDate = null;

    for (const op of sorted) {
      if (groupByDate && op.date !== lastDate) {
        lastDate = op.date;
        const gTr = document.createElement("tr");
        gTr.className = "group-row";
        const gTd = document.createElement("td");
        gTd.colSpan = 7;
        gTd.textContent = formatDateGroupLabel(op.date, todayISO, yesterdayISO);
        gTr.appendChild(gTd);
        frag.appendChild(gTr);
      }

      const tr = document.createElement("tr");
      tr.className = "tx-row";
      if (state.flashId === op.id) {
        tr.classList.add(op.type === "income" ? "is-new-income" : "is-new-expense");
      }
      if (state.removingIds.has(op.id)) {
        tr.classList.add("is-removing");
      }
      tr.dataset.id = op.id;

      // Checkbox
      const tdCheck = document.createElement("td");
      tdCheck.className = "col-check";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "checkbox row-checkbox";
      cb.checked = state.selectedIds.has(op.id);
      cb.setAttribute("aria-label", `Выбрать операцию ${op.category}`);
      tdCheck.appendChild(cb);

      // Date
      const tdDate = document.createElement("td");
      tdDate.className = "col-date tabular-nums";
      tdDate.textContent = parseISODate(op.date).toLocaleDateString("ru-RU");

      // Category
      const tdCat = document.createElement("td");
      tdCat.className = "col-category";
      const catWrap = document.createElement("span");
      catWrap.className = "cat-cell";
      const iconBox = document.createElement("span");
      iconBox.className = `cat-icon is-${op.type}`;
      iconBox.appendChild(createSvgUse(getCategoryIcon(op.type, op.category), "icon icon-sm"));
      const catText = document.createElement("span");
      appendHighlightedText(catText, op.category, query);
      catWrap.append(iconBox, catText);
      tdCat.appendChild(catWrap);

      // Comment
      const tdComment = document.createElement("td");
      tdComment.className = "col-comment";
      if (op.comment) {
        appendHighlightedText(tdComment, op.comment, query);
        tdComment.title = op.comment;
      } else {
        tdComment.textContent = "—";
      }

      // Type badge
      const tdType = document.createElement("td");
      tdType.className = "col-type";
      const badge = document.createElement("span");
      badge.className = `type-badge is-${op.type}`;
      badge.textContent = op.type === "income" ? "Доход" : "Расход";
      tdType.appendChild(badge);

      // Amount
      const tdAmount = document.createElement("td");
      tdAmount.className = `col-amount amount-cell is-${op.type} tabular-nums`;
      tdAmount.textContent = formatSignedMoney(op.amountMinor, op.type);

      // Actions
      const tdActions = document.createElement("td");
      tdActions.className = "col-actions";
      const actWrap = document.createElement("div");
      actWrap.className = "row-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "row-action-btn";
      editBtn.dataset.rowAction = "edit";
      editBtn.title = "Редактировать";
      editBtn.setAttribute("aria-label", "Редактировать");
      editBtn.appendChild(createSvgUse("edit", "icon icon-sm"));

      const dupBtn = document.createElement("button");
      dupBtn.type = "button";
      dupBtn.className = "row-action-btn";
      dupBtn.dataset.rowAction = "duplicate";
      dupBtn.title = "Дублировать";
      dupBtn.setAttribute("aria-label", "Дублировать");
      dupBtn.appendChild(createSvgUse("copy", "icon icon-sm"));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "row-action-btn is-danger";
      delBtn.dataset.rowAction = "delete";
      delBtn.title = "Удалить";
      delBtn.setAttribute("aria-label", "Удалить");
      delBtn.appendChild(createSvgUse("trash", "icon icon-sm"));

      actWrap.append(editBtn, dupBtn, delBtn);
      tdActions.appendChild(actWrap);

      tr.append(tdCheck, tdDate, tdCat, tdComment, tdType, tdAmount, tdActions);
      frag.appendChild(tr);
    }

    tbody.appendChild(frag);
    if (state.flashId) {
      const flashed = state.flashId;
      setTimeout(() => {
        if (state.flashId === flashed) state.flashId = null;
      }, 1250);
    }
  }

  // =========================================================================
  // Графики: Donut, Топ категорий, Bar chart 6 месяцев
  // =========================================================================
  function getInk2Color() {
    return getComputedStyle(document.documentElement).getPropertyValue("--ink-2").trim() || "#6B7694";
  }

  function renderDonutAndTop(filtered) {
    const expenses = filtered.filter((o) => o.type === "expense");
    const donutWrap = document.getElementById("donut-wrap");
    const donutEmpty = document.getElementById("donut-empty");
    const topList = document.getElementById("top-categories-list");
    const topEmpty = document.getElementById("top-categories-empty");

    if (expenses.length === 0) {
      donutWrap.hidden = true;
      donutEmpty.hidden = false;
      topList.hidden = true;
      topEmpty.hidden = false;
      return;
    }

    donutWrap.hidden = false;
    donutEmpty.hidden = true;
    topList.hidden = false;
    topEmpty.hidden = true;

    const byCat = new Map();
    let totalExp = 0;
    for (const op of expenses) {
      totalExp += op.amountMinor;
      byCat.set(op.category, (byCat.get(op.category) || 0) + op.amountMinor);
    }

    const sortedCats = Array.from(byCat.entries())
      .map(([name, amountMinor]) => ({ name, amountMinor }))
      .sort((a, b) => b.amountMinor - a.amountMinor);

    // Топ-7 + Остальные для Donut
    const slices = [];
    const ink2 = getInk2Color();
    sortedCats.slice(0, 7).forEach((item, idx) => {
      slices.push({
        name: item.name,
        amountMinor: item.amountMinor,
        pct: (item.amountMinor / totalExp) * 100,
        color: CHART_PALETTE[idx]
      });
    });

    if (sortedCats.length > 7) {
      const restMinor = sortedCats.slice(7).reduce((acc, i) => acc + i.amountMinor, 0);
      slices.push({
        name: "Остальные",
        amountMinor: restMinor,
        pct: (restMinor / totalExp) * 100,
        color: ink2
      });
    }

    document.getElementById("donut-total").textContent = formatMoney(totalExp);

    const svg = document.getElementById("donut-svg");
    const tooltip = document.getElementById("donut-tooltip");
    svg.innerHTML = "";

    const cx = 140;
    const cy = 140;
    const rOuter = 94;
    const rInner = 60;
    let startAngle = -Math.PI / 2;

    slices.forEach((slice) => {
      const angle = (slice.amountMinor / totalExp) * Math.PI * 2;
      const endAngle = startAngle + angle;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "donut-slice");
      path.setAttribute("fill", slice.color);

      if (slices.length === 1) {
        // Полный круг (два полукруга)
        const d = [
          `M ${cx} ${cy - rOuter}`,
          `A ${rOuter} ${rOuter} 0 1 1 ${cx} ${cy + rOuter}`,
          `A ${rOuter} ${rOuter} 0 1 1 ${cx} ${cy - rOuter}`,
          `M ${cx} ${cy - rInner}`,
          `A ${rInner} ${rInner} 0 1 0 ${cx} ${cy + rInner}`,
          `A ${rInner} ${rInner} 0 1 0 ${cx} ${cy - rInner}`,
          "Z"
        ].join(" ");
        path.setAttribute("d", d);
      } else {
        const largeArc = angle > Math.PI ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        const d = [
          `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
          `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
          `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
          `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
          "Z"
        ].join(" ");
        path.setAttribute("d", d);
      }

      path.addEventListener("mouseenter", () => {
        tooltip.hidden = false;
        tooltip.textContent = `${slice.name}: ${formatMoney(slice.amountMinor)} (${slice.pct.toFixed(1)}%)`;
        tooltip.style.left = "50%";
        tooltip.style.top = "-8px";
        tooltip.style.transform = "translateX(-50%)";
      });
      path.addEventListener("mouseleave", () => {
        tooltip.hidden = true;
      });
      svg.appendChild(path);

      // Прямая подпись процента снаружи при >= 4%
      if (slice.pct >= 4) {
        const midAngle = startAngle + angle / 2;
        const lr = rOuter + 18;
        const lx = cx + lr * Math.cos(midAngle);
        const ly = cy + lr * Math.sin(midAngle);
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("class", "donut-pct-label");
        text.setAttribute("x", lx.toFixed(1));
        text.setAttribute("y", ly.toFixed(1));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("dominant-baseline", "central");
        text.textContent = `${Math.round(slice.pct)}%`;
        svg.appendChild(text);
      }

      startAngle = endAngle;
    });

    // Легенда
    const legend = document.getElementById("donut-legend");
    legend.innerHTML = "";
    slices.forEach((slice) => {
      const li = document.createElement("li");
      li.className = "donut-legend-item";
      const left = document.createElement("span");
      left.className = "donut-legend-left";
      const sw = document.createElement("span");
      sw.className = "legend-swatch";
      sw.style.backgroundColor = slice.color;
      const nm = document.createElement("span");
      nm.className = "donut-legend-name";
      nm.textContent = slice.name;
      left.append(sw, nm);

      const right = document.createElement("span");
      right.className = "donut-legend-right tabular-nums";
      right.textContent = `${formatMoney(slice.amountMinor)} · ${Math.round(slice.pct)}%`;

      li.append(left, right);
      legend.appendChild(li);
    });

    // Топ-5 категорий расходов (горизонтальные бары как «Структура расходов» в bdr02.png)
    topList.innerHTML = "";
    const maxCatMinor = sortedCats[0] ? sortedCats[0].amountMinor : 1;
    sortedCats.slice(0, 5).forEach((cat) => {
      const pctOfMax = (cat.amountMinor / maxCatMinor) * 100;
      const row = document.createElement("div");
      row.className = "top-cat-row";

      const nameSpan = document.createElement("span");
      nameSpan.className = "top-cat-name";
      nameSpan.appendChild(createSvgUse(getCategoryIcon("expense", cat.name), "icon icon-sm"));
      nameSpan.appendChild(document.createTextNode(cat.name));

      const track = document.createElement("div");
      track.className = "top-cat-track";
      const fill = document.createElement("div");
      fill.className = "top-cat-fill";
      fill.style.width = `${Math.max(3, pctOfMax).toFixed(1)}%`;
      track.appendChild(fill);

      const valSpan = document.createElement("span");
      valSpan.className = "top-cat-val tabular-nums";
      valSpan.textContent = formatMoney(cat.amountMinor);

      row.append(nameSpan, track, valSpan);
      topList.appendChild(row);
    });
  }

  function formatCompactMajor(minor) {
    const val = Math.round(minor / 100);
    if (val === 0) return "0";
    if (val >= 1000000) return `${(val / 1000000).toFixed(1).replace(".0", "")}M`;
    if (val >= 1000) return `${Math.round(val / 1000)}k`;
    return String(val);
  }

  function renderBarChart() {
    const svg = document.getElementById("bar-svg");
    const tooltip = document.getElementById("bar-tooltip");
    svg.innerHTML = "";

    const now = new Date();
    const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const ym = addMonthsToISO(currentYM, -i);
      months.push({ ym, income: 0, expense: 0 });
    }

    const byMonth = new Map(months.map((m) => [m.ym, m]));
    for (const op of state.operations) {
      const bucket = byMonth.get(op.date.slice(0, 7));
      if (bucket) {
        if (op.type === "income") bucket.income += op.amountMinor;
        else bucket.expense += op.amountMinor;
      }
    }

    const maxMinor = Math.max(100, ...months.flatMap((m) => [m.income, m.expense]));
    const padTop = 28;
    const padBottom = 34;
    const padX = 24;
    const chartH = 270 - padTop - padBottom;
    const groupW = (560 - padX * 2) / months.length;
    const barW = 22;
    const gap = 6;

    // Горизонтальные направляющие
    for (let i = 0; i <= 3; i++) {
      const y = padTop + (chartH / 3) * i;
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(padX));
      line.setAttribute("x2", String(560 - padX));
      line.setAttribute("y1", y.toFixed(1));
      line.setAttribute("y2", y.toFixed(1));
      line.setAttribute("stroke", "var(--line)");
      line.setAttribute("stroke-width", "1");
      svg.appendChild(line);
    }

    months.forEach((m, idx) => {
      const centerX = padX + groupW * idx + groupW / 2;
      const incH = m.income > 0 ? Math.max(3, (m.income / maxMinor) * chartH) : 0;
      const expH = m.expense > 0 ? Math.max(3, (m.expense / maxMinor) * chartH) : 0;

      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "bar-month-hit");

      // Столбец доходов
      const incRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      incRect.setAttribute("class", "bar-rect");
      incRect.setAttribute("x", (centerX - barW - gap / 2).toFixed(1));
      incRect.setAttribute("y", (padTop + chartH - incH).toFixed(1));
      incRect.setAttribute("width", String(barW));
      incRect.setAttribute("height", incH.toFixed(1));
      incRect.setAttribute("rx", "4");
      incRect.setAttribute("fill", "var(--track-gray)");
      g.appendChild(incRect);

      if (m.income > 0) {
        const incLbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
        incLbl.setAttribute("class", "bar-val-label");
        incLbl.setAttribute("x", (centerX - barW / 2 - gap / 2).toFixed(1));
        incLbl.setAttribute("y", (padTop + chartH - incH - 5).toFixed(1));
        incLbl.setAttribute("text-anchor", "middle");
        incLbl.textContent = formatCompactMajor(m.income);
        g.appendChild(incLbl);
      }

      // Столбец расходов
      const expRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      expRect.setAttribute("class", "bar-rect");
      expRect.setAttribute("x", (centerX + gap / 2).toFixed(1));
      expRect.setAttribute("y", (padTop + chartH - expH).toFixed(1));
      expRect.setAttribute("width", String(barW));
      expRect.setAttribute("height", expH.toFixed(1));
      expRect.setAttribute("rx", "4");
      expRect.setAttribute("fill", "var(--blue)");
      g.appendChild(expRect);

      if (m.expense > 0) {
        const expLbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
        expLbl.setAttribute("class", "bar-val-label");
        expLbl.setAttribute("x", (centerX + barW / 2 + gap / 2).toFixed(1));
        expLbl.setAttribute("y", (padTop + chartH - expH - 5).toFixed(1));
        expLbl.setAttribute("text-anchor", "middle");
        expLbl.textContent = formatCompactMajor(m.expense);
        g.appendChild(expLbl);
      }

      // Подпись месяца
      const [y, mon] = m.ym.split("-").map(Number);
      const shortMonth = MONTH_SHORT_FMT.format(new Date(y, mon - 1, 1)).replace(".", "");
      const axisLbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
      axisLbl.setAttribute("class", "bar-axis-label");
      axisLbl.setAttribute("x", centerX.toFixed(1));
      axisLbl.setAttribute("y", String(270 - 10));
      axisLbl.setAttribute("text-anchor", "middle");
      axisLbl.textContent = shortMonth;
      g.appendChild(axisLbl);

      // Клик по месяцу ставит фильтр и переходит на страницу «Транзакции»
      g.addEventListener("click", () => {
        state.filters.month = m.ym;
        state.activeViewId = null;
        render();
        navigateTo("transactions");
      });

      g.addEventListener("mouseenter", () => {
        tooltip.hidden = false;
        tooltip.textContent = `${formatMonthLabel(m.ym)}: +${formatMoney(m.income)} / −${formatMoney(m.expense)}`;
        tooltip.style.left = `${(centerX / 560) * 100}%`;
        tooltip.style.top = "0px";
        tooltip.style.transform = "translateX(-50%)";
      });
      g.addEventListener("mouseleave", () => {
        tooltip.hidden = true;
      });

      svg.appendChild(g);
    });
  }

  function updateFooterMeta() {
    const count = state.operations.length;
    document.getElementById("footer-count").textContent = `${count} ${pluralizeOps(count)}`;
    document.getElementById("footer-saved-at").textContent = lastSavedAt
      ? `последнее сохранение: ${TIME_FMT.format(lastSavedAt)}`
      : "последнее сохранение: —";
  }

  // =========================================================================
  // Формы (добавление и редактирование) и валидация (§5.1, §8)
  // =========================================================================
  function createTransactionForm({ mode = "add", operation = null, onSuccess = null } = {}) {
    const tpl = document.getElementById("tx-form-template");
    const fragment = tpl.content.cloneNode(true);
    const form = fragment.querySelector("form");

    let currentType = operation ? operation.type : state.formDefaults.type;

    const segGroup = form.querySelector(".segmented");
    const typeBtns = form.querySelectorAll("[data-form-type]");
    const amountInput = form.querySelector('input[name="amount"]');
    const currencySuffix = form.querySelector("[data-currency-suffix]");
    const catSelect = form.querySelector('select[name="category"]');
    const catIconBox = form.querySelector(".category-select-icon");
    const dateInput = form.querySelector('input[name="date"]');
    const commentInput = form.querySelector('input[name="comment"]');
    const charCounter = form.querySelector("[data-char-counter]");
    const submitBtn = form.querySelector(".btn-submit");

    // Уникальные id для связки label -> input
    const uid = generateId().slice(0, 8);
    form.querySelectorAll("[data-for]").forEach((lbl) => {
      const name = lbl.dataset.for;
      const input = form.querySelector(`[name="${name}"]`);
      if (input) {
        const id = `f-${name}-${uid}`;
        input.id = id;
        lbl.setAttribute("for", id);
      }
    });

    currencySuffix.textContent = getCurrencySymbol();

    // max дата = сегодня + 1 год
    const maxDate = new Date();
    maxDate.setFullYear(maxDate.getFullYear() + 1);
    dateInput.max = toLocalISODate(maxDate);

    function syncCategories(selectedName) {
      const list = CATEGORIES[currentType];
      catSelect.innerHTML = "";
      list.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.name;
        opt.textContent = cat.name;
        catSelect.appendChild(opt);
      });
      if (selectedName && list.some((c) => c.name === selectedName)) {
        catSelect.value = selectedName;
      } else if (list.length > 0) {
        catSelect.value = list[0].name;
      }
      syncCategoryIcon();
    }

    function syncCategoryIcon() {
      catIconBox.innerHTML = "";
      catIconBox.appendChild(createSvgUse(getCategoryIcon(currentType, catSelect.value), "icon"));
    }

    function syncTypeUI(keepCategory = false) {
      typeBtns.forEach((btn) => {
        const active = btn.dataset.formType === currentType;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      submitBtn.classList.toggle("is-income", currentType === "income");
      submitBtn.classList.toggle("is-expense", currentType === "expense");
      submitBtn.textContent = mode === "edit"
        ? "Сохранить изменения"
        : (currentType === "income" ? "Добавить доход" : "Добавить расход");

      syncCategories(keepCategory ? catSelect.value : null);
    }

    function setFieldError(fieldName, message) {
      const input = form.querySelector(`[name="${fieldName}"]`);
      const err = form.querySelector(`[data-error="${fieldName}"]`);
      if (!input || !err) return;
      if (message) {
        input.setAttribute("aria-invalid", "true");
        err.textContent = message;
        err.hidden = false;
      } else {
        input.removeAttribute("aria-invalid");
        err.textContent = "";
        err.hidden = true;
      }
    }

    function clearAllErrors() {
      ["amount", "category", "date"].forEach((f) => setFieldError(f, ""));
    }

    // Начальные значения
    if (operation) {
      const major = operation.amountMinor / 100;
      amountInput.value = String(major).replace(".", ",");
      dateInput.value = operation.date;
      commentInput.value = operation.comment || "";
      charCounter.textContent = `${commentInput.value.length}/200`;
    } else {
      dateInput.value = state.formDefaults.date;
      charCounter.textContent = "0/200";
    }
    syncTypeUI(false);
    if (operation) {
      syncCategories(operation.category);
    }

    // События
    typeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        currentType = btn.dataset.formType;
        syncTypeUI(false);
      });
    });

    setupSegmentedKeyboard(segGroup);

    catSelect.addEventListener("change", () => {
      syncCategoryIcon();
      setFieldError("category", "");
    });

    amountInput.addEventListener("input", () => setFieldError("amount", ""));
    dateInput.addEventListener("input", () => setFieldError("date", ""));
    commentInput.addEventListener("input", () => {
      charCounter.textContent = `${commentInput.value.length}/200`;
    });

    form.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      clearAllErrors();

      let firstInvalid = null;

      // Валидация суммы
      const rawAmount = amountInput.value.trim().replace(/\s+/g, "").replace(",", ".");
      let amountMinor = 0;
      if (!rawAmount) {
        setFieldError("amount", "Введите сумму");
        firstInvalid = firstInvalid || amountInput;
      } else {
        const parsed = Number(rawAmount);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setFieldError("amount", "Сумма должна быть больше нуля");
          firstInvalid = firstInvalid || amountInput;
        } else if (parsed > 999999999) {
          setFieldError("amount", "Слишком большая сумма");
          firstInvalid = firstInvalid || amountInput;
        } else {
          amountMinor = Math.round(parsed * 100);
          if (amountMinor <= 0) {
            setFieldError("amount", "Сумма должна быть больше нуля");
            firstInvalid = firstInvalid || amountInput;
          }
        }
      }

      // Валидация категории
      const category = catSelect.value;
      const validCats = CATEGORIES[currentType].map((c) => c.name);
      if (!category || !validCats.includes(category)) {
        setFieldError("category", "Выберите категорию");
        firstInvalid = firstInvalid || catSelect;
      }

      // Валидация даты
      const dateVal = dateInput.value;
      if (!isValidISODate(dateVal)) {
        setFieldError("date", "Укажите дату операции");
        firstInvalid = firstInvalid || dateInput;
      }

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const comment = commentInput.value.trim().slice(0, 200);
      const nowTs = Date.now();

      if (mode === "edit" && operation) {
        const idx = state.operations.findIndex((o) => o.id === operation.id);
        if (idx !== -1) {
          state.operations[idx] = {
            ...state.operations[idx],
            type: currentType,
            amountMinor,
            category,
            date: dateVal,
            comment,
            updatedAt: nowTs
          };
          persistAll({ operations: true });
          if (backendEnabled) {
            apiRequest(`/api/operations/${encodeURIComponent(operation.id)}`, "PUT", state.operations[idx]).catch(() => {});
          }
          render();
          showToast(
            `Операция обновлена: ${formatSignedMoney(amountMinor, currentType)} · ${category}`,
            "success"
          );
        }
        if (onSuccess) onSuccess();
      } else {
        const newOp = {
          id: generateId(),
          type: currentType,
          amountMinor,
          category,
          date: dateVal,
          comment,
          createdAt: nowTs,
          updatedAt: nowTs
        };
        state.operations.push(newOp);
        state.flashId = newOp.id;
        state.formDefaults.type = currentType;
        state.formDefaults.date = dateVal;
        persistAll({ operations: true });
        if (backendEnabled) {
          apiRequest("/api/operations", "POST", newOp).catch(() => {});
        }
        render();

        const label = currentType === "income" ? "Доход добавлен" : "Расход добавлен";
        showToast(
          `${label}: ${formatSignedMoney(amountMinor, currentType)} · ${category}`,
          "success"
        );

        amountInput.value = "";
        commentInput.value = "";
        charCounter.textContent = "0/200";
        amountInput.focus();
        if (onSuccess) onSuccess();
      }
    });

    return { form, amountInput };
  }

  function renderDesktopForm() {
    const host = document.getElementById("desktop-form-host");
    host.innerHTML = "";
    const { form } = createTransactionForm({ mode: "add" });
    host.appendChild(form);
  }

  // =========================================================================
  // Тосты и Undo (§5.3, §5.4)
  // =========================================================================
  function showToast(message, type = "info", { duration = 4000, undoHandler = null } = {}) {
    const container = document.getElementById("toast-container");

    // Очистить предыдущий undo-тост, если есть
    if (undoHandler && undoState) {
      clearUndoToast();
    }

    // Максимум 3 тоста
    while (container.children.length >= 3) {
      container.firstElementChild.remove();
    }

    const toast = document.createElement("div");
    toast.className = `toast is-${type}`;
    const iconName = type === "success" ? "check" : type === "danger" ? "alert" : "info";
    toast.appendChild(createSvgUse(iconName, "icon"));

    const msgSpan = document.createElement("span");
    msgSpan.className = "toast-msg";
    msgSpan.textContent = message;
    toast.appendChild(msgSpan);

    let timerId = null;
    let progressEl = null;

    if (undoHandler) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "toast-undo";
      undoBtn.textContent = "Отменить";
      undoBtn.addEventListener("click", () => {
        undoHandler();
        clearUndoToast();
      });
      toast.appendChild(undoBtn);

      progressEl = document.createElement("div");
      progressEl.className = "toast-progress";
      toast.appendChild(progressEl);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Закрыть уведомление");
    closeBtn.appendChild(createSvgUse("x", "icon icon-sm"));
    closeBtn.addEventListener("click", () => {
      if (undoState && undoState.toastEl === toast) {
        clearUndoToast();
      } else {
        if (timerId) clearTimeout(timerId);
        toast.remove();
      }
    });
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    if (!undoHandler) {
      timerId = setTimeout(() => toast.remove(), duration);
      return toast;
    }

    // Undo-таймер 6 секунд с паузой на hover
    const totalMs = 6000;
    undoState = {
      toastEl: toast,
      remainingMs: totalMs,
      startedAt: performance.now(),
      timerId: null,
      paused: false
    };

    function startUndoTimer() {
      if (!undoState) return;
      undoState.startedAt = performance.now();
      if (progressEl && !prefersReducedMotion()) {
        progressEl.style.transition = `transform ${undoState.remainingMs}ms linear`;
        requestAnimationFrame(() => {
          progressEl.style.transform = "scaleX(0)";
        });
      }
      undoState.timerId = setTimeout(() => {
        clearUndoToast();
      }, undoState.remainingMs);
    }

    toast.addEventListener("mouseenter", () => {
      if (!undoState || undoState.paused) return;
      undoState.paused = true;
      clearTimeout(undoState.timerId);
      const elapsed = performance.now() - undoState.startedAt;
      undoState.remainingMs = Math.max(0, undoState.remainingMs - elapsed);
      if (progressEl) {
        progressEl.style.transition = "none";
        progressEl.style.transform = `scaleX(${undoState.remainingMs / totalMs})`;
      }
    });

    toast.addEventListener("mouseleave", () => {
      if (!undoState || !undoState.paused) return;
      undoState.paused = false;
      startUndoTimer();
    });

    startUndoTimer();
    return toast;
  }

  function clearUndoToast() {
    if (!undoState) return;
    if (undoState.timerId) clearTimeout(undoState.timerId);
    if (undoState.toastEl && undoState.toastEl.parentNode) {
      undoState.toastEl.remove();
    }
    undoState = null;
  }

  // =========================================================================
  // Удаление операций и Undo
  // =========================================================================
  function deleteOperations(ids, { animateRows = true } = {}) {
    const idSet = new Set(ids);
    const snapshot = [];
    state.operations.forEach((op, index) => {
      if (idSet.has(op.id)) {
        snapshot.push({ op, index });
      }
    });
    if (snapshot.length === 0) return;

    const performRemove = () => {
      state.removingIds.clear();
      state.operations = state.operations.filter((o) => !idSet.has(o.id));
      idSet.forEach((id) => state.selectedIds.delete(id));
      persistAll({ operations: true });
      if (backendEnabled) {
        if (ids.length === 1) {
          apiRequest(`/api/operations/${encodeURIComponent(ids[0])}`, "DELETE").catch(() => {});
        } else {
          apiRequest("/api/operations/bulk-delete", "POST", { ids }).catch(() => {});
        }
      }
      render();

      showToast(`Удалено операций: ${snapshot.length}`, "info", {
        undoHandler: () => {
          // Восстанавливаем в исходные позиции
          const sortedSnap = [...snapshot].sort((a, b) => a.index - b.index);
          const restoredList = [];
          sortedSnap.forEach(({ op, index }) => {
            if (!state.operations.some((o) => o.id === op.id)) {
              const targetIdx = Math.min(index, state.operations.length);
              state.operations.splice(targetIdx, 0, op);
              restoredList.push(op);
            }
          });
          persistAll({ operations: true });
          if (backendEnabled && restoredList.length > 0) {
            apiRequest("/api/operations/restore", "POST", { operations: restoredList }).catch(() => {});
          }
          render();
          showToast("Удаление отменено", "success");
        }
      });
    };

    if (animateRows && !prefersReducedMotion()) {
      idSet.forEach((id) => state.removingIds.add(id));
      document.querySelectorAll(".tx-row").forEach((tr) => {
        if (idSet.has(tr.dataset.id)) tr.classList.add("is-removing");
      });
      setTimeout(performRemove, 180);
    } else {
      performRemove();
    }
  }

  function duplicateOperation(id) {
    const op = state.operations.find((o) => o.id === id);
    if (!op) return;
    const nowTs = Date.now();
    const copy = {
      ...op,
      id: generateId(),
      date: toLocalISODate(new Date()),
      createdAt: nowTs,
      updatedAt: nowTs
    };
    state.operations.push(copy);
    state.flashId = copy.id;
    persistAll({ operations: true });
    if (backendEnabled) {
      apiRequest("/api/operations", "POST", copy).catch(() => {});
    }
    render();
    showToast(`Операция продублирована: ${formatSignedMoney(copy.amountMinor, copy.type)}`, "success");
  }

  // =========================================================================
  // Focus Trap и управление Drawer / Modal (§5.2, §5.5, §10)
  // =========================================================================
  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  function trapFocus(e, container) {
    if (e.key !== "Tab") return;
    const focusables = getFocusableElements(container);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  function openDrawerDetails(id, triggerEl = null) {
    const op = state.operations.find((o) => o.id === id);
    if (!op) return;
    lastTriggerEl = triggerEl || document.activeElement;

    const backdrop = document.getElementById("drawer-backdrop");
    const titleEl = document.getElementById("drawer-title");
    const detailsEl = document.getElementById("drawer-details");
    const formHost = document.getElementById("drawer-form-host");

    titleEl.textContent = "Детали операции";
    detailsEl.hidden = false;
    formHost.hidden = true;
    formHost.innerHTML = "";
    detailsEl.innerHTML = "";

    const amountDiv = document.createElement("div");
    amountDiv.className = `detail-amount is-${op.type} tabular-nums`;
    amountDiv.textContent = formatSignedMoney(op.amountMinor, op.type);

    const list = document.createElement("div");
    list.className = "detail-list";

    const rows = [
      ["Тип", op.type === "income" ? "Доход" : "Расход"],
      ["Категория", op.category],
      ["Дата", capitalize(DATE_FULL_FMT.format(parseISODate(op.date)).replace(/\s*г\.?$/, ""))],
      ["Комментарий", op.comment || "—"]
    ];
    rows.forEach(([k, v]) => {
      const item = document.createElement("div");
      item.className = "detail-item";
      const kEl = document.createElement("span");
      kEl.className = "detail-key";
      kEl.textContent = k;
      const vEl = document.createElement("span");
      vEl.className = "detail-val";
      vEl.textContent = v;
      item.append(kEl, vEl);
      list.appendChild(item);
    });

    const tsBox = document.createElement("div");
    tsBox.className = "detail-timestamps";
    const createdLine = document.createElement("span");
    createdLine.textContent = `Создано: ${DATETIME_FMT.format(new Date(op.createdAt))}`;
    const updatedLine = document.createElement("span");
    updatedLine.textContent = `Изменено: ${DATETIME_FMT.format(new Date(op.updatedAt))}`;
    tsBox.append(createdLine, updatedLine);

    const actions = document.createElement("div");
    actions.className = "detail-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-primary";
    editBtn.textContent = "Редактировать";
    editBtn.addEventListener("click", () => openDrawerEdit(op.id, lastTriggerEl));

    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "btn btn-secondary";
    dupBtn.textContent = "Дублировать";
    dupBtn.addEventListener("click", () => {
      duplicateOperation(op.id);
      closeDrawer();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "Удалить";
    delBtn.addEventListener("click", () => {
      closeDrawer();
      deleteOperations([op.id]);
    });

    actions.append(editBtn, dupBtn, delBtn);
    detailsEl.append(amountDiv, list, tsBox, actions);

    backdrop.hidden = false;
    document.getElementById("drawer-close-btn").focus();
  }

  function openDrawerEdit(id, triggerEl = null) {
    const op = state.operations.find((o) => o.id === id);
    if (!op) return;
    if (triggerEl) lastTriggerEl = triggerEl;

    const backdrop = document.getElementById("drawer-backdrop");
    const titleEl = document.getElementById("drawer-title");
    const detailsEl = document.getElementById("drawer-details");
    const formHost = document.getElementById("drawer-form-host");

    titleEl.textContent = "Редактирование операции";
    detailsEl.hidden = true;
    formHost.hidden = false;
    formHost.innerHTML = "";

    const { form, amountInput } = createTransactionForm({
      mode: "edit",
      operation: op,
      onSuccess: () => closeDrawer()
    });
    formHost.appendChild(form);
    backdrop.hidden = false;
    amountInput.focus();
  }

  function openDrawerAdd(triggerEl = null) {
    lastTriggerEl = triggerEl || document.activeElement;
    const backdrop = document.getElementById("drawer-backdrop");
    const titleEl = document.getElementById("drawer-title");
    const detailsEl = document.getElementById("drawer-details");
    const formHost = document.getElementById("drawer-form-host");

    titleEl.textContent = "Новая операция";
    detailsEl.hidden = true;
    formHost.hidden = false;
    formHost.innerHTML = "";

    const { form, amountInput } = createTransactionForm({
      mode: "add",
      onSuccess: () => closeDrawer()
    });
    formHost.appendChild(form);
    backdrop.hidden = false;
    amountInput.focus();
  }

  function closeDrawer() {
    const backdrop = document.getElementById("drawer-backdrop");
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    document.getElementById("drawer-form-host").innerHTML = "";
    document.getElementById("drawer-details").innerHTML = "";
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function" && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  let confirmCallback = null;
  function openConfirmModal({ title, message, okText = "Удалить", onConfirm }) {
    lastTriggerEl = document.activeElement;
    confirmCallback = onConfirm;
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    document.getElementById("confirm-ok-btn").textContent = okText;
    document.getElementById("confirm-backdrop").hidden = false;
    document.getElementById("confirm-cancel-btn").focus();
  }

  function closeConfirmModal() {
    const backdrop = document.getElementById("confirm-backdrop");
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    confirmCallback = null;
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function" && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  function closeImportModal() {
    const backdrop = document.getElementById("import-backdrop");
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    pendingImportOps = null;
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function" && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  // =========================================================================
  // Экспорт и Импорт (§5.7)
  // =========================================================================
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const today = toLocalISODate(new Date());
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      operations: state.operations,
      views: state.views,
      settings: state.settings
    };
    downloadFile(`finance-backup-${today}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    showToast("Экспорт JSON выполнен", "success");
  }

  function escapeCsvCell(val) {
    const str = String(val ?? "");
    if (/[;"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCSV() {
    const filtered = sortOperations(getFilteredOperations());
    const today = toLocalISODate(new Date());
    const header = "Дата;Тип;Категория;Сумма;Комментарий";
    const lines = filtered.map((op) => {
      const typeLabel = op.type === "income" ? "Доход" : "Расход";
      const amountStr = (op.amountMinor / 100).toFixed(2).replace(".", ",");
      return [
        escapeCsvCell(op.date),
        escapeCsvCell(typeLabel),
        escapeCsvCell(op.category),
        escapeCsvCell(amountStr),
        escapeCsvCell(op.comment || "")
      ].join(";");
    });
    const csv = "\uFEFF" + [header, ...lines].join("\r\n");
    downloadFile(`finance-operations-${today}.csv`, csv, "text/csv;charset=utf-8");
    showToast(`Экспортировано операций в CSV: ${filtered.length}`, "success");
  }

  function validateImportedOperation(op) {
    if (!op || typeof op !== "object") return null;
    if (typeof op.id !== "string" || !op.id.trim()) return null;
    if (op.type !== "income" && op.type !== "expense") return null;
    if (!Number.isInteger(op.amountMinor) || op.amountMinor <= 0) return null;
    if (typeof op.category !== "string" || !op.category.trim()) return null;
    if (!isValidISODate(op.date)) return null;
    return {
      id: op.id,
      type: op.type,
      amountMinor: op.amountMinor,
      category: op.category.trim(),
      date: op.date,
      comment: typeof op.comment === "string" ? op.comment.slice(0, 200) : "",
      createdAt: Number.isFinite(op.createdAt) ? op.createdAt : Date.now(),
      updatedAt: Number.isFinite(op.updatedAt) ? op.updatedAt : Date.now()
    };
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || typeof data !== "object" || !Array.isArray(data.operations)) {
          throw new Error("Invalid backup schema");
        }
        const validOps = [];
        for (const item of data.operations) {
          const clean = validateImportedOperation(item);
          if (!clean) throw new Error("Invalid operation item");
          validOps.push(clean);
        }
        pendingImportOps = validOps;
        lastTriggerEl = document.activeElement;
        document.getElementById("import-count-text").textContent = `Найдено операций: ${validOps.length}`;
        document.getElementById("import-backdrop").hidden = false;
        document.getElementById("import-merge-btn").focus();
      } catch {
        showToast("Не удалось прочитать файл: ожидался JSON бэкапа", "danger");
      }
    };
    reader.onerror = () => {
      showToast("Не удалось прочитать файл: ожидался JSON бэкапа", "danger");
    };
    reader.readAsText(file, "utf-8");
  }

  // =========================================================================
  // Тема, валюта, сегмент-клавиатура, scrollspy
  // =========================================================================
  function applyTheme(theme) {
    state.settings.theme = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.settings.theme);
  }

  function setupSegmentedKeyboard(groupEl) {
    groupEl.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const btns = Array.from(groupEl.querySelectorAll(".seg-btn"));
      const idx = btns.indexOf(document.activeElement);
      if (idx === -1) return;
      e.preventDefault();
      const nextIdx = e.key === "ArrowRight"
        ? (idx + 1) % btns.length
        : (idx - 1 + btns.length) % btns.length;
      btns[nextIdx].focus();
      btns[nextIdx].click();
    });
  }

  const PAGE_TITLES = {
    home: "Главная — Домашний учёт финансов",
    transactions: "Транзакции — Домашний учёт финансов",
    analytics: "Аналитика — Домашний учёт финансов"
  };

  function resolvePageFromHash() {
    const raw = (window.location.hash || "").replace(/^#/, "");
    return Object.prototype.hasOwnProperty.call(PAGE_TITLES, raw) ? raw : "home";
  }

  function navigateTo(page, { pushHash = true } = {}) {
    const target = Object.prototype.hasOwnProperty.call(PAGE_TITLES, page) ? page : "home";
    state.currentPage = target;

    document.querySelectorAll(".page-view[data-page]").forEach((sec) => {
      sec.hidden = sec.dataset.page !== target;
    });

    document.querySelectorAll(".nav-link[data-page], .mobile-nav-link[data-page]").forEach((link) => {
      link.classList.toggle("is-active", link.dataset.page === target);
    });

    document.title = PAGE_TITLES[target];

    if (pushHash && window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    }

    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function setupRouter() {
    window.addEventListener("hashchange", () => {
      navigateTo(resolvePageFromHash(), { pushHash: false });
    });
    navigateTo(resolvePageFromHash(), { pushHash: false });
  }

  // =========================================================================
  // Инициализация и привязка событий (один раз)
  // =========================================================================
  function loadInitialState() {
    const settings = loadJsonKey(STORAGE_KEYS.settings, null);
    if (settings && typeof settings === "object") {
      if (settings.theme === "light" || settings.theme === "dark") state.settings.theme = settings.theme;
      if (CURRENCIES[settings.currency]) state.settings.currency = settings.currency;
    }
    applyTheme(state.settings.theme);
    document.getElementById("currency-select").value = state.settings.currency;

    let hadCorrupt = false;
    const ops = loadJsonKey(STORAGE_KEYS.operations, null, () => { hadCorrupt = true; });
    const views = loadJsonKey(STORAGE_KEYS.views, [], () => { hadCorrupt = true; });
    const seeded = safeStorageGet(STORAGE_KEYS.seeded);

    if (hadCorrupt) {
      showToast("Повреждённые данные в хранилище были сброшены", "danger");
    }

    if (Array.isArray(ops)) {
      state.operations = ops.map(validateImportedOperation).filter(Boolean);
    } else if (!seeded) {
      state.operations = buildSeedOperations();
      persistAll({ operations: true, settings: true });
      safeStorageSet(STORAGE_KEYS.seeded, "1");
    } else {
      state.operations = [];
    }

    state.views = Array.isArray(views) ? views.filter((v) => v && v.id && v.name && v.filters) : [];
  }

  function bindGlobalEvents() {
    // Дата в шапке обзора
    const todayText = capitalize(DATE_FULL_FMT.format(new Date()).replace(/\s*г\.?$/, ""));
    document.getElementById("current-date").textContent = todayText;

    // Тема и валюта
    const toggleTheme = () => {
      applyTheme(state.settings.theme === "dark" ? "light" : "dark");
      persistAll({ settings: true });
      if (backendEnabled) {
        apiRequest("/api/settings", "PUT", state.settings).catch(() => {});
      }
      render();
    };
    document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
    const mobThemeBtn = document.getElementById("mobile-theme-toggle");
    if (mobThemeBtn) mobThemeBtn.addEventListener("click", toggleTheme);

    // Боковые слайсеры (тип и месяц)
    const sideType = document.getElementById("sidebar-type-slicers");
    if (sideType) {
      sideType.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sidebar-type]");
        if (!btn) return;
        state.filters.type = btn.dataset.sidebarType;
        state.activeViewId = null;
        render();
      });
    }
    const sideMonth = document.getElementById("sidebar-month-slicers");
    if (sideMonth) {
      sideMonth.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sidebar-month]");
        if (!btn) return;
        state.filters.month = btn.dataset.sidebarMonth;
        state.activeViewId = null;
        render();
      });
    }

    document.getElementById("currency-select").addEventListener("change", (e) => {
      state.settings.currency = e.target.value;
      persistAll({ settings: true });
      if (backendEnabled) {
        apiRequest("/api/settings", "PUT", state.settings).catch(() => {});
      }
      document.querySelectorAll("[data-currency-suffix]").forEach((el) => {
        el.textContent = getCurrencySymbol();
      });
      render();
    });

    // Кнопки добавления (шапка, FAB, пустое состояние)
    const triggerAdd = (e) => {
      if (window.innerWidth >= 1100) {
        if (state.currentPage !== "transactions") {
          navigateTo("transactions");
        }
        const input = document.querySelector('#desktop-form-host input[name="amount"]');
        if (input) {
          input.focus();
          return;
        }
      }
      openDrawerAdd(e.currentTarget);
    };
    document.getElementById("header-add-btn").addEventListener("click", triggerAdd);
    const mobAddBtn = document.getElementById("mobile-add-btn");
    if (mobAddBtn) mobAddBtn.addEventListener("click", triggerAdd);
    document.getElementById("fab-add").addEventListener("click", triggerAdd);
    document.getElementById("empty-add-btn").addEventListener("click", triggerAdd);

    // Dropdown экспорта в шапке
    const exportBtn = document.getElementById("export-menu-btn");
    const exportMenu = document.getElementById("export-menu");
    exportBtn.addEventListener("click", () => {
      const open = exportMenu.hidden;
      exportMenu.hidden = !open;
      exportBtn.setAttribute("aria-expanded", String(open));
    });
    exportMenu.addEventListener("click", (e) => {
      const item = e.target.closest("[data-export]");
      if (!item) return;
      exportMenu.hidden = true;
      exportBtn.setAttribute("aria-expanded", "false");
      if (item.dataset.export === "json") exportJSON();
      else exportCSV();
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#export-dropdown")) {
        exportMenu.hidden = true;
        exportBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Импорт и экспорт в футере
    const importInput = document.getElementById("import-file-input");
    const openImportPicker = () => {
      importInput.value = "";
      importInput.click();
    };
    document.getElementById("header-import-btn").addEventListener("click", openImportPicker);
    document.getElementById("footer-import-json").addEventListener("click", openImportPicker);
    importInput.addEventListener("change", () => {
      if (importInput.files && importInput.files[0]) {
        handleImportFile(importInput.files[0]);
      }
    });

    document.getElementById("footer-export-json").addEventListener("click", exportJSON);
    document.getElementById("footer-export-csv").addEventListener("click", exportCSV);

    document.getElementById("footer-reset-demo").addEventListener("click", () => {
      openConfirmModal({
        title: "Сбросить демо-данные?",
        message: "Текущие операции будут заменены исходным набором демо-данных.",
        okText: "Сбросить",
        onConfirm: async () => {
          if (backendEnabled) {
            try {
              const res = await apiRequest("/api/operations/reset-demo", "POST");
              state.operations = res.operations;
            } catch {
              return;
            }
          } else {
            state.operations = buildSeedOperations();
          }
          state.selectedIds.clear();
          state.filters = { type: "all", category: "all", month: "all", query: "" };
          document.getElementById("filter-search").value = "";
          state.activeViewId = null;
          persistAll({ operations: true });
          safeStorageSet(STORAGE_KEYS.seeded, "1");
          render();
          showToast("Демо-данные восстановлены", "info");
        }
      });
    });

    // Фильтры гроссбуха
    const searchInput = document.getElementById("filter-search");
    searchInput.addEventListener("input", () => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        state.filters.query = searchInput.value;
        state.activeViewId = null;
        render();
      }, 200);
    });

    document.getElementById("search-clear-btn").addEventListener("click", () => {
      clearTimeout(searchDebounceTimer);
      searchInput.value = "";
      state.filters.query = "";
      state.activeViewId = null;
      render();
      searchInput.focus();
    });

    const filterTypeGroup = document.getElementById("filter-type-group");
    filterTypeGroup.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-type]");
      if (!btn) return;
      state.filters.type = btn.dataset.type;
      state.activeViewId = null;
      render();
    });
    setupSegmentedKeyboard(filterTypeGroup);

    document.getElementById("filter-category").addEventListener("change", (e) => {
      state.filters.category = e.target.value;
      state.activeViewId = null;
      render();
    });

    document.getElementById("filter-month").addEventListener("change", (e) => {
      state.filters.month = e.target.value;
      state.activeViewId = null;
      render();
    });

    const resetFilters = () => {
      clearTimeout(searchDebounceTimer);
      state.filters = { type: "all", category: "all", month: "all", query: "" };
      searchInput.value = "";
      state.activeViewId = null;
      render();
    };
    document.getElementById("reset-filters-btn").addEventListener("click", resetFilters);
    document.getElementById("empty-reset-btn").addEventListener("click", resetFilters);

    // Сортировка таблицы
    document.querySelector(".ledger-table thead").addEventListener("click", (e) => {
      const btn = e.target.closest(".sort-btn");
      if (!btn) return;
      const key = btn.dataset.sort;
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === "desc" ? "asc" : "desc";
      } else {
        state.sort.key = key;
        state.sort.dir = key === "category" ? "asc" : "desc";
      }
      state.activeViewId = null;
      render();
    });

    // Делегирование на таблицу (чекбоксы, кнопки действий, открытие drawer)
    document.getElementById("select-all-checkbox").addEventListener("change", (e) => {
      const filtered = getFilteredOperations();
      if (e.target.checked) {
        filtered.forEach((op) => state.selectedIds.add(op.id));
      } else {
        state.selectedIds.clear();
      }
      renderBulkBar(sortOperations(filtered));
      document.querySelectorAll(".row-checkbox").forEach((cb) => {
        cb.checked = e.target.checked;
      });
    });

    document.getElementById("tx-tbody").addEventListener("click", (e) => {
      const row = e.target.closest(".tx-row");
      if (!row) return;
      const id = row.dataset.id;

      if (e.target.classList.contains("row-checkbox")) {
        if (e.target.checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        renderBulkBar(sortOperations(getFilteredOperations()));
        return;
      }

      const actionBtn = e.target.closest("[data-row-action]");
      if (actionBtn) {
        const action = actionBtn.dataset.rowAction;
        if (action === "edit") openDrawerEdit(id, actionBtn);
        else if (action === "duplicate") duplicateOperation(id);
        else if (action === "delete") deleteOperations([id]);
        return;
      }

      openDrawerDetails(id, row);
    });

    // Bulk bar
    document.getElementById("bulk-clear-btn").addEventListener("click", () => {
      state.selectedIds.clear();
      render();
    });

    document.getElementById("bulk-delete-btn").addEventListener("click", () => {
      const ids = Array.from(state.selectedIds);
      if (ids.length === 0) return;
      openConfirmModal({
        title: "Удалить выбранные операции?",
        message: `Удалить ${ids.length} ${pluralizeOps(ids.length)}? Действие можно отменить в течение 6 секунд.`,
        okText: "Удалить",
        onConfirm: () => deleteOperations(ids)
      });
    });

    // Сохранённые представления
    const openSaveViewBtn = document.getElementById("open-save-view-btn");
    const saveViewForm = document.getElementById("save-view-form");
    const saveViewInput = document.getElementById("save-view-name");
    const saveViewError = document.getElementById("save-view-error");

    const closeSaveViewForm = () => {
      saveViewForm.hidden = true;
      openSaveViewBtn.hidden = false;
      saveViewInput.value = "";
      saveViewInput.removeAttribute("aria-invalid");
      saveViewError.hidden = true;
    };

    openSaveViewBtn.addEventListener("click", () => {
      openSaveViewBtn.hidden = true;
      saveViewForm.hidden = false;
      saveViewInput.focus();
    });

    document.getElementById("cancel-save-view-btn").addEventListener("click", closeSaveViewForm);

    saveViewInput.addEventListener("input", () => {
      saveViewInput.removeAttribute("aria-invalid");
      saveViewError.hidden = true;
    });

    saveViewForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = saveViewInput.value.trim();
      if (!name) {
        saveViewInput.setAttribute("aria-invalid", "true");
        saveViewError.textContent = "Введите название";
        saveViewError.hidden = false;
        saveViewInput.focus();
        return;
      }
      if (state.views.some((v) => v.name.toLowerCase() === name.toLowerCase())) {
        saveViewInput.setAttribute("aria-invalid", "true");
        saveViewError.textContent = "Вид с таким названием уже есть";
        saveViewError.hidden = false;
        saveViewInput.focus();
        return;
      }
      const newView = {
        id: generateId(),
        name: name.slice(0, 30),
        filters: { ...state.filters },
        sort: { ...state.sort },
        createdAt: Date.now()
      };
      state.views.push(newView);
      state.activeViewId = newView.id;
      persistAll({ views: true });
      if (backendEnabled) {
        apiRequest("/api/views", "POST", newView).catch(() => {});
      }
      closeSaveViewForm();
      renderSavedViews();
      showToast(`Вид «${newView.name}» сохранён`, "success");
    });

    const viewsList = document.getElementById("saved-views-list");
    viewsList.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      const viewId = chip.dataset.viewId;
      const idx = state.views.findIndex((v) => v.id === viewId);
      if (idx === -1) return;

      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === "apply-view") {
        if (state.activeViewId === viewId) {
          resetFilters();
        } else {
          const v = state.views[idx];
          state.filters = { ...v.filters };
          state.sort = { ...(v.sort || { key: "date", dir: "desc" }) };
          searchInput.value = state.filters.query || "";
          state.activeViewId = viewId;
          render();
        }
      } else if (action === "move-left" && idx > 0) {
        [state.views[idx - 1], state.views[idx]] = [state.views[idx], state.views[idx - 1]];
        persistAll({ views: true });
        if (backendEnabled) {
          apiRequest("/api/views/reorder", "PUT", { ids: state.views.map((v) => v.id) }).catch(() => {});
        }
        renderSavedViews();
      } else if (action === "move-right" && idx < state.views.length - 1) {
        [state.views[idx + 1], state.views[idx]] = [state.views[idx], state.views[idx + 1]];
        persistAll({ views: true });
        if (backendEnabled) {
          apiRequest("/api/views/reorder", "PUT", { ids: state.views.map((v) => v.id) }).catch(() => {});
        }
        renderSavedViews();
      } else if (action === "delete-view") {
        const removed = state.views[idx];
        state.views.splice(idx, 1);
        if (state.activeViewId === viewId) state.activeViewId = null;
        persistAll({ views: true });
        if (backendEnabled) {
          apiRequest(`/api/views/${encodeURIComponent(viewId)}`, "DELETE").catch(() => {});
        }
        renderSavedViews();
        showToast(`Вид «${removed.name}» удалён`, "info", {
          undoHandler: () => {
            if (!state.views.some((v) => v.id === removed.id)) {
              state.views.splice(Math.min(idx, state.views.length), 0, removed);
              persistAll({ views: true });
              if (backendEnabled) {
                apiRequest("/api/views/restore", "POST", { view: removed }).catch(() => {});
              }
              renderSavedViews();
            }
          }
        });
      }
    });

    // Drag-to-reorder чипов
    let dragViewId = null;
    viewsList.addEventListener("dragstart", (e) => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      dragViewId = chip.dataset.viewId;
      chip.classList.add("is-dragging");
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    });
    viewsList.addEventListener("dragover", (e) => {
      e.preventDefault();
      const chip = e.target.closest(".chip");
      if (chip && chip.dataset.viewId !== dragViewId) {
        chip.classList.add("is-drag-over");
      }
    });
    viewsList.addEventListener("dragleave", (e) => {
      const chip = e.target.closest(".chip");
      if (chip) chip.classList.remove("is-drag-over");
    });
    viewsList.addEventListener("drop", (e) => {
      e.preventDefault();
      const targetChip = e.target.closest(".chip");
      viewsList.querySelectorAll(".chip").forEach((c) => c.classList.remove("is-drag-over"));
      if (!targetChip || !dragViewId || targetChip.dataset.viewId === dragViewId) return;
      const fromIdx = state.views.findIndex((v) => v.id === dragViewId);
      const toIdx = state.views.findIndex((v) => v.id === targetChip.dataset.viewId);
      if (fromIdx === -1 || toIdx === -1) return;
      const [moved] = state.views.splice(fromIdx, 1);
      state.views.splice(toIdx, 0, moved);
      persistAll({ views: true });
      if (backendEnabled) {
        apiRequest("/api/views/reorder", "PUT", { ids: state.views.map((v) => v.id) }).catch(() => {});
      }
      renderSavedViews();
    });
    viewsList.addEventListener("dragend", () => {
      dragViewId = null;
      viewsList.querySelectorAll(".chip").forEach((c) => c.classList.remove("is-dragging", "is-drag-over"));
    });

    // Drawer & Modals события
    const drawerBackdrop = document.getElementById("drawer-backdrop");
    const drawerEl = document.getElementById("drawer");
    document.getElementById("drawer-close-btn").addEventListener("click", closeDrawer);
    drawerBackdrop.addEventListener("click", (e) => {
      if (e.target === drawerBackdrop) closeDrawer();
    });
    drawerEl.addEventListener("keydown", (e) => trapFocus(e, drawerEl));

    const confirmBackdrop = document.getElementById("confirm-backdrop");
    const confirmModal = document.getElementById("confirm-modal");
    document.getElementById("confirm-cancel-btn").addEventListener("click", closeConfirmModal);
    document.getElementById("confirm-ok-btn").addEventListener("click", () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (cb) cb();
    });
    confirmBackdrop.addEventListener("click", (e) => {
      if (e.target === confirmBackdrop) closeConfirmModal();
    });
    confirmModal.addEventListener("keydown", (e) => trapFocus(e, confirmModal));

    const importBackdrop = document.getElementById("import-backdrop");
    const importModal = document.getElementById("import-modal");
    document.getElementById("import-cancel-btn").addEventListener("click", closeImportModal);
    importBackdrop.addEventListener("click", (e) => {
      if (e.target === importBackdrop) closeImportModal();
    });
    importModal.addEventListener("keydown", (e) => trapFocus(e, importModal));

    document.getElementById("import-merge-btn").addEventListener("click", async () => {
      if (!pendingImportOps) return;
      if (backendEnabled) {
        try {
          const res = await apiRequest("/api/operations/import", "POST", {
            mode: "merge",
            operations: pendingImportOps
          });
          state.operations = res.operations;
          persistAll({ operations: true });
          closeImportModal();
          render();
          showToast(`Добавлено новых операций: ${res.added}`, "success");
        } catch {
          // ошибка уже показана в apiRequest
        }
        return;
      }
      const existingIds = new Set(state.operations.map((o) => o.id));
      let added = 0;
      for (const op of pendingImportOps) {
        if (!existingIds.has(op.id)) {
          state.operations.push(op);
          existingIds.add(op.id);
          added++;
        }
      }
      persistAll({ operations: true });
      closeImportModal();
      render();
      showToast(`Добавлено новых операций: ${added}`, "success");
    });

    document.getElementById("import-replace-btn").addEventListener("click", () => {
      const opsToApply = pendingImportOps;
      if (!opsToApply) return;
      closeImportModal();
      openConfirmModal({
        title: "Заменить все операции?",
        message: `Текущие операции будут удалены и заменены на ${opsToApply.length} из файла.`,
        okText: "Заменить всё",
        onConfirm: async () => {
          if (backendEnabled) {
            try {
              const res = await apiRequest("/api/operations/import", "POST", {
                mode: "replace",
                operations: opsToApply
              });
              state.operations = res.operations;
            } catch {
              return;
            }
          } else {
            state.operations = opsToApply;
          }
          state.selectedIds.clear();
          persistAll({ operations: true });
          render();
          showToast(`Данные заменены: загружено ${state.operations.length} операций`, "success");
        }
      });
    });

    // Глобальные горячие клавиши
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!importBackdrop.hidden) {
          closeImportModal();
          return;
        }
        if (!confirmBackdrop.hidden) {
          closeConfirmModal();
          return;
        }
        if (!drawerBackdrop.hidden) {
          closeDrawer();
          return;
        }
        if (!exportMenu.hidden) {
          exportMenu.hidden = true;
          exportBtn.setAttribute("aria-expanded", "false");
          return;
        }
        if (!saveViewForm.hidden) {
          closeSaveViewForm();
          return;
        }
        if (state.selectedIds.size > 0) {
          state.selectedIds.clear();
          render();
        }
        return;
      }

      const tag = document.activeElement ? document.activeElement.tagName : "";
      const isEditing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        if (state.currentPage !== "transactions") {
          navigateTo("transactions");
        }
        searchInput.focus();
      } else if (e.key === "n" || e.key === "N" || e.key === "т" || e.key === "Т") {
        e.preventDefault();
        if (window.innerWidth >= 1100) {
          if (state.currentPage !== "transactions") {
            navigateTo("transactions");
          }
          const input = document.querySelector('#desktop-form-host input[name="amount"]');
          if (input) input.focus();
        } else {
          openDrawerAdd();
        }
      }
    });
  }

  // =========================================================================
  // Запуск
  // =========================================================================
  function showAuthScreen() {
    state.user = null;
    state.operations = [];
    state.views = [];
    state.selectedIds.clear();
    document.getElementById("app-shell").hidden = true;
    document.getElementById("auth-screen").hidden = false;
    const userInput = document.getElementById("auth-username");
    if (userInput) userInput.focus();
  }

  function showAppForUser(user) {
    state.user = user || null;
    document.getElementById("auth-screen").hidden = true;
    document.getElementById("app-shell").hidden = false;

    const sideBox = document.getElementById("sidebar-user-box");
    const sideName = document.getElementById("sidebar-user-name");
    const mobName = document.getElementById("mobile-user-name");
    const mobLogout = document.getElementById("mobile-logout-btn");

    if (user) {
      if (sideBox) sideBox.hidden = false;
      if (sideName) sideName.textContent = `@${user.username}`;
      if (mobName) {
        mobName.textContent = `@${user.username}`;
        mobName.hidden = false;
      }
      if (mobLogout) mobLogout.hidden = false;
    } else {
      if (sideBox) sideBox.hidden = true;
      if (mobName) mobName.hidden = true;
      if (mobLogout) mobLogout.hidden = true;
    }
  }

  function bindAuthEvents() {
    let authMode = "login";
    const tabLogin = document.getElementById("auth-tab-login");
    const tabReg = document.getElementById("auth-tab-register");
    const form = document.getElementById("auth-form");
    const userInput = document.getElementById("auth-username");
    const passInput = document.getElementById("auth-password");
    const errBox = document.getElementById("auth-error");
    const submitBtn = document.getElementById("auth-submit-btn");

    function setAuthMode(mode) {
      authMode = mode;
      const isLogin = mode === "login";
      tabLogin.classList.toggle("is-active", isLogin);
      tabLogin.setAttribute("aria-selected", String(isLogin));
      tabReg.classList.toggle("is-active", !isLogin);
      tabReg.setAttribute("aria-selected", String(!isLogin));
      submitBtn.textContent = isLogin ? "Войти" : "Создать аккаунт";
      passInput.autocomplete = isLogin ? "current-password" : "new-password";
      errBox.hidden = true;
      errBox.textContent = "";
    }

    tabLogin.addEventListener("click", () => setAuthMode("login"));
    tabReg.addEventListener("click", () => setAuthMode("register"));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      errBox.textContent = "";

      const username = userInput.value.trim();
      const password = passInput.value;

      if (username.length < 3 || /\s/.test(username)) {
        errBox.textContent = "Логин должен быть от 3 символов без пробелов";
        errBox.hidden = false;
        userInput.focus();
        return;
      }
      if (password.length < 6) {
        errBox.textContent = "Пароль должен содержать минимум 6 символов";
        errBox.hidden = false;
        passInput.focus();
        return;
      }

      submitBtn.disabled = true;
      try {
        const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          errBox.textContent = data.error || "Ошибка авторизации";
          errBox.hidden = false;
          return;
        }

        const stateRes = await fetch("/api/state", { headers: { Accept: "application/json" } });
        if (!stateRes.ok) {
          throw new Error("Не удалось загрузить данные пользователя");
        }
        const stateData = await stateRes.json();
        applyBackendState(stateData);
        showAppForUser(stateData.user || data.user);
        passInput.value = "";
        render();
        showToast(
          authMode === "login" ? `Добро пожаловать, ${username}!` : `Аккаунт ${username} создан`,
          "success"
        );
      } catch (err) {
        errBox.textContent = err.message || "Ошибка сети";
        errBox.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });

    const handleLogout = async () => {
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        // ignore network error on logout
      }
      showAuthScreen();
    };
    const logoutBtn = document.getElementById("logout-btn");
    const mobLogoutBtn = document.getElementById("mobile-logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);
    if (mobLogoutBtn) mobLogoutBtn.addEventListener("click", handleLogout);
  }

  function applyBackendState(data) {
    backendEnabled = true;
    state.operations = Array.isArray(data.operations) ? data.operations : [];
    state.views = Array.isArray(data.views) ? data.views : [];
    if (data.settings) {
      if (data.settings.theme === "light" || data.settings.theme === "dark") {
        state.settings.theme = data.settings.theme;
      }
      if (CURRENCIES[data.settings.currency]) {
        state.settings.currency = data.settings.currency;
      }
    }
    applyTheme(state.settings.theme);
    document.getElementById("currency-select").value = state.settings.currency;
    lastSavedAt = new Date();
  }

  async function initBackendOrLocal() {
    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch("/api/state", { headers: { Accept: "application/json" } });
        if (res.status === 401) {
          backendEnabled = true;
          showAuthScreen();
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.operations)) {
            applyBackendState(data);
            showAppForUser(data.user);
            return;
          }
        }
      } catch {
        // Fallback на localStorage
      }
    }
    loadInitialState();
    showAppForUser(null);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bindAuthEvents();
    renderDesktopForm();
    bindGlobalEvents();
    setupRouter();
    await initBackendOrLocal();
    if (!document.getElementById("app-shell").hidden) {
      render();
    }
  });
})();
