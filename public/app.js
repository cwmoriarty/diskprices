import {
  buildPeerMedians,
  calcRaidBuild,
  calcRamBuild,
  computeMarketBreakdown,
  getCpuMetricValue,
  getPeerDiscountPct,
} from './planner.mjs';
import {
  DEFAULT_AFFILIATE_CONFIG,
  buildRetailerCheckLinks,
  buildToolbarJumpLinks,
  decorateOutboundListingUrl,
  normalizeAffiliateConfig,
} from './affiliate.mjs';

const STORAGE_DISK_GROUPS = [
  {
    group: 'Hard Drives',
    items: [
      { id: 'internal_hdd', label: 'Internal 3.5"' },
      { id: 'internal_hdd25', label: 'Internal 2.5"' },
      { id: 'internal_sas', label: 'Internal SAS' },
      { id: 'internal_sshd', label: 'Internal SSHD' },
      { id: 'external_hdd', label: 'External 3.5"' },
      { id: 'external_hdd25', label: 'External 2.5"' },
    ],
  },
  {
    group: 'Solid State',
    items: [
      { id: 'm2_nvme', label: 'M.2 NVMe' },
      { id: 'm2_ssd', label: 'M.2 SATA' },
      { id: 'internal_ssd', label: 'Internal 2.5" SSD' },
      { id: 'u2', label: 'U.2 / U.3 NVMe' },
      { id: 'external_ssd', label: 'External SSD' },
    ],
  },
  {
    group: 'Flash & Media',
    items: [
      { id: 'microsd', label: 'microSD' },
      { id: 'sd_card', label: 'SD Card' },
      { id: 'cfexpress', label: 'CFexpress' },
      { id: 'cfast_card', label: 'CFast' },
      { id: 'cf_card', label: 'CompactFlash' },
      { id: 'usb_flash', label: 'USB Flash' },
      { id: 'tape', label: 'LTO Tape' },
      { id: 'optical', label: 'Optical' },
    ],
  },
];

const ALL_DISK_TYPE_IDS = STORAGE_DISK_GROUPS.flatMap((g) => g.items.map((i) => i.id));
const DISK_TYPE_LABELS = Object.fromEntries(STORAGE_DISK_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.label])));

const CONDITION_OPTIONS = [
  { id: 'new', label: 'New' },
  { id: 'recertified', label: 'Recertified' },
  { id: 'refurbished', label: 'Refurbished' },
  { id: 'used', label: 'Used' },
  { id: 'open_box', label: 'Open Box' },
];

const RAM_TYPE_OPTIONS = [
  { id: 'ddr5', label: 'DDR5' },
  { id: 'ddr4', label: 'DDR4' },
  { id: 'ddr3', label: 'DDR3' },
  { id: 'ddr2', label: 'DDR2' },
];

const RAM_FF_OPTIONS = [
  { id: 'udimm', label: 'Desktop (UDIMM)' },
  { id: 'sodimm', label: 'Laptop (SO-DIMM)' },
  { id: 'ecc_udimm', label: 'ECC UDIMM' },
  { id: 'rdimm', label: 'Server RDIMM' },
  { id: 'lrdimm', label: 'Server LRDIMM' },
];

const RAM_FF_LABELS = Object.fromEntries(RAM_FF_OPTIONS.map((o) => [o.id, o.label]));
const CONDITION_LABELS = Object.fromEntries(CONDITION_OPTIONS.map((o) => [o.id, o.label]));

const STORAGE_COLUMNS = [
  { key: 'price_per_tb', label: 'Price / TB', type: 'number', numeric: true, primary: true },
  { key: 'price_per_gb', label: 'Price / GB', type: 'number', numeric: true },
  { key: 'total_price', label: 'Price', type: 'number', numeric: true },
  { key: 'capacity_gb', label: 'Capacity', type: 'number', numeric: true },
  { key: 'warranty', label: 'Warranty', type: 'text' },
  { key: 'form_factor', label: 'Form Factor', type: 'text' },
  { key: 'technology', label: 'Tech', type: 'text' },
  { key: 'condition', label: 'Condition', type: 'text' },
  { key: 'retailer_name', label: 'Retailer', type: 'text' },
  { key: 'title', label: 'Product', type: 'text' },
];

const RAM_COLUMNS = [
  { key: 'price_per_gb', label: 'Price / GB', type: 'number', numeric: true, primary: true },
  { key: 'total_price', label: 'Price', type: 'number', numeric: true },
  { key: 'capacity_gb', label: 'Capacity', type: 'number', numeric: true },
  { key: 'kit_label', label: 'Kit', type: 'text' },
  { key: 'ram_type', label: 'Gen', type: 'text' },
  { key: 'speed_mts', label: 'Speed', type: 'number', numeric: true },
  { key: 'ram_form_factor', label: 'Form / ECC', type: 'text' },
  { key: 'condition', label: 'Condition', type: 'text' },
  { key: 'retailer_name', label: 'Retailer', type: 'text' },
  { key: 'title', label: 'Product', type: 'text' },
];

const STORAGE_CAP_PRESETS = [
  { label: '≥1 TB', min: 1 },
  { label: '≥4 TB', min: 4 },
  { label: '≥8 TB', min: 8 },
  { label: '≥12 TB', min: 12 },
  { label: '≥18 TB', min: 18 },
];

const CPU_SOCKET_GROUPS = [
  {
    group: 'Desktop',
    items: ['AM5', 'AM4', 'LGA1851', 'LGA1700', 'LGA1200', 'LGA1151'],
  },
  {
    group: 'Workstation & Server',
    items: ['sTR5', 'SP5', 'SP3', 'LGA4677', 'LGA4189', 'LGA3647', 'LGA2011-3', 'LGA2011', 'LGA2011-1', 'LGA1150', 'LGA1155'],
  },
];

const ALL_CPU_SOCKETS = CPU_SOCKET_GROUPS.flatMap((g) => g.items);

function getCpuPrimarySortKey(metric = state.cpuMetric) {
  if (metric === 'gb6_multi') return 'price_per_gb6_1k';
  if (metric === 'gb6_single') return 'price_per_gb6_single_1k';
  return 'price_per_passmark_1k';
}

function getCpuColumns(metric = state.cpuMetric) {
  const primaryCol = metric === 'gb6_multi'
    ? { key: 'price_per_gb6_1k', label: '$/1k GB6', type: 'number', numeric: true, primary: true }
    : metric === 'gb6_single'
      ? { key: 'price_per_gb6_single_1k', label: '$/1k 1T', type: 'number', numeric: true, primary: true }
      : { key: 'price_per_passmark_1k', label: '$/1k PM', type: 'number', numeric: true, primary: true };
  const secondaryCol = metric === 'passmark'
    ? { key: 'price_per_gb6_1k', label: '$/1k GB6', type: 'number', numeric: true }
    : { key: 'price_per_passmark_1k', label: '$/1k PM', type: 'number', numeric: true };
  return [
    primaryCol,
    secondaryCol,
    { key: 'total_price', label: 'Price', type: 'number', numeric: true },
    { key: 'passmark_score', label: 'PassMark', type: 'number', numeric: true },
    { key: 'gb6_multi', label: 'GB6', type: 'number', numeric: true },
    { key: 'cpu_cores', label: 'Cores', type: 'number', numeric: true },
    { key: 'cpu_socket', label: 'Socket', type: 'text' },
    { key: 'condition', label: 'Condition', type: 'text' },
    { key: 'retailer_name', label: 'Retailer', type: 'text' },
    { key: 'title', label: 'Processor', type: 'text' },
  ];
}

function getActiveColumns() {
  if (state.category === 'ram') return RAM_COLUMNS;
  if (state.category === 'cpu') return getCpuColumns(state.cpuMetric);
  return STORAGE_COLUMNS;
}

const CPU_CORE_PRESETS = [
  { label: '≥6C', min: 6 },
  { label: '≥8C', min: 8 },
  { label: '≥12C', min: 12 },
  { label: '≥16C', min: 16 },
  { label: '≥24C', min: 24 },
];

const RAM_CAP_PRESETS = [
  { label: '≥16 GB', min: 16 },
  { label: '≥32 GB', min: 32 },
  { label: '≥64 GB', min: 64 },
  { label: '≥128 GB', min: 128 },
];

const THEME_KEY = 'diskprices_theme_v1';
const SAVED_KEY = 'diskprices_saved_v1';
const INITIAL_ROW_LIMIT = 250;
const RAID_TARGET_PRESETS = [16, 32, 48, 80, 120];
const RAM_TARGET_PRESETS = [32, 64, 128, 256, 512];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const CURRENCY_SYMBOL = { USD: '$', GBP: '£', EUR: '€', CAD: 'CA$', AUD: 'A$', JPY: '¥', INR: '₹' };

const state = {
  category: 'storage',
  locale: 'all',
  q: '',
  minCap: '',
  maxCap: '',
  minPrice: '',
  maxPrice: '',
  conditions: new Set(CONDITION_OPTIONS.map((c) => c.id)),
  retailers: null,
  brand: 'all',
  iface: 'all',
  cmrOnly: false,
  dealsOnly: false,
  savedOnly: false,
  activePreset: null,
  raidLayout: 'raid5',
  raidTargetTb: '',
  raidMaxBays: 0,
  plannerSortCost: true,
  ramTargetGb: '',
  ramMaxSlots: 0,
  ramPlannerSortCost: true,
  diskTypes: new Set(ALL_DISK_TYPE_IDS),
  ramTypes: new Set(RAM_TYPE_OPTIONS.map((r) => r.id)),
  ramFormFactors: new Set(RAM_FF_OPTIONS.map((r) => r.id)),
  ecc: 'all',
  minSpeed: 0,
  kit: 'all',
  cpuMetric: 'passmark',
  cpuBenchOnly: false,
  cpuSockets: null,
  buyingOptions: new Set(['buy_now', 'best_offer', 'auction']),
  pinned: new Set(),
  savedMap: {},
  peerMedians: new Map(),
  sortKey: 'price_per_tb',
  sortDir: 'ascending',
  showAll: false,
  itemsByCategory: { storage: [], ram: [], cpu: [] },
  sources: [],
  generatedAt: null,
  liveApiAvailable: false,
  edgeSync: false,
  affiliate: normalizeAffiliateConfig(DEFAULT_AFFILIATE_CONFIG),
};

const els = {
  tabs: [...document.querySelectorAll('#category-tabs [role="tab"]')],
  tabList: document.getElementById('category-tabs'),
  tabStorageCount: document.getElementById('tab-storage-count'),
  tabRamCount: document.getElementById('tab-ram-count'),
  tabCpuCount: document.getElementById('tab-cpu-count'),
  pageLead: document.getElementById('page-lead'),
  resultsPane: document.getElementById('results-pane'),
  resultSummary: document.getElementById('result-summary'),
  mobileCount: document.getElementById('mobile-count'),
  mobileFiltersToggle: document.getElementById('mobile-filters-toggle'),
  sidebarPanel: document.getElementById('sidebar-panel'),
  postureLabel: document.getElementById('posture-label'),
  postureBest: document.getElementById('posture-best'),
  postureCount: document.getElementById('posture-count'),
  postureSub: document.getElementById('posture-sub'),
  localeSelect: document.getElementById('locale-select'),
  searchInput: document.getElementById('search-input'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),
  capFilterLabel: document.getElementById('cap-filter-label'),
  capUnitLabel: document.getElementById('cap-unit-label'),
  minCap: document.getElementById('min-cap'),
  maxCap: document.getElementById('max-cap'),
  clearCapBtn: document.getElementById('clear-cap-btn'),
  capPresets: document.getElementById('cap-presets'),
  minPrice: document.getElementById('min-price'),
  maxPrice: document.getElementById('max-price'),
  clearPriceBtn: document.getElementById('clear-price-btn'),
  conditionList: document.getElementById('condition-list'),
  retailerList: document.getElementById('retailer-list'),
  brandSelect: document.getElementById('brand-select'),
  interfaceSelect: document.getElementById('interface-select'),
  cmrOnly: document.getElementById('cmr-only'),
  cmrCount: document.getElementById('cmr-count'),
  storageOnlyFilters: document.getElementById('storage-only-filters'),
  diskTypeGroups: document.getElementById('disk-type-groups'),
  ramOnlyFilters: document.getElementById('ram-only-filters'),
  ramTypeList: document.getElementById('ram-type-list'),
  ramFfList: document.getElementById('ram-ff-list'),
  eccSelect: document.getElementById('ecc-select'),
  minSpeedSelect: document.getElementById('min-speed-select'),
  kitSelect: document.getElementById('kit-select'),
  cpuOnlyFilters: document.getElementById('cpu-only-filters'),
  cpuMetricSelect: document.getElementById('cpu-metric-select'),
  cpuBenchOnly: document.getElementById('cpu-bench-only'),
  cpuBenchCount: document.getElementById('cpu-bench-count'),
  cpuSocketGroups: document.getElementById('cpu-socket-groups'),
  extrasStrip: document.querySelector('.extras-strip'),
  buyingOptionGroup: document.getElementById('buying-option-group'),
  buyingOptionList: document.getElementById('buying-option-list'),
  bestDealBanner: document.getElementById('best-deal-banner'),
  quickPresets: document.getElementById('quick-presets'),
  plannerDetails: document.getElementById('planner-details'),
  plannerSummaryLabel: document.getElementById('planner-summary-label'),
  plannerBadge: document.getElementById('planner-badge'),
  raidPlannerControls: document.getElementById('raid-planner-controls'),
  raidLayout: document.getElementById('raid-layout'),
  raidTargetTb: document.getElementById('raid-target-tb'),
  raidMaxBays: document.getElementById('raid-max-bays'),
  raidTargetChips: document.getElementById('raid-target-chips'),
  plannerSortCost: document.getElementById('planner-sort-cost'),
  clearPlannerBtn: document.getElementById('clear-planner-btn'),
  ramPlannerControls: document.getElementById('ram-planner-controls'),
  ramTargetGb: document.getElementById('ram-target-gb'),
  ramMaxSlots: document.getElementById('ram-max-slots'),
  ramTargetChips: document.getElementById('ram-target-chips'),
  ramPlannerSortCost: document.getElementById('ram-planner-sort-cost'),
  clearRamPlannerBtn: document.getElementById('clear-ram-planner-btn'),
  breakdownDetails: document.getElementById('breakdown-details'),
  breakdownSummaryLabel: document.getElementById('breakdown-summary-label'),
  breakdownList: document.getElementById('breakdown-list'),
  copyLinkBtn: document.getElementById('copy-link-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  jumpEbay: document.getElementById('jump-ebay'),
  jumpAmazon: document.getElementById('jump-amazon'),
  jumpBestbuy: document.getElementById('jump-bestbuy'),
  jumpNewegg: document.getElementById('jump-newegg'),
  table: document.getElementById('listings-table'),
  tableCaption: document.getElementById('table-caption'),
  tableHead: document.getElementById('table-head'),
  tableBody: document.getElementById('table-body'),
  shownCount: document.getElementById('shown-count'),
  showAllBtn: document.getElementById('show-all-btn'),
  srStatus: document.getElementById('sr-status'),
  sourcesBtn: document.getElementById('sources-btn'),
  sourcesDialog: document.getElementById('sources-dialog'),
  syncNowBtn: document.getElementById('sync-now-btn'),
  syncStatus: document.getElementById('sync-status'),
  sourcesTbody: document.getElementById('sources-tbody'),
  legalBtn: document.getElementById('legal-btn'),
  footerLegalBtn: document.getElementById('footer-legal-btn'),
  legalDialog: document.getElementById('legal-dialog'),
  compareDock: document.getElementById('compare-dock'),
  compareDockCount: document.getElementById('compare-dock-count'),
  openCompareBtn: document.getElementById('open-compare-btn'),
  clearCompareBtn: document.getElementById('clear-compare-btn'),
  compareDialog: document.getElementById('compare-dialog'),
  compareGrid: document.getElementById('compare-grid'),
  modalClearCompareBtn: document.getElementById('modal-clear-compare-btn'),
  themeButtons: [...document.querySelectorAll('.theme-btn[data-theme-value]')],
};

function safeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
  } catch {}
  return '#';
}

