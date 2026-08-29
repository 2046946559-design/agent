/* =========================================================
   AI 模型对比 - 交互逻辑
   功能：主题切换 / 搜索 / 公司筛选 / 场景筛选 / 排序 / 渲染
   ========================================================= */

(function () {
  "use strict";

  /* ---------- 状态 ---------- */
  const state = {
    search: "",
    provider: "all",
    scenario: "",
    sort: "default",
  };

  /* ---------- DOM 引用 ---------- */
  const $ = (sel) => document.querySelector(sel);
  const searchInput = $("#searchInput");
  const providerFilters = $("#providerFilters");
  const scenarioFilters = $("#scenarioFilters");
  const sortOptions = $("#sortOptions");
  const cardGrid = $("#cardGrid");
  const resultCount = $("#resultCount");
  const emptyState = $("#emptyState");
  const themeToggle = $("#themeToggle");
  const html = document.documentElement;

  /* ---------- 主题切换 ---------- */
  const THEME_KEY = "ai-compare-theme";

  function getSystemTheme() {
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }

  function applyTheme(theme, persist) {
    html.setAttribute("data-theme", theme);
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (e) {
        /* localStorage 不可用时静默忽略 */
      }
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (e) {
      /* ignore */
    }
    // 已有用户偏好则使用，否则跟随系统
    const theme = saved === "light" || saved === "dark" ? saved : getSystemTheme();
    applyTheme(theme, false);

    // 系统主题变化时，仅当用户没有手动选择时跟随
    window
      .matchMedia("(prefers-color-scheme: light)")
      .addEventListener("change", (e) => {
        let currentSaved = null;
        try {
          currentSaved = localStorage.getItem(THEME_KEY);
        } catch (err) {
          /* ignore */
        }
        if (!currentSaved) {
          applyTheme(e.matches ? "light" : "dark", false);
        }
      });

    themeToggle.addEventListener("click", () => {
      const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });
  }

  /* ---------- 工具函数 ---------- */
  function providerColor(provider) {
    return PROVIDER_COLORS[provider] || "#64748b";
  }

  function formatPrice(n) {
    return n.toFixed(2);
  }

  function formatCtx(n) {
    if (n >= 1000000) {
      const v = n / 1000000;
      return v >= 10 ? Math.round(v) + "M" : v.toFixed(1) + "M";
    }
    if (n >= 1000) {
      return Math.round(n / 1000) + "K";
    }
    return String(n);
  }

  function calcCost(m) {
    // 混合成本估算：输入 75% + 输出 25%
    return m.inputPrice * 0.75 + m.outputPrice * 0.25;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  /* ---------- 筛选逻辑 ---------- */
  function filteredModels() {
    let list = MODELS.slice();

    const kw = state.search.trim().toLowerCase();
    if (kw) {
      list = list.filter((m) => {
        const haystack = [
          m.name,
          m.provider,
          m.note,
          ...m.scenarios,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(kw);
      });
    }

    if (state.provider !== "all") {
      list = list.filter((m) => m.provider === state.provider);
    }

    if (state.scenario) {
      list = list.filter((m) => m.scenarios.includes(state.scenario));
    }

    switch (state.sort) {
      case "price-asc":
        list.sort((a, b) => calcCost(a) - calcCost(b));
        break;
      case "price-desc":
        list.sort((a, b) => calcCost(b) - calcCost(a));
        break;
      case "context-desc":
        list.sort((a, b) => b.context - a.context);
        break;
      default:
        // 默认：保持数据顺序
        break;
    }
    return list;
  }

  /* ---------- 渲染 ---------- */
  function renderScenarios() {
    const counts = {};
    MODELS.forEach((m) =>
      m.scenarios.forEach((s) => {
        if (!counts[s]) counts[s] = 0;
        counts[s]++;
      })
    );
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);

    let htmlStr = '<span class="scenario-label">按场景：</span>';
    sorted.forEach((s) => {
      htmlStr +=
        '<button class="scenario-chip' +
        (state.scenario === s ? " active" : "") +
        '" data-scenario="' +
        escapeHtml(s) +
        '">' +
        escapeHtml(s) +
        " (" +
        counts[s] +
        ")</button>";
    });
    scenarioFilters.innerHTML = htmlStr;

    scenarioFilters.querySelectorAll(".scenario-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.scenario;
        state.scenario = state.scenario === val ? "" : val;
        render();
      });
    });
  }

  function renderCard(model) {
    const color = providerColor(model.provider);
    const tags = model.scenarios.slice(0, 4);
    const extra = model.scenarios.length - tags.length;

    const ctxLabel = formatCtx(model.context);
    const outLabel = formatCtx(model.maxOutput);
    const cost = calcCost(model);

    const badge = model.hot ? '<span class="hot-badge">热门</span>' : "";

    return (
      '<div class="model-card">' +
      '<div class="card-top">' +
      '<div>' +
      '<div class="model-name">' +
      escapeHtml(model.name) +
      "</div>" +
      '<span class="provider-badge" style="background:' +
      color +
      '">' +
      escapeHtml(model.provider) +
      "</span>" +
      "</div>" +
      badge +
      "</div>" +
      '<div class="price-row">' +
      '<div class="price-box">' +
      '<div class="price-label">输入价格</div>' +
      '<div class="price-value">$' +
      formatPrice(model.inputPrice) +
      '<span class="unit"> /1M tokens</span></div>' +
      "</div>" +
      '<div class="price-box">' +
      '<div class="price-label">输出价格</div>' +
      '<div class="price-value">$' +
      formatPrice(model.outputPrice) +
      '<span class="unit"> /1M tokens</span></div>' +
      "</div>" +
      "</div>" +
      '<div class="ctx-row">' +
      '<span class="ctx-item">🧠 上下文 <strong>' +
      ctxLabel +
      "</strong></span>" +
      '<span class="ctx-item">📤 最大输出 <strong>' +
      outLabel +
      "</strong></span>" +
      "</div>" +
      '<div class="cost-bar">' +
      '<div class="cost-bar-head">' +
      "<span>混合成本估算</span><span>$" +
      cost.toFixed(2) +
      "</span>" +
      "</div>" +
      '<div class="cost-bar-track"><div class="cost-bar-fill" style="width:' +
      Math.max(4, Math.min(100, cost / 80 * 100)).toFixed(1) +
      '%"></div></div>' +
      "</div>" +
      '<div class="tag-list">' +
      tags
        .map(
          (t) =>
            '<span class="tag">' + escapeHtml(t) + "</span>"
        )
        .join("") +
      (extra > 0 ? '<span class="tag-more">+' + extra + "</span>" : "") +
      "</div>" +
      '<div class="note">' +
      escapeHtml(model.note) +
      "</div>" +
      "</div>"
    );
  }

  function render() {
    renderScenarios();
    const list = filteredModels();

    cardGrid.innerHTML = list.map(renderCard).join("");
    resultCount.textContent = list.length + " 个模型";
    emptyState.hidden = list.length > 0;
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    // 搜索（防抖 150ms）
    let timer = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.search = searchInput.value;
        render();
      }, 150);
    });

    // 公司筛选
    providerFilters.addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-chip");
      if (!btn) return;
      state.provider = btn.dataset.provider;
      providerFilters.querySelectorAll(".filter-chip").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      render();
    });

    // 排序
    sortOptions.addEventListener("click", (e) => {
      const btn = e.target.closest(".sort-btn");
      if (!btn) return;
      state.sort = btn.dataset.sort;
      sortOptions.querySelectorAll(".sort-btn").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      render();
    });
  }

  /* ---------- 启动 ---------- */
  function init() {
    initTheme();
    bindEvents();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();