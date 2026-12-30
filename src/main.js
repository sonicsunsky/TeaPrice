import './styles/main.css';
import {
  TEAS,
  TEA_CATEGORIES,
  ORIGIN_SCOPES,
  SEASON_FILTERS,
  AGE_FILTERS,
} from './data/teas.js';
import {
  CURRENCIES,
  UNITS,
  HARVEST_CALENDAR,
  SEO_FAQS,
  UI_TEXT,
} from './data/i18n.js';
import {
  renderSparkline,
  renderHistoryChart,
  renderSensoryBars,
} from './components/charts.js';

const ASSET_PREFIX = document.documentElement.dataset.assetPrefix || './';

function detectInitialLang() {
  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get('lang');
  if (queryLang === 'zh' || queryLang === 'en') return queryLang;

  const pageDefault = document.documentElement.dataset.defaultLang;
  if (pageDefault === 'zh' || pageDefault === 'en') return pageDefault;

  try {
    const saved = localStorage.getItem('teaprice_lang');
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore storage restrictions
  }

  const navLang = (navigator.language || '').toLowerCase();
  return navLang.startsWith('zh') ? 'zh' : 'en';
}

const initialLang = detectInitialLang();

const state = {
  lang: initialLang,
  currency: initialLang === 'zh' ? 'CNY' : 'USD',
  unit: '100g',
  search: '',
  scope: 'all',
  category: 'all',
  season: 'all',
  age: 'all',
  sort: 'featured',
  viewMode: 'cards',
  compareIds: [],
  activeTeaId: new URLSearchParams(window.location.search).get('tea') || null,
  compareModalOpen: false,
  selectedMonth: 4, // April Global Spring Harvest Peak by default
  advisor: {
    purpose: 'daily',
    flavor: 'all',
    budget: 'mid',
    origin: 'all',
  },
};

function t() {
  return UI_TEXT[state.lang];
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPrice(usdPer100g, customUnit = state.unit) {
  const cur = CURRENCIES[state.currency];
  const grams = UNITS[customUnit].grams;
  const converted = usdPer100g * (grams / 100) * cur.rate;
  const rounded = converted >= 100 ? Math.round(converted) : Number(converted.toFixed(converted < 10 ? 2 : 0));
  return `${cur.symbol}${rounded.toLocaleString('en-US')}`;
}

function formatSessionCost(tea) {
  const cur = CURRENCIES[state.currency];
  const usdCost = (tea.tiers.mid / 100) * tea.gramsPerSession;
  const converted = usdCost * cur.rate;
  const formatted = converted < 10 ? converted.toFixed(2) : converted.toFixed(1);
  return `${cur.symbol}${formatted}`;
}

function formatYoy(yoy) {
  if (yoy > 0.1) return `+${yoy.toFixed(1)}%`;
  if (yoy < -0.1) return `${yoy.toFixed(1)}%`;
  return state.lang === 'zh' ? '平稳 0%' : 'Flat 0%';
}

function yoyClass(yoy) {
  if (yoy > 0.1) return 'yoy-up';
  if (yoy < -0.1) return 'yoy-down';
  return 'yoy-flat';
}

function getCategoryLabel(catId) {
  const found = TEA_CATEGORIES.find((c) => c.id === catId);
  return found ? found[state.lang] : catId;
}

function updateSeoMetadata() {
  const isZh = state.lang === 'zh';
  document.documentElement.lang = isZh ? 'zh-CN' : 'en';

  const activeTea = state.activeTeaId ? TEAS.find((item) => item.id === state.activeTeaId) : null;
  if (activeTea) {
    const title = isZh
      ? `${activeTea.name.zh}价格行情 (${activeTea.vintage}) · 产区时令与避坑建议 | TeaPrice 茶价通`
      : `${activeTea.name.en} Price Index (${activeTea.vintage}) & Buying Guide | TeaPrice`;
    const desc = isZh
      ? `${activeTea.name.zh}（${activeTea.region.zh}）2026最新参考价格：口粮至收藏级 ${formatPrice(activeTea.tiers.daily, '100g')}–${formatPrice(activeTea.tiers.collector, '100g')}/100g。${activeTea.advice.sweetSpot.zh}`
      : `${activeTea.name.en} (${activeTea.region.en}) 2026 benchmark prices: ${formatPrice(activeTea.tiers.daily, '100g')}–${formatPrice(activeTea.tiers.collector, '100g')} per 100g. ${activeTea.advice.sweetSpot.en}`;
    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
  } else {
    document.title = isZh
      ? 'TeaPrice 茶价通 — 国内外茶叶价格查询、产区时令、年份行情与购茶建议'
      : 'TeaPrice — Global Tea Price Index, Harvest Calendar & Buying Guide';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        isZh
          ? '透明查询国内外茶叶价格（西湖龙井、武夷岩茶、福鼎白茶、云南普洱、宇治抹茶、台湾高山乌龙、印度大吉岭与锡兰红茶），支持产区时令、年份走势、多币种克重换算与专业购茶避坑建议。'
          : 'Compare domestic Chinese and international tea prices across Longjing, Uji Matcha, Wuyi Oolong, Darjeeling, Fuding White Tea, and Pu-erh. Explore harvest seasons, vintages, 5-year trends, and honest buying advice.'
      );
    }
  }
}