function fmtMoney(amount, currency = 'USD', digits = 2) {
  const sym = CURRENCY_SYMBOL[currency] || '$';
  if (!Number.isFinite(amount)) return '—';
  return `${sym}${amount.toFixed(digits)}`;
}

function fmtStorageCap(gb) {
  if (gb >= 1000) {
    const tb = gb / 1000;
    const formatted = Number.isInteger(tb) ? String(tb) : tb.toFixed(tb < 10 ? 2 : 1).replace(/\.?0+$/, '');
    return `${formatted} TB`;
  }
  return `${Math.round(gb)} GB`;
}

function fmtRamCap(gb) {
  if (gb >= 1024 && gb % 1024 === 0) return `${gb / 1024} TB`;
  return `${Math.round(gb)} GB`;
}

function fmtRelativeTime(iso) {
  if (!iso) return 'Never';
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

function makeExtIcon(size = 12) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ext-icon');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', '7'); line.setAttribute('y1', '17');
  line.setAttribute('x2', '17'); line.setAttribute('y2', '7');
  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', '7 7 17 7 17 17');
  svg.append(line, poly);
  return svg;
}

/* ---------------- Theme Switcher (exact optout-guide 3-state Auto/Light/Dark) ---------------- */
function initThemeSwitcher() {
  function applyTheme(mode, persist) {
    if (mode === 'light' || mode === 'dark') {
      document.documentElement.dataset.theme = mode;
    } else {
      delete document.documentElement.dataset.theme;
      mode = 'system';
    }
    if (persist) {
      try { localStorage.setItem(THEME_KEY, mode); } catch {}
    }
    for (const btn of els.themeButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeValue === mode));
    }
  }

  for (const btn of els.themeButtons) {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeValue, true));
  }

  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch {}
  const initial = (saved === 'light' || saved === 'dark' || saved === 'system') ? saved : 'dark';
  applyTheme(initial, false);

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY) {
      const next = e.newValue === 'light' || e.newValue === 'dark' || e.newValue === 'system' ? e.newValue : 'dark';
      applyTheme(next, false);
    }
  });
}

/* ---------------- Safari Light-Dismiss Fallback for <dialog closedby="any"> ---------------- */
function initDialogLightDismiss() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }
}

/* ---------------- Private Watchlist (localStorage) ---------------- */
function loadSavedMap() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persistSavedMap() {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedMap));
  } catch {}
}

function toggleSaved(item, btn) {
  if (state.savedMap[item.id]) {
    delete state.savedMap[item.id];
  } else {
    state.savedMap[item.id] = {
      price: item.total_price,
      savedAt: new Date().toISOString(),
      category: state.category,
    };
  }
  persistSavedMap();
  const isSaved = Boolean(state.savedMap[item.id]);
  if (btn) {
    btn.setAttribute('aria-pressed', String(isSaved));
    btn.setAttribute('aria-label', `${isSaved ? 'Remove' : 'Save'} ${item.title} ${isSaved ? 'from' : 'to'} watchlist`);
    btn.textContent = isSaved ? '★' : '☆';
  }
  renderQuickPresets();
  if (state.savedOnly) applyAndRender();
}

/* ---------------- URL State Sync ---------------- */
function readStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawCat = params.get('category');
  const cat = rawCat === 'ram' || rawCat === 'cpu' ? rawCat : 'storage';
  state.category = cat;
  state.locale = params.get('locale') || 'all';
  state.q = params.get('q') || '';
  state.minCap = params.get('min_cap') || '';
  state.maxCap = params.get('max_cap') || '';
  state.minPrice = params.get('min_price') || '';
  state.maxPrice = params.get('max_price') || '';

  if (params.has('condition')) {
    state.conditions = new Set(params.get('condition').split(',').filter(Boolean));
  }
  if (params.has('retailers')) {
    state.retailers = new Set(params.get('retailers').split(',').filter(Boolean));
  }
  if (params.has('disk_types')) {
    state.diskTypes = new Set(params.get('disk_types').split(',').filter(Boolean));
  }
  if (params.has('ram_types')) {
    state.ramTypes = new Set(params.get('ram_types').split(',').filter(Boolean));
  }
  if (params.has('ram_ff')) {
    state.ramFormFactors = new Set(params.get('ram_ff').split(',').filter(Boolean));
  }
  if (params.has('sockets')) {
    state.cpuSockets = new Set(params.get('sockets').split(',').filter(Boolean));
  }
  const metric = params.get('metric');
  state.cpuMetric = (metric === 'gb6_multi' || metric === 'gb6_single') ? metric : 'passmark';
  state.cpuBenchOnly = params.get('bench') === '1';
  state.brand = params.get('brand') || 'all';
  state.iface = params.get('iface') || 'all';
  state.cmrOnly = params.get('cmr') === '1';
  state.dealsOnly = params.get('deals') === '1';
  state.savedOnly = params.get('saved') === '1';
  state.raidLayout = params.get('raid') || 'raid5';
  state.raidTargetTb = params.get('usable') || '';
  state.raidMaxBays = Number(params.get('bays') || 0);
  state.ramTargetGb = params.get('ram_target') || '';
  state.ramMaxSlots = Number(params.get('slots') || 0);
  if ((cat === 'storage' && state.raidTargetTb) || (cat === 'ram' && state.ramTargetGb)) {
    els.plannerDetails.open = true;
  }
  state.ecc = params.get('ecc') || 'all';
  state.minSpeed = Number(params.get('min_speed') || 0);
  state.kit = params.get('kit') || 'all';

  const defaultSort = cat === 'ram'
    ? 'price_per_gb'
    : cat === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : 'price_per_tb';
  state.sortKey = params.get('sort') || defaultSort;
  state.sortDir = params.get('dir') === 'descending' ? 'descending' : 'ascending';
}

function writeStateToUrl() {
  const params = new URLSearchParams();
  if (state.category !== 'storage') params.set('category', state.category);
  if (state.locale !== 'all') params.set('locale', state.locale);
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.minCap !== '') params.set('min_cap', state.minCap);
  if (state.maxCap !== '') params.set('max_cap', state.maxCap);
  if (state.minPrice !== '') params.set('min_price', state.minPrice);
  if (state.maxPrice !== '') params.set('max_price', state.maxPrice);

  if (state.conditions.size !== CONDITION_OPTIONS.length) {
    params.set('condition', [...state.conditions].join(','));
  }
  if (state.retailers !== null) {
    const activeSlugs = getActiveRetailerSlugs();
    if (state.retailers.size !== activeSlugs.length) {
      params.set('retailers', [...state.retailers].join(','));
    }
  }
  if (state.brand !== 'all') params.set('brand', state.brand);
  if (state.dealsOnly) params.set('deals', '1');
  if (state.savedOnly) params.set('saved', '1');
  if (state.category === 'storage') {
    if (state.iface !== 'all') params.set('iface', state.iface);
    if (state.cmrOnly) params.set('cmr', '1');
    if (state.raidTargetTb !== '') {
      params.set('raid', state.raidLayout);
      params.set('usable', state.raidTargetTb);
      if (state.raidMaxBays > 0) params.set('bays', String(state.raidMaxBays));
    }
  } else if (state.category === 'ram' && state.ramTargetGb !== '') {
    params.set('ram_target', state.ramTargetGb);
    if (state.ramMaxSlots > 0) params.set('slots', String(state.ramMaxSlots));
  }
  if (state.category === 'storage' && state.diskTypes.size !== ALL_DISK_TYPE_IDS.length) {
    params.set('disk_types', [...state.diskTypes].join(','));
  }
  if (state.category === 'ram') {
    if (state.ramTypes.size !== RAM_TYPE_OPTIONS.length) {
      params.set('ram_types', [...state.ramTypes].join(','));
    }
    if (state.ramFormFactors.size !== RAM_FF_OPTIONS.length) {
      params.set('ram_ff', [...state.ramFormFactors].join(','));
    }
    if (state.ecc !== 'all') params.set('ecc', state.ecc);
    if (state.minSpeed > 0) params.set('min_speed', String(state.minSpeed));
    if (state.kit !== 'all') params.set('kit', state.kit);
  }
  if (state.category === 'cpu') {
    if (state.cpuMetric !== 'passmark') params.set('metric', state.cpuMetric);
    if (state.cpuBenchOnly) params.set('bench', '1');
    if (state.cpuSockets !== null) {
      params.set('sockets', [...state.cpuSockets].join(','));
    }
  }

  const defaultSort = state.category === 'ram'
    ? 'price_per_gb'
    : state.category === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : 'price_per_tb';
  if (state.sortKey !== defaultSort) params.set('sort', state.sortKey);
  if (state.sortDir !== 'ascending') params.set('dir', state.sortDir);

  const query = params.toString();
  const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

/* ---------------- Data Fetching (API with seamless static JSON CDN fallback) ---------------- */
async function fetchCatalogJson(category) {
  const apiUrl = `/api/listings/${encodeURIComponent(category)}`;
  try {
    const res = await fetch(apiUrl);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const json = await res.json();
      state.liveApiAvailable = Boolean(json.liveApi);
      state.edgeSync = Boolean(json.edgeSync);
      return json;
    }
  } catch {}
  const staticRes = await fetch(`/data/${encodeURIComponent(category)}.json`);
  if (!staticRes.ok) throw new Error(`HTTP ${staticRes.status}`);
  const json = await staticRes.json();
  state.liveApiAvailable = Boolean(json.liveApi);
  state.edgeSync = Boolean(json.edgeSync);
  return json;
}

async function loadCategoryData(category) {
  const data = await fetchCatalogJson(category);
  state.itemsByCategory[category] = data.items || [];
  if (Array.isArray(data.sources)) {
    state.sources = data.sources;
  }
  if (data.affiliate && typeof data.affiliate === 'object') {
    state.affiliate = normalizeAffiliateConfig({ ...state.affiliate, ...data.affiliate });
  }
  if (data.generatedAt) {
    state.generatedAt = data.generatedAt;
  }
  updateTabCountBadges();
}

async function loadAffiliateConfig() {
  try {
    const res = await fetch('/api/affiliate');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data?.affiliate && typeof data.affiliate === 'object') {
        state.affiliate = normalizeAffiliateConfig({ ...state.affiliate, ...data.affiliate });
      }
    }
  } catch {}
}

function updateTabCountBadges() {
  const sCount = state.itemsByCategory.storage.length;
  const rCount = state.itemsByCategory.ram.length;
  const cCount = state.itemsByCategory.cpu.length;
  if (sCount > 0) els.tabStorageCount.textContent = sCount.toLocaleString();
  if (rCount > 0) els.tabRamCount.textContent = rCount.toLocaleString();
  if (cCount > 0) els.tabCpuCount.textContent = cCount.toLocaleString();
}

function getCurrentItems() {
  return state.itemsByCategory[state.category] || [];
}

function getActiveRetailerSlugs() {
  const map = new Map();
  for (const item of getCurrentItems()) {
    map.set(item.retailer, item.retailer_name);
  }
  return [...map.keys()];
}

function isPlannerActive() {
  if (state.category === 'storage') {
    const t = Number(state.raidTargetTb);
    return Number.isFinite(t) && t > 0;
  }
  if (state.category === 'ram') {
    const t = Number(state.ramTargetGb);
    return Number.isFinite(t) && t > 0;
  }
  return false;
}

function getBuildForItem(item) {
  if (state.category === 'storage') {
    return calcRaidBuild(item, {
      layout: state.raidLayout,
      targetUsableTb: state.raidTargetTb,
      maxBays: state.raidMaxBays,
    });
  }
  return calcRamBuild(item, {
    targetRamGb: state.ramTargetGb,
    maxSlots: state.ramMaxSlots,
  });
}

/* ---------------- Filtering & External Marketplace Links ---------------- */
function getFilteredItems() {
  const items = getCurrentItems();
  state.peerMedians = buildPeerMedians(items, state.category, state.cpuMetric);
  const plannerOn = isPlannerActive();
  const qTokens = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const minCapVal = state.minCap !== '' ? Number(state.minCap) : null;
  const maxCapVal = state.maxCap !== '' ? Number(state.maxCap) : null;
  const minCapGb = minCapVal != null && Number.isFinite(minCapVal)
    ? (state.category === 'storage' ? minCapVal * 1000 : minCapVal)
    : null;
  const maxCapGb = maxCapVal != null && Number.isFinite(maxCapVal)
    ? (state.category === 'storage' ? maxCapVal * 1000 : maxCapVal)
    : null;

  const minPriceVal = state.minPrice !== '' ? Number(state.minPrice) : null;
  const maxPriceVal = state.maxPrice !== '' ? Number(state.maxPrice) : null;

  return items.filter((item) => {
    if (state.locale !== 'all' && item.locale !== state.locale) return false;
    if (!state.conditions.has(item.condition)) return false;
    if (state.retailers !== null && !state.retailers.has(item.retailer)) return false;
    if (state.category === 'cpu') {
      if (minCapGb != null && (!item.cpu_cores || item.cpu_cores < minCapGb)) return false;
      if (maxCapGb != null && (!item.cpu_cores || item.cpu_cores > maxCapGb)) return false;
    } else {
      if (minCapGb != null && item.capacity_gb < minCapGb) return false;
      if (maxCapGb != null && item.capacity_gb > maxCapGb) return false;
    }
    if (minPriceVal != null && Number.isFinite(minPriceVal) && item.total_price < minPriceVal) return false;
    if (maxPriceVal != null && Number.isFinite(maxPriceVal) && item.total_price > maxPriceVal) return false;
    if (state.brand !== 'all' && item.brand !== state.brand) return false;
    if (!state.buyingOptions.has(item.buying_option || 'buy_now')) return false;
    if (state.savedOnly && !state.savedMap[item.id]) return false;
    if (state.dealsOnly && getPeerDiscountPct(item, state.category, state.peerMedians, state.cpuMetric) < 12) return false;
    if (plannerOn && !getBuildForItem(item)) return false;

    if (state.category === 'storage') {
      if (!state.diskTypes.has(item.disk_type)) return false;
      if (state.iface !== 'all' && item.interface !== state.iface) return false;
      if (state.cmrOnly && item.recording_tech !== 'CMR') return false;
    } else if (state.category === 'ram') {
      if (!state.ramTypes.has(item.ram_type)) return false;
      if (!state.ramFormFactors.has(item.ram_form_factor)) return false;
      if (state.ecc === 'yes' && !item.ecc) return false;
      if (state.ecc === 'no' && item.ecc) return false;
      if (state.minSpeed > 0 && (!item.speed_mts || item.speed_mts < state.minSpeed)) return false;
      if (state.kit !== 'all') {
        if (state.kit === '8+' && (!item.modules || item.modules < 8)) return false;
        if (state.kit !== '8+' && item.modules !== Number(state.kit)) return false;
      }
    } else {
      if (state.cpuSockets !== null && !state.cpuSockets.has(item.cpu_socket)) return false;
      if (state.cpuBenchOnly) {
        const scoreVal = getCpuMetricValue(item, state.cpuMetric);
        if (!Number.isFinite(scoreVal) || scoreVal <= 0) return false;
      }
    }

    if (qTokens.length > 0) {
      const hay = `${item.title} ${item.brand} ${item.sku} ${item.retailer_name} ${item.interface} ${item.ram_type} ${item.cpu_model || ''} ${item.cpu_socket || ''} ${item.seller}`.toLowerCase();
      for (const tok of qTokens) {
        if (!hay.includes(tok)) return false;
      }
    }
    return true;
  });
}

function compareItems(a, b, key, dir) {
  const factor = dir === 'ascending' ? 1 : -1;
  const cols = getActiveColumns();
  const col = cols.find((c) => c.key === key) || cols[0];
  const av = a[key];
  const bv = b[key];

  if (col.type === 'number') {
    const an = av == null || av === '' ? NaN : Number(av);
    const bn = bv == null || bv === '' ? NaN : Number(bv);
    const aFin = Number.isFinite(an);
    const bFin = Number.isFinite(bn);
    if (!aFin && !bFin) return a.total_price - b.total_price;
    if (!aFin) return 1;
    if (!bFin) return -1;
    if (an !== bn) return factor * (an - bn);
  } else {
    const cmp = collator.compare(String(av || ''), String(bv || ''));
    if (cmp !== 0) return factor * cmp;
  }
  return a.price_per_gb - b.price_per_gb || a.total_price - b.total_price;
}

function updateExternalSearchLinks() {
  const parts = [];
  if (state.q.trim()) parts.push(state.q.trim());

  if (state.category === 'storage') {
    if (state.minCap !== '') parts.push(`${state.minCap}TB`);
    if (state.diskTypes.size === 1) {
      const only = [...state.diskTypes][0];
      const map = {
        internal_hdd: '3.5 internal hard drive',
        internal_sas: 'SAS hard drive',
        m2_nvme: 'M.2 NVMe SSD',
        internal_ssd: '2.5 SATA SSD',
        u2: 'U.2 NVMe SSD',
        external_hdd: 'external hard drive',
        external_ssd: 'external SSD',
        microsd: 'microSDXC',
        sd_card: 'SDXC card',
      };
      parts.push(map[only] || 'hard drive');
    } else if (parts.length === 0) {
      parts.push('internal hard drive');
    }
  } else if (state.category === 'ram') {
    if (state.ramTypes.size === 1) parts.push([...state.ramTypes][0].toUpperCase());
    if (state.minCap !== '') parts.push(`${state.minCap}GB`);
    if (state.ecc === 'yes') parts.push('ECC');
    if (state.ramFormFactors.size === 1) {
      const ff = [...state.ramFormFactors][0];
      parts.push(ff === 'sodimm' ? 'SODIMM' : ff === 'rdimm' ? 'RDIMM' : ff === 'lrdimm' ? 'LRDIMM' : 'DDR RAM');
    } else {
      parts.push('RAM');
    }
  } else {
    if (state.brand !== 'all') parts.push(state.brand);
    if (state.cpuSockets && state.cpuSockets.size === 1) parts.push([...state.cpuSockets][0]);
    if (state.minCap !== '') parts.push(`${state.minCap} core`);
    if (parts.length === 0) parts.push('desktop CPU processor');
    else parts.push('CPU');
  }

  const query = parts.join(' ').trim();
  const conditionNewOnly = state.conditions.size === 1 && state.conditions.has('new');
  const jumps = buildToolbarJumpLinks({ category: state.category, query, conditionNewOnly }, state.affiliate);

  const applyJump = (el, info) => {
    el.href = safeUrl(info.url);
    el.rel = info.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
  };
  applyJump(els.jumpEbay, jumps.ebay);
  applyJump(els.jumpAmazon, jumps.amazon);
  applyJump(els.jumpBestbuy, jumps.bestbuy);
  applyJump(els.jumpNewegg, jumps.newegg);
}

/* ---------------- Sidebar Rendering ---------------- */
function makeCheckboxRow({ id, name, value, label, count, checked, onChange }) {
  const row = document.createElement('label');
  row.className = 'filter-check-row';
  row.setAttribute('for', id);

  const left = document.createElement('span');
  left.className = 'check-row-left';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.className = 'chk';
  input.id = id;
  input.name = name;
  input.value = value;
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));

  const span = document.createElement('span');
  span.className = 'check-row-label';
  span.textContent = label;

  left.append(input, span);

  const countEl = document.createElement('span');
  countEl.className = 'check-row-count tabular';
  countEl.textContent = String(count);

  row.append(left, countEl);
  return row;
}