function getFilteredTeas() {
  const q = state.search.trim().toLowerCase();
  let list = TEAS.filter((tea) => {
    if (state.scope !== 'all' && tea.scope !== state.scope) return false;
    if (state.category !== 'all' && tea.category !== state.category) return false;
    if (state.season !== 'all' && tea.seasonKey !== state.season) return false;
    if (state.age !== 'all' && tea.ageKey !== state.age) return false;

    if (q) {
      const haystack = [
        tea.name.en,
        tea.name.zh,
        tea.subtitle.en,
        tea.subtitle.zh,
        tea.region.en,
        tea.region.zh,
        tea.country.en,
        tea.country.zh,
        tea.seasonLabel.en,
        tea.seasonLabel.zh,
        String(tea.vintage),
        ...tea.notes.en,
        ...tea.notes.zh,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (state.sort === 'price_asc') {
    list = [...list].sort((a, b) => a.tiers.mid - b.tiers.mid);
  } else if (state.sort === 'price_desc') {
    list = [...list].sort((a, b) => b.tiers.mid - a.tiers.mid);
  } else if (state.sort === 'yoy_desc') {
    list = [...list].sort((a, b) => b.yoyChange - a.yoyChange);
  } else if (state.sort === 'value') {
    list = [...list].sort(
      (a, b) => a.tiers.mid * a.gramsPerSession - b.tiers.mid * b.gramsPerSession
    );
  }
  return list;
}

function getAdvisorRecommendations() {
  const { purpose, flavor, budget, origin } = state.advisor;
  const scored = TEAS.map((tea) => {
    let score = 0;
    if (origin === 'all' || tea.scope === origin) score += 25;
    else score -= 30;

    if (tea.purposes.includes(purpose)) score += 30;

    if (flavor === 'all') score += 10;
    else if (tea.flavorTags.includes(flavor)) score += 28;

    const mid = tea.tiers.mid;
    if (budget === 'low' && mid <= 38) score += 28;
    else if (budget === 'low' && mid <= 55) score += 10;
    else if (budget === 'mid' && mid >= 34 && mid <= 95) score += 28;
    else if (budget === 'mid' && mid < 34) score += 12;
    else if (budget === 'high' && mid >= 75) score += 28;
    else if (budget === 'high' && tea.tiers.boutique >= 120) score += 18;

    if (purpose === 'aging') score += Math.round(tea.sensory.aging * 0.25);

    return { tea, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.tea);
}

function renderHeader() {
  const copy = t();
  return `
    <header class="site-header">
      <div class="container header-inner">
        <a href="#top" class="brand-link" aria-label="${escapeHtml(copy.brand)}">
          <span class="brand-mark">
            <img src="${ASSET_PREFIX}favicon.svg" alt="" width="34" height="34" />
          </span>
          <span class="brand-text">
            <span class="brand-name">${escapeHtml(copy.brand)}</span>
            <span class="brand-sub">${escapeHtml(copy.brandSub)}</span>
          </span>
        </a>

        <nav class="main-nav" aria-label="Primary Navigation">
          <a href="#price-index">${escapeHtml(copy.nav.index)}</a>
          <a href="#buying-advisor">${escapeHtml(copy.nav.advisor)}</a>
          <a href="#harvest-calendar">${escapeHtml(copy.nav.calendar)}</a>
          <a href="#buying-guides">${escapeHtml(copy.nav.guides)}</a>
        </nav>

        <div class="header-controls">
          <select id="currency-select" class="control-select" aria-label="${escapeHtml(copy.controls.currency)}">
            ${Object.entries(CURRENCIES)
              .map(
                ([code, info]) =>
                  `<option value="${code}" ${state.currency === code ? 'selected' : ''}>${info.label}</option>`
              )
              .join('')}
          </select>

          <select id="unit-select" class="control-select" aria-label="${escapeHtml(copy.controls.unit)}">
            ${Object.entries(UNITS)
              .map(
                ([code, info]) =>
                  `<option value="${code}" ${state.unit === code ? 'selected' : ''}>${escapeHtml(info[state.lang])}</option>`
              )
              .join('')}
          </select>

          <div class="lang-toggle" role="group" aria-label="Language switch">
            <button id="lang-btn-en" type="button" class="lang-btn ${state.lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
            <button id="lang-btn-zh" type="button" class="lang-btn ${state.lang === 'zh' ? 'active' : ''}" data-lang="zh">中文</button>
          </div>
        </div>
      </div>
    </header>
  `;
}

function renderHero() {
  const copy = t();
  return `
    <section id="top" class="hero-section">
      <div class="container hero-grid">
        <div>
          <p class="hero-eyebrow">${escapeHtml(copy.hero.eyebrow)}</p>
          <h1 class="hero-title">${escapeHtml(copy.hero.title)}</h1>
          <p class="hero-subtitle">${escapeHtml(copy.hero.subtitle)}</p>

          <form id="hero-search-form" class="hero-search-form" role="search">
            <label for="tea-search-input" class="sr-only">${escapeHtml(copy.hero.searchPlaceholder)}</label>
            <input
              id="tea-search-input"
              class="hero-search-input"
              type="search"
              value="${escapeHtml(state.search)}"
              placeholder="${escapeHtml(copy.hero.searchPlaceholder)}"
              autocomplete="off"
            />
            <button id="hero-search-submit" type="submit" class="btn-primary">${escapeHtml(copy.hero.searchButton)}</button>
          </form>

          <div class="hero-stats">
            <div class="stat-item">
              <span class="stat-value">${TEAS.length}</span>
              <span class="stat-label">${escapeHtml(copy.hero.stats.teas)}</span>
            </div>
            <div class="stat-item">
              <span class="stat-value">14+</span>
              <span class="stat-label">${escapeHtml(copy.hero.stats.origins)}</span>
            </div>
            <div class="stat-item">
              <span class="stat-value">4</span>
              <span class="stat-label">${escapeHtml(copy.hero.stats.tiers)}</span>
            </div>
            <div class="stat-item">
              <span class="stat-value">2026</span>
              <span class="stat-label">${escapeHtml(copy.hero.stats.updated)}</span>
            </div>
          </div>
        </div>

        <figure class="hero-figure">
          <div class="hero-image-frame">
            <img
              src="${ASSET_PREFIX}images/hero-tea-index.jpg"
              alt="${escapeHtml(copy.hero.imageCaption)}"
              width="960"
              height="600"
              fetchpriority="high"
            />
          </div>
          <figcaption class="hero-caption">${escapeHtml(copy.hero.imageCaption)}</figcaption>
        </figure>
      </div>
    </section>
  `;
}

function renderTeaCard(tea) {
  const copy = t();
  const isCompared = state.compareIds.includes(tea.id);
  const unitText = UNITS[state.unit][state.lang];

  return `
    <article class="tea-card" data-tea-id="${tea.id}">
      <div class="tea-card-top">
        <span class="tea-meta-line">${escapeHtml(tea.country[state.lang])} · ${escapeHtml(getCategoryLabel(tea.category))}</span>
        <span class="yoy-tag ${yoyClass(tea.yoyChange)}">${escapeHtml(copy.card.yoy)} ${escapeHtml(formatYoy(tea.yoyChange))}</span>
      </div>

      <h3 class="tea-card-title" data-open-tea="${tea.id}">${escapeHtml(tea.name[state.lang])}</h3>
      <p class="tea-card-origin">${escapeHtml(tea.region[state.lang])}</p>

      <div class="tea-card-price-row">
        <div>
          <span class="price-label">${escapeHtml(copy.card.midBenchmark)}</span>
          <span class="price-main">${formatPrice(tea.tiers.mid)}<span class="price-unit-suffix">/ ${escapeHtml(unitText)}</span></span>
          <div class="price-sub">${escapeHtml(copy.card.rangeLabel)}: ${formatPrice(tea.tiers.daily)}–${formatPrice(tea.tiers.collector)}</div>
        </div>
        <div style="text-align:right">
          ${renderSparkline(tea.history, tea.yoyChange)}
          <div class="price-sub">${formatSessionCost(tea)} ${escapeHtml(copy.card.perSession)}</div>
        </div>
      </div>

      <div class="tea-facts">
        <div class="tea-fact-item">
          <span class="tea-fact-label">${escapeHtml(copy.card.season)}</span>
          <span class="tea-fact-value">${escapeHtml(tea.seasonLabel[state.lang])}</span>
        </div>
        <div class="tea-fact-item">
          <span class="tea-fact-label">${escapeHtml(copy.card.vintage)}</span>
          <span class="tea-fact-value">${escapeHtml(tea.ageLabel[state.lang])}</span>
        </div>
      </div>

      <p class="tea-advice-snippet">${escapeHtml(tea.advice.sweetSpot[state.lang])}</p>

      <div class="tea-card-actions">
        <button type="button" class="btn-primary" data-open-tea="${tea.id}">${escapeHtml(copy.card.inspect)}</button>
        <button type="button" class="btn-secondary ${isCompared ? 'active' : ''}" data-toggle-compare="${tea.id}">
          ${isCompared ? escapeHtml(copy.card.compared) : escapeHtml(copy.card.compare)}
        </button>
      </div>
    </article>
  `;
}

function renderTeaTable(teas) {
  const copy = t();
  const unitText = UNITS[state.unit][state.lang];
  return `
    <div class="table-wrap">
      <table class="index-table">
        <thead>
          <tr>
            <th>${escapeHtml(copy.table.tea)}</th>
            <th>${escapeHtml(copy.table.category)}</th>
            <th>${escapeHtml(copy.table.seasonVintage)}</th>
            <th>${escapeHtml(copy.table.daily)} (${escapeHtml(unitText)})</th>
            <th>${escapeHtml(copy.table.mid)} (${escapeHtml(unitText)})</th>
            <th>${escapeHtml(copy.table.boutique)} (${escapeHtml(unitText)})</th>
            <th>${escapeHtml(copy.table.trend)}</th>
            <th>${escapeHtml(copy.table.action)}</th>
          </tr>
        </thead>
        <tbody>
          ${teas
            .map((tea) => {
              const isCompared = state.compareIds.includes(tea.id);
              return `
                <tr>
                  <td>
                    <span class="table-tea-name" data-open-tea="${tea.id}">${escapeHtml(tea.name[state.lang])}</span>
                    <span class="table-tea-sub">${escapeHtml(tea.country[state.lang])} · ${escapeHtml(tea.region[state.lang])}</span>
                  </td>
                  <td>${escapeHtml(getCategoryLabel(tea.category))}</td>
                  <td>
                    <div>${escapeHtml(tea.ageLabel[state.lang])}</div>
                    <div class="table-tea-sub">${escapeHtml(tea.seasonLabel[state.lang])}</div>
                  </td>
                  <td class="num-cell">${formatPrice(tea.tiers.daily)}</td>
                  <td class="num-cell num-highlight">${formatPrice(tea.tiers.mid)}</td>
                  <td class="num-cell">${formatPrice(tea.tiers.boutique)}</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px;">
                      ${renderSparkline(tea.history, tea.yoyChange)}
                      <span class="yoy-tag ${yoyClass(tea.yoyChange)}">${escapeHtml(formatYoy(tea.yoyChange))}</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn-secondary" data-open-tea="${tea.id}">${escapeHtml(copy.table.action)}</button>
                      <button type="button" class="btn-secondary ${isCompared ? 'active' : ''}" data-toggle-compare="${tea.id}">${isCompared ? '✓' : '+'}</button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderIndexSection() {
  const copy = t();
  const filtered = getFilteredTeas();
  const hasFilters =
    state.search ||
    state.scope !== 'all' ||
    state.category !== 'all' ||
    state.season !== 'all' ||
    state.age !== 'all';

  return `
    <section id="price-index" class="section-block">
      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-eyebrow">${state.lang === 'zh' ? '全球行情检索' : 'Live Reference Directory'}</p>
            <h2 class="section-title">${escapeHtml(copy.nav.index)}</h2>
          </div>
          <div class="view-switcher" role="group" aria-label="View mode">
            <button id="view-cards-btn" type="button" class="view-btn ${state.viewMode === 'cards' ? 'active' : ''}" data-view="cards">${escapeHtml(copy.controls.viewCards)}</button>
            <button id="view-table-btn" type="button" class="view-btn ${state.viewMode === 'table' ? 'active' : ''}" data-view="table">${escapeHtml(copy.controls.viewTable)}</button>
          </div>
        </div>

        <div class="filter-panel">
          <div class="filter-row">
            <div class="category-tabs" role="tablist" aria-label="Tea categories">
              ${TEA_CATEGORIES.map(
                (cat) => `
                <button
                  type="button"
                  class="tab-btn ${state.category === cat.id ? 'active' : ''}"
                  data-category="${cat.id}"
                >${escapeHtml(cat[state.lang])}</button>
              `
              ).join('')}
            </div>
          </div>

          <div class="filter-row">
            <div class="filter-selects">
              <select id="scope-filter" class="control-select" aria-label="Origin scope">
                ${ORIGIN_SCOPES.map(
                  (o) => `<option value="${o.id}" ${state.scope === o.id ? 'selected' : ''}>${escapeHtml(o[state.lang])}</option>`
                ).join('')}
              </select>

              <select id="season-filter" class="control-select" aria-label="Harvest season">
                ${SEASON_FILTERS.map(
                  (s) => `<option value="${s.id}" ${state.season === s.id ? 'selected' : ''}>${escapeHtml(s[state.lang])}</option>`
                ).join('')}
              </select>

              <select id="age-filter" class="control-select" aria-label="Vintage and age">
                ${AGE_FILTERS.map(
                  (a) => `<option value="${a.id}" ${state.age === a.id ? 'selected' : ''}>${escapeHtml(a[state.lang])}</option>`
                ).join('')}
              </select>

              <select id="sort-select" class="control-select" aria-label="${escapeHtml(copy.controls.sort)}">
                <option value="featured" ${state.sort === 'featured' ? 'selected' : ''}>${escapeHtml(copy.controls.sortFeatured)}</option>
                <option value="price_asc" ${state.sort === 'price_asc' ? 'selected' : ''}>${escapeHtml(copy.controls.sortPriceAsc)}</option>
                <option value="price_desc" ${state.sort === 'price_desc' ? 'selected' : ''}>${escapeHtml(copy.controls.sortPriceDesc)}</option>
                <option value="yoy_desc" ${state.sort === 'yoy_desc' ? 'selected' : ''}>${escapeHtml(copy.controls.sortYoyDesc)}</option>
                <option value="value" ${state.sort === 'value' ? 'selected' : ''}>${escapeHtml(copy.controls.sortValue)}</option>
              </select>
            </div>

            ${
              hasFilters
                ? `<button id="reset-filters-btn" type="button" class="btn-secondary">${escapeHtml(copy.controls.resetFilters)}</button>`
                : ''
            }
          </div>
        </div>

        <div class="filter-meta">
          <div class="results-count">
            ${escapeHtml(copy.controls.showing)} <strong>${filtered.length}</strong> ${escapeHtml(copy.controls.of)} <strong>${TEAS.length}</strong> ${escapeHtml(copy.controls.teasUnit)}
          </div>
          <div class="results-count">
            ${escapeHtml(copy.compare.maxHint)} (${state.compareIds.length}/3)
          </div>
        </div>

        ${
          filtered.length === 0
            ? `
          <div class="empty-state">
            <p><strong>${escapeHtml(copy.controls.noResults)}</strong></p>
            <p>${escapeHtml(copy.controls.noResultsHint)}</p>
            <button id="empty-reset-btn" type="button" class="btn-secondary" style="margin-top:10px">${escapeHtml(copy.controls.resetFilters)}</button>
          </div>
        `
            : state.viewMode === 'table'
              ? renderTeaTable(filtered)
              : `<div class="tea-grid">${filtered.map(renderTeaCard).join('')}</div>`
        }
      </div>
    </section>
  `;
}

function renderAdvisorSection() {
  const copy = t();
  const picks = getAdvisorRecommendations();
  const unitText = UNITS[state.unit][state.lang];

  return `
    <section id="buying-advisor" class="section-block">
      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-eyebrow">${escapeHtml(copy.advisor.eyebrow)}</p>
            <h2 class="section-title">${escapeHtml(copy.advisor.title)}</h2>
            <p class="section-subtitle">${escapeHtml(copy.advisor.subtitle)}</p>
          </div>
        </div>

        <div class="advisor-shell">
          <div class="advisor-controls">
            <div class="advisor-group">
              <span class="advisor-label">${escapeHtml(copy.advisor.purposeLabel)}</span>
              <div class="choice-chips">
                ${copy.advisor.purposes
                  .map(
                    (p) => `
                  <button type="button" class="choice-chip ${state.advisor.purpose === p.id ? 'active' : ''}" data-advisor-key="purpose" data-advisor-val="${p.id}">
                    ${escapeHtml(p.label)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="advisor-group">
              <span class="advisor-label">${escapeHtml(copy.advisor.flavorLabel)}</span>
              <div class="choice-chips">
                ${copy.advisor.flavors
                  .map(
                    (f) => `
                  <button type="button" class="choice-chip ${state.advisor.flavor === f.id ? 'active' : ''}" data-advisor-key="flavor" data-advisor-val="${f.id}">
                    ${escapeHtml(f.label)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="advisor-group">
              <span class="advisor-label">${escapeHtml(copy.advisor.budgetLabel)}</span>
              <div class="choice-chips">
                ${copy.advisor.budgets
                  .map(
                    (b) => `
                  <button type="button" class="choice-chip ${state.advisor.budget === b.id ? 'active' : ''}" data-advisor-key="budget" data-advisor-val="${b.id}">
                    ${escapeHtml(b.label)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="advisor-group">
              <span class="advisor-label">${escapeHtml(copy.advisor.originLabel)}</span>
              <div class="choice-chips">
                ${copy.advisor.origins
                  .map(
                    (o) => `
                  <button type="button" class="choice-chip ${state.advisor.origin === o.id ? 'active' : ''}" data-advisor-key="origin" data-advisor-val="${o.id}">
                    ${escapeHtml(o.label)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>

          <div class="advisor-results">
            <h3 class="advisor-results-heading">${escapeHtml(copy.advisor.resultHeading)}</h3>
            ${picks
              .map(
                (tea, idx) => `
              <article class="advisor-pick">
                <div class="advisor-pick-head">
                  <div>
                    <span class="advisor-rank">#0${idx + 1} · ${escapeHtml(tea.country[state.lang])} · ${escapeHtml(getCategoryLabel(tea.category))}</span>
                    <h4 class="advisor-pick-title">${escapeHtml(tea.name[state.lang])}</h4>
                    <div class="table-tea-sub">${escapeHtml(tea.region[state.lang])} · ${escapeHtml(tea.ageLabel[state.lang])}</div>
                  </div>
                  <div class="advisor-pick-price">
                    <span class="price-label">${escapeHtml(copy.advisor.fairTarget)}</span>
                    <span class="price-main" style="font-size:1.18rem">${formatPrice(tea.tiers.daily)}–${formatPrice(tea.tiers.mid)}</span>
                    <div class="price-sub">/ ${escapeHtml(unitText)}</div>
                  </div>
                </div>
                <p class="advisor-pick-advice">${escapeHtml(tea.advice.sweetSpot[state.lang])}</p>
                <div class="advisor-pick-foot">
                  <span>${escapeHtml(copy.modal.bestWindowLabel)}: ${escapeHtml(tea.advice.bestWindow[state.lang])}</span>
                  <button type="button" class="btn-secondary" data-open-tea="${tea.id}">${escapeHtml(copy.advisor.viewFullGuide)}</button>
                </div>
              </article>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderCalendarSection() {
  const copy = t();
  const active = HARVEST_CALENDAR.find((m) => m.month === state.selectedMonth) || HARVEST_CALENDAR[3];

  return `
    <section id="harvest-calendar" class="section-block">
      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-eyebrow">${escapeHtml(copy.calendar.eyebrow)}</p>
            <h2 class="section-title">${escapeHtml(copy.calendar.title)}</h2>
            <p class="section-subtitle">${escapeHtml(copy.calendar.subtitle)}</p>
          </div>
        </div>

        <div class="calendar-layout">
          <div>
            <div class="month-grid" role="tablist" aria-label="Harvest Calendar Months">
              ${HARVEST_CALENDAR.map(
                (m) => `
                <button type="button" class="month-btn ${m.month === state.selectedMonth ? 'active' : ''}" data-month="${m.month}">
                  ${escapeHtml(m[state.lang])}
                </button>
              `
              ).join('')}
            </div>

            <div class="calendar-detail-card">
              <h3 class="calendar-month-title">
                ${escapeHtml(active[state.lang])} — ${escapeHtml(state.lang === 'zh' ? active.seasonZh : active.seasonEn)}
              </h3>
              <ul class="harvest-list">
                ${active.harvests
                  .map(
                    (h) => `
                  <li class="harvest-item">
                    <span class="harvest-item-text">${escapeHtml(h[state.lang])}</span>
                    <button type="button" class="harvest-link-btn" data-open-tea="${h.teaId}">${escapeHtml(copy.calendar.clickToView)}</button>
                  </li>
                `
                  )
                  .join('')}
              </ul>

              <div class="calendar-tip-box">
                <span class="calendar-tip-label">${escapeHtml(copy.calendar.buyingTipLabel)}</span>
                <p class="calendar-tip-text">${escapeHtml(state.lang === 'zh' ? active.tipZh : active.tipEn)}</p>
              </div>
            </div>
          </div>

          <figure class="calendar-photo-card">
            <img
              src="${ASSET_PREFIX}images/terroir-harvest.jpg"
              alt="${escapeHtml(copy.calendar.editorialCaption)}"
              width="720"
              height="540"
              loading="lazy"
            />
            <figcaption>${escapeHtml(copy.calendar.editorialCaption)}</figcaption>
          </figure>
        </div>
      </div>
    </section>
  `;
}

function renderGuidesSection() {
  const copy = t();
  return `
    <section id="buying-guides" class="section-block">
      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-eyebrow">${escapeHtml(copy.guides.eyebrow)}</p>
            <h2 class="section-title">${escapeHtml(copy.guides.title)}</h2>
            <p class="section-subtitle">${escapeHtml(copy.guides.subtitle)}</p>
          </div>
        </div>

        <div class="pillars-grid">
          ${copy.guides.pillars
            .map(
              (p) => `
            <article class="pillar-card">
              <div class="pillar-num">${p.num}</div>
              <h3 class="pillar-title">${escapeHtml(p.title)}</h3>
              <p class="pillar-body">${escapeHtml(p.body)}</p>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="faq-list">
          ${SEO_FAQS.map(
            (faq, idx) => `
            <details class="faq-item" ${idx < 2 ? 'open' : ''}>
              <summary>${escapeHtml(faq.q[state.lang])}</summary>
              <p class="faq-answer">${escapeHtml(faq.a[state.lang])}</p>
            </details>
          `
          ).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderCompareTray() {
  const copy = t();
  const items = state.compareIds
    .map((id) => TEAS.find((tea) => tea.id === id))
    .filter(Boolean);

  return `
    <aside class="compare-tray ${items.length === 0 ? 'hidden' : ''}" aria-label="${escapeHtml(copy.compare.trayTitle)}">
      <div class="compare-pills">
        ${items
          .map(
            (tea) => `
          <span class="compare-pill">
            <span>${escapeHtml(tea.name[state.lang])}</span>
            <button type="button" data-toggle-compare="${tea.id}" aria-label="Remove ${escapeHtml(tea.name[state.lang])}">×</button>
          </span>
        `
          )
          .join('')}
      </div>
      <div class="compare-tray-actions">
        <button id="open-compare-modal-btn" type="button" class="btn-light">${escapeHtml(copy.compare.openCompare)} (${items.length})</button>
        <button id="clear-compare-btn" type="button" class="btn-ghost-light">${escapeHtml(copy.compare.clear)}</button>
      </div>
    </aside>
  `;
}

function renderTeaModal() {
  if (!state.activeTeaId) return '';
  const tea = TEAS.find((item) => item.id === state.activeTeaId);
  if (!tea) return '';

  const copy = t();
  const unitText = UNITS[state.unit][state.lang];
  const isCompared = state.compareIds.includes(tea.id);

  return `
    <div id="tea-modal-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tea-modal-title">
      <div class="modal-panel">
        <div class="modal-header">
          <div>
            <div class="tea-meta-line">${escapeHtml(tea.country[state.lang])} · ${escapeHtml(getCategoryLabel(tea.category))} · ${escapeHtml(copy.modal.altitude)} ${escapeHtml(tea.altitude)}</div>
            <h2 id="tea-modal-title" class="modal-title">${escapeHtml(tea.name[state.lang])}</h2>
            <div class="table-tea-sub">${escapeHtml(tea.region[state.lang])} — ${escapeHtml(tea.subtitle[state.lang])}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn-secondary ${isCompared ? 'active' : ''}" data-toggle-compare="${tea.id}">
              ${isCompared ? escapeHtml(copy.card.compared) : escapeHtml(copy.card.compare)}
            </button>
            <button id="close-tea-modal-btn" type="button" class="modal-close-btn">${escapeHtml(copy.modal.close)} ✕</button>
          </div>
        </div>

        <div class="modal-section">
          <h3 class="modal-section-title">${escapeHtml(copy.modal.priceMatrix)} (${escapeHtml(unitText)})</h3>
          <div class="tiers-grid">
            <div class="tier-box">
              <div class="tier-name">${escapeHtml(copy.modal.tierDaily)}</div>
              <div class="tier-price">${formatPrice(tea.tiers.daily)}</div>
            </div>
            <div class="tier-box recommended">
              <div class="tier-name">${escapeHtml(copy.modal.tierMid)}</div>
              <div class="tier-price">${formatPrice(tea.tiers.mid)}</div>
              <span class="tier-badge">${escapeHtml(copy.modal.recommendedBadge)}</span>
            </div>
            <div class="tier-box">
              <div class="tier-name">${escapeHtml(copy.modal.tierBoutique)}</div>
              <div class="tier-price">${formatPrice(tea.tiers.boutique)}</div>
            </div>
            <div class="tier-box">
              <div class="tier-name">${escapeHtml(copy.modal.tierCollector)}</div>
              <div class="tier-price">${formatPrice(tea.tiers.collector)}</div>
            </div>
          </div>
          <p class="price-sub" style="margin-top:10px">
            ${escapeHtml(copy.modal.costPerSession)}: <strong>${formatSessionCost(tea)}</strong> (${tea.gramsPerSession}g · ${tea.infusions} ${state.lang === 'zh' ? '泡' : 'infusions'})
          </p>
        </div>

        <div class="modal-section modal-two-col">
          <div>
            <h3 class="modal-section-title">${escapeHtml(copy.modal.historyTitle)}</h3>
            <div class="chart-box">
              ${renderHistoryChart(tea.history, (v) => formatPrice(v))}
            </div>
          </div>
          <div>
            <h3 class="modal-section-title">${escapeHtml(copy.modal.sensoryTitle)}</h3>
            ${renderSensoryBars(tea.sensory, copy.modal.sensoryLabels)}
            <div class="notes-list" aria-label="${escapeHtml(copy.modal.flavorNotes)}">
              ${tea.notes[state.lang].map((n) => `<span class="note-tag">${escapeHtml(n)}</span>`).join('')}
            </div>
          </div>
        </div>

        <div class="modal-section">
          <h3 class="modal-section-title">${escapeHtml(copy.modal.brewingTitle)}</h3>
          <div class="brewing-strip">
            <div class="brewing-item">
              <span>${escapeHtml(copy.modal.temp)}</span>
              <strong>${escapeHtml(tea.brewing.temp)}</strong>
            </div>
            <div class="brewing-item">
              <span>${escapeHtml(copy.modal.ratio)}</span>
              <strong>${escapeHtml(tea.brewing.ratio[state.lang])}</strong>
            </div>
            <div class="brewing-item">
              <span>${escapeHtml(copy.modal.steepTime)}</span>
              <strong>${escapeHtml(tea.brewing.time[state.lang])}</strong>
            </div>
          </div>
        </div>

        <div class="modal-section" style="margin-bottom:0">
          <h3 class="modal-section-title">${escapeHtml(copy.modal.adviceTitle)}</h3>
          <div class="advice-grid">
            <div class="advice-card">
              <h4>${escapeHtml(copy.modal.sweetSpotLabel)}</h4>
              <p>${escapeHtml(tea.advice.sweetSpot[state.lang])}</p>
            </div>
            <div class="advice-card warning">
              <h4>${escapeHtml(copy.modal.authenticityLabel)}</h4>
              <p>${escapeHtml(tea.advice.authenticity[state.lang])}</p>
            </div>
            <div class="advice-card">
              <h4>${escapeHtml(copy.modal.bestWindowLabel)}</h4>
              <p>${escapeHtml(tea.advice.bestWindow[state.lang])}</p>
            </div>
            <div class="advice-card">
              <h4>${escapeHtml(copy.modal.storageLabel)}</h4>
              <p>${escapeHtml(tea.advice.storage[state.lang])}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCompareModal() {
  if (!state.compareModalOpen) return '';
  const items = state.compareIds
    .map((id) => TEAS.find((tea) => tea.id === id))
    .filter(Boolean);
  if (items.length === 0) return '';

  const copy = t();
  const unitText = UNITS[state.unit][state.lang];

  return `
    <div id="compare-modal-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="compare-modal-title">
      <div class="modal-panel modal-wide">
        <div class="modal-header">
          <div>
            <div class="tea-meta-line">${escapeHtml(copy.compare.trayTitle)} · ${escapeHtml(unitText)}</div>
            <h2 id="compare-modal-title" class="modal-title">${escapeHtml(copy.compare.modalTitle)}</h2>
          </div>
          <button id="close-compare-modal-btn" type="button" class="modal-close-btn">${escapeHtml(copy.modal.close)} ✕</button>
        </div>

        <div class="table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th></th>
                ${items.map((tea) => `<th>${escapeHtml(tea.name[state.lang])}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>${escapeHtml(copy.compare.rows.origin)}</th>
                ${items.map((tea) => `<td>${escapeHtml(tea.country[state.lang])} · ${escapeHtml(tea.region[state.lang])}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.season)}</th>
                ${items.map((tea) => `<td>${escapeHtml(tea.seasonLabel[state.lang])}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.vintage)}</th>
                ${items.map((tea) => `<td>${escapeHtml(tea.ageLabel[state.lang])}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.daily)}</th>
                ${items.map((tea) => `<td class="num-cell">${formatPrice(tea.tiers.daily)}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.mid)}</th>
                ${items.map((tea) => `<td class="num-cell num-highlight">${formatPrice(tea.tiers.mid)}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.boutique)}</th>
                ${items.map((tea) => `<td class="num-cell">${formatPrice(tea.tiers.boutique)}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.collector)}</th>
                ${items.map((tea) => `<td class="num-cell">${formatPrice(tea.tiers.collector)}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.perSession)}</th>
                ${items.map((tea) => `<td class="num-cell">${formatSessionCost(tea)}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.yoy)}</th>
                ${items.map((tea) => `<td><span class="yoy-tag ${yoyClass(tea.yoyChange)}">${escapeHtml(formatYoy(tea.yoyChange))}</span></td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.aging)}</th>
                ${items.map((tea) => `<td class="num-cell">${tea.sensory.aging} / 100</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.sweetSpotAdvice)}</th>
                ${items.map((tea) => `<td>${escapeHtml(tea.advice.sweetSpot[state.lang])}</td>`).join('')}
              </tr>
              <tr>
                <th>${escapeHtml(copy.compare.rows.redFlags)}</th>
                ${items.map((tea) => `<td>${escapeHtml(tea.advice.authenticity[state.lang])}</td>`).join('')}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderFooter() {
  const copy = t();
  const baseHref = ASSET_PREFIX === '../' ? '../' : './';
  return `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <div class="brand-name" style="margin-bottom:8px">${escapeHtml(copy.brand)}</div>
            <p style="margin:0 0 10px;max-width:46ch">${escapeHtml(copy.footer.tagline)}</p>
            <p style="margin:0;font-size:0.78rem;color:var(--ink-muted);max-width:52ch">${escapeHtml(copy.footer.disclaimer)}</p>
          </div>
          <div>
            <h3 class="footer-heading">${escapeHtml(copy.footer.linksTitle)}</h3>
            <ul class="footer-links">
              <li><a href="#price-index">${escapeHtml(copy.nav.index)}</a></li>
              <li><a href="#buying-advisor">${escapeHtml(copy.nav.advisor)}</a></li>
              <li><a href="#harvest-calendar">${escapeHtml(copy.nav.calendar)}</a></li>
              <li><a href="#buying-guides">${escapeHtml(copy.nav.guides)}</a></li>
            </ul>
          </div>
          <div>
            <h3 class="footer-heading">${escapeHtml(copy.footer.langTitle)}</h3>
            <ul class="footer-links">
              <li><a href="${baseHref}en/">${escapeHtml(copy.footer.enEdition)}</a></li>
              <li><a href="${baseHref}zh/">${escapeHtml(copy.footer.zhEdition)}</a></li>
              <li><a href="${baseHref}sitemap.xml">XML Sitemap</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>${escapeHtml(copy.footer.copyright)}</span>
          <span>USD · CNY · EUR · GBP · JPY</span>
        </div>
      </div>
    </footer>
  `;
}

function syncUrlParams() {
  const url = new URL(window.location.href);
  url.searchParams.set('lang', state.lang);
  if (state.activeTeaId) {
    url.searchParams.set('tea', state.activeTeaId);
  } else {
    url.searchParams.delete('tea');
  }
  window.history.replaceState({}, '', url.toString());
}

function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;

  const activeElId = document.activeElement?.id;
  const selectionStart =
    activeElId === 'tea-search-input' ? document.activeElement.selectionStart : null;

  app.innerHTML = `
    ${renderHeader()}
    <main>
      ${renderHero()}
      ${renderIndexSection()}
      ${renderAdvisorSection()}
      ${renderCalendarSection()}
      ${renderGuidesSection()}
    </main>
    ${renderFooter()}
    ${renderCompareTray()}
    ${renderTeaModal()}
    ${renderCompareModal()}
  `;

  updateSeoMetadata();
  bindEvents();

  if (activeElId === 'tea-search-input') {
    const input = document.getElementById('tea-search-input');
    if (input) {
      input.focus();
      if (selectionStart !== null) {
        input.setSelectionRange(selectionStart, selectionStart);
      }
    }
  }
}

function bindEvents() {
  const currencySel = document.getElementById('currency-select');
  if (currencySel) {
    currencySel.addEventListener('change', (e) => {
      state.currency = e.target.value;
      renderApp();
    });
  }

  const unitSel = document.getElementById('unit-select');
  if (unitSel) {
    unitSel.addEventListener('change', (e) => {
      state.unit = e.target.value;
      renderApp();
    });
  }

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.lang;
      if (nextLang !== state.lang) {
        state.lang = nextLang;
        // Gently align default currency when toggling language if still at counterpart default
        if (nextLang === 'zh' && state.currency === 'USD') state.currency = 'CNY';
        if (nextLang === 'en' && state.currency === 'CNY') state.currency = 'USD';
        try {
          localStorage.setItem('teaprice_lang', nextLang);
        } catch {
          // ignore
        }
        syncUrlParams();
        renderApp();
      }
    });
  });

  const searchForm = document.getElementById('hero-search-form');
  if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      document.getElementById('price-index')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  const searchInput = document.getElementById('tea-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderApp();
    });
  }

  document.querySelectorAll('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.category;
      renderApp();
    });
  });

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view;
      renderApp();
    });
  });

  const scopeFilter = document.getElementById('scope-filter');
  if (scopeFilter) {
    scopeFilter.addEventListener('change', (e) => {
      state.scope = e.target.value;
      renderApp();
    });
  }

  const seasonFilter = document.getElementById('season-filter');
  if (seasonFilter) {
    seasonFilter.addEventListener('change', (e) => {
      state.season = e.target.value;
      renderApp();
    });
  }

  const ageFilter = document.getElementById('age-filter');
  if (ageFilter) {
    ageFilter.addEventListener('change', (e) => {
      state.age = e.target.value;
      renderApp();
    });
  }

  const sortSelect = document.getElementById('sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderApp();
    });
  }

  ['reset-filters-btn', 'empty-reset-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        state.search = '';
        state.scope = 'all';
        state.category = 'all';
        state.season = 'all';
        state.age = 'all';
        state.sort = 'featured';
        renderApp();
      });
    }
  });

  document.querySelectorAll('[data-open-tea]').forEach((el) => {
    el.addEventListener('click', () => {
      state.activeTeaId = el.dataset.openTea;
      state.compareModalOpen = false;
      syncUrlParams();
      renderApp();
    });
  });

  document.querySelectorAll('[data-toggle-compare]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleCompare;
      if (state.compareIds.includes(id)) {
        state.compareIds = state.compareIds.filter((x) => x !== id);
      } else {
        if (state.compareIds.length >= 3) {
          state.compareIds = [...state.compareIds.slice(1), id];
        } else {
          state.compareIds = [...state.compareIds, id];
        }
      }
      renderApp();
    });
  });

  const openCompareBtn = document.getElementById('open-compare-modal-btn');
  if (openCompareBtn) {
    openCompareBtn.addEventListener('click', () => {
      state.compareModalOpen = true;
      state.activeTeaId = null;
      renderApp();
    });
  }

  const clearCompareBtn = document.getElementById('clear-compare-btn');
  if (clearCompareBtn) {
    clearCompareBtn.addEventListener('click', () => {
      state.compareIds = [];
      state.compareModalOpen = false;
      renderApp();
    });
  }

  document.querySelectorAll('[data-advisor-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.advisorKey;
      const val = btn.dataset.advisorVal;
      state.advisor[key] = val;
      renderApp();
    });
  });

  document.querySelectorAll('[data-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedMonth = Number(btn.dataset.month);
      renderApp();
    });
  });

  const closeTeaBtn = document.getElementById('close-tea-modal-btn');
  const teaBackdrop = document.getElementById('tea-modal-backdrop');
  if (closeTeaBtn) {
    closeTeaBtn.addEventListener('click', () => {
      state.activeTeaId = null;
      syncUrlParams();
      renderApp();
    });
  }
  if (teaBackdrop) {
    teaBackdrop.addEventListener('click', (e) => {
      if (e.target === teaBackdrop) {
        state.activeTeaId = null;
        syncUrlParams();
        renderApp();
      }
    });
  }

  const closeCompareBtn = document.getElementById('close-compare-modal-btn');
  const compareBackdrop = document.getElementById('compare-modal-backdrop');
  if (closeCompareBtn) {
    closeCompareBtn.addEventListener('click', () => {
      state.compareModalOpen = false;
      renderApp();
    });
  }
  if (compareBackdrop) {
    compareBackdrop.addEventListener('click', (e) => {
      if (e.target === compareBackdrop) {
        state.compareModalOpen = false;
        renderApp();
      }
    });
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (state.activeTeaId || state.compareModalOpen)) {
    state.activeTeaId = null;
    state.compareModalOpen = false;
    syncUrlParams();
    renderApp();
  }
});

renderApp();