function renderFilterControls() {
  const items = getCurrentItems();

  els.searchInput.value = state.q;
  els.localeSelect.value = state.locale;
  els.minCap.value = state.minCap;
  els.maxCap.value = state.maxCap;
  els.minPrice.value = state.minPrice;
  els.maxPrice.value = state.maxPrice;
  if (state.category === 'cpu') {
    els.capFilterLabel.textContent = 'Cores';
  } else {
    els.capFilterLabel.innerHTML = `Capacity (<span id="cap-unit-label">${state.category === 'storage' ? 'TB' : 'GB'}</span>)`;
  }

  const presets = state.category === 'storage'
    ? STORAGE_CAP_PRESETS
    : state.category === 'ram'
      ? RAM_CAP_PRESETS
      : CPU_CORE_PRESETS;
  els.capPresets.replaceChildren(
    ...presets.map((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip' + (String(state.minCap) === String(p.min) ? ' active' : '');
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        state.minCap = String(state.minCap) === String(p.min) ? '' : String(p.min);
        els.minCap.value = state.minCap;
        state.showAll = false;
        applyAndRender();
      });
      return btn;
    })
  );

  const condCounts = new Map();
  for (const item of items) {
    condCounts.set(item.condition, (condCounts.get(item.condition) || 0) + 1);
  }
  els.conditionList.replaceChildren(
    ...CONDITION_OPTIONS.filter((c) => (condCounts.get(c.id) || 0) > 0 || state.conditions.has(c.id)).map((c) =>
      makeCheckboxRow({
        id: `cond-${c.id}`,
        name: 'condition',
        value: c.id,
        label: c.label,
        count: condCounts.get(c.id) || 0,
        checked: state.conditions.has(c.id),
        onChange: (checked) => {
          if (checked) state.conditions.add(c.id);
          else state.conditions.delete(c.id);
          state.showAll = false;
          applyAndRender();
        },
      })
    )
  );

  const retCounts = new Map();
  const retNames = new Map();
  for (const item of items) {
    retCounts.set(item.retailer, (retCounts.get(item.retailer) || 0) + 1);
    retNames.set(item.retailer, item.retailer_name);
  }
  const activeRetailers = [...retCounts.entries()].sort((a, b) => b[1] - a[1]);
  els.retailerList.replaceChildren(
    ...activeRetailers.map(([slug, count]) =>
      makeCheckboxRow({
        id: `ret-${slug}`,
        name: 'retailer',
        value: slug,
        label: retNames.get(slug) || slug,
        count,
        checked: state.retailers === null || state.retailers.has(slug),
        onChange: (checked) => {
          if (state.retailers === null) {
            state.retailers = new Set(activeRetailers.map(([s]) => s));
          }
          if (checked) state.retailers.add(slug);
          else state.retailers.delete(slug);
          state.showAll = false;
          applyAndRender();
        },
      })
    )
  );

  // Brand dropdown
  const brandCounts = new Map();
  for (const item of items) {
    if (item.brand) brandCounts.set(item.brand, (brandCounts.get(item.brand) || 0) + 1);
  }
  const brandOptions = [new Option(`All brands (${brandCounts.size})`, 'all')];
  for (const [b, cnt] of [...brandCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    brandOptions.push(new Option(`${b} (${cnt})`, b));
  }
  els.brandSelect.replaceChildren(...brandOptions);
  els.brandSelect.value = brandCounts.has(state.brand) ? state.brand : 'all';

  els.storageOnlyFilters.hidden = state.category !== 'storage';
  els.ramOnlyFilters.hidden = state.category !== 'ram';
  els.cpuOnlyFilters.hidden = state.category !== 'cpu';

  if (state.category === 'storage') {
    const ifaceCounts = new Map();
    let cmrTotal = 0;
    for (const item of items) {
      if (item.interface) ifaceCounts.set(item.interface, (ifaceCounts.get(item.interface) || 0) + 1);
      if (item.recording_tech === 'CMR') cmrTotal++;
    }
    const ifaceOptions = [new Option('Interface: Any', 'all')];
    for (const [ifName, cnt] of [...ifaceCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
      ifaceOptions.push(new Option(`${ifName} (${cnt})`, ifName));
    }
    els.interfaceSelect.replaceChildren(...ifaceOptions);
    els.interfaceSelect.value = ifaceCounts.has(state.iface) ? state.iface : 'all';
    els.cmrOnly.checked = state.cmrOnly;
    els.cmrCount.textContent = String(cmrTotal);

    const dtCounts = new Map();
    for (const item of items) {
      dtCounts.set(item.disk_type, (dtCounts.get(item.disk_type) || 0) + 1);
    }
    const frag = document.createDocumentFragment();
    for (const grp of STORAGE_DISK_GROUPS) {
      const visibleItems = grp.items.filter((i) => (dtCounts.get(i.id) || 0) > 0);
      if (visibleItems.length === 0) continue;

      const hdr = document.createElement('div');
      hdr.className = 'check-subgroup-header';
      const title = document.createElement('span');
      title.textContent = grp.group;
      const grpBtn = document.createElement('button');
      grpBtn.type = 'button';
      grpBtn.className = 'link-btn';
      grpBtn.textContent = 'Only';
      grpBtn.addEventListener('click', () => {
        state.diskTypes = new Set(visibleItems.map((i) => i.id));
        state.showAll = false;
        applyAndRender();
      });
      hdr.append(title, grpBtn);
      frag.append(hdr);

      const list = document.createElement('div');
      list.className = 'check-list';
      for (const dt of visibleItems) {
        list.append(
          makeCheckboxRow({
            id: `dt-${dt.id}`,
            name: 'disk_type',
            value: dt.id,
            label: dt.label,
            count: dtCounts.get(dt.id) || 0,
            checked: state.diskTypes.has(dt.id),
            onChange: (checked) => {
              if (checked) state.diskTypes.add(dt.id);
              else state.diskTypes.delete(dt.id);
              state.showAll = false;
              applyAndRender();
            },
          })
        );
      }
      frag.append(list);
    }
    els.diskTypeGroups.replaceChildren(frag);
  } else if (state.category === 'ram') {
    const rtCounts = new Map();
    const ffCounts = new Map();
    for (const item of items) {
      rtCounts.set(item.ram_type, (rtCounts.get(item.ram_type) || 0) + 1);
      ffCounts.set(item.ram_form_factor, (ffCounts.get(item.ram_form_factor) || 0) + 1);
    }
    els.ramTypeList.replaceChildren(
      ...RAM_TYPE_OPTIONS.filter((r) => (rtCounts.get(r.id) || 0) > 0).map((r) =>
        makeCheckboxRow({
          id: `rt-${r.id}`,
          name: 'ram_type',
          value: r.id,
          label: r.label,
          count: rtCounts.get(r.id) || 0,
          checked: state.ramTypes.has(r.id),
          onChange: (checked) => {
            if (checked) state.ramTypes.add(r.id);
            else state.ramTypes.delete(r.id);
            state.showAll = false;
            applyAndRender();
          },
        })
      )
    );
    els.ramFfList.replaceChildren(
      ...RAM_FF_OPTIONS.filter((f) => (ffCounts.get(f.id) || 0) > 0).map((f) =>
        makeCheckboxRow({
          id: `rff-${f.id}`,
          name: 'ram_ff',
          value: f.id,
          label: f.label,
          count: ffCounts.get(f.id) || 0,
          checked: state.ramFormFactors.has(f.id),
          onChange: (checked) => {
            if (checked) state.ramFormFactors.add(f.id);
            else state.ramFormFactors.delete(f.id);
            state.showAll = false;
            applyAndRender();
          },
        })
      )
    );
    els.eccSelect.value = state.ecc;
    els.minSpeedSelect.value = String(state.minSpeed);
    els.kitSelect.value = state.kit;
  } else {
    els.cpuMetricSelect.value = state.cpuMetric;
    els.cpuBenchOnly.checked = state.cpuBenchOnly;
    let benchCount = 0;
    const sockCounts = new Map();
    for (const item of items) {
      const mVal = getCpuMetricValue(item, state.cpuMetric);
      if (Number.isFinite(mVal) && mVal > 0) benchCount++;
      if (item.cpu_socket) sockCounts.set(item.cpu_socket, (sockCounts.get(item.cpu_socket) || 0) + 1);
    }
    els.cpuBenchCount.textContent = String(benchCount);

    const allPresentSockets = [...sockCounts.keys()];
    const frag = document.createDocumentFragment();
    for (const grp of CPU_SOCKET_GROUPS) {
      const visibleSockets = grp.items.filter((s) => (sockCounts.get(s) || 0) > 0);
      if (visibleSockets.length === 0) continue;

      const hdr = document.createElement('div');
      hdr.className = 'check-subgroup-header';
      const title = document.createElement('span');
      title.textContent = grp.group;
      const grpBtn = document.createElement('button');
      grpBtn.type = 'button';
      grpBtn.className = 'link-btn';
      grpBtn.textContent = 'Only';
      grpBtn.addEventListener('click', () => {
        state.cpuSockets = new Set(visibleSockets);
        state.showAll = false;
        applyAndRender();
      });
      hdr.append(title, grpBtn);
      frag.append(hdr);

      const list = document.createElement('div');
      list.className = 'check-list';
      for (const sock of visibleSockets) {
        list.append(
          makeCheckboxRow({
            id: `sock-${sock}`,
            name: 'cpu_socket',
            value: sock,
            label: sock,
            count: sockCounts.get(sock) || 0,
            checked: state.cpuSockets === null || state.cpuSockets.has(sock),
            onChange: (checked) => {
              if (state.cpuSockets === null) {
                state.cpuSockets = new Set(allPresentSockets);
              }
              if (checked) state.cpuSockets.add(sock);
              else state.cpuSockets.delete(sock);
              state.showAll = false;
              applyAndRender();
            },
          })
        );
      }
      frag.append(list);
    }
    els.cpuSocketGroups.replaceChildren(frag);
  }

  const hasAuctions = items.some((i) => i.buying_option === 'auction' || i.buying_option === 'best_offer');
  els.buyingOptionGroup.hidden = !hasAuctions;
  if (hasAuctions) {
    const boCounts = new Map();
    for (const item of items) {
      const k = item.buying_option || 'buy_now';
      boCounts.set(k, (boCounts.get(k) || 0) + 1);
    }
    els.buyingOptionList.replaceChildren(
      ...[
        { id: 'buy_now', label: 'Buy It Now' },
        { id: 'best_offer', label: 'Best Offer' },
        { id: 'auction', label: 'Auction' },
      ].map((b) =>
        makeCheckboxRow({
          id: `bo-${b.id}`,
          name: 'buying_option',
          value: b.id,
          label: b.label,
          count: boCounts.get(b.id) || 0,
          checked: state.buyingOptions.has(b.id),
          onChange: (checked) => {
            if (checked) state.buyingOptions.add(b.id);
            else state.buyingOptions.delete(b.id);
            state.showAll = false;
            applyAndRender();
          },
        })
      )
    );
  }
}

/* ---------------- Quick Presets, Planner & Price Breakdown ---------------- */
function resetCategoryFilters() {
  state.q = '';
  state.locale = 'all';
  state.minCap = '';
  state.maxCap = '';
  state.minPrice = '';
  state.maxPrice = '';
  state.conditions = new Set(CONDITION_OPTIONS.map((c) => c.id));
  state.retailers = null;
  state.brand = 'all';
  state.iface = 'all';
  state.cmrOnly = false;
  state.dealsOnly = false;
  state.savedOnly = false;
  state.activePreset = null;
  state.diskTypes = new Set(ALL_DISK_TYPE_IDS);
  state.ramTypes = new Set(RAM_TYPE_OPTIONS.map((r) => r.id));
  state.ramFormFactors = new Set(RAM_FF_OPTIONS.map((r) => r.id));
  state.ecc = 'all';
  state.minSpeed = 0;
  state.kit = 'all';
  state.cpuSockets = null;
  state.cpuBenchOnly = false;
  state.buyingOptions = new Set(['buy_now', 'best_offer', 'auction']);
}

function getQuickPresets() {
  if (state.category === 'storage') {
    return [
      {
        id: 'nas12',
        label: 'NAS ≥12 TB',
        apply: () => {
          state.diskTypes = new Set(['internal_hdd', 'internal_sas']);
          state.minCap = '12';
          state.cmrOnly = true;
        },
      },
      {
        id: 'new_hdd',
        label: 'New 3.5" HDD',
        apply: () => {
          state.diskTypes = new Set(['internal_hdd']);
          state.conditions = new Set(['new']);
        },
      },
      {
        id: 'nvme2',
        label: 'M.2 NVMe ≥2 TB',
        apply: () => {
          state.diskTypes = new Set(['m2_nvme']);
          state.minCap = '2';
        },
      },
      {
        id: 'u2',
        label: 'Enterprise U.2',
        apply: () => {
          state.diskTypes = new Set(['u2']);
        },
      },
      {
        id: 'ext_ssd',
        label: 'External SSD',
        apply: () => {
          state.diskTypes = new Set(['external_ssd']);
        },
      },
    ];
  }
  if (state.category === 'ram') {
    return [
      {
        id: 'ddr5_32',
        label: 'DDR5 Desktop ≥32 GB',
        apply: () => {
          state.ramTypes = new Set(['ddr5']);
          state.ramFormFactors = new Set(['udimm']);
          state.minCap = '32';
        },
      },
      {
        id: 'ddr4_desk',
        label: 'DDR4 Desktop',
        apply: () => {
          state.ramTypes = new Set(['ddr4']);
          state.ramFormFactors = new Set(['udimm']);
        },
      },
      {
        id: 'laptop32',
        label: 'Laptop SO-DIMM ≥32 GB',
        apply: () => {
          state.ramFormFactors = new Set(['sodimm']);
          state.minCap = '32';
        },
      },
      {
        id: 'server_ecc',
        label: 'Server ECC',
        apply: () => {
          state.ramFormFactors = new Set(['rdimm', 'lrdimm', 'ecc_udimm']);
          state.ecc = 'yes';
        },
      },
    ];
  }
  return [
    {
      id: 'desk_am5',
      label: 'AM5 Desktop',
      apply: () => {
        state.cpuSockets = new Set(['AM5']);
        state.cpuBenchOnly = true;
      },
    },
    {
      id: 'desk_intel',
      label: 'Intel LGA1700/1851',
      apply: () => {
        state.cpuSockets = new Set(['LGA1700', 'LGA1851']);
        state.cpuBenchOnly = true;
      },
    },
    {
      id: 'desk_new',
      label: 'New Desktop',
      apply: () => {
        state.cpuSockets = new Set(['AM5', 'AM4', 'LGA1851', 'LGA1700']);
        state.conditions = new Set(['new']);
        state.cpuBenchOnly = true;
      },
    },
    {
      id: 'srv_epyc',
      label: 'EPYC SP3/SP5',
      apply: () => {
        state.cpuSockets = new Set(['SP3', 'SP5']);
        state.cpuBenchOnly = true;
      },
    },
    {
      id: 'srv_xeon',
      label: 'Xeon Server',
      apply: () => {
        state.cpuSockets = new Set(['LGA3647', 'LGA4189', 'LGA4677', 'LGA2011-3']);
        state.cpuBenchOnly = true;
      },
    },
  ];
}

function renderQuickPresets() {
  const items = getCurrentItems();
  const savedInCat = items.filter((i) => Boolean(state.savedMap[i.id])).length;
  const dealsInCat = items.filter((i) => getPeerDiscountPct(i, state.category, state.peerMedians, state.cpuMetric) >= 12).length;
  const nodes = [];

  for (const preset of getQuickPresets()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-preset-btn';
    btn.setAttribute('aria-pressed', String(state.activePreset === preset.id));
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      const wasActive = state.activePreset === preset.id;
      resetCategoryFilters();
      if (!wasActive) {
        preset.apply();
        state.activePreset = preset.id;
      }
      state.showAll = false;
      applyAndRender();
    });
    nodes.push(btn);
  }

  // Below median deals toggle
  const dealsBtn = document.createElement('button');
  dealsBtn.type = 'button';
  dealsBtn.className = 'quick-preset-btn';
  dealsBtn.setAttribute('aria-pressed', String(state.dealsOnly));
  const dealsLbl = document.createElement('span');
  dealsLbl.textContent = 'Below median';
  const dealsCnt = document.createElement('span');
  dealsCnt.className = 'quick-preset-count';
  dealsCnt.textContent = String(dealsInCat);
  dealsBtn.append(dealsLbl, dealsCnt);
  dealsBtn.addEventListener('click', () => {
    state.dealsOnly = !state.dealsOnly;
    state.showAll = false;
    applyAndRender();
  });
  nodes.push(dealsBtn);

  // Saved watchlist toggle
  const savedBtn = document.createElement('button');
  savedBtn.type = 'button';
  savedBtn.className = 'quick-preset-btn';
  savedBtn.setAttribute('aria-pressed', String(state.savedOnly));
  const savedLbl = document.createElement('span');
  savedLbl.textContent = '★ Saved';
  const savedCnt = document.createElement('span');
  savedCnt.className = 'quick-preset-count';
  savedCnt.textContent = String(savedInCat);
  savedBtn.append(savedLbl, savedCnt);
  savedBtn.addEventListener('click', () => {
    state.savedOnly = !state.savedOnly;
    state.showAll = false;
    applyAndRender();
  });
  nodes.push(savedBtn);

  els.quickPresets.replaceChildren(...nodes);
}

function renderPlannerControls() {
  const isCpu = state.category === 'cpu';
  els.plannerDetails.hidden = isCpu;
  els.extrasStrip.classList.toggle('is-single', isCpu);
  if (isCpu) return;

  const isStorage = state.category === 'storage';
  els.plannerSummaryLabel.textContent = isStorage ? 'RAID Planner' : 'RAM Planner';
  els.raidPlannerControls.hidden = !isStorage;
  els.ramPlannerControls.hidden = isStorage;

  const active = isPlannerActive();
  els.plannerBadge.hidden = !active;
  if (active) {
    els.plannerBadge.textContent = isStorage
      ? `${state.raidLayout.toUpperCase()} · ${state.raidTargetTb} TB`
      : `${state.ramTargetGb} GB${state.ramMaxSlots > 0 ? ` · ≤${state.ramMaxSlots} slots` : ''}`;
  }

  if (isStorage) {
    els.raidLayout.value = state.raidLayout;
    els.raidTargetTb.value = state.raidTargetTb;
    els.raidMaxBays.value = String(state.raidMaxBays);
    els.plannerSortCost.checked = state.plannerSortCost;
    els.raidTargetChips.replaceChildren(
      ...RAID_TARGET_PRESETS.map((tb) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-chip' + (String(state.raidTargetTb) === String(tb) ? ' active' : '');
        btn.textContent = `${tb} TB`;
        btn.addEventListener('click', () => {
          state.raidTargetTb = String(state.raidTargetTb) === String(tb) ? '' : String(tb);
          state.showAll = false;
          applyAndRender();
        });
        return btn;
      })
    );
  } else {
    els.ramTargetGb.value = state.ramTargetGb;
    els.ramMaxSlots.value = String(state.ramMaxSlots);
    els.ramPlannerSortCost.checked = state.ramPlannerSortCost;
    els.ramTargetChips.replaceChildren(
      ...RAM_TARGET_PRESETS.map((gb) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-chip' + (String(state.ramTargetGb) === String(gb) ? ' active' : '');
        btn.textContent = `${gb} GB`;
        btn.addEventListener('click', () => {
          state.ramTargetGb = String(state.ramTargetGb) === String(gb) ? '' : String(gb);
          state.showAll = false;
          applyAndRender();
        });
        return btn;
      })
    );
  }
}

function renderPriceBreakdown() {
  const items = getCurrentItems();
  const isStorage = state.category === 'storage';
  const isCpu = state.category === 'cpu';
  els.breakdownSummaryLabel.textContent = isStorage
    ? 'Price by Type'
    : isCpu
      ? `Price by Socket (${state.cpuMetric === 'gb6_multi' ? 'GB6' : state.cpuMetric === 'gb6_single' ? 'GB6 1T' : 'PassMark'})`
      : 'Price by DDR';
  const labels = isStorage
    ? DISK_TYPE_LABELS
    : isCpu
      ? Object.fromEntries(ALL_CPU_SOCKETS.map((s) => [s, s]))
      : Object.fromEntries(RAM_TYPE_OPTIONS.map((r) => [r.id, r.label]));

  const rows = computeMarketBreakdown(items, state.category, labels, state.cpuMetric).slice(0, 10);
  if (rows.length === 0) {
    els.breakdownList.replaceChildren();
    return;
  }

  const maxMetric = Math.max(...rows.map((r) => r.median || r.min || 1));
  const unit = isStorage
    ? '/TB'
    : isCpu
      ? '/1k'
      : '/GB';

  els.breakdownList.replaceChildren(
    ...rows.map((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = isStorage
        ? (state.diskTypes.size === 1 && state.diskTypes.has(r.key))
        : isCpu
          ? (state.cpuSockets !== null && state.cpuSockets.size === 1 && state.cpuSockets.has(r.key))
          : (state.ramTypes.size === 1 && state.ramTypes.has(r.key));
      btn.className = 'breakdown-row' + (isSelected ? ' is-selected' : '');
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.title = `Filter to ${r.label} (${r.count} listings)`;

      const label = document.createElement('span');
      label.className = 'breakdown-label';
      label.textContent = `${r.label} (${r.count})`;

      const track = document.createElement('span');
      track.className = 'breakdown-track';
      track.setAttribute('aria-hidden', 'true');
      const medBar = document.createElement('span');
      medBar.className = 'breakdown-bar-median';
      medBar.style.width = `${Math.max(4, Math.min(100, ((r.median || r.min) / maxMetric) * 100))}%`;
      const minBar = document.createElement('span');
      minBar.className = 'breakdown-bar-min';
      minBar.style.width = `${Math.max(3, Math.min(100, (r.min / maxMetric) * 100))}%`;
      track.append(medBar, minBar);

      const stats = document.createElement('span');
      stats.className = 'breakdown-stats tabular';
      const strong = document.createElement('strong');
      strong.textContent = `$${r.min.toFixed(2)}`;
      stats.append(strong, document.createTextNode(` · med $${(r.median || r.min).toFixed(2)}${unit}`));

      btn.append(label, track, stats);
      btn.addEventListener('click', () => {
        if (isStorage) {
          state.diskTypes = isSelected ? new Set(ALL_DISK_TYPE_IDS) : new Set([r.key]);
        } else if (isCpu) {
          state.cpuSockets = isSelected ? null : new Set([r.key]);
        } else {
          state.ramTypes = isSelected ? new Set(RAM_TYPE_OPTIONS.map((x) => x.id)) : new Set([r.key]);
        }
        state.activePreset = null;
        state.showAll = false;
        applyAndRender();
      });
      return btn;
    })
  );
}

/* ---------------- Table Rendering & In-Place Sorting ---------------- */
function renderTableHeader() {
  const cols = getActiveColumns();
  els.tableCaption.textContent = state.category === 'ram'
    ? 'RAM kits sorted by price per GB'
    : state.category === 'cpu'
      ? 'CPUs sorted by price per benchmark score'
      : 'Storage drives sorted by price per TB';

  const tr = document.createElement('tr');
  // Non-sortable Save / Compare column (plain <th>, no button, per sortable-table guidance)
  const thPin = document.createElement('th');
  thPin.scope = 'col';
  thPin.className = 'pin-cell';
  const srPin = document.createElement('span');
  srPin.className = 'visually-hidden';
  srPin.textContent = 'Save and compare';
  thPin.append(srPin);
  tr.append(thPin);

  for (const col of cols) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.dataset.key = col.key;
    th.dataset.type = col.type;
    if (col.numeric) th.className = 'num';
    if (state.sortKey === col.key) {
      th.setAttribute('aria-sort', state.sortDir);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('commandfor', 'listings-table');
    btn.setAttribute('command', '--sort');
    btn.setAttribute('aria-description', 'Sortable');

    const label = document.createElement('span');
    label.textContent = col.label;
    const icon = document.createElement('span');
    icon.className = 'sort-icon';
    icon.setAttribute('aria-hidden', 'true');

    btn.append(label, icon);
    th.append(btn);
    tr.append(th);
  }
  els.tableHead.replaceChildren(tr);

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    for (const button of els.tableHead.querySelectorAll('button[command="--sort"]')) {
      button.addEventListener('click', () => handleSortButton(button));
    }
  }
}

function buildRowElement(item) {
  const tr = document.createElement('tr');
  tr.dataset.id = item.id;

  // Save (watchlist) + Pin (compare) cell
  const pinTd = document.createElement('td');
  pinTd.className = 'pin-cell';
  pinTd.dataset.label = 'Actions';
  const actionWrap = document.createElement('span');
  actionWrap.className = 'row-action-btns';

  const starBtn = document.createElement('button');
  starBtn.type = 'button';
  starBtn.className = 'star-btn';
  const isSaved = Boolean(state.savedMap[item.id]);
  starBtn.setAttribute('aria-pressed', String(isSaved));
  starBtn.setAttribute('aria-label', `${isSaved ? 'Remove' : 'Save'} ${item.title} ${isSaved ? 'from' : 'to'} watchlist`);
  starBtn.title = isSaved ? 'Remove from watchlist' : 'Save to watchlist';
  starBtn.textContent = isSaved ? '★' : '☆';
  starBtn.addEventListener('click', () => toggleSaved(item, starBtn));

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'pin-btn';
  const isPinned = state.pinned.has(item.id);
  pinBtn.setAttribute('aria-pressed', String(isPinned));
  pinBtn.setAttribute('aria-label', `${isPinned ? 'Unpin' : 'Pin'} ${item.title} for comparison`);
  pinBtn.title = isPinned ? 'Remove from comparison' : 'Pin to compare (up to 4)';
  pinBtn.textContent = isPinned ? '✓' : '+';
  pinBtn.addEventListener('click', () => togglePin(item.id, pinBtn, item.title));

  actionWrap.append(starBtn, pinBtn);
  pinTd.append(actionWrap);
  tr.append(pinTd);

  const discountPct = getPeerDiscountPct(item, state.category, state.peerMedians, state.cpuMetric);
  const buildPlan = isPlannerActive() ? getBuildForItem(item) : null;
  const savedEntry = state.savedMap[item.id];

  const addCell = ({ text, label, numeric = false, primary = false, rawValue = null, className = '', build = null }) => {
    const td = document.createElement('td');
    td.dataset.label = label;
    if (rawValue !== null && rawValue !== undefined) td.dataset.value = String(rawValue);
    const classes = [];
    if (numeric) classes.push('num');
    if (primary) classes.push('cell-primary');
    if (className) classes.push(className);
    if (classes.length) td.className = classes.join(' ');
    if (build) build(td);
    else td.textContent = text;
    tr.append(td);
  };

  if (state.category === 'storage') {
    addCell({
      label: 'Price / TB',
      numeric: true,
      primary: true,
      rawValue: item.price_per_tb,
      build: (td) => {
        td.textContent = fmtMoney(item.price_per_tb, item.currency, 2);
        if (discountPct >= 12) {
          const v = document.createElement('span');
          v.className = 'value-tag';
          v.title = `${discountPct}% below peer median for ${item.form_factor}`;
          v.textContent = `-${discountPct}%`;
          td.append(v);
        }
        if (buildPlan) {
          const b = document.createElement('span');
          b.className = 'build-callout';
          b.title = `${fmtMoney(buildPlan.usablePricePerTb, item.currency, 2)} per usable TB after RAID parity`;
          b.textContent = `${fmtMoney(buildPlan.usablePricePerTb, item.currency, 2)}/TB net`;
          td.append(b);
        }
      },
    });
    addCell({ text: fmtMoney(item.price_per_gb, item.currency, 3), label: 'Price / GB', numeric: true, rawValue: item.price_per_gb });
    addCell({
      label: 'Price',
      numeric: true,
      rawValue: item.total_price,
      build: (td) => {
        td.textContent = fmtMoney(item.total_price, item.currency, 2);
        if (item.prev_price && item.prev_price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(item.prev_price, item.currency, 2)}`;
          drop.textContent = `↓ -${fmtMoney(item.prev_price - item.total_price, item.currency, 0)}`;
          td.append(drop);
        } else if (savedEntry && savedEntry.price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(savedEntry.price, item.currency, 2)} when saved`;
          drop.textContent = `↓ -${fmtMoney(savedEntry.price - item.total_price, item.currency, 0)} saved`;
          td.append(drop);
        }
        if (buildPlan) {
          const b = document.createElement('span');
          b.className = 'build-callout';
          const strong = document.createElement('strong');
          strong.textContent = fmtMoney(buildPlan.totalCost, item.currency, 0);
          b.append(document.createTextNode(`${buildPlan.drives}× `), strong, document.createTextNode(` · ${buildPlan.usableTb}TB`));
          td.append(b);
        }
        if (item.shipping > 0) {
          const ship = document.createElement('span');
          ship.className = 'ship-note';
          ship.textContent = `incl. ${fmtMoney(item.shipping, item.currency, 2)} ship`;
          td.append(ship);
        }
      },
    });
    addCell({ text: fmtStorageCap(item.capacity_gb), label: 'Capacity', numeric: true, rawValue: item.capacity_gb });
    addCell({ text: item.warranty || '—', label: 'Warranty', rawValue: item.warranty || '' });
    addCell({ text: item.form_factor || '—', label: 'Form Factor', rawValue: item.form_factor || '' });
    addCell({
      text: item.interface ? `${item.technology} · ${item.interface}` : item.technology || '—',
      label: 'Tech',
      rawValue: item.technology || '',
    });
  } else if (state.category === 'ram') {
    addCell({
      label: 'Price / GB',
      numeric: true,
      primary: true,
      rawValue: item.price_per_gb,
      build: (td) => {
        td.textContent = fmtMoney(item.price_per_gb, item.currency, 2);
        if (discountPct >= 12) {
          const v = document.createElement('span');
          v.className = 'value-tag';
          v.title = `${discountPct}% below peer median`;
          v.textContent = `-${discountPct}%`;
          td.append(v);
        }
      },
    });
    addCell({
      label: 'Price',
      numeric: true,
      rawValue: item.total_price,
      build: (td) => {
        td.textContent = fmtMoney(item.total_price, item.currency, 2);
        if (item.prev_price && item.prev_price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(item.prev_price, item.currency, 2)}`;
          drop.textContent = `↓ -${fmtMoney(item.prev_price - item.total_price, item.currency, 0)}`;
          td.append(drop);
        } else if (savedEntry && savedEntry.price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(savedEntry.price, item.currency, 2)} when saved`;
          drop.textContent = `↓ -${fmtMoney(savedEntry.price - item.total_price, item.currency, 0)} saved`;
          td.append(drop);
        }
        if (buildPlan) {
          const b = document.createElement('span');
          b.className = 'build-callout';
          const strong = document.createElement('strong');
          strong.textContent = fmtMoney(buildPlan.totalCost, item.currency, 0);
          b.append(document.createTextNode(`${buildPlan.kits}× `), strong, document.createTextNode(` · ${buildPlan.totalSticks}D`));
          b.title = `${buildPlan.kits} kits (${buildPlan.totalSticks} DIMMs) = ${fmtMoney(buildPlan.totalCost, item.currency, 2)}`;
          td.append(b);
        }
        if (item.shipping > 0) {
          const ship = document.createElement('span');
          ship.className = 'ship-note';
          ship.textContent = `incl. ${fmtMoney(item.shipping, item.currency, 2)} ship`;
          td.append(ship);
        }
      },
    });
    addCell({ text: fmtRamCap(item.capacity_gb), label: 'Capacity', numeric: true, rawValue: item.capacity_gb });
    addCell({ text: item.kit_label || '—', label: 'Kit', rawValue: item.kit_label || '' });
    addCell({ text: (item.ram_type || '').toUpperCase() || '—', label: 'Gen', rawValue: item.ram_type || '' });
    addCell({
      text: item.speed_mts ? `${item.speed_mts}${item.cas_latency ? ` CL${item.cas_latency}` : ''}` : '—',
      label: 'Speed',
      numeric: true,
      rawValue: item.speed_mts ?? '',
    });
    addCell({
      text: `${RAM_FF_LABELS[item.ram_form_factor] || item.ram_form_factor}${item.ecc ? ' · ECC' : ''}`,
      label: 'Form / ECC',
      rawValue: item.ram_form_factor || '',
    });
  } else {
    const primaryVal = getCpuMetricValue(item, state.cpuMetric);
    const primaryLabel = state.cpuMetric === 'gb6_multi' ? '$/1k GB6' : state.cpuMetric === 'gb6_single' ? '$/1k 1T' : '$/1k PM';
    const secondaryVal = state.cpuMetric === 'passmark' ? item.price_per_gb6_1k : item.price_per_passmark_1k;
    const secondaryLabel = state.cpuMetric === 'passmark' ? '$/1k GB6' : '$/1k PM';

    addCell({
      label: primaryLabel,
      numeric: true,
      primary: true,
      rawValue: primaryVal ?? '',
      build: (td) => {
        td.textContent = Number.isFinite(primaryVal) ? fmtMoney(primaryVal, item.currency, 2) : '—';
        if (discountPct >= 12) {
          const v = document.createElement('span');
          v.className = 'value-tag';
          v.title = `${discountPct}% below ${item.cpu_socket} median`;
          v.textContent = `-${discountPct}%`;
          td.append(v);
        }
      },
    });
    addCell({
      text: Number.isFinite(secondaryVal) ? fmtMoney(secondaryVal, item.currency, 2) : '—',
      label: secondaryLabel,
      numeric: true,
      rawValue: secondaryVal ?? '',
    });
    addCell({
      label: 'Price',
      numeric: true,
      rawValue: item.total_price,
      build: (td) => {
        td.textContent = fmtMoney(item.total_price, item.currency, 2);
        if (item.prev_price && item.prev_price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(item.prev_price, item.currency, 2)}`;
          drop.textContent = `↓ -${fmtMoney(item.prev_price - item.total_price, item.currency, 0)}`;
          td.append(drop);
        } else if (savedEntry && savedEntry.price - item.total_price >= 1) {
          const drop = document.createElement('span');
          drop.className = 'price-drop-tag';
          drop.title = `Down from ${fmtMoney(savedEntry.price, item.currency, 2)} when saved`;
          drop.textContent = `↓ -${fmtMoney(savedEntry.price - item.total_price, item.currency, 0)} saved`;
          td.append(drop);
        }
        if (item.shipping > 0) {
          const ship = document.createElement('span');
          ship.className = 'ship-note';
          ship.textContent = `incl. ${fmtMoney(item.shipping, item.currency, 2)} ship`;
          td.append(ship);
        }
      },
    });
    addCell({
      label: 'PassMark',
      numeric: true,
      rawValue: item.passmark_score ?? '',
      build: (td) => {
        td.textContent = item.passmark_score ? item.passmark_score.toLocaleString() : '—';
        if (item.passmark_single) {
          td.title = `cpubenchmark.net: ${item.passmark_score.toLocaleString()} multi · ${item.passmark_single.toLocaleString()} single`;
        }
      },
    });
    addCell({
      label: 'GB6',
      numeric: true,
      rawValue: item.gb6_multi ?? '',
      build: (td) => {
        td.textContent = item.gb6_multi ? item.gb6_multi.toLocaleString() : '—';
        if (item.gb6_single) {
          td.title = `Geekbench 6: ${item.gb6_multi.toLocaleString()} multi · ${item.gb6_single.toLocaleString()} single`;
          const s = document.createElement('span');
          s.className = 'ship-note';
          s.textContent = `1T ${item.gb6_single.toLocaleString()}`;
          td.append(s);
        }
      },
    });
    addCell({
      text: item.cpu_cores ? (item.cpu_threads ? `${item.cpu_cores}C/${item.cpu_threads}T` : `${item.cpu_cores}C`) : '—',
      label: 'Cores',
      numeric: true,
      rawValue: item.cpu_cores ?? '',
    });
    addCell({ text: item.cpu_socket || '—', label: 'Socket', rawValue: item.cpu_socket || '' });
  }

  addCell({
    label: 'Condition',
    rawValue: item.condition,
    build: (td) => {
      const span = document.createElement('span');
      span.className = `cond-tag cond-${item.condition}`;
      span.textContent = CONDITION_LABELS[item.condition] || item.condition;
      td.append(span);
    },
  });

  addCell({
    label: 'Retailer',
    rawValue: item.retailer_name,
    build: (td) => {
      const span = document.createElement('span');
      span.className = 'retailer-badge';
      span.textContent = item.retailer_name;
      td.append(span);
      if (item.seller) {
        const s = document.createElement('span');
        s.className = 'ship-note';
        s.textContent = item.seller_rating ? `${item.seller} (${item.seller_rating}%)` : item.seller;
        td.append(s);
      }
    },
  });

  addCell({
    label: 'Product',
    rawValue: item.title,
    className: 'cell-name',
    build: (td) => {
      const primaryLink = decorateOutboundListingUrl(item, state.affiliate, { placement: 'row' });
      const a = document.createElement('a');
      a.className = 'item-link';
      a.href = safeUrl(primaryLink.url);
      a.target = '_blank';
      a.rel = primaryLink.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
      const txt = document.createElement('span');
      txt.textContent = item.title;
      a.append(txt, makeExtIcon(13));
      td.append(a);

      const extras = [];
      if (item.recording_tech) extras.push(item.recording_tech);
      if (item.rpm) extras.push(`${item.rpm} RPM`);
      if (item.cpu_base_ghz) extras.push(`${item.cpu_base_ghz} GHz`);
      if (item.cpu_tdp) extras.push(`${item.cpu_tdp}W`);
      if (item.price_per_core) extras.push(`${fmtMoney(item.price_per_core, item.currency, 2)}/core`);
      if (item.buying_option === 'auction') extras.push('Auction');
      if (item.buying_option === 'best_offer') extras.push('Best Offer');

      const checkLinks = buildRetailerCheckLinks(item, state.category, state.affiliate, { placement: 'row' });
      if (extras.length > 0 || checkLinks.length > 0) {
        const meta = document.createElement('span');
        meta.className = 'sub-meta';
        if (extras.length > 0) {
          meta.append(document.createTextNode(extras.join(' · ')));
        }
        if (checkLinks.length > 0) {
          if (extras.length > 0) {
            const sep = document.createElement('span');
            sep.className = 'sub-meta-sep';
            sep.setAttribute('aria-hidden', 'true');
            sep.textContent = ' · ';
            meta.append(sep);
          }
          const checkWrap = document.createElement('span');
          checkWrap.className = 'row-check-links';
          checkLinks.forEach((lnk, idx) => {
            if (idx > 0) {
              const dot = document.createElement('span');
              dot.setAttribute('aria-hidden', 'true');
              dot.textContent = ' · ';
              checkWrap.append(dot);
            }
            const ca = document.createElement('a');
            ca.className = 'row-check-link';
            ca.href = safeUrl(lnk.url);
            ca.target = '_blank';
            ca.rel = lnk.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
            ca.setAttribute('aria-label', lnk.ariaLabel);
            ca.textContent = lnk.label;
            checkWrap.append(ca);
          });
          meta.append(checkWrap);
        }
        td.append(meta);
      }
    },
  });

  return tr;
}

function reorderRowsInPlace(container, orderedRows) {
  const canMoveBefore = typeof container.moveBefore === 'function';
  for (const row of orderedRows) {
    if (canMoveBefore) container.moveBefore(row, null);
    else container.appendChild(row);
  }
}

function handleSortButton(button) {
  const th = button.closest('th');
  if (!th) return;
  const key = th.dataset.key;
  const type = th.dataset.type;
  const nextDir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';

  state.sortKey = key;
  state.sortDir = nextDir;

  if (isPlannerActive()) {
    if (state.category === 'storage' && state.plannerSortCost) {
      state.plannerSortCost = false;
      els.plannerSortCost.checked = false;
    } else if (state.category === 'ram' && state.ramPlannerSortCost) {
      state.ramPlannerSortCost = false;
      els.ramPlannerSortCost.checked = false;
    }
  }

  for (const header of els.tableHead.rows[0].cells) {
    header.removeAttribute('aria-sort');
  }
  th.setAttribute('aria-sort', nextDir);

  const filtered = getFilteredItems();
  if (filtered.length <= INITIAL_ROW_LIMIT || state.showAll) {
    const colIndex = th.cellIndex;
    const rows = [...els.tableBody.rows];
    const decorated = rows.map((row) => ({
      row,
      val: row.cells[colIndex]?.dataset.value ?? row.cells[colIndex]?.textContent.trim() ?? '',
    }));
    const factor = nextDir === 'ascending' ? 1 : -1;
    decorated.sort((a, b) => {
      if (type === 'number') {
        const an = a.val === '' ? NaN : Number(a.val);
        const bn = b.val === '' ? NaN : Number(b.val);
        const aFin = Number.isFinite(an);
        const bFin = Number.isFinite(bn);
        if (!aFin && !bFin) return 0;
        if (!aFin) return 1;
        if (!bFin) return -1;
        return factor * (an - bn);
      }
      return factor * collator.compare(a.val, b.val);
    });
    reorderRowsInPlace(els.tableBody, decorated.map((d) => d.row));
  } else {
    renderTableBody(filtered);
  }

  writeStateToUrl();
  els.srStatus.textContent = `Sorted by ${button.textContent.trim()}, ${nextDir}, ${filtered.length} rows`;
}

function renderTableBody(filtered) {
  const plannerOn = isPlannerActive();
  const sortByBuild = plannerOn && (state.category === 'storage' ? state.plannerSortCost : state.ramPlannerSortCost);
  const sorted = [...filtered].sort((a, b) => {
    if (sortByBuild) {
      const ba = getBuildForItem(a);
      const bb = getBuildForItem(b);
      if (ba && bb && ba.totalCost !== bb.totalCost) return ba.totalCost - bb.totalCost;
    }
    return compareItems(a, b, state.sortKey, state.sortDir);
  });
  const limit = state.showAll ? sorted.length : Math.min(sorted.length, INITIAL_ROW_LIMIT);
  const visible = sorted.slice(0, limit);

  if (visible.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = getActiveColumns().length + 1;
    td.className = 'empty-cell';
    td.textContent = 'No matches. Broaden filters or search above.';
    tr.append(td);
    els.tableBody.replaceChildren(tr);
  } else {
    const frag = document.createDocumentFragment();
    for (const item of visible) {
      frag.append(buildRowElement(item));
    }
    els.tableBody.replaceChildren(frag);
  }

  const noun = state.category === 'ram' ? 'kits' : state.category === 'cpu' ? 'CPUs' : 'drives';
  const totalInCat = getCurrentItems().length;
  const countStr = `${sorted.length.toLocaleString()} / ${totalInCat.toLocaleString()}`;
  els.resultSummary.textContent = `${countStr} ${noun}`;
  els.mobileCount.textContent = `${countStr} ${noun}`;
  els.postureCount.textContent = countStr;
  els.postureLabel.textContent = state.category === 'storage'
    ? 'Lowest $/TB'
    : state.category === 'ram'
      ? 'Lowest $/GB'
      : state.cpuMetric === 'gb6_multi'
        ? 'Lowest $/1k GB6'
        : state.cpuMetric === 'gb6_single'
          ? 'Lowest $/1k 1T'
          : 'Lowest $/1k PM';

  els.shownCount.textContent = sorted.length === 0
    ? `0 ${noun}`
    : `${visible.length.toLocaleString()} of ${sorted.length.toLocaleString()} ${noun}`;

  if (sorted.length > visible.length) {
    els.showAllBtn.hidden = false;
    els.showAllBtn.textContent = `Show all ${sorted.length.toLocaleString()}`;
  } else {
    els.showAllBtn.hidden = true;
  }

  if (sorted.length > 0) {
    if (plannerOn) {
      const bestBuildRow = [...sorted].sort((a, b) => (getBuildForItem(a)?.totalCost ?? 1e12) - (getBuildForItem(b)?.totalCost ?? 1e12))[0];
      const plan = getBuildForItem(bestBuildRow);
      els.postureLabel.textContent = state.category === 'storage'
        ? `${state.raidLayout.toUpperCase()} build`
        : `${state.ramTargetGb} GB build`;
      els.postureBest.textContent = fmtMoney(plan.totalCost, bestBuildRow.currency, 0);
      els.postureSub.textContent = state.category === 'storage'
        ? `${plan.drives}× ${fmtStorageCap(bestBuildRow.capacity_gb)} · ${plan.usableTb} TB`
        : `${plan.kits}× (${plan.totalSticks} DIMMs) · ${bestBuildRow.retailer_name}`;

      els.bestDealBanner.replaceChildren();
      els.bestDealBanner.append(
        document.createTextNode('Build: '),
        Object.assign(document.createElement('strong'), { textContent: fmtMoney(plan.totalCost, bestBuildRow.currency, 0) }),
        document.createTextNode(
          state.category === 'storage'
            ? ` (${plan.drives}× ${fmtStorageCap(bestBuildRow.capacity_gb)} · ${fmtMoney(plan.usablePricePerTb, bestBuildRow.currency, 2)}/TB)`
            : ` (${plan.kits}× ${bestBuildRow.kit_label} · ${plan.totalGb} GB)`
        )
      );
    } else if (state.category === 'cpu') {
      const scored = sorted.filter((x) => Number.isFinite(getCpuMetricValue(x, state.cpuMetric)));
      const best = scored.length > 0
        ? [...scored].sort((a, b) => getCpuMetricValue(a, state.cpuMetric) - getCpuMetricValue(b, state.cpuMetric))[0]
        : sorted[0];
      const metricVal = getCpuMetricValue(best, state.cpuMetric);
      const unit = state.cpuMetric === 'gb6_multi' ? '/1k GB6' : state.cpuMetric === 'gb6_single' ? '/1k 1T' : '/1k PM';
      const labelStr = best.cpu_model || best.title;

      els.postureBest.textContent = Number.isFinite(metricVal)
        ? fmtMoney(metricVal, best.currency, 2)
        : fmtMoney(best.total_price, best.currency, 2);
      els.postureSub.textContent = `${labelStr} · ${best.retailer_name}`;

      els.bestDealBanner.replaceChildren();
      els.bestDealBanner.append(
        document.createTextNode('Best: '),
        Object.assign(document.createElement('strong'), {
          textContent: Number.isFinite(metricVal)
            ? `${fmtMoney(metricVal, best.currency, 2)}${unit}`
            : fmtMoney(best.total_price, best.currency, 2),
        }),
        document.createTextNode(` · ${labelStr} (${fmtMoney(best.total_price, best.currency, 0)}) · ${best.retailer_name}`)
      );
    } else {
      const best = [...sorted].sort((a, b) => a.price_per_gb - b.price_per_gb)[0];
      const bestPrice = state.category === 'storage'
        ? fmtMoney(best.price_per_tb, best.currency, 2)
        : fmtMoney(best.price_per_gb, best.currency, 2);
      const unit = state.category === 'storage' ? '/TB' : '/GB';
      const cap = state.category === 'storage' ? fmtStorageCap(best.capacity_gb) : fmtRamCap(best.capacity_gb);

      els.postureBest.textContent = bestPrice;
      els.postureSub.textContent = `${cap} · ${best.retailer_name}`;

      els.bestDealBanner.replaceChildren();
      els.bestDealBanner.append(
        document.createTextNode('Best: '),
        Object.assign(document.createElement('strong'), { textContent: `${bestPrice}${unit}` }),
        document.createTextNode(` · ${cap} · ${best.retailer_name}`)
      );
    }
  } else {
    els.postureBest.textContent = '—';
    els.postureSub.textContent = 'No matches';
    els.bestDealBanner.textContent = 'No matches';
  }
}

function applyAndRender() {
  state.peerMedians = buildPeerMedians(getCurrentItems(), state.category);
  renderFilterControls();
  renderQuickPresets();
  renderPlannerControls();
  renderPriceBreakdown();
  renderTableHeader();
  const filtered = getFilteredItems();
  renderTableBody(filtered);
  updateExternalSearchLinks();
  writeStateToUrl();
}

/* ---------------- Tabs ---------------- */
async function selectCategory(nextCat, { focusTab = false } = {}) {
  if (nextCat !== 'storage' && nextCat !== 'ram' && nextCat !== 'cpu') return;
  const changed = state.category !== nextCat;
  state.category = nextCat;
  state.retailers = null;
  state.brand = 'all';
  state.iface = 'all';
  state.cmrOnly = false;
  state.cpuSockets = null;
  state.cpuBenchOnly = false;
  state.activePreset = null;
  state.dealsOnly = false;
  state.savedOnly = false;
  state.minCap = '';
  state.maxCap = '';
  state.pinned.clear();
  updateCompareDock();
  state.showAll = false;
  state.sortKey = nextCat === 'ram'
    ? 'price_per_gb'
    : nextCat === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : 'price_per_tb';
  state.sortDir = 'ascending';

  if (els.pageLead) {
    els.pageLead.textContent = nextCat === 'ram'
      ? 'RAM prices sorted by price-per-GB.'
      : nextCat === 'cpu'
        ? 'CPU prices sorted by cpubenchmark.net and Geekbench 6 score.'
        : 'Disk prices sorted by price-per-GB.';
  }

  for (const tab of els.tabs) {
    const selected = tab.dataset.category === nextCat;
    tab.setAttribute('aria-selected', String(selected));
    tab.toggleAttribute('focusgroupstart', selected);
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus();
  }
  els.resultsPane.setAttribute('aria-labelledby', `tab-${nextCat}`);

  if (changed && state.itemsByCategory[nextCat].length === 0) {
    els.resultSummary.textContent = 'Loading…';
    await loadCategoryData(nextCat);
  }
  applyAndRender();
}

function initTabs() {
  for (const tab of els.tabs) {
    tab.addEventListener('click', () => selectCategory(tab.dataset.category));
  }
  els.tabList.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    const idx = els.tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    e.preventDefault();
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % els.tabs.length;
    if (e.key === 'ArrowLeft') next = (idx - 1 + els.tabs.length) % els.tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = els.tabs.length - 1;
    els.tabs[next].focus();
  });
}

/* ---------------- Sources & Legal Dialogs ---------------- */
function renderSourcesTable() {
  const activeSources = state.sources.filter((s) => s.status === 'ok' || s.status === 'error' || s.status === 'pending');
  const rows = activeSources.map((s) => {
    const tr = document.createElement('tr');
    const tdName = document.createElement('td');
    const a = document.createElement('a');
    a.href = safeUrl(s.website);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = s.name;
    tdName.append(a);

    const tdKind = document.createElement('td');
    tdKind.textContent = s.kind === 'official_api' ? 'Official Feed' : 'Public Catalog';

    const tdStatus = document.createElement('td');
    if (s.status === 'ok') {
      tdStatus.className = 'status-ok';
      tdStatus.textContent = 'Live';
    } else if (s.status === 'error') {
      tdStatus.className = 'status-err';
      tdStatus.textContent = 'Retrying';
    } else {
      tdStatus.textContent = 'Active';
    }

    const tdStorage = document.createElement('td');
    tdStorage.textContent = String(s.storage_count || 0);
    const tdRam = document.createElement('td');
    tdRam.textContent = String(s.ram_count || 0);
    const tdCpu = document.createElement('td');
    tdCpu.textContent = String(s.cpu_count || 0);
    const tdSync = document.createElement('td');
    tdSync.textContent = fmtRelativeTime(s.last_sync_at);

    tr.append(tdName, tdKind, tdStatus, tdStorage, tdRam, tdCpu, tdSync);
    return tr;
  });
  els.sourcesTbody.replaceChildren(...rows);
}

async function openSourcesDialog() {
  try {
    const url = state.liveApiAvailable ? '/api/sources' : '/data/sources.json';
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.sources)) state.sources = data.sources;
    }
  } catch {}
  renderSourcesTable();
  els.syncNowBtn.hidden = !state.liveApiAvailable;
  els.syncStatus.textContent = state.liveApiAvailable
    ? (state.generatedAt ? `Last refreshed ${fmtRelativeTime(state.generatedAt)}` : '')
    : (state.generatedAt
      ? `${state.edgeSync ? 'Edge cron sync' : 'Catalog snapshot'} · Updated ${fmtRelativeTime(state.generatedAt)}`
      : '');
  if (typeof els.sourcesDialog.showModal === 'function') {
    els.sourcesDialog.showModal();
  }
}

function openLegalDialog() {
  if (typeof els.legalDialog.showModal === 'function') {
    els.legalDialog.showModal();
  }
}

/* ---------------- Side-by-Side Compare & CSV Export ---------------- */
function togglePin(id, btn, title) {
  if (state.pinned.has(id)) {
    state.pinned.delete(id);
  } else {
    if (state.pinned.size >= 4) {
      els.srStatus.textContent = 'Maximum 4 items pinned for comparison.';
      return;
    }
    state.pinned.add(id);
  }
  const pinnedNow = state.pinned.has(id);
  if (btn) {
    btn.setAttribute('aria-pressed', String(pinnedNow));
    btn.setAttribute('aria-label', `${pinnedNow ? 'Unpin' : 'Pin'} ${title} for comparison`);
    btn.textContent = pinnedNow ? '✓' : '+';
  }
  updateCompareDock();
}

function updateCompareDock() {
  const count = state.pinned.size;
  els.compareDock.hidden = count === 0;
  els.compareDockCount.textContent = `${count} pinned`;
}

function clearPins() {
  state.pinned.clear();
  updateCompareDock();
  for (const btn of els.tableBody.querySelectorAll('.pin-btn[aria-pressed="true"]')) {
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '+';
  }
}

function openCompareDialog() {
  const items = getCurrentItems().filter((i) => state.pinned.has(i.id));
  if (items.length === 0) return;
  const bestMetric = Math.min(
    ...items.map((i) => {
      const v = state.category === 'cpu' ? getCpuMetricValue(i, state.cpuMetric) : i.price_per_gb;
      return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
    })
  );

  const cards = items.map((item) => {
    const itemMetric = state.category === 'cpu' ? getCpuMetricValue(item, state.cpuMetric) : item.price_per_gb;
    const card = document.createElement('article');
    card.className = 'compare-card' + (Number.isFinite(itemMetric) && itemMetric === bestMetric ? ' is-best' : '');

    const metric = document.createElement('div');
    metric.className = 'compare-metric';
    metric.textContent = state.category === 'storage'
      ? `${fmtMoney(item.price_per_tb, item.currency, 2)}/TB`
      : state.category === 'ram'
        ? `${fmtMoney(item.price_per_gb, item.currency, 2)}/GB`
        : Number.isFinite(itemMetric)
          ? `${fmtMoney(itemMetric, item.currency, 2)}/1k ${state.cpuMetric === 'gb6_multi' ? 'GB6' : state.cpuMetric === 'gb6_single' ? '1T' : 'PM'}`
          : fmtMoney(item.total_price, item.currency, 2);

    const title = document.createElement('div');
    title.className = 'compare-title';
    title.textContent = item.title;

    const dl = document.createElement('dl');
    dl.className = 'compare-dl';
    const specs = state.category === 'storage'
      ? [
          ['Total Price', fmtMoney(item.total_price, item.currency, 2)],
          ['Price / GB', fmtMoney(item.price_per_gb, item.currency, 3)],
          ['Capacity', fmtStorageCap(item.capacity_gb)],
          ['Form Factor', item.form_factor || '—'],
          ['Tech / Bus', item.interface ? `${item.technology} · ${item.interface}` : item.technology || '—'],
          ['Warranty', item.warranty || '—'],
          ['Condition', CONDITION_LABELS[item.condition] || item.condition],
          ['Retailer', item.retailer_name],
        ]
      : state.category === 'ram'
        ? [
            ['Total Price', fmtMoney(item.total_price, item.currency, 2)],
            ['Capacity', fmtRamCap(item.capacity_gb)],
            ['Kit', item.kit_label || '—'],
            ['Gen', (item.ram_type || '').toUpperCase() || '—'],
            ['Speed', item.speed_mts ? `${item.speed_mts}${item.cas_latency ? ` CL${item.cas_latency}` : ''}` : '—'],
            ['Form / ECC', `${RAM_FF_LABELS[item.ram_form_factor] || item.ram_form_factor}${item.ecc ? ' · ECC' : ''}`],
            ['Condition', CONDITION_LABELS[item.condition] || item.condition],
            ['Retailer', item.retailer_name],
          ]
        : [
            ['Price', fmtMoney(item.total_price, item.currency, 2)],
            ['PassMark', item.passmark_score ? `${item.passmark_score.toLocaleString()} (${fmtMoney(item.price_per_passmark_1k, item.currency, 2)}/1k)` : '—'],
            ['GB6 Multi', item.gb6_multi ? `${item.gb6_multi.toLocaleString()} (${fmtMoney(item.price_per_gb6_1k, item.currency, 2)}/1k)` : '—'],
            ['GB6 Single', item.gb6_single ? `${item.gb6_single.toLocaleString()} (${fmtMoney(item.price_per_gb6_single_1k, item.currency, 2)}/1k)` : '—'],
            ['Cores', item.cpu_cores ? (item.cpu_threads ? `${item.cpu_cores}C / ${item.cpu_threads}T` : `${item.cpu_cores}C`) : '—'],
            ['Socket', item.cpu_socket || '—'],
            ['TDP', item.cpu_tdp ? `${item.cpu_tdp}W` : '—'],
            ['Condition', CONDITION_LABELS[item.condition] || item.condition],
            ['Retailer', item.retailer_name],
          ];
    for (const [k, v] of specs) {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.append(dt, dd);
    }

    const compareCheckLinks = buildRetailerCheckLinks(item, state.category, state.affiliate, { placement: 'compare' });
    let compareChecksEl = null;
    if (compareCheckLinks.length > 0) {
      compareChecksEl = document.createElement('div');
      compareChecksEl.className = 'compare-check-row';
      const lbl = document.createElement('span');
      lbl.className = 'compare-check-label';
      lbl.textContent = 'Check:';
      compareChecksEl.append(lbl);
      for (const lnk of compareCheckLinks) {
        const ca = document.createElement('a');
        ca.className = 'compare-check-link';
        ca.href = safeUrl(lnk.url);
        ca.target = '_blank';
        ca.rel = lnk.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
        ca.setAttribute('aria-label', lnk.ariaLabel);
        ca.append(document.createTextNode(lnk.label), makeExtIcon(11));
        compareChecksEl.append(ca);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'compare-card-actions';
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'link-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      state.pinned.delete(item.id);
      updateCompareDock();
      if (state.pinned.size === 0) els.compareDialog.close();
      else openCompareDialog();
      renderTableBody(getFilteredItems());
    });
    const buyInfo = decorateOutboundListingUrl(item, state.affiliate, { placement: 'compare' });
    const buy = document.createElement('a');
    buy.className = 'btn btn-primary btn-xs';
    buy.href = safeUrl(buyInfo.url);
    buy.target = '_blank';
    buy.rel = buyInfo.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
    buy.textContent = 'View listing';
    actions.append(removeBtn, buy);

    if (compareChecksEl) card.append(metric, title, dl, compareChecksEl, actions);
    else card.append(metric, title, dl, actions);
    return card;
  });

  els.compareGrid.replaceChildren(...cards);
  if (typeof els.compareDialog.showModal === 'function' && !els.compareDialog.open) {
    els.compareDialog.showModal();
  }
}

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportFilteredCsv() {
  const sorted = [...getFilteredItems()].sort((a, b) => compareItems(a, b, state.sortKey, state.sortDir));
  const headers = state.category === 'storage'
    ? ['price_per_tb', 'price_per_gb', 'total_price', 'currency', 'capacity_gb', 'warranty', 'form_factor', 'technology', 'interface', 'recording_tech', 'condition', 'brand', 'retailer', 'title', 'url']
    : state.category === 'ram'
      ? ['price_per_gb', 'total_price', 'currency', 'capacity_gb', 'kit_label', 'ram_type', 'speed_mts', 'cas_latency', 'ram_form_factor', 'ecc', 'condition', 'brand', 'retailer', 'title', 'url']
      : ['price_per_passmark_1k', 'price_per_gb6_1k', 'price_per_gb6_single_1k', 'total_price', 'currency', 'passmark_score', 'gb6_multi', 'gb6_single', 'cpu_model', 'cpu_socket', 'cpu_cores', 'cpu_threads', 'cpu_tdp', 'condition', 'brand', 'retailer', 'title', 'url'];
  const lines = [headers.join(',')];
  for (const row of sorted) {
    lines.push(headers.map((h) => csvEscape(h === 'retailer' ? row.retailer_name : row[h])).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `diskprices-${state.category}-${stamp}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  els.srStatus.textContent = `Exported ${sorted.length} rows to CSV.`;
}

/* ---------------- Wire Events ---------------- */
function wireEvents() {
  els.table.addEventListener('command', (event) => {
    if (event.command === '--sort') {
      handleSortButton(event.source);
    }
  });

  let searchTimer;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = els.searchInput.value;
      state.showAll = false;
      applyAndRender();
    }, 90);
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    const inField = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable);

    if (e.key === 'Escape' && active === els.searchInput && els.searchInput.value) {
      e.preventDefault();
      state.q = '';
      els.searchInput.value = '';
      applyAndRender();
      return;
    }

    if (inField || els.sourcesDialog.open || els.legalDialog.open || els.compareDialog.open) return;

    if (e.key === '/') {
      e.preventDefault();
      els.searchInput.focus();
      els.searchInput.select();
    } else if (e.key === '1') {
      selectCategory('storage');
    } else if (e.key === '2') {
      selectCategory('ram');
    } else if (e.key === '3') {
      selectCategory('cpu');
    } else if (e.key === 'c' && state.pinned.size > 0) {
      e.preventDefault();
      openCompareDialog();
    } else if (e.key === '?') {
      e.preventDefault();
      openLegalDialog();
    }
  });

  // Planner event bindings
  els.raidLayout.addEventListener('change', () => {
    state.raidLayout = els.raidLayout.value;
    applyAndRender();
  });
  els.raidTargetTb.addEventListener('input', () => {
    state.raidTargetTb = els.raidTargetTb.value;
    state.showAll = false;
    applyAndRender();
  });
  els.raidMaxBays.addEventListener('change', () => {
    state.raidMaxBays = Number(els.raidMaxBays.value || 0);
    state.showAll = false;
    applyAndRender();
  });
  els.plannerSortCost.addEventListener('change', () => {
    state.plannerSortCost = els.plannerSortCost.checked;
    applyAndRender();
  });
  els.clearPlannerBtn.addEventListener('click', () => {
    state.raidTargetTb = '';
    state.raidMaxBays = 0;
    applyAndRender();
  });

  els.ramTargetGb.addEventListener('input', () => {
    state.ramTargetGb = els.ramTargetGb.value;
    state.showAll = false;
    applyAndRender();
  });
  els.ramMaxSlots.addEventListener('change', () => {
    state.ramMaxSlots = Number(els.ramMaxSlots.value || 0);
    state.showAll = false;
    applyAndRender();
  });
  els.ramPlannerSortCost.addEventListener('change', () => {
    state.ramPlannerSortCost = els.ramPlannerSortCost.checked;
    applyAndRender();
  });
  els.clearRamPlannerBtn.addEventListener('click', () => {
    state.ramTargetGb = '';
    state.ramMaxSlots = 0;
    applyAndRender();
  });

  for (const [el, key] of [
    [els.minCap, 'minCap'],
    [els.maxCap, 'maxCap'],
    [els.minPrice, 'minPrice'],
    [els.maxPrice, 'maxPrice'],
  ]) {
    el.addEventListener('input', () => {
      state[key] = el.value;
      state.showAll = false;
      applyAndRender();
    });
  }

  els.clearCapBtn.addEventListener('click', () => {
    state.minCap = '';
    state.maxCap = '';
    state.showAll = false;
    applyAndRender();
  });

  els.clearPriceBtn.addEventListener('click', () => {
    state.minPrice = '';
    state.maxPrice = '';
    state.showAll = false;
    applyAndRender();
  });

  els.localeSelect.addEventListener('change', () => {
    state.locale = els.localeSelect.value;
    state.showAll = false;
    applyAndRender();
  });

  els.brandSelect.addEventListener('change', () => {
    state.brand = els.brandSelect.value;
    state.showAll = false;
    applyAndRender();
  });

  els.interfaceSelect.addEventListener('change', () => {
    state.iface = els.interfaceSelect.value;
    state.showAll = false;
    applyAndRender();
  });

  els.cmrOnly.addEventListener('change', () => {
    state.cmrOnly = els.cmrOnly.checked;
    state.showAll = false;
    applyAndRender();
  });

  els.copyLinkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      els.copyLinkBtn.textContent = 'Copied!';
      els.copyLinkBtn.classList.add('is-copied');
      els.srStatus.textContent = 'Filtered link copied to clipboard.';
      setTimeout(() => {
        els.copyLinkBtn.textContent = 'Copy link';
        els.copyLinkBtn.classList.remove('is-copied');
      }, 1500);
    } catch {
      els.srStatus.textContent = 'Copy URL from address bar.';
    }
  });

  els.exportCsvBtn.addEventListener('click', () => exportFilteredCsv());
  els.openCompareBtn.addEventListener('click', () => openCompareDialog());
  els.clearCompareBtn.addEventListener('click', () => clearPins());
  els.modalClearCompareBtn.addEventListener('click', () => {
    clearPins();
    els.compareDialog.close();
  });

  els.eccSelect.addEventListener('change', () => {
    state.ecc = els.eccSelect.value;
    state.showAll = false;
    applyAndRender();
  });

  els.minSpeedSelect.addEventListener('change', () => {
    state.minSpeed = Number(els.minSpeedSelect.value || 0);
    state.showAll = false;
    applyAndRender();
  });

  els.kitSelect.addEventListener('change', () => {
    state.kit = els.kitSelect.value;
    state.showAll = false;
    applyAndRender();
  });

  els.cpuMetricSelect.addEventListener('change', () => {
    state.cpuMetric = els.cpuMetricSelect.value;
    state.sortKey = getCpuPrimarySortKey(state.cpuMetric);
    state.sortDir = 'ascending';
    state.showAll = false;
    applyAndRender();
  });

  els.cpuBenchOnly.addEventListener('change', () => {
    state.cpuBenchOnly = els.cpuBenchOnly.checked;
    state.showAll = false;
    applyAndRender();
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    resetCategoryFilters();
    state.raidTargetTb = '';
    state.raidMaxBays = 0;
    state.ramTargetGb = '';
    state.ramMaxSlots = 0;
    state.showAll = false;
    applyAndRender();
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-toggle-group]');
    if (!btn) return;
    const grp = btn.dataset.toggleGroup;
    const mode = btn.dataset.mode;
    if (grp === 'condition') {
      state.conditions = mode === 'new' ? new Set(['new']) : new Set(CONDITION_OPTIONS.map((c) => c.id));
    } else if (grp === 'retailer') {
      state.retailers = mode === 'all' ? null : new Set();
    } else if (grp === 'disk_type') {
      state.diskTypes = mode === 'all' ? new Set(ALL_DISK_TYPE_IDS) : new Set();
    } else if (grp === 'ram_type') {
      state.ramTypes = mode === 'all' ? new Set(RAM_TYPE_OPTIONS.map((r) => r.id)) : new Set();
    } else if (grp === 'ram_ff') {
      state.ramFormFactors = mode === 'all' ? new Set(RAM_FF_OPTIONS.map((r) => r.id)) : new Set();
    } else if (grp === 'cpu_socket') {
      state.cpuSockets = mode === 'all' ? null : new Set();
    }
    state.showAll = false;
    applyAndRender();
  });

  els.showAllBtn.addEventListener('click', () => {
    state.showAll = true;
    renderTableBody(getFilteredItems());
  });

  els.mobileFiltersToggle.addEventListener('click', () => {
    const open = els.sidebarPanel.classList.toggle('is-open');
    els.mobileFiltersToggle.setAttribute('aria-expanded', String(open));
  });

  els.sourcesBtn.addEventListener('click', () => openSourcesDialog());
  els.legalBtn.addEventListener('click', () => openLegalDialog());
  els.footerLegalBtn.addEventListener('click', () => openLegalDialog());

  els.syncNowBtn.addEventListener('click', async () => {
    els.syncNowBtn.disabled = true;
    els.syncStatus.textContent = 'Syncing retailers…';
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.sources = data.sources || [];
      renderSourcesTable();
      await Promise.all([loadCategoryData('storage'), loadCategoryData('ram'), loadCategoryData('cpu')]);
      applyAndRender();
      els.syncStatus.textContent = `Updated ${data.summary?.totalListings ?? 0} listings.`;
    } catch (err) {
      els.syncStatus.textContent = `Sync failed: ${err.message}`;
    } finally {
      els.syncNowBtn.disabled = false;
    }
  });
}

/* ---------------- Bootstrap ---------------- */
async function boot() {
  state.savedMap = loadSavedMap();
  initThemeSwitcher();
  initDialogLightDismiss();
  initTabs();
  wireEvents();
  readStateFromUrl();

  for (const tab of els.tabs) {
    const selected = tab.dataset.category === state.category;
    tab.setAttribute('aria-selected', String(selected));
    tab.toggleAttribute('focusgroupstart', selected);
    tab.tabIndex = selected ? 0 : -1;
  }
  els.resultsPane.setAttribute('aria-labelledby', `tab-${state.category}`);
  if (els.pageLead) {
    els.pageLead.textContent = state.category === 'ram'
      ? 'RAM prices sorted by price-per-GB.'
      : state.category === 'cpu'
        ? 'CPU prices sorted by cpubenchmark.net and Geekbench 6 score.'
        : 'Disk prices sorted by price-per-GB.';
  }

  try {
    await Promise.all([loadCategoryData(state.category), loadAffiliateConfig()]);
    applyAndRender();
    for (const cat of ['storage', 'ram', 'cpu']) {
      if (cat !== state.category) loadCategoryData(cat).catch(() => {});
    }
  } catch (err) {
    els.tableBody.replaceChildren();
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 10;
    td.className = 'empty-cell';
    td.textContent = `Failed to load listings: ${err.message}`;
    tr.append(td);
    els.tableBody.append(tr);
  }
}

boot();
