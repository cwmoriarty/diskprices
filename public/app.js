import {
  buildPeerMedians,
  buildPeerStats,
  calcGpuAiBuild,
  calcRaidBuild,
  calcRamBuild,
  computeMarketBreakdown,
  estimateLocalLlmFit,
  evaluateListingMarket,
  formatDriveKind,
  formatGpuCooling,
  formatGpuForm,
  formatRecordingTech,
  formatTensorGen,
  getCpuMetricValue,
  getGpuBuyerNotes,
  getGpuMetricValue,
  getPeerDiscountPct,
  getStorageBuyerNotes,
} from './planner.mjs';
import {
  DEFAULT_AFFILIATE_CONFIG,
  buildAmazonSpotlightLinks,
  buildRetailerCheckLinks,
  decorateOutboundListingUrl,
  normalizeAffiliateConfig,
} from './affiliate.mjs';
import {
  buildScatterModel,
  getScatterYOptions,
  renderScatterSvg,
} from './scatter.mjs';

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
  { id: 'recertified', label: 'Recert' },
  { id: 'refurbished', label: 'Refurb' },
  { id: 'used', label: 'Used' },
  { id: 'open_box', label: 'Open Box' },
];

const RAM_TYPE_OPTIONS = [
  { id: 'ddr5', label: 'DDR5' },
  { id: 'ddr4', label: 'DDR4' },
  { id: 'ddr3', label: 'DDR3' },
  { id: 'ddr2', label: 'DDR2' },
];

const DEFAULT_INTERFACES = ['SATA', 'SAS', 'NVMe', 'PCIe 5.0', 'PCIe 4.0', 'PCIe 3.0'];
const DEFAULT_RAM_TYPES = ['ddr5', 'ddr4'];
const DEFAULT_CPU_SOCKETS = ['AM5', 'AM4', 'LGA1851', 'LGA1700'];

function setEqualsList(setVal, list) {
  if (!setVal || setVal.size !== list.length) return false;
  for (const item of list) {
    if (!setVal.has(item)) return false;
  }
  return true;
}

const RAM_FF_OPTIONS = [
  { id: 'udimm', label: 'Desktop (UDIMM)' },
  { id: 'sodimm', label: 'Laptop (SO-DIMM)' },
  { id: 'ecc_udimm', label: 'ECC UDIMM' },
  { id: 'rdimm', label: 'Server RDIMM' },
  { id: 'lrdimm', label: 'Server LRDIMM' },
];

const RAM_FF_LABELS = Object.fromEntries(RAM_FF_OPTIONS.map((o) => [o.id, o.label]));
const CONDITION_LABELS = Object.fromEntries(CONDITION_OPTIONS.map((o) => [o.id, o.label]));

const VALUE_COLUMN = {
  key: 'value_pct',
  label: 'Value',
  hint: 'Discount vs peer median — lower is better',
  type: 'number',
  numeric: true,
};

const STORAGE_COLUMNS = [
  { key: 'total_price', label: '$', hint: 'Total $ — lower is better', type: 'number', numeric: true },
  { key: 'price_per_tb', label: '$/TB', hint: '$/TB — lower is better', type: 'number', numeric: true, primary: true },
  VALUE_COLUMN,
  { key: 'capacity_gb', label: 'Capacity', hint: 'Disk capacity — higher is better', type: 'number', numeric: true },
  { key: 'interface', label: 'Interface', type: 'text' },
  { key: 'condition', label: 'Condition', type: 'text' },
  { key: 'retailer_name', label: 'Retailer', type: 'text' },
  { key: 'title', label: 'Product', type: 'text' },
];

const RAM_COLUMNS = [
  { key: 'total_price', label: '$', hint: 'Total $ — lower is better', type: 'number', numeric: true },
  { key: 'price_per_gb', label: '$/GB', hint: '$/GB — lower is better', type: 'number', numeric: true, primary: true },
  VALUE_COLUMN,
  { key: 'capacity_gb', label: 'Capacity', hint: 'Memory capacity — higher is better', type: 'number', numeric: true },
  { key: 'condition', label: 'Condition', type: 'text' },
  { key: 'retailer_name', label: 'Retailer', type: 'text' },
  { key: 'title', label: 'Product', type: 'text' },
];

const STORAGE_CAP_PRESETS = [
  { label: '≥1 TB', min: 1 },
  { label: '≥4 TB', min: 4 },
  { label: '≥8 TB', min: 8 },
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

function formatCpuSocketLabel(sock) {
  if (/^(AM|sTR|SP|TR)/i.test(sock)) return `AMD ${sock}`;
  if (/^LGA/i.test(sock)) return `Intel ${sock}`;
  return sock;
}

function getCpuPrimarySortKey(metric = state.cpuMetric) {
  if (metric === 'gb6_multi') return 'price_per_gb6_1k';
  if (metric === 'gb6_single') return 'price_per_gb6_single_1k';
  return 'price_per_passmark_1k';
}

function getCpuColumns(metric = state.cpuMetric) {
  const primaryCol = metric === 'gb6_multi'
    ? { key: 'price_per_gb6_1k', label: '$/GB', hint: '$ per 1k Geekbench — lower is better', type: 'number', numeric: true, primary: true }
    : metric === 'gb6_single'
      ? { key: 'price_per_gb6_single_1k', label: '$/GB 1T', hint: '$ per 1k Geekbench Single — lower is better', type: 'number', numeric: true, primary: true }
      : { key: 'price_per_passmark_1k', label: '$/PM', hint: '$ per 1k PassMark — lower is better', type: 'number', numeric: true, primary: true };
  const secondaryCol = metric === 'passmark'
    ? { key: 'price_per_gb6_1k', label: '$/GB', hint: '$ per 1k Geekbench — lower is better', type: 'number', numeric: true }
    : { key: 'price_per_passmark_1k', label: '$/PM', hint: '$ per 1k PassMark — lower is better', type: 'number', numeric: true };
  return [
    { key: 'total_price', label: '$', hint: 'Total $ — lower is better', type: 'number', numeric: true },
    primaryCol,
    VALUE_COLUMN,
    secondaryCol,
    { key: 'condition', label: 'Condition', type: 'text' },
    { key: 'retailer_name', label: 'Retailer', type: 'text' },
    { key: 'title', label: 'Product', type: 'text' },
  ];
}

function getGpuPrimarySortKey(metric = state.gpuMetric) {
  if (metric === 'gb6_vulkan') return 'price_per_gb6_vulkan_1k';
  if (metric === 'gb6_opencl') return 'price_per_gb6_opencl_1k';
  if (metric === 'vram') return 'price_per_vram_gb';
  if (metric === 'tflop') return 'price_per_tflop';
  return 'price_per_g3d_1k';
}

function getGpuColumns(metric = state.gpuMetric) {
  const primaryCol = metric === 'gb6_vulkan'
    ? { key: 'price_per_gb6_vulkan_1k', label: '$/Vulkan', hint: '$ per 1k Geekbench Vulkan — lower is better', type: 'number', numeric: true, primary: true }
    : metric === 'gb6_opencl'
      ? { key: 'price_per_gb6_opencl_1k', label: '$/OpenCL', hint: '$ per 1k Geekbench OpenCL — lower is better', type: 'number', numeric: true, primary: true }
      : metric === 'vram'
        ? { key: 'price_per_vram_gb', label: '$/VRAM', hint: '$ per GB VRAM — lower is better', type: 'number', numeric: true, primary: true }
        : metric === 'tflop'
          ? { key: 'price_per_tflop', label: '$/TFLOP', hint: '$ per FP16 TFLOP — lower is better', type: 'number', numeric: true, primary: true }
          : { key: 'price_per_g3d_1k', label: '$/G3D', hint: '$ per 1k PassMark G3D — lower is better', type: 'number', numeric: true, primary: true };
  const secondaryCol = metric === 'vram'
    ? { key: 'price_per_g3d_1k', label: '$/G3D', hint: '$ per 1k PassMark G3D — lower is better', type: 'number', numeric: true }
    : { key: 'price_per_vram_gb', label: '$/VRAM', hint: '$ per GB VRAM — lower is better', type: 'number', numeric: true };
  const tertiaryCol = metric === 'tflop'
    ? { key: 'price_per_g3d_1k', label: '$/G3D', hint: '$ per 1k PassMark G3D — lower is better', type: 'number', numeric: true }
    : { key: 'price_per_tflop', label: '$/TFLOP', hint: '$ per FP16 TFLOP — lower is better', type: 'number', numeric: true };
  return [
    { key: 'total_price', label: '$', hint: 'Total $ — lower is better', type: 'number', numeric: true },
    primaryCol,
    VALUE_COLUMN,
    secondaryCol,
    tertiaryCol,
    { key: 'condition', label: 'Condition', type: 'text' },
    { key: 'retailer_name', label: 'Retailer', type: 'text' },
    { key: 'title', label: 'Product', type: 'text' },
  ];
}

function getActiveColumns() {
  if (state.category === 'ram') return RAM_COLUMNS;
  if (state.category === 'cpu') return getCpuColumns(state.cpuMetric);
  if (state.category === 'gpu') return getGpuColumns(state.gpuMetric);
  return STORAGE_COLUMNS;
}

const GPU_TIER_OPTIONS = [
  { id: 'desktop', label: 'Desktop' },
  { id: 'workstation', label: 'Workstation' },
  { id: 'datacenter', label: 'Datacenter / AI' },
];
const GPU_TIER_LABELS = Object.fromEntries(GPU_TIER_OPTIONS.map((t) => [t.id, t.label]));

const GPU_VRAM_PRESETS = [
  { label: '≥8 GB', min: 8 },
  { label: '≥12 GB', min: 12 },
  { label: '≥16 GB', min: 16 },
  { label: '≥24 GB', min: 24 },
  { label: '≥48 GB', min: 48 },
];

const CPU_CORE_PRESETS = [
  { label: '≥4C', min: 4 },
  { label: '≥8C', min: 8 },
  { label: '≥16C', min: 16 },
  { label: '≥20C', min: 20 },
];

const RAM_CAP_PRESETS = [
  { label: '≥8 GB', min: 8 },
  { label: '≥16 GB', min: 16 },
  { label: '≥32 GB', min: 32 },
  { label: '≥64 GB', min: 64 },
];

const THEME_KEY = 'diskprices_theme_v1';
const SAVED_KEY = 'diskprices_saved_v1';
const INITIAL_ROW_LIMIT = 250;
const ROW_PAGE_STEP = 250;
const RAID_TARGET_PRESETS = [16, 32, 48, 80, 120];
const RAM_TARGET_PRESETS = [32, 64, 128, 256, 512];
const GPU_VRAM_TARGET_PRESETS = [
  { gb: 24, label: '24 GB (30B)' },
  { gb: 48, label: '48 GB (70B Q4)' },
  { gb: 80, label: '80 GB (70B Q8)' },
  { gb: 128, label: '128 GB' },
];
const DRIVE_KIND_OPTIONS = [
  { id: 'enterprise', label: 'Enterprise' },
  { id: 'nas', label: 'NAS' },
  { id: 'surveillance', label: 'Surveillance' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'external', label: 'External' },
  { id: 'white_label', label: 'White-label' },
];
const GRADE_LABELS = {
  great: 'Great deal',
  good: 'Good deal',
  fair: 'Fair',
  high: 'Above median',
  check: 'Check listing',
};
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const CURRENCY_SYMBOL = { USD: '$', GBP: '£', EUR: '€', CAD: 'CA$', AUD: 'A$', JPY: '¥', INR: '₹' };

const state = {
  category: 'storage',
  history: { storage: null, ram: null, cpu: null, gpu: null },
  historyPending: {},
  locale: 'all',
  q: '',
  minCap: '',
  maxCap: '',
  minPrice: '',
  maxPrice: '',
  conditions: new Set(CONDITION_OPTIONS.map((c) => c.id)),
  retailers: null,
  brand: 'all',
  cpuBrands: null,
  gpuBrands: null,
  ifaces: new Set(DEFAULT_INTERFACES),
  driveKind: 'all',
  cmrOnly: false,
  hideArrayPulls: false,
  singleDrivesOnly: false,
  dealsOnly: false,
  dropsOnly: false,
  low30dOnly: false,
  liveOnly: false,
  savedOnly: false,
  reportedIds: new Set(),
  activePreset: null,
  raidLayout: 'raid5',
  raidTargetTb: '',
  raidMaxBays: 0,
  plannerSortCost: true,
  ramTargetGb: '',
  ramMaxSlots: 0,
  ramPlannerSortCost: true,
  gpuTargetVram: '',
  gpuMaxCards: 0,
  gpuPlannerSortCost: true,
  diskTypes: new Set(ALL_DISK_TYPE_IDS),
  ramTypes: new Set(DEFAULT_RAM_TYPES),
  ramFormFactors: new Set(RAM_FF_OPTIONS.map((r) => r.id)),
  ecc: 'all',
  minSpeed: 0,
  kit: 'all',
  cpuMetric: 'passmark',
  cpuBenchOnly: false,
  cpuSockets: new Set(DEFAULT_CPU_SOCKETS),
  gpuMetric: 'g3d',
  gpuBenchOnly: false,
  gpuTensor3Only: false,
  gpuCooling: 'all',
  gpuLowPowerOnly: false,
  gpuPcieOnly: false,
  gpuTiers: new Set(GPU_TIER_OPTIONS.map((t) => t.id)),
  xyYMode: null,
  xyLogX: true,
  xyClipOutliers: true,
  xyHiddenSeries: new Set(),
  xySelectedId: null,
  buyingOptions: new Set(['buy_now', 'best_offer', 'auction']),
  pinned: new Set(),
  expandedIds: new Set(),
  savedMap: {},
  peerMedians: new Map(),
  peerStats: null,
  peerCacheKey: '',
  marketCache: new Map(),
  sidebarCacheKey: '',
  sortKey: 'price_per_tb',
  sortDir: 'ascending',
  visibleLimit: INITIAL_ROW_LIMIT,
  lastSorted: [],
  itemsByCategory: { storage: [], ram: [], cpu: [], gpu: [] },
  sources: [],
  generatedAt: null,
  liveApiAvailable: false,
  edgeSync: false,
  affiliateConfigured: false,
  affiliate: normalizeAffiliateConfig(DEFAULT_AFFILIATE_CONFIG),
};

const CATEGORY_BRANDING = {
  storage: {
    brand: 'diskprices.app',
    lead: 'Disks sorted by $/TB.',
    title: 'diskprices.app — Disk Prices per TB',
    caption: 'Disks sorted by price per TB',
  },
  ram: {
    brand: 'ramprices.app',
    lead: 'RAM sorted by $/GB.',
    title: 'ramprices.app — RAM Prices per GB',
    caption: 'RAM kits sorted by price per GB',
  },
  cpu: {
    brand: 'cpuprices.app',
    lead: 'CPUs sorted by $/PM and $/GB.',
    title: 'cpuprices.app — CPU Prices per PassMark & GB',
    caption: 'CPUs sorted by price per benchmark score',
  },
  gpu: {
    brand: 'diskprices.app / GPUs',
    lead: 'GPUs sorted by $/G3D, $/VRAM, and $/TFLOP.',
    title: 'diskprices.app / GPUs — GPU Prices per G3D & VRAM',
    caption: 'GPUs sorted by price per benchmark score',
  },
};

const els = {
  brandName: document.getElementById('brand-name'),
  mobileBrandName: document.getElementById('mobile-brand-name'),
  mainTitle: document.getElementById('main-title'),
  tabs: [...document.querySelectorAll('#category-tabs [role="tab"]')],
  tabList: document.getElementById('category-tabs'),
  tabStorageCount: document.getElementById('tab-storage-count'),
  tabRamCount: document.getElementById('tab-ram-count'),
  tabCpuCount: document.getElementById('tab-cpu-count'),
  tabGpuCount: document.getElementById('tab-gpu-count'),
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
  dropsOnly: document.getElementById('drops-only'),
  low30dOnly: document.getElementById('low-30d-only'),
  liveOnly: document.getElementById('live-only'),
  liveOnlyRow: document.getElementById('live-only-row'),
  conditionList: document.getElementById('condition-list'),
  retailerList: document.getElementById('retailer-list'),
  brandFilterLabel: document.getElementById('brand-filter-label'),
  brandMiniActions: document.getElementById('brand-mini-actions'),
  brandSelectWrap: document.getElementById('brand-select-wrap'),
  brandSelect: document.getElementById('brand-select'),
  brandCheckList: document.getElementById('brand-check-list'),
  interfaceList: document.getElementById('interface-list'),
  driveKindSelect: document.getElementById('drive-kind-select'),
  cmrOnly: document.getElementById('cmr-only'),
  cmrCount: document.getElementById('cmr-count'),
  hideArrayPulls: document.getElementById('hide-array-pulls'),
  arrayPullCount: document.getElementById('array-pull-count'),
  singleDrivesOnly: document.getElementById('single-drives-only'),
  lotCount: document.getElementById('lot-count'),
  categoryFilterSections: [...document.querySelectorAll('#filters-form [data-cat-filter]')],
  diskTypeGroups: document.getElementById('disk-type-groups'),
  ramTypeList: document.getElementById('ram-type-list'),
  ramFfList: document.getElementById('ram-ff-list'),
  eccSelect: document.getElementById('ecc-select'),
  minSpeedSelect: document.getElementById('min-speed-select'),
  kitSelect: document.getElementById('kit-select'),
  cpuBenchOnly: document.getElementById('cpu-bench-only'),
  cpuBenchCount: document.getElementById('cpu-bench-count'),
  cpuSocketGroups: document.getElementById('cpu-socket-groups'),
  gpuCoolingSelect: document.getElementById('gpu-cooling-select'),
  gpuLowPowerOnly: document.getElementById('gpu-low-power-only'),
  gpuLowPowerCount: document.getElementById('gpu-low-power-count'),
  gpuPcieOnly: document.getElementById('gpu-pcie-only'),
  gpuPcieCount: document.getElementById('gpu-pcie-count'),
  gpuBenchOnly: document.getElementById('gpu-bench-only'),
  gpuBenchCount: document.getElementById('gpu-bench-count'),
  gpuTensor3Only: document.getElementById('gpu-tensor3-only'),
  gpuTensor3Count: document.getElementById('gpu-tensor3-count'),
  gpuTierList: document.getElementById('gpu-tier-list'),
  xyDetails: document.getElementById('xy-details'),
  xySummaryLabel: document.getElementById('xy-summary-label'),
  xyPill: document.getElementById('xy-pill'),
  xyToolbar: document.getElementById('xy-toolbar'),
  xyYPills: document.getElementById('xy-y-pills'),
  xyYSep: document.getElementById('xy-y-sep'),
  xyLogX: document.getElementById('xy-log-x'),
  xyClipOutliers: document.getElementById('xy-clip-outliers'),
  xyLegend: document.getElementById('xy-legend'),
  xyStage: document.getElementById('xy-stage'),
  xySvg: document.getElementById('xy-svg'),
  xyTooltip: document.getElementById('xy-tooltip'),
  xySelectedCard: document.getElementById('xy-selected-card'),
  amazonPicksDetails: document.getElementById('amazon-picks-details'),
  amazonPicksPill: document.getElementById('amazon-picks-pill'),
  amazonPicksGrid: document.getElementById('amazon-picks-grid'),
  extrasStrip: document.querySelector('.extras-strip'),
  buyingOptionGroup: document.getElementById('buying-option-group'),
  buyingOptionList: document.getElementById('buying-option-list'),
  bestDealBanner: document.getElementById('best-deal-banner'),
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
  gpuPlannerControls: document.getElementById('gpu-planner-controls'),
  gpuTargetVram: document.getElementById('gpu-target-vram'),
  gpuMaxCards: document.getElementById('gpu-max-cards'),
  gpuTargetChips: document.getElementById('gpu-target-chips'),
  gpuPlannerSortCost: document.getElementById('gpu-planner-sort-cost'),
  clearGpuPlannerBtn: document.getElementById('clear-gpu-planner-btn'),
  breakdownMenu: document.getElementById('breakdown-menu'),
  breakdownCloseBtn: document.getElementById('breakdown-close-btn'),
  breakdownSummaryLabel: document.getElementById('breakdown-summary-label'),
  breakdownList: document.getElementById('breakdown-list'),
  copyLinkBtn: document.getElementById('copy-link-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  feedsBtn: document.getElementById('feeds-btn'),
  footerFeedsBtn: document.getElementById('footer-feeds-btn'),
  feedsDialog: document.getElementById('feeds-dialog'),
  table: document.getElementById('listings-table'),
  tableCaption: document.getElementById('table-caption'),
  tableHead: document.getElementById('table-head'),
  tableBody: document.getElementById('table-body'),
  shownCount: document.getElementById('shown-count'),
  showAllBtn: document.getElementById('show-all-btn'),
  srStatus: document.getElementById('sr-status'),
  colTooltips: document.getElementById('col-tooltips'),
  sourcesBtn: document.getElementById('sources-btn'),
  rssFeedBtn: document.getElementById('rss-feed-btn'),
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
  if (state.savedOnly) applyAndRender();
}

/* ---------------- URL State Sync (Clean SEO Paths + Query Params) ---------------- */
const CLEAN_PATH_PRESETS = {
  '/storage': { category: 'storage' },
  '/ram': { category: 'ram' },
  '/cpus': { category: 'cpu' },
  '/gpus': { category: 'gpu' },
  '/nas-drives': {
    category: 'storage',
    apply: () => {
      state.diskTypes = new Set(['internal_hdd', 'internal_sas']);
      state.minCap = '12';
      state.cmrOnly = true;
      state.activePreset = 'nas12';
    },
  },
  '/nvme-ssds': {
    category: 'storage',
    apply: () => {
      state.diskTypes = new Set(['m2_nvme']);
    },
  },
  '/ddr5-ram': {
    category: 'ram',
    apply: () => {
      state.ramTypes = new Set(['ddr5']);
    },
  },
  '/server-ram': {
    category: 'ram',
    apply: () => {
      state.ramFormFactors = new Set(['rdimm', 'lrdimm', 'ecc_udimm']);
      state.ecc = 'yes';
      state.activePreset = 'server_ecc';
    },
  },
  '/am5-cpus': {
    category: 'cpu',
    apply: () => {
      state.cpuSockets = new Set(['AM5']);
      state.cpuBenchOnly = true;
      state.activePreset = 'desk_am5';
    },
  },
  '/gaming-gpus': {
    category: 'gpu',
    apply: () => {
      state.gpuTiers = new Set(['desktop']);
      state.gpuBenchOnly = true;
      state.activePreset = 'gpu_desktop';
    },
  },
  '/ai-gpus': {
    category: 'gpu',
    apply: () => {
      state.minCap = '16';
      state.gpuMetric = 'vram';
      state.activePreset = 'gpu_vram16';
    },
  },
  '/low-power-gpus': {
    category: 'gpu',
    apply: () => {
      state.gpuLowPowerOnly = true;
      state.gpuPcieOnly = true;
      state.activePreset = 'gpu_low_power';
    },
  },
};

const PRODUCTION_DOMAIN_CATEGORY = {
  'diskprices.app': 'storage',
  'ramprices.app': 'ram',
  'cpuprices.app': 'cpu',
};

function getHostCategory() {
  const host = (window.location.hostname || '').toLowerCase();
  return PRODUCTION_DOMAIN_CATEGORY[host] || null;
}

function getCategoryExternalUrl(cat) {
  const host = (window.location.hostname || '').toLowerCase();
  if (!(host in PRODUCTION_DOMAIN_CATEGORY)) return null;
  if (cat === 'ram' && host !== 'ramprices.app') return 'https://ramprices.app/';
  if (cat === 'cpu' && host !== 'cpuprices.app') return 'https://cpuprices.app/';
  if (cat === 'storage' && host !== 'diskprices.app') return 'https://diskprices.app/';
  if (cat === 'gpu' && host !== 'diskprices.app') return 'https://diskprices.app/gpus';
  return null;
}

function categoryBasePath(cat) {
  const hostCat = getHostCategory();
  if (hostCat === cat) return '/';
  if (cat === 'ram') return '/ram';
  if (cat === 'cpu') return '/cpus';
  if (cat === 'gpu') return '/gpus';
  return '/';
}

function readStateFromUrl() {
  const cleanPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  const pathSpec = CLEAN_PATH_PRESETS[cleanPath] || null;
  const params = new URLSearchParams(window.location.search);
  const rawCat = (params.get('c') || params.get('category') || '').toLowerCase();
  const normCat = rawCat === 'cpus' ? 'cpu' : rawCat === 'gpus' ? 'gpu' : rawCat;
  const hostCat = getHostCategory();
  const cat = normCat === 'storage' || normCat === 'ram' || normCat === 'cpu' || normCat === 'gpu'
    ? normCat
    : pathSpec?.category || hostCat || 'storage';
  state.category = cat;
  if (pathSpec?.apply) pathSpec.apply();
  state.locale = params.get('locale') || 'all';
  state.q = params.get('q') || '';
  if (params.has('min_cap')) state.minCap = params.get('min_cap') || '';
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
    const rawSockets = params.get('sockets');
    state.cpuSockets = rawSockets === 'all' ? null : new Set(rawSockets.split(',').filter(Boolean));
  }
  const metric = params.get('metric');
  state.cpuMetric = (metric === 'gb6_multi' || metric === 'gb6_single') ? metric : 'passmark';
  if (params.has('bench')) state.cpuBenchOnly = params.get('bench') === '1';
  const gpuMetric = params.get('gpu_metric');
  if (gpuMetric === 'gb6_vulkan' || gpuMetric === 'gb6_opencl' || gpuMetric === 'vram' || gpuMetric === 'tflop' || gpuMetric === 'g3d') {
    state.gpuMetric = gpuMetric;
  }
  if (params.has('gpu_bench')) state.gpuBenchOnly = params.get('gpu_bench') === '1';
  if (params.has('tensor3')) state.gpuTensor3Only = params.get('tensor3') === '1';
  if (params.has('cooling')) state.gpuCooling = params.get('cooling') || 'all';
  if (params.has('low_power')) state.gpuLowPowerOnly = params.get('low_power') === '1';
  if (params.has('pcie_only')) state.gpuPcieOnly = params.get('pcie_only') === '1';
  if (params.has('gpu_tiers')) {
    state.gpuTiers = new Set(params.get('gpu_tiers').split(',').filter(Boolean));
  }
  const rawBrand = params.get('brand') || 'all';
  if (cat === 'cpu') {
    state.brand = 'all';
    state.cpuBrands = rawBrand !== 'all' ? new Set(rawBrand.split(',').filter(Boolean)) : null;
    state.gpuBrands = null;
  } else if (cat === 'gpu') {
    state.brand = 'all';
    state.gpuBrands = rawBrand !== 'all' ? new Set(rawBrand.split(',').filter(Boolean)) : null;
    state.cpuBrands = null;
  } else {
    state.brand = rawBrand;
    state.cpuBrands = null;
    state.gpuBrands = null;
  }
  if (params.has('iface')) {
    const rawIface = params.get('iface');
    state.ifaces = rawIface === 'all' ? null : new Set(rawIface.split(',').filter(Boolean));
  }
  state.driveKind = params.get('kind') || 'all';
  if (params.has('cmr')) state.cmrOnly = params.get('cmr') === '1';
  if (params.has('no_array')) state.hideArrayPulls = params.get('no_array') === '1';
  if (params.has('single')) state.singleDrivesOnly = params.get('single') === '1';
  state.dealsOnly = params.get('deals') === '1';
  state.dropsOnly = params.get('drops') === '1';
  state.low30dOnly = params.get('low30') === '1';
  state.liveOnly = params.get('live') === '1';
  state.savedOnly = params.get('saved') === '1';
  state.raidLayout = params.get('raid') || 'raid5';
  state.raidTargetTb = params.get('usable') || '';
  state.raidMaxBays = Number(params.get('bays') || 0);
  state.ramTargetGb = params.get('ram_target') || '';
  state.ramMaxSlots = Number(params.get('slots') || 0);
  state.gpuTargetVram = params.get('vram_target') || '';
  state.gpuMaxCards = Number(params.get('max_cards') || 0);
  if (els.plannerDetails && ((cat === 'storage' && state.raidTargetTb) || (cat === 'ram' && state.ramTargetGb) || (cat === 'gpu' && state.gpuTargetVram))) {
    els.plannerDetails.open = true;
  }
  if (params.has('ecc')) state.ecc = params.get('ecc') || 'all';
  state.minSpeed = Number(params.get('min_speed') || 0);
  state.kit = params.get('kit') || 'all';

  const defaultSort = cat === 'ram'
    ? 'price_per_gb'
    : cat === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : cat === 'gpu'
        ? getGpuPrimarySortKey(state.gpuMetric)
        : 'price_per_tb';
  const requestedSort = params.get('sort') || defaultSort;
  const validSortKeys = new Set(getActiveColumns().map((c) => c.key));
  state.sortKey = validSortKeys.has(requestedSort) ? requestedSort : defaultSort;
  state.sortDir = params.get('dir') === 'descending' ? 'descending' : 'ascending';
}

function writeStateToUrl() {
  const params = new URLSearchParams();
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
  if (state.category === 'cpu' || state.category === 'gpu') {
    const brandSet = state.category === 'cpu' ? state.cpuBrands : state.gpuBrands;
    if (brandSet !== null) {
      const activeBrands = new Set(getCurrentItems().map((i) => i.brand).filter(Boolean));
      if (brandSet.size !== activeBrands.size) {
        params.set('brand', [...brandSet].join(','));
      }
    }
  } else if (state.brand !== 'all') {
    params.set('brand', state.brand);
  }
  if (state.dealsOnly) params.set('deals', '1');
  if (state.dropsOnly) params.set('drops', '1');
  if (state.low30dOnly) params.set('low30', '1');
  if (state.liveOnly) params.set('live', '1');
  if (state.savedOnly) params.set('saved', '1');
  if (state.category === 'storage') {
    if (state.ifaces === null) {
      params.set('iface', 'all');
    } else if (!setEqualsList(state.ifaces, DEFAULT_INTERFACES)) {
      params.set('iface', [...state.ifaces].join(','));
    }
    if (state.driveKind !== 'all') params.set('kind', state.driveKind);
    if (state.cmrOnly) params.set('cmr', '1');
    if (state.hideArrayPulls) params.set('no_array', '1');
    if (state.singleDrivesOnly) params.set('single', '1');
    if (state.raidTargetTb !== '') {
      params.set('raid', state.raidLayout);
      params.set('usable', state.raidTargetTb);
      if (state.raidMaxBays > 0) params.set('bays', String(state.raidMaxBays));
    }
  } else if (state.category === 'ram' && state.ramTargetGb !== '') {
    params.set('ram_target', state.ramTargetGb);
    if (state.ramMaxSlots > 0) params.set('slots', String(state.ramMaxSlots));
  } else if (state.category === 'gpu' && state.gpuTargetVram !== '') {
    params.set('vram_target', state.gpuTargetVram);
    if (state.gpuMaxCards > 0) params.set('max_cards', String(state.gpuMaxCards));
  }
  if (state.category === 'storage' && state.diskTypes.size !== ALL_DISK_TYPE_IDS.length) {
    params.set('disk_types', [...state.diskTypes].join(','));
  }
  if (state.category === 'ram') {
    if (!setEqualsList(state.ramTypes, DEFAULT_RAM_TYPES)) {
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
    if (state.cpuSockets === null) {
      params.set('sockets', 'all');
    } else if (!setEqualsList(state.cpuSockets, DEFAULT_CPU_SOCKETS)) {
      params.set('sockets', [...state.cpuSockets].join(','));
    }
  }
  if (state.category === 'gpu') {
    if (state.gpuMetric !== 'g3d') params.set('gpu_metric', state.gpuMetric);
    if (state.gpuBenchOnly) params.set('gpu_bench', '1');
    if (state.gpuTensor3Only) params.set('tensor3', '1');
    if (state.gpuCooling !== 'all') params.set('cooling', state.gpuCooling);
    if (state.gpuLowPowerOnly) params.set('low_power', '1');
    if (state.gpuPcieOnly) params.set('pcie_only', '1');
    if (state.gpuTiers.size !== GPU_TIER_OPTIONS.length) {
      params.set('gpu_tiers', [...state.gpuTiers].join(','));
    }
  }

  const defaultSort = state.category === 'ram'
    ? 'price_per_gb'
    : state.category === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : state.category === 'gpu'
        ? getGpuPrimarySortKey(state.gpuMetric)
        : 'price_per_tb';
  if (state.sortKey !== defaultSort) params.set('sort', state.sortKey);
  if (state.sortDir !== 'ascending') params.set('dir', state.sortDir);

  const curPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  const curSpec = CLEAN_PATH_PRESETS[curPath];
  const basePath = curSpec && curSpec.category === state.category && curPath !== '/storage'
    ? curPath
    : categoryBasePath(state.category);
  const query = params.toString();
  const nextUrl = query ? `${basePath}?${query}` : basePath;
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
    state.affiliateConfigured = true;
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
  const gCount = state.itemsByCategory.gpu.length;
  if (sCount > 0 && els.tabStorageCount) els.tabStorageCount.textContent = sCount.toLocaleString();
  if (rCount > 0 && els.tabRamCount) els.tabRamCount.textContent = rCount.toLocaleString();
  if (cCount > 0 && els.tabCpuCount) els.tabCpuCount.textContent = cCount.toLocaleString();
  if (gCount > 0 && els.tabGpuCount) els.tabGpuCount.textContent = gCount.toLocaleString();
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
  if (state.category === 'gpu') {
    const t = Number(state.gpuTargetVram);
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
  if (state.category === 'gpu') {
    return calcGpuAiBuild(item, {
      targetVramGb: state.gpuTargetVram,
      maxCards: state.gpuMaxCards,
      pcieOnly: state.gpuPcieOnly,
    });
  }
  return calcRamBuild(item, {
    targetRamGb: state.ramTargetGb,
    maxSlots: state.ramMaxSlots,
  });
}

function getActivePeerMetric() {
  return state.category === 'gpu' ? state.gpuMetric : state.cpuMetric;
}

function ensurePeerStats() {
  const items = getCurrentItems();
  const activePeerMetric = getActivePeerMetric();
  const key = `${state.category}|${activePeerMetric}|${items.length}|${state.generatedAt || ''}`;
  if (state.peerCacheKey === key && state.peerStats) return;
  state.peerMedians = buildPeerMedians(items, state.category, activePeerMetric);
  state.peerStats = buildPeerStats(items, state.category, activePeerMetric);
  state.peerCacheKey = key;
  state.marketCache = new Map();
}

function getMarketInfo(item) {
  if (!item) return null;
  if (state.marketCache.has(item.id)) return state.marketCache.get(item.id);
  const info = evaluateListingMarket(item, state.category, state.peerStats, getActivePeerMetric());
  state.marketCache.set(item.id, info);
  return info;
}

function getItemSearchHaystack(item) {
  if (item._hay !== undefined) return item._hay;
  const hay = `${item.title || ''} ${item.brand || ''} ${item.sku || ''} ${item.retailer_name || ''} ${item.interface || ''} ${item.ram_type || ''} ${item.cpu_model || ''} ${item.cpu_socket || ''} ${item.gpu_model || ''} ${item.gpu_partner || ''} ${item.vram_type || ''} ${item.gpu_tier || ''} ${item.seller || ''}`.toLowerCase();
  item._hay = hay;
  return hay;
}

/* ---------------- Filtering & External Marketplace Links ---------------- */
function getFilteredItems() {
  const items = getCurrentItems();
  ensurePeerStats();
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
    } else if (state.category === 'gpu') {
      if (minCapGb != null && (!item.vram_gb || item.vram_gb < minCapGb)) return false;
      if (maxCapGb != null && (!item.vram_gb || item.vram_gb > maxCapGb)) return false;
    } else {
      if (minCapGb != null && item.capacity_gb < minCapGb) return false;
      if (maxCapGb != null && item.capacity_gb > maxCapGb) return false;
    }
    if (minPriceVal != null && Number.isFinite(minPriceVal) && item.total_price < minPriceVal) return false;
    if (maxPriceVal != null && Number.isFinite(maxPriceVal) && item.total_price > maxPriceVal) return false;
    if (state.category === 'cpu') {
      if (state.cpuBrands !== null && !state.cpuBrands.has(item.brand)) return false;
    } else if (state.category === 'gpu') {
      if (state.gpuBrands !== null && !state.gpuBrands.has(item.brand)) return false;
    } else if (state.brand !== 'all' && item.brand !== state.brand) {
      return false;
    }
    if (!state.buyingOptions.has(item.buying_option || 'buy_now')) return false;
    if (state.savedOnly && !state.savedMap[item.id]) return false;
    if (state.liveOnly && item.is_snapshot) return false;
    if (state.dropsOnly) {
      const hasPrevDrop = Boolean(item.prev_price && item.prev_price - item.total_price >= 1);
      const has30dDrop = Boolean(item.days_tracked >= 2 && item.high_30d && item.high_30d - item.total_price >= 1);
      if (item.is_snapshot || (!hasPrevDrop && !has30dDrop)) return false;
    }
    if (state.low30dOnly) {
      const is30dLow = Boolean(
        !item.is_snapshot &&
        item.days_tracked >= 2 &&
        Number.isFinite(item.low_30d) &&
        Number.isFinite(item.high_30d) &&
        item.high_30d - item.low_30d >= 1 &&
        item.total_price <= item.low_30d + 0.01
      );
      if (!is30dLow) return false;
    }
    const activeMetric = state.category === 'gpu' ? state.gpuMetric : state.cpuMetric;
    if (state.dealsOnly && getPeerDiscountPct(item, state.category, state.peerMedians, activeMetric) < 12) return false;
    if (plannerOn && !getBuildForItem(item)) return false;

    if (state.category === 'storage') {
      if (!state.diskTypes.has(item.disk_type)) return false;
      if (state.ifaces !== null && !state.ifaces.has(item.interface)) return false;
      if (state.driveKind !== 'all' && item.drive_kind !== state.driveKind) return false;
      if (state.cmrOnly && item.recording_tech !== 'CMR') return false;
      if (state.hideArrayPulls && item.array_pull) return false;
      if (state.singleDrivesOnly && item.drive_count && item.drive_count > 1) return false;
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
    } else if (state.category === 'cpu') {
      if (state.cpuSockets !== null && !state.cpuSockets.has(item.cpu_socket)) return false;
      if (state.cpuBenchOnly) {
        const scoreVal = getCpuMetricValue(item, state.cpuMetric);
        if (!Number.isFinite(scoreVal) || scoreVal <= 0) return false;
      }
    } else {
      if (!state.gpuTiers.has(item.gpu_tier)) return false;
      if (state.gpuCooling !== 'all' && item.gpu_cooling !== state.gpuCooling) return false;
      if (state.gpuLowPowerOnly && (!Number.isFinite(item.gpu_tdp) || item.gpu_tdp <= 0 || item.gpu_tdp > 75)) return false;
      if (state.gpuPcieOnly && item.gpu_form === 'sxm') return false;
      if (state.gpuTensor3Only && (!Number.isFinite(item.tensor_gen) || item.tensor_gen < 3)) return false;
      if (state.gpuBenchOnly) {
        const scoreVal = getGpuMetricValue(item, state.gpuMetric);
        if (!Number.isFinite(scoreVal) || scoreVal <= 0) return false;
      }
    }

    if (qTokens.length > 0) {
      const hay = getItemSearchHaystack(item);
      for (const tok of qTokens) {
        if (!hay.includes(tok)) return false;
      }
    }
    return true;
  });
}

function getListingValuePct(item, marketInfo = null) {
  const activeMetric = getActivePeerMetric();
  const info = marketInfo || getMarketInfo(item);
  if (Number.isFinite(info?.discountPct)) return info.discountPct;
  const fallback = getPeerDiscountPct(item, state.category, state.peerMedians, activeMetric);
  return Number.isFinite(fallback) ? fallback : NaN;
}

function getItemSortVal(item, key) {
  if (key === 'value_pct') {
    const pct = getListingValuePct(item);
    return Number.isFinite(pct) ? -pct : NaN;
  }
  return item[key];
}

function compareItems(a, b, key, dir) {
  const factor = dir === 'ascending' ? 1 : -1;
  const cols = getActiveColumns();
  const col = cols.find((c) => c.key === key) || cols[0];
  const av = getItemSortVal(a, key);
  const bv = getItemSortVal(b, key);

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

/* ---------------- Sidebar Rendering ---------------- */
function makeCheckboxRow({ id, name, value, label, count, checked, dotClass = '', onChange }) {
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

  if (dotClass) {
    const dot = document.createElement('span');
    dot.className = dotClass;
    dot.setAttribute('aria-hidden', 'true');
    left.append(input, dot, span);
  } else {
    left.append(input, span);
  }

  row.append(left);
  return row;
}

function syncInputValue(el, val) {
  if (el && document.activeElement !== el && el.value !== val) {
    el.value = val;
  }
}

function syncCheckboxGroup(container, isCheckedFn) {
  if (!container) return;
  for (const input of container.querySelectorAll('input[type="checkbox"]')) {
    const want = Boolean(isCheckedFn(input.value));
    if (input.checked !== want) input.checked = want;
  }
}

function renderFilterControls() {
  const items = getCurrentItems();
  const sidebarKey = `${state.category}|${state.generatedAt || ''}|${items.length}`;
  const needsRebuild = state.sidebarCacheKey !== sidebarKey;

  syncInputValue(els.searchInput, state.q);
  if (els.localeSelect) els.localeSelect.value = state.locale;
  syncInputValue(els.minCap, state.minCap);
  syncInputValue(els.maxCap, state.maxCap);
  syncInputValue(els.minPrice, state.minPrice);
  syncInputValue(els.maxPrice, state.maxPrice);

  if (els.dropsOnly) els.dropsOnly.checked = state.dropsOnly;
  if (els.low30dOnly) els.low30dOnly.checked = state.low30dOnly;
  const hasSnapshots = items.some((it) => it.is_snapshot);
  if (els.liveOnlyRow) els.liveOnlyRow.hidden = !hasSnapshots;
  if (els.liveOnly) els.liveOnly.checked = state.liveOnly;

  for (const sec of els.categoryFilterSections) {
    sec.hidden = sec.dataset.catFilter !== state.category;
  }

  // Fast path: keep existing sidebar DOM & keyboard focus, just sync checked/selected states
  if (!needsRebuild) {
    for (const btn of els.capPresets.querySelectorAll('button.preset-chip')) {
      btn.classList.toggle('active', String(state.minCap) === String(btn.dataset.minVal));
    }
    syncCheckboxGroup(els.conditionList, (v) => state.conditions.has(v));
    syncCheckboxGroup(els.retailerList, (v) => state.retailers === null || state.retailers.has(v));
    if (state.category === 'cpu') {
      syncCheckboxGroup(els.brandCheckList, (v) => state.cpuBrands === null || state.cpuBrands.has(v));
      if (els.cpuBenchOnly) els.cpuBenchOnly.checked = state.cpuBenchOnly;
      syncCheckboxGroup(els.cpuSocketGroups, (v) => state.cpuSockets === null || state.cpuSockets.has(v));
    } else if (state.category === 'gpu') {
      syncCheckboxGroup(els.brandCheckList, (v) => state.gpuBrands === null || state.gpuBrands.has(v));
      if (els.gpuBenchOnly) els.gpuBenchOnly.checked = state.gpuBenchOnly;
      if (els.gpuTensor3Only) els.gpuTensor3Only.checked = state.gpuTensor3Only;
      if (els.gpuCoolingSelect) els.gpuCoolingSelect.value = state.gpuCooling;
      if (els.gpuLowPowerOnly) els.gpuLowPowerOnly.checked = state.gpuLowPowerOnly;
      if (els.gpuPcieOnly) els.gpuPcieOnly.checked = state.gpuPcieOnly;
      syncCheckboxGroup(els.gpuTierList, (v) => state.gpuTiers.has(v));
    } else if (state.category === 'ram') {
      if (els.brandSelect) els.brandSelect.value = [...els.brandSelect.options].some((o) => o.value === state.brand) ? state.brand : 'all';
      syncCheckboxGroup(els.ramTypeList, (v) => state.ramTypes.has(v));
      syncCheckboxGroup(els.ramFfList, (v) => state.ramFormFactors.has(v));
      if (els.eccSelect) els.eccSelect.value = state.ecc;
      if (els.minSpeedSelect) els.minSpeedSelect.value = String(state.minSpeed);
      if (els.kitSelect) els.kitSelect.value = state.kit;
    } else {
      if (els.brandSelect) els.brandSelect.value = [...els.brandSelect.options].some((o) => o.value === state.brand) ? state.brand : 'all';
      syncCheckboxGroup(els.interfaceList, (v) => state.ifaces === null || state.ifaces.has(v));
      if (els.driveKindSelect) els.driveKindSelect.value = [...els.driveKindSelect.options].some((o) => o.value === state.driveKind) ? state.driveKind : 'all';
      if (els.cmrOnly) els.cmrOnly.checked = state.cmrOnly;
      if (els.hideArrayPulls) els.hideArrayPulls.checked = state.hideArrayPulls;
      if (els.singleDrivesOnly) els.singleDrivesOnly.checked = state.singleDrivesOnly;
      syncCheckboxGroup(els.diskTypeGroups, (v) => state.diskTypes.has(v));
    }
    syncCheckboxGroup(els.buyingOptionList, (v) => state.buyingOptions.has(v));
    return;
  }

  state.sidebarCacheKey = sidebarKey;

  if (state.category === 'cpu') {
    els.capFilterLabel.textContent = 'Cores';
  } else if (state.category === 'gpu') {
    els.capFilterLabel.textContent = 'VRAM (GB)';
  } else {
    els.capFilterLabel.innerHTML = `Capacity (<span id="cap-unit-label">${state.category === 'storage' ? 'TB' : 'GB'}</span>)`;
  }

  const presets = state.category === 'storage'
    ? STORAGE_CAP_PRESETS
    : state.category === 'ram'
      ? RAM_CAP_PRESETS
      : state.category === 'gpu'
        ? GPU_VRAM_PRESETS
        : CPU_CORE_PRESETS;
  els.capPresets.replaceChildren(
    ...presets.map((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.minVal = String(p.min);
      btn.className = 'preset-chip' + (String(state.minCap) === String(p.min) ? ' active' : '');
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        state.minCap = String(state.minCap) === String(p.min) ? '' : String(p.min);
        els.minCap.value = state.minCap;
        state.visibleLimit = INITIAL_ROW_LIMIT;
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
        dotClass: `cond-dot cond-${c.id}`,
        onChange: (checked) => {
          if (checked) state.conditions.add(c.id);
          else state.conditions.delete(c.id);
          state.visibleLimit = INITIAL_ROW_LIMIT;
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
          state.visibleLimit = INITIAL_ROW_LIMIT;
          applyAndRender();
        },
      })
    )
  );

  // Brand filter (checkboxes for CPU & GPU, dropdown for Storage / RAM)
  const brandCounts = new Map();
  for (const item of items) {
    if (item.brand) brandCounts.set(item.brand, (brandCounts.get(item.brand) || 0) + 1);
  }
  const sortedBrands = [...brandCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const useBrandChecks = state.category === 'cpu' || state.category === 'gpu';
  if (els.brandFilterLabel) {
    els.brandFilterLabel.textContent = state.category === 'cpu' ? 'Platform' : 'Brand';
  }
  els.brandSelectWrap.hidden = useBrandChecks;
  els.brandCheckList.hidden = !useBrandChecks;
  els.brandMiniActions.hidden = !useBrandChecks;

  if (useBrandChecks) {
    const allBrandNames = sortedBrands.map(([b]) => b);
    const brandStateKey = state.category === 'cpu' ? 'cpuBrands' : 'gpuBrands';
    els.brandCheckList.replaceChildren(
      ...sortedBrands.map(([b, cnt]) =>
        makeCheckboxRow({
          id: `brand-${b.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: 'brand',
          value: b,
          label: b,
          count: cnt,
          checked: state[brandStateKey] === null || state[brandStateKey].has(b),
          onChange: (checked) => {
            if (state[brandStateKey] === null) {
              state[brandStateKey] = new Set(allBrandNames);
            }
            if (checked) state[brandStateKey].add(b);
            else state[brandStateKey].delete(b);
            state.visibleLimit = INITIAL_ROW_LIMIT;
            applyAndRender();
          },
        })
      )
    );
  } else {
    const brandOptions = [new Option('All brands', 'all')];
    for (const [b] of sortedBrands) {
      brandOptions.push(new Option(b, b));
    }
    els.brandSelect.replaceChildren(...brandOptions);
    els.brandSelect.value = brandCounts.has(state.brand) ? state.brand : 'all';
  }

  for (const sec of els.categoryFilterSections) {
    sec.hidden = sec.dataset.catFilter !== state.category;
  }

  if (state.category === 'storage') {
    const ifaceCounts = new Map();
    const kindCounts = new Map();
    let cmrTotal = 0;
    let arrayPullTotal = 0;
    let singleTotal = 0;
    for (const item of items) {
      if (item.interface) ifaceCounts.set(item.interface, (ifaceCounts.get(item.interface) || 0) + 1);
      if (item.drive_kind) kindCounts.set(item.drive_kind, (kindCounts.get(item.drive_kind) || 0) + 1);
      if (item.recording_tech === 'CMR') cmrTotal++;
      if (item.array_pull) arrayPullTotal++;
      if (!item.drive_count || item.drive_count <= 1) singleTotal++;
    }
    const activeIfaces = [...ifaceCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (els.interfaceList) {
      els.interfaceList.replaceChildren(
        ...activeIfaces.map(([ifName, count]) =>
          makeCheckboxRow({
            id: `iface-${ifName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
            name: 'interface',
            value: ifName,
            label: ifName,
            count,
            checked: state.ifaces === null || state.ifaces.has(ifName),
            onChange: (checked) => {
              if (state.ifaces === null) {
                state.ifaces = new Set(activeIfaces.map(([n]) => n));
              }
              if (checked) state.ifaces.add(ifName);
              else state.ifaces.delete(ifName);
              state.visibleLimit = INITIAL_ROW_LIMIT;
              applyAndRender();
            },
          })
        )
      );
    }

    if (els.driveKindSelect) {
      const kindOptions = [new Option('Kind: Any', 'all')];
      for (const opt of DRIVE_KIND_OPTIONS) {
        const cnt = kindCounts.get(opt.id) || 0;
        if (cnt > 0 || state.driveKind === opt.id) {
          kindOptions.push(new Option(opt.label, opt.id));
        }
      }
      els.driveKindSelect.replaceChildren(...kindOptions);
      els.driveKindSelect.value = kindCounts.has(state.driveKind) ? state.driveKind : 'all';
    }

    if (els.cmrOnly) els.cmrOnly.checked = state.cmrOnly;
    if (els.cmrCount) els.cmrCount.textContent = String(cmrTotal);
    if (els.hideArrayPulls) els.hideArrayPulls.checked = state.hideArrayPulls;
    if (els.arrayPullCount) els.arrayPullCount.textContent = String(items.length - arrayPullTotal);
    if (els.singleDrivesOnly) els.singleDrivesOnly.checked = state.singleDrivesOnly;
    if (els.lotCount) els.lotCount.textContent = String(singleTotal);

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
        state.visibleLimit = INITIAL_ROW_LIMIT;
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
              state.visibleLimit = INITIAL_ROW_LIMIT;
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
            state.visibleLimit = INITIAL_ROW_LIMIT;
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
            state.visibleLimit = INITIAL_ROW_LIMIT;
            applyAndRender();
          },
        })
      )
    );
    els.eccSelect.value = state.ecc;
    els.minSpeedSelect.value = String(state.minSpeed);
    els.kitSelect.value = state.kit;
  } else if (state.category === 'cpu') {
    if (els.cpuBenchOnly) els.cpuBenchOnly.checked = state.cpuBenchOnly;
    let benchCount = 0;
    const sockCounts = new Map();
    for (const item of items) {
      const mVal = getCpuMetricValue(item, state.cpuMetric);
      if (Number.isFinite(mVal) && mVal > 0) benchCount++;
      if (item.cpu_socket) sockCounts.set(item.cpu_socket, (sockCounts.get(item.cpu_socket) || 0) + 1);
    }
    if (els.cpuBenchCount) els.cpuBenchCount.textContent = String(benchCount);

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
        state.visibleLimit = INITIAL_ROW_LIMIT;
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
            label: formatCpuSocketLabel(sock),
            count: sockCounts.get(sock) || 0,
            checked: state.cpuSockets === null || state.cpuSockets.has(sock),
            onChange: (checked) => {
              if (state.cpuSockets === null) {
                state.cpuSockets = new Set(allPresentSockets);
              }
              if (checked) state.cpuSockets.add(sock);
              else state.cpuSockets.delete(sock);
              state.visibleLimit = INITIAL_ROW_LIMIT;
              applyAndRender();
            },
          })
        );
      }
      frag.append(list);
    }
    els.cpuSocketGroups.replaceChildren(frag);
  } else {
    if (els.gpuBenchOnly) els.gpuBenchOnly.checked = state.gpuBenchOnly;
    if (els.gpuTensor3Only) els.gpuTensor3Only.checked = state.gpuTensor3Only;
    if (els.gpuCoolingSelect) els.gpuCoolingSelect.value = state.gpuCooling;
    if (els.gpuLowPowerOnly) els.gpuLowPowerOnly.checked = state.gpuLowPowerOnly;
    if (els.gpuPcieOnly) els.gpuPcieOnly.checked = state.gpuPcieOnly;
    let benchCount = 0;
    let tensor3Count = 0;
    let lowPowerCount = 0;
    let pcieCount = 0;
    const tierCounts = new Map();
    for (const item of items) {
      const mVal = getGpuMetricValue(item, state.gpuMetric);
      if (Number.isFinite(mVal) && mVal > 0) benchCount++;
      if (Number.isFinite(item.tensor_gen) && item.tensor_gen >= 3) tensor3Count++;
      if (Number.isFinite(item.gpu_tdp) && item.gpu_tdp > 0 && item.gpu_tdp <= 75) lowPowerCount++;
      if (item.gpu_form !== 'sxm') pcieCount++;
      if (item.gpu_tier) tierCounts.set(item.gpu_tier, (tierCounts.get(item.gpu_tier) || 0) + 1);
    }
    if (els.gpuBenchCount) els.gpuBenchCount.textContent = String(benchCount);
    if (els.gpuTensor3Count) els.gpuTensor3Count.textContent = String(tensor3Count);
    if (els.gpuLowPowerCount) els.gpuLowPowerCount.textContent = String(lowPowerCount);
    if (els.gpuPcieCount) els.gpuPcieCount.textContent = String(pcieCount);
    els.gpuTierList.replaceChildren(
      ...GPU_TIER_OPTIONS.map((t) =>
        makeCheckboxRow({
          id: `gtier-${t.id}`,
          name: 'gpu_tier',
          value: t.id,
          label: t.label,
          count: tierCounts.get(t.id) || 0,
          checked: state.gpuTiers.has(t.id),
          onChange: (checked) => {
            if (checked) state.gpuTiers.add(t.id);
            else state.gpuTiers.delete(t.id);
            state.visibleLimit = INITIAL_ROW_LIMIT;
            applyAndRender();
          },
        })
      )
    );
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
            state.visibleLimit = INITIAL_ROW_LIMIT;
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
  state.cpuBrands = null;
  state.gpuBrands = null;
  state.ifaces = new Set(DEFAULT_INTERFACES);
  state.driveKind = 'all';
  state.cmrOnly = false;
  state.hideArrayPulls = false;
  state.singleDrivesOnly = false;
  state.dealsOnly = false;
  state.dropsOnly = false;
  state.low30dOnly = false;
  state.liveOnly = false;
  state.savedOnly = false;
  state.activePreset = null;
  state.diskTypes = new Set(ALL_DISK_TYPE_IDS);
  state.ramTypes = new Set(DEFAULT_RAM_TYPES);
  state.ramFormFactors = new Set(RAM_FF_OPTIONS.map((r) => r.id));
  state.ecc = 'all';
  state.minSpeed = 0;
  state.kit = 'all';
  state.cpuSockets = new Set(DEFAULT_CPU_SOCKETS);
  state.cpuBenchOnly = false;
  state.gpuTiers = new Set(GPU_TIER_OPTIONS.map((t) => t.id));
  state.gpuBenchOnly = false;
  state.gpuTensor3Only = false;
  state.gpuCooling = 'all';
  state.gpuLowPowerOnly = false;
  state.gpuPcieOnly = false;
  state.buyingOptions = new Set(['buy_now', 'best_offer', 'auction']);
}

function renderPlannerControls() {
  if (!els.plannerDetails) return;
  const hidePlanner = state.category === 'cpu';
  els.plannerDetails.hidden = hidePlanner;
  els.extrasStrip?.classList.toggle('is-single', hidePlanner);
  if (hidePlanner) return;

  const isStorage = state.category === 'storage';
  const isRam = state.category === 'ram';
  const isGpu = state.category === 'gpu';
  els.plannerSummaryLabel.textContent = isStorage
    ? 'RAID Planner'
    : isGpu
      ? 'AI VRAM Planner'
      : 'RAM Planner';
  els.raidPlannerControls.hidden = !isStorage;
  els.ramPlannerControls.hidden = !isRam;
  if (els.gpuPlannerControls) els.gpuPlannerControls.hidden = !isGpu;

  const active = isPlannerActive();
  els.plannerBadge.hidden = !active;
  if (active) {
    els.plannerBadge.textContent = isStorage
      ? `${state.raidLayout.toUpperCase()} · ${state.raidTargetTb} TB`
      : isGpu
        ? `${state.gpuTargetVram} GB VRAM${state.gpuMaxCards > 0 ? ` · ≤${state.gpuMaxCards} GPUs` : ''}`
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
          state.visibleLimit = INITIAL_ROW_LIMIT;
          applyAndRender();
        });
        return btn;
      })
    );
  } else if (isGpu && els.gpuPlannerControls) {
    els.gpuTargetVram.value = state.gpuTargetVram;
    els.gpuMaxCards.value = String(state.gpuMaxCards);
    els.gpuPlannerSortCost.checked = state.gpuPlannerSortCost;
    els.gpuTargetChips.replaceChildren(
      ...GPU_VRAM_TARGET_PRESETS.map((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-chip' + (String(state.gpuTargetVram) === String(p.gb) ? ' active' : '');
        btn.textContent = p.label;
        btn.addEventListener('click', () => {
          state.gpuTargetVram = String(state.gpuTargetVram) === String(p.gb) ? '' : String(p.gb);
          state.visibleLimit = INITIAL_ROW_LIMIT;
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
          state.visibleLimit = INITIAL_ROW_LIMIT;
          applyAndRender();
        });
        return btn;
      })
    );
  }
}

function renderPriceBreakdown() {
  if (!els.breakdownList) return;
  const items = getCurrentItems();
  const isStorage = state.category === 'storage';
  const isCpu = state.category === 'cpu';
  const isGpu = state.category === 'gpu';
  if (els.breakdownSummaryLabel) {
    els.breakdownSummaryLabel.textContent = isStorage
      ? 'Value by Type'
      : isCpu
        ? 'Value by Socket'
        : isGpu
          ? 'Value by VRAM'
          : 'Value by Generation';
  }
  const activeMetric = isGpu ? state.gpuMetric : state.cpuMetric;
  let rows;
  if (isGpu) {
    const groups = new Map();
    for (const item of items) {
      const gb = Number(item.capacity_gb);
      if (!Number.isFinite(gb) || gb <= 0) continue;
      const key = String(Math.round(gb));
      const metric = getGpuMetricValue(item, activeMetric);
      if (!Number.isFinite(metric) || metric <= 0 || metric >= 99999) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(metric);
    }
    rows = [...groups.entries()]
      .map(([key, vals]) => {
        vals.sort((a, b) => a - b);
        const mid = Math.floor(vals.length / 2);
        const median = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
        return { key, label: `${key} GB`, count: vals.length, min: vals[0], median };
      })
      .sort((a, b) => Number(a.key) - Number(b.key))
      .slice(0, 12);
  } else {
    const labels = isStorage
      ? DISK_TYPE_LABELS
      : isCpu
        ? Object.fromEntries(ALL_CPU_SOCKETS.map((s) => [s, formatCpuSocketLabel(s)]))
        : Object.fromEntries(RAM_TYPE_OPTIONS.map((r) => [r.id, r.label]));
    rows = computeMarketBreakdown(items, state.category, labels, activeMetric).slice(0, 10);
  }
  if (rows.length === 0) {
    els.breakdownList.replaceChildren();
    return;
  }

  const maxMetric = Math.max(...rows.map((r) => r.median || r.min || 1));
  const unit = isStorage
    ? '/TB'
    : isCpu
      ? (state.cpuMetric === 'gb6_multi' ? '/GB' : state.cpuMetric === 'gb6_single' ? '/GB 1T' : '/PM')
      : isGpu
        ? (state.gpuMetric === 'vram' ? '/VRAM' : state.gpuMetric === 'gb6_vulkan' ? '/Vulkan' : state.gpuMetric === 'gb6_opencl' ? '/OpenCL' : '/G3D')
        : '/GB';

  els.breakdownList.replaceChildren(
    ...rows.map((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = isStorage
        ? (state.diskTypes.size === 1 && state.diskTypes.has(r.key))
        : isCpu
          ? (state.cpuSockets !== null && state.cpuSockets.size === 1 && state.cpuSockets.has(r.key))
          : isGpu
            ? (String(state.minCap) === r.key && String(state.maxCap) === r.key)
            : (state.ramTypes.size === 1 && state.ramTypes.has(r.key));
      btn.className = 'breakdown-row' + (isSelected ? ' is-selected' : '');
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.title = `Filter to ${r.label}`;

      const label = document.createElement('span');
      label.className = 'breakdown-label';
      label.textContent = r.label;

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
        } else if (isGpu) {
          state.minCap = isSelected ? '' : r.key;
          state.maxCap = isSelected ? '' : r.key;
        } else {
          state.ramTypes = isSelected ? new Set(RAM_TYPE_OPTIONS.map((x) => x.id)) : new Set([r.key]);
        }
        state.activePreset = null;
        state.visibleLimit = INITIAL_ROW_LIMIT;
        if (els.breakdownMenu) els.breakdownMenu.hidden = true;
        applyAndRender();
      });
      return btn;
    })
  );
}

/* ---------------- Table Rendering & In-Place Sorting ---------------- */
function renderTableHeader() {
  const cols = getActiveColumns();
  els.tableCaption.textContent = (CATEGORY_BRANDING[state.category] || CATEGORY_BRANDING.storage).caption;

  const tr = document.createElement('tr');
  // Non-sortable expand chevron column (plain <th>, no button, per sortable-table guidance)
  const thExp = document.createElement('th');
  thExp.scope = 'col';
  thExp.className = 'expand-cell';
  const srExp = document.createElement('span');
  srExp.className = 'visually-hidden';
  srExp.textContent = 'Details';
  thExp.append(srExp);
  tr.append(thExp);

  const tipNodes = [];
  const supportsPopover = 'popover' in HTMLElement.prototype;
  const supportsInterest = 'interestForElement' in HTMLButtonElement.prototype;
  const supportsAnchorArea = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-start');

  const closeAllColTooltips = (exceptEl = null) => {
    if (!els.colTooltips) return;
    for (const tip of els.colTooltips.querySelectorAll('.col-tooltip')) {
      if (tip === exceptEl) continue;
      try {
        if (tip.matches(':popover-open')) tip.hidePopover();
      } catch {}
    }
  };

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

    if (col.hint) {
      label.className = 'col-label-hint';
      if (supportsPopover && els.colTooltips) {
        const tipId = `col-tip-${col.key}`;
        const tip = document.createElement('div');
        tip.id = tipId;
        tip.className = 'col-tooltip';
        tip.setAttribute('popover', 'hint');
        tip.setAttribute('role', 'tooltip');
        tip.textContent = col.hint;
        tipNodes.push(tip);

        btn.setAttribute('interestfor', tipId);
        btn.setAttribute('aria-describedby', tipId);

        if (!supportsInterest) {
          let hideTimer = null;
          const cancelHide = () => {
            if (hideTimer) {
              clearTimeout(hideTimer);
              hideTimer = null;
            }
          };
          const showTip = () => {
            cancelHide();
            closeAllColTooltips(tip);
            try {
              tip.showPopover({ source: btn });
            } catch {
              try { tip.showPopover(); } catch {}
            }
            if (!supportsAnchorArea) {
              tip.classList.add('is-pos-fallback');
              const br = btn.getBoundingClientRect();
              const trRect = tip.getBoundingClientRect();
              const left = Math.max(8, Math.min(window.innerWidth - trRect.width - 8, br.left + (br.width - trRect.width) / 2));
              const top = br.top - trRect.height - 6 >= 8 ? br.top - trRect.height - 6 : br.bottom + 6;
              tip.style.left = `${Math.round(left)}px`;
              tip.style.top = `${Math.round(top)}px`;
            }
          };
          const scheduleHide = () => {
            cancelHide();
            hideTimer = setTimeout(() => {
              try {
                if (tip.matches(':popover-open')) tip.hidePopover();
              } catch {}
            }, 120);
          };
          btn.addEventListener('pointerenter', showTip);
          btn.addEventListener('focus', showTip);
          btn.addEventListener('pointerleave', scheduleHide);
          btn.addEventListener('blur', scheduleHide);
          tip.addEventListener('pointerenter', cancelHide);
          tip.addEventListener('pointerleave', scheduleHide);
        }
      } else {
        btn.title = col.hint;
      }
    }

    const icon = document.createElement('span');
    icon.className = 'sort-icon';
    icon.setAttribute('aria-hidden', 'true');

    btn.append(label, icon);
    th.append(btn);
    tr.append(th);
  }
  els.tableHead.replaceChildren(tr);
  if (els.colTooltips) {
    els.colTooltips.replaceChildren(...tipNodes);
  }

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    for (const button of els.tableHead.querySelectorAll('button[command="--sort"]')) {
      button.addEventListener('click', () => handleSortButton(button));
    }
  }
}

function detailRowDomId(itemId) {
  return `detail-${String(itemId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

function makeChevronIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'expand-chevron');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', '9 18 15 12 9 6');
  svg.append(poly);
  return svg;
}

function makePlaceholderSvg(category) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '46');
  svg.setAttribute('height', '46');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.4');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const el = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  if (category === 'ram') {
    svg.append(
      el('rect', { x: '2', y: '6', width: '20', height: '10', rx: '1.5' }),
      el('rect', { x: '5', y: '9', width: '3', height: '4', rx: '0.5' }),
      el('rect', { x: '10.5', y: '9', width: '3', height: '4', rx: '0.5' }),
      el('rect', { x: '16', y: '9', width: '3', height: '4', rx: '0.5' }),
      el('line', { x1: '5', y1: '16', x2: '5', y2: '19' }),
      el('line', { x1: '9', y1: '16', x2: '9', y2: '19' }),
      el('line', { x1: '15', y1: '16', x2: '15', y2: '19' }),
      el('line', { x1: '19', y1: '16', x2: '19', y2: '19' })
    );
  } else if (category === 'cpu') {
    svg.append(
      el('rect', { x: '6', y: '6', width: '12', height: '12', rx: '2' }),
      el('rect', { x: '9.5', y: '9.5', width: '5', height: '5', rx: '0.5' }),
      el('line', { x1: '9', y1: '2', x2: '9', y2: '6' }),
      el('line', { x1: '15', y1: '2', x2: '15', y2: '6' }),
      el('line', { x1: '9', y1: '18', x2: '9', y2: '22' }),
      el('line', { x1: '15', y1: '18', x2: '15', y2: '22' }),
      el('line', { x1: '2', y1: '9', x2: '6', y2: '9' }),
      el('line', { x1: '2', y1: '15', x2: '6', y2: '15' }),
      el('line', { x1: '18', y1: '9', x2: '22', y2: '9' }),
      el('line', { x1: '18', y1: '15', x2: '22', y2: '15' })
    );
  } else if (category === 'gpu') {
    svg.append(
      el('rect', { x: '2', y: '6', width: '20', height: '11', rx: '2' }),
      el('circle', { cx: '8.5', cy: '11.5', r: '3' }),
      el('circle', { cx: '16', cy: '11.5', r: '3' }),
      el('line', { x1: '6', y1: '17', x2: '6', y2: '20' }),
      el('line', { x1: '11', y1: '17', x2: '11', y2: '20' })
    );
  } else {
    svg.append(
      el('rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }),
      el('line', { x1: '3', y1: '14', x2: '21', y2: '14' }),
      el('circle', { cx: '7', cy: '17', r: '1' }),
      el('circle', { cx: '10.5', cy: '17', r: '1' })
    );
  }
  return svg;
}

function renderRowMarkers(container, itemId) {
  container.replaceChildren();
  const isSaved = Boolean(state.savedMap[itemId]);
  const isPinned = state.pinned.has(itemId);
  if (isSaved) {
    const star = document.createElement('span');
    star.className = 'row-marker-star';
    star.title = 'Saved to watchlist';
    star.setAttribute('aria-label', 'Saved');
    star.textContent = '★';
    container.append(star);
  }
  if (isPinned) {
    const pin = document.createElement('span');
    pin.className = 'row-marker-pin';
    pin.textContent = 'Pinned';
    container.append(pin);
  }
  container.hidden = !isSaved && !isPinned;
}

function syncRowMarkers(itemId) {
  const row = els.tableBody.querySelector(`tr.item-row[data-id="${CSS.escape(itemId)}"]`);
  if (!row) return;
  const markers = row.querySelector('.row-markers');
  if (markers) renderRowMarkers(markers, itemId);
}

function buildDetailSpecs(item, category) {
  const raw = [];
  const add = (label, value) => {
    if (value !== null && value !== undefined && value !== '' && value !== '—') {
      raw.push([label, String(value)]);
    }
  };
  const priceText = item.shipping > 0
    ? `${fmtMoney(item.total_price, item.currency, 2)} (incl. ${fmtMoney(item.shipping, item.currency, 2)} ship)`
    : fmtMoney(item.total_price, item.currency, 2);
  const sellerText = item.seller
    ? (item.seller_rating ? `${item.seller} (${item.seller_rating}%)` : item.seller)
    : '';
  const formatText = item.buying_option === 'auction'
    ? 'Auction'
    : item.buying_option === 'best_offer'
      ? 'Best Offer'
      : '';

  if (category === 'storage') {
    add('$/TB', fmtMoney(item.price_per_tb, item.currency, 2));
    add('$/GB', fmtMoney(item.price_per_gb, item.currency, 3));
    add('$', priceText);
    if (item.drive_count && item.drive_count > 1 && Number.isFinite(item.price_per_drive)) {
      add('Per drive', `${fmtMoney(item.price_per_drive, item.currency, 2)} (${item.drive_count}× lot)`);
    }
    add('Capacity', fmtStorageCap(item.capacity_gb));
    add('Drive type', DISK_TYPE_LABELS[item.disk_type] || item.disk_type);
    add('Drive kind', formatDriveKind(item.drive_kind));
    add('Form factor', item.form_factor);
    add('Tech / Bus', item.interface ? `${item.technology} · ${item.interface}` : item.technology);
    add('Recording', formatRecordingTech(item.recording_tech));
    add('RPM', item.rpm ? `${item.rpm.toLocaleString()} RPM` : '');
    if (item.helium) add('Helium', 'Yes');
    if (item.workload_tbyr) add('Workload', `${item.workload_tbyr} TB/yr`);
    add('Warranty', item.warranty);
    add('Brand', item.brand);
    add('Condition', CONDITION_LABELS[item.condition] || item.condition);
    add('Retailer', item.retailer_name);
    add('Seller', sellerText);
    add('Format', formatText);
    add('SKU', item.sku);
  } else if (category === 'ram') {
    add('$/GB', fmtMoney(item.price_per_gb, item.currency, 2));
    add('$', priceText);
    add('Capacity', fmtRamCap(item.capacity_gb));
    add('Kit', item.kit_label);
    add('Generation', (item.ram_type || '').toUpperCase());
    add('Speed', item.speed_mts ? `${item.speed_mts} MT/s${item.cas_latency ? ` · CL${item.cas_latency}` : ''}` : '');
    add('Form factor', RAM_FF_LABELS[item.ram_form_factor] || item.ram_form_factor);
    add('ECC', item.ecc ? 'Yes (ECC)' : 'Non-ECC');
    add('Warranty', item.warranty);
    add('Brand', item.brand);
    add('Condition', CONDITION_LABELS[item.condition] || item.condition);
    add('Retailer', item.retailer_name);
    add('Seller', sellerText);
    add('Format', formatText);
    add('SKU', item.sku);
  } else if (category === 'cpu') {
    add('$/PM', Number.isFinite(item.price_per_passmark_1k) ? fmtMoney(item.price_per_passmark_1k, item.currency, 2) : '');
    add('$/GB', Number.isFinite(item.price_per_gb6_1k) ? fmtMoney(item.price_per_gb6_1k, item.currency, 2) : '');
    add('$/GB 1T', Number.isFinite(item.price_per_gb6_single_1k) ? fmtMoney(item.price_per_gb6_single_1k, item.currency, 2) : '');
    add('$', priceText);
    add('PassMark', item.passmark_score
      ? (item.passmark_single ? `${item.passmark_score.toLocaleString()} (1T ${item.passmark_single.toLocaleString()})` : item.passmark_score.toLocaleString())
      : '');
    add('GB Multi', item.gb6_multi ? item.gb6_multi.toLocaleString() : '');
    add('GB Single', item.gb6_single ? item.gb6_single.toLocaleString() : '');
    add('Cores', item.cpu_cores ? (item.cpu_threads ? `${item.cpu_cores}C / ${item.cpu_threads}T` : `${item.cpu_cores}C`) : '');
    add('$/Core', Number.isFinite(item.price_per_core) ? fmtMoney(item.price_per_core, item.currency, 2) : '');
    add('Socket', item.cpu_socket);
    add('Base clock', item.cpu_base_ghz ? `${item.cpu_base_ghz} GHz` : '');
    add('TDP', item.cpu_tdp ? `${item.cpu_tdp}W` : '');
    add('Brand', item.brand);
    add('Condition', CONDITION_LABELS[item.condition] || item.condition);
    add('Retailer', item.retailer_name);
    add('Seller', sellerText);
    add('Format', formatText);
    add('SKU', item.sku);
  } else {
    add('$/G3D', Number.isFinite(item.price_per_g3d_1k) ? fmtMoney(item.price_per_g3d_1k, item.currency, 2) : '');
    add('$/VRAM', Number.isFinite(item.price_per_vram_gb) ? fmtMoney(item.price_per_vram_gb, item.currency, 2) : '');
    add('$/TFLOP', Number.isFinite(item.price_per_tflop) ? fmtMoney(item.price_per_tflop, item.currency, 2) : '');
    add('$', priceText);
    add('VRAM', item.vram_gb ? `${item.vram_gb} GB${item.vram_type ? ` ${item.vram_type}` : ''}` : '');
    add('FP16', Number.isFinite(item.fp16_tflops) ? `${item.fp16_tflops} TFLOPS` : '');
    add('Bandwidth', Number.isFinite(item.vram_bw_gbs) ? `${item.vram_bw_gbs.toLocaleString()} GB/s` : '');
    add('Est. LLM speed', Number.isFinite(item.est_tok_s) ? `~${item.est_tok_s} tok/s (8B Q4)` : '');
    add('Tensor cores', formatTensorGen(item.tensor_gen));
    add('Local LLM fit', estimateLocalLlmFit(item.vram_gb));
    if (item.cards_for_70b && item.cards_for_70b > 0) {
      const est70b = fmtMoney(item.cards_for_70b * item.total_price, item.currency, 0);
      add('Cards for 70B', `${item.cards_for_70b}× (~${est70b})`);
    }
    add('Cooling', formatGpuCooling(item.gpu_cooling));
    add('Form factor', formatGpuForm(item.gpu_form));
    add('PassMark G3D', item.g3d_score ? item.g3d_score.toLocaleString() : '');
    add('GB Vulkan', item.gb6_vulkan ? item.gb6_vulkan.toLocaleString() : '');
    add('GB OpenCL', item.gb6_opencl ? item.gb6_opencl.toLocaleString() : '');
    add('Class', GPU_TIER_LABELS[item.gpu_tier] || item.gpu_tier);
    add('TDP', item.gpu_tdp ? `${item.gpu_tdp}W` : '');
    add('Interface', item.interface);
    add('Brand', item.gpu_partner || item.brand);
    add('Condition', CONDITION_LABELS[item.condition] || item.condition);
    add('Retailer', item.retailer_name);
    add('Seller', sellerText);
    add('Format', formatText);
    add('SKU', item.sku);
  }
  return raw;
}

async function fetchCategoryHistory(cat) {
  if (state.history[cat]) return state.history[cat];
  if (state.historyPending[cat]) return state.historyPending[cat];
  const req = fetch(`/api/history/${encodeURIComponent(cat)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((doc) => {
      const days = doc && typeof doc.days === 'object' ? doc.days : {};
      state.history[cat] = days;
      return days;
    })
    .catch(() => ({}))
    .finally(() => {
      delete state.historyPending[cat];
    });
  state.historyPending[cat] = req;
  return req;
}

function formatShortUtcDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function renderHistorySparkline(container, item, points) {
  container.replaceChildren();
  if (item.is_snapshot) {
    const head = document.createElement('div');
    head.className = 'detail-history-head';
    const lbl = document.createElement('span');
    lbl.className = 'detail-history-title';
    lbl.textContent = 'Snapshot price';
    const stats = document.createElement('span');
    stats.className = 'detail-history-stats tabular';
    const dLabel = formatShortUtcDate(item.updated_at);
    stats.textContent = dLabel ? `Checked ${dLabel} · verify live price` : 'Verify live price';
    head.append(lbl, stats);
    container.append(head);
    return;
  }
  const pts = Array.isArray(points) && points.length > 0
    ? points
    : [[new Date().toISOString().slice(0, 10), Number(item.total_price)]];
  const prices = pts.map((p) => Number(p[1])).filter((v) => Number.isFinite(v) && v > 0);
  if (prices.length === 0) {
    container.hidden = true;
    return;
  }
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const cur = Number(item.total_price);

  const head = document.createElement('div');
  head.className = 'detail-history-head';
  const lbl = document.createElement('span');
  lbl.className = 'detail-history-title';
  lbl.textContent = '30-day price';
  head.append(lbl);

  const stats = document.createElement('span');
  stats.className = 'detail-history-stats tabular';
  if (pts.length >= 2) {
    stats.textContent = `Low ${fmtMoney(low, item.currency, 2)} · High ${fmtMoney(high, item.currency, 2)}`;
    if (high - low >= 1 && cur <= low + 0.01) {
      const badge = document.createElement('span');
      badge.className = 'grade-tag grade-great';
      badge.textContent = '30d low';
      head.append(badge);
    }
  } else {
    stats.textContent = `Tracked since ${pts[0][0]} · ${fmtMoney(cur, item.currency, 2)}`;
  }
  head.append(stats);
  container.append(head);

  if (pts.length >= 2) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const w = 240;
    const h = 42;
    const padX = 6;
    const padY = 6;
    const span = Math.max(0.01, high - low);
    const coords = pts.map(([, p], i) => {
      const x = padX + (i / (pts.length - 1)) * (w - padX * 2);
      const norm = span < 0.02 ? 0.5 : (Number(p) - low) / span;
      const y = h - padY - norm * (h - padY * 2);
      return [x, y];
    });
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('class', 'detail-history-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `30-day price sparkline from ${pts[0][0]} to ${pts[pts.length - 1][0]}`);

    const lineD = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${(h - 2).toFixed(1)} L${coords[0][0].toFixed(1)},${(h - 2).toFixed(1)} Z`;

    const area = document.createElementNS(SVG_NS, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('class', 'detail-history-area');
    svg.append(area);

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('class', 'detail-history-line');
    svg.append(path);

    const lastPt = coords[coords.length - 1];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', lastPt[0].toFixed(1));
    dot.setAttribute('cy', lastPt[1].toFixed(1));
    dot.setAttribute('r', '3');
    dot.setAttribute('class', 'detail-history-dot');
    svg.append(dot);

    container.append(svg);
  }
}

function buildDetailRowElement(item) {
  const detailTr = document.createElement('tr');
  detailTr.className = 'detail-row';
  detailTr.id = detailRowDomId(item.id);
  detailTr.dataset.detailFor = item.id;

  const td = document.createElement('td');
  td.className = 'detail-cell';
  td.colSpan = getActiveColumns().length + 1;

  const panel = document.createElement('div');
  panel.className = 'detail-panel';

  const imgUrl = item.image_url ? safeUrl(item.image_url) : '#';
  let media = null;
  if (imgUrl !== '#') {
    media = document.createElement('div');
    media.className = 'detail-media';
    const img = document.createElement('img');
    img.className = 'detail-img';
    img.src = imgUrl;
    img.alt = item.title;
    img.width = 164;
    img.height = 164;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      media.remove();
      panel.classList.add('no-media');
    }, { once: true });
    media.append(img);
  } else {
    panel.classList.add('no-media');
  }

  const body = document.createElement('div');
  body.className = 'detail-body';

  const buyInfo = decorateOutboundListingUrl(item, state.affiliate, { placement: 'detail' });
  const head = document.createElement('div');
  head.className = 'detail-head';

  const titleLink = document.createElement('a');
  titleLink.className = 'detail-title';
  titleLink.href = safeUrl(buyInfo.url);
  titleLink.target = '_blank';
  titleLink.rel = buyInfo.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
  const titleWords = String(item.title || '').trim().split(/\s+/);
  if (titleWords.length > 1) {
    const lastWord = titleWords.pop();
    const tail = document.createElement('span');
    tail.className = 'detail-title-tail';
    tail.append(document.createTextNode(lastWord), makeExtIcon(13));
    titleLink.append(document.createTextNode(`${titleWords.join(' ')} `), tail);
  } else {
    titleLink.append(document.createTextNode(item.title), makeExtIcon(13));
  }
  head.append(titleLink);

  const sub = document.createElement('div');
  sub.className = 'detail-subtitle';
  const condSpan = document.createElement('span');
  condSpan.className = `cond-tag cond-${item.condition}`;
  condSpan.textContent = CONDITION_LABELS[item.condition] || item.condition;
  sub.append(condSpan);
  sub.append(document.createTextNode(`${item.retailer_name}`));
  const marketInfo = getMarketInfo(item);
  if (marketInfo?.grade === 'great' || marketInfo?.grade === 'good' || marketInfo?.grade === 'check') {
    const gEl = document.createElement('span');
    gEl.className = `grade-tag grade-${marketInfo.grade}`;
    gEl.textContent = GRADE_LABELS[marketInfo.grade] || marketInfo.grade;
    sub.append(gEl);
  }
  if (marketInfo?.rank && marketInfo.groupSize >= 4) {
    const rEl = document.createElement('span');
    rEl.className = 'rank-pill tabular';
    rEl.textContent = `#${marketInfo.rank} of ${marketInfo.groupSize} peers`;
    sub.append(rEl);
  }
  const discountPct = getPeerDiscountPct(item, state.category, state.peerMedians, getActivePeerMetric());
  if (discountPct >= 12 && marketInfo?.grade !== 'check') {
    const disc = document.createElement('span');
    disc.className = 'value-tag';
    disc.textContent = `-${discountPct}% vs median`;
    sub.append(disc);
  }
  const buildPlan = isPlannerActive() ? getBuildForItem(item) : null;
  if (buildPlan) {
    const b = document.createElement('span');
    b.className = 'build-callout';
    b.textContent = state.category === 'storage'
      ? `${buildPlan.drives}× = ${fmtMoney(buildPlan.totalCost, item.currency, 0)} (${buildPlan.usableTb} TB usable · ${fmtMoney(buildPlan.usablePricePerTb, item.currency, 2)}/TB net)`
      : state.category === 'gpu'
        ? `${buildPlan.cards}× = ${fmtMoney(buildPlan.totalCost, item.currency, 0)} (${buildPlan.totalVramGb} GB VRAM${buildPlan.totalTdp ? ` · ${buildPlan.totalTdp}W` : ''})`
        : `${buildPlan.kits}× (${buildPlan.totalSticks} DIMMs) = ${fmtMoney(buildPlan.totalCost, item.currency, 0)}`;
    sub.append(b);
  }
  head.append(sub);

  const buyerNotes = state.category === 'storage'
    ? getStorageBuyerNotes(item, marketInfo)
    : state.category === 'gpu'
      ? getGpuBuyerNotes(item, marketInfo)
      : [];
  let notesList = null;
  if (buyerNotes.length > 0) {
    notesList = document.createElement('ul');
    notesList.className = 'detail-notes';
    notesList.setAttribute('role', 'list');
    for (const note of buyerNotes) {
      const li = document.createElement('li');
      li.className = `detail-note tone-${note.tone}`;
      const lbl = document.createElement('span');
      lbl.className = 'detail-note-label';
      lbl.textContent = note.label;
      const txt = document.createElement('span');
      txt.className = 'detail-note-text';
      txt.textContent = note.detail;
      li.append(lbl, txt);
      notesList.append(li);
    }
  }

  const dl = document.createElement('dl');
  dl.className = 'detail-specs';
  for (const [k, v] of buildDetailSpecs(item, state.category)) {
    const wrap = document.createElement('div');
    wrap.className = 'detail-spec';
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dd.title = v;
    wrap.append(dt, dd);
    dl.append(wrap);
  }

  const actions = document.createElement('div');
  actions.className = 'detail-actions';

  const openBtn = document.createElement('a');
  openBtn.className = 'btn btn-primary btn-sm';
  openBtn.href = safeUrl(buyInfo.url);
  openBtn.target = '_blank';
  openBtn.rel = buyInfo.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
  openBtn.append(document.createTextNode(`Open on ${item.retailer_name}`), makeExtIcon(13));
  actions.append(openBtn);

  const rowCheckLinks = buildRetailerCheckLinks(item, state.category, state.affiliate, { placement: 'row' });
  const amazonCheck = rowCheckLinks.find((l) => l.id === 'amazon') || null;
  if (amazonCheck) {
    const amzBtn = document.createElement('a');
    amzBtn.className = 'btn btn-secondary btn-sm';
    amzBtn.href = safeUrl(amazonCheck.url);
    amzBtn.target = '_blank';
    amzBtn.rel = amazonCheck.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
    amzBtn.setAttribute('aria-label', amazonCheck.ariaLabel);
    amzBtn.append(document.createTextNode('Check Amazon'), makeExtIcon(13));
    actions.append(amzBtn);
  }

  const compareBtn = document.createElement('button');
  compareBtn.type = 'button';
  compareBtn.className = 'btn btn-secondary btn-sm';
  const syncCompareBtn = () => {
    const pinned = state.pinned.has(item.id);
    compareBtn.setAttribute('aria-pressed', String(pinned));
    compareBtn.textContent = pinned ? 'Pinned ✓' : '+ Compare';
  };
  syncCompareBtn();
  compareBtn.addEventListener('click', () => {
    togglePin(item.id, null, item.title);
    syncCompareBtn();
    syncRowMarkers(item.id);
  });
  actions.append(compareBtn);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-secondary btn-sm';
  const syncSaveBtn = () => {
    const saved = Boolean(state.savedMap[item.id]);
    saveBtn.setAttribute('aria-pressed', String(saved));
    saveBtn.textContent = saved ? '★ Saved' : '☆ Save';
  };
  syncSaveBtn();
  saveBtn.addEventListener('click', () => {
    toggleSaved(item, null);
    syncSaveBtn();
    syncRowMarkers(item.id);
  });
  actions.append(saveBtn);

  const reportWrap = document.createElement('div');
  reportWrap.className = 'report-wrap';
  const reportBtn = document.createElement('button');
  reportBtn.type = 'button';
  reportBtn.className = 'btn btn-secondary btn-sm';
  const alreadyReported = state.reportedIds.has(item.id);
  reportBtn.textContent = alreadyReported ? 'Reported ✓' : 'Report';
  reportBtn.disabled = alreadyReported;

  const choices = document.createElement('div');
  choices.className = 'report-choices';
  choices.hidden = true;
  const REPORT_REASONS = [
    { id: 'sold_out', label: 'Sold out' },
    { id: 'wrong_price', label: 'Price changed' },
    { id: 'wrong_spec', label: 'Wrong spec' },
  ];
  for (const r of REPORT_REASONS) {
    const rb = document.createElement('button');
    rb.type = 'button';
    rb.className = 'report-choice-btn';
    rb.textContent = r.label;
    rb.addEventListener('click', async () => {
      choices.hidden = true;
      reportBtn.hidden = false;
      reportBtn.disabled = true;
      reportBtn.textContent = 'Sending…';
      try {
        await fetch('/api/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: item.id,
            category: state.category,
            retailer: item.retailer,
            title: item.title,
            price: item.total_price,
            reason: r.id,
          }),
        });
      } catch {}
      state.reportedIds.add(item.id);
      try {
        sessionStorage.setItem('dp_reported_v1', JSON.stringify([...state.reportedIds]));
      } catch {}
      reportBtn.textContent = 'Reported ✓';
      if (els.srStatus) els.srStatus.textContent = `Reported ${item.title} (${r.label}).`;
    });
    choices.append(rb);
  }
  const cancelRep = document.createElement('button');
  cancelRep.type = 'button';
  cancelRep.className = 'report-choice-btn';
  cancelRep.textContent = 'Cancel';
  cancelRep.addEventListener('click', () => {
    choices.hidden = true;
    reportBtn.hidden = false;
  });
  choices.append(cancelRep);

  reportBtn.addEventListener('click', () => {
    reportBtn.hidden = true;
    choices.hidden = false;
  });
  reportWrap.append(reportBtn, choices);
  actions.append(reportWrap);

  const historyBox = document.createElement('div');
  historyBox.className = 'detail-history';
  const histCat = state.category;
  if (item.is_snapshot) {
    renderHistorySparkline(historyBox, item, null);
  } else if (state.history[histCat]) {
    renderHistorySparkline(historyBox, item, state.history[histCat][item.id]);
  } else {
    renderHistorySparkline(historyBox, item, null);
    fetchCategoryHistory(histCat).then((daysMap) => {
      if (historyBox.isConnected) {
        renderHistorySparkline(historyBox, item, daysMap?.[item.id]);
      }
    });
  }

  if (notesList) body.append(head, notesList, dl, historyBox, actions);
  else body.append(head, dl, historyBox, actions);
  if (media) panel.append(media, body);
  else panel.append(body);
  td.append(panel);
  detailTr.append(td);
  return detailTr;
}

function toggleRowExpand(item, tr) {
  const expanded = !state.expandedIds.has(item.id);
  if (expanded) state.expandedIds.add(item.id);
  else state.expandedIds.delete(item.id);

  tr.classList.toggle('is-expanded', expanded);
  const expBtn = tr.querySelector('.expand-btn');
  if (expBtn) {
    expBtn.setAttribute('aria-expanded', String(expanded));
    expBtn.setAttribute('aria-label', `${expanded ? 'Hide' : 'Show'} details for ${item.title}`);
  }

  const existing = els.tableBody.querySelector(`tr.detail-row[data-detail-for="${CSS.escape(item.id)}"]`);
  if (expanded) {
    if (!existing) tr.after(buildDetailRowElement(item));
  } else if (existing) {
    existing.remove();
  }
}

function buildRowElement(item) {
  const tr = document.createElement('tr');
  const isExpanded = state.expandedIds.has(item.id);
  tr.className = isExpanded ? 'item-row is-expanded' : 'item-row';
  tr.dataset.id = item.id;

  // Expand chevron cell
  const expTd = document.createElement('td');
  expTd.className = 'expand-cell';
  const expBtn = document.createElement('button');
  expBtn.type = 'button';
  expBtn.className = 'expand-btn';
  expBtn.setAttribute('aria-expanded', String(isExpanded));
  expBtn.setAttribute('aria-controls', detailRowDomId(item.id));
  expBtn.setAttribute('aria-label', `${isExpanded ? 'Hide' : 'Show'} details for ${item.title}`);
  expBtn.append(makeChevronIcon());
  expBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleRowExpand(item, tr);
  });
  expTd.append(expBtn);
  tr.append(expTd);

  const marketInfo = getMarketInfo(item);
  const valuePct = getListingValuePct(item, marketInfo);
  const buildPlan = isPlannerActive() ? getBuildForItem(item) : null;
  const savedEntry = state.savedMap[item.id];

  const appendMarketPill = (td, peerLabel) => {
    if (marketInfo?.grade === 'check') {
      const c = document.createElement('span');
      c.className = 'grade-tag grade-check';
      c.title = 'Unusually low price — verify listing';
      c.textContent = 'Check';
      td.append(c);
    } else if (Number.isFinite(valuePct) && valuePct >= 25) {
      const g = document.createElement('span');
      g.className = 'grade-tag grade-great';
      g.title = `${valuePct}% below ${peerLabel} median`;
      g.textContent = `Great -${valuePct}%`;
      td.append(g);
    } else if (Number.isFinite(valuePct) && valuePct >= 12) {
      const v = document.createElement('span');
      v.className = 'value-tag';
      v.title = `${valuePct}% below ${peerLabel} median`;
      v.textContent = `-${valuePct}%`;
      td.append(v);
    }
  };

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

  const renderPriceCell = (td) => {
    td.textContent = fmtMoney(item.total_price, item.currency, 2);
    if (!item.is_snapshot && item.prev_price && item.prev_price - item.total_price >= 1) {
      const drop = document.createElement('span');
      drop.className = 'price-drop-tag';
      drop.title = `Down from ${fmtMoney(item.prev_price, item.currency, 2)}`;
      drop.textContent = `↓ -${fmtMoney(item.prev_price - item.total_price, item.currency, 0)}`;
      td.append(drop);
    } else if (!item.is_snapshot && item.days_tracked >= 2 && item.high_30d && item.high_30d - item.total_price >= 1) {
      const drop = document.createElement('span');
      drop.className = 'price-drop-tag';
      drop.title = `Down from 30d high ${fmtMoney(item.high_30d, item.currency, 2)}`;
      drop.textContent = `↓ -${fmtMoney(item.high_30d - item.total_price, item.currency, 0)}`;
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
      if (state.category === 'storage') {
        b.append(document.createTextNode(`${buildPlan.drives}× `), strong, document.createTextNode(` · ${buildPlan.usableTb}TB`));
      } else if (state.category === 'gpu') {
        b.append(document.createTextNode(`${buildPlan.cards}× `), strong, document.createTextNode(` · ${buildPlan.totalVramGb}GB`));
      } else {
        b.append(document.createTextNode(`${buildPlan.kits}× `), strong, document.createTextNode(` · ${buildPlan.totalSticks}D`));
      }
      td.append(b);
    }
    if (item.shipping > 0) {
      const ship = document.createElement('span');
      ship.className = 'ship-note';
      ship.textContent = `incl. ${fmtMoney(item.shipping, item.currency, 2)} ship`;
      td.append(ship);
    }
  };

  const addValueCell = (peerLabel) => {
    addCell({
      label: 'Value',
      numeric: true,
      rawValue: Number.isFinite(valuePct) ? -valuePct : '',
      build: (td) => {
        appendMarketPill(td, peerLabel);
        if (!td.hasChildNodes()) td.textContent = '—';
      },
    });
  };

  if (state.category === 'storage') {
    addCell({ label: '$', numeric: true, rawValue: item.total_price, build: renderPriceCell });
    addCell({
      label: '$/TB',
      numeric: true,
      primary: true,
      rawValue: item.price_per_tb,
      build: (td) => {
        td.textContent = fmtMoney(item.price_per_tb, item.currency, 2);
      },
    });
    addValueCell(item.form_factor || 'peer');
    addCell({ text: fmtStorageCap(item.capacity_gb), label: 'Capacity', numeric: true, rawValue: item.capacity_gb });
    addCell({ text: item.interface || '—', label: 'Interface' });
  } else if (state.category === 'ram') {
    addCell({ label: '$', numeric: true, rawValue: item.total_price, build: renderPriceCell });
    addCell({
      label: '$/GB',
      numeric: true,
      primary: true,
      rawValue: item.price_per_gb,
      build: (td) => {
        td.textContent = fmtMoney(item.price_per_gb, item.currency, 2);
      },
    });
    addValueCell('peer');
    addCell({ text: fmtRamCap(item.capacity_gb), label: 'Capacity', numeric: true, rawValue: item.capacity_gb });
  } else if (state.category === 'cpu') {
    const primaryVal = getCpuMetricValue(item, state.cpuMetric);
    const primaryLabel = state.cpuMetric === 'gb6_multi' ? '$/GB' : state.cpuMetric === 'gb6_single' ? '$/GB 1T' : '$/PM';
    const secondaryVal = state.cpuMetric === 'passmark' ? item.price_per_gb6_1k : item.price_per_passmark_1k;
    const secondaryLabel = state.cpuMetric === 'passmark' ? '$/GB' : '$/PM';

    addCell({ label: '$', numeric: true, rawValue: item.total_price, build: renderPriceCell });
    addCell({
      label: primaryLabel,
      numeric: true,
      primary: true,
      rawValue: primaryVal ?? '',
      build: (td) => {
        td.textContent = Number.isFinite(primaryVal) ? fmtMoney(primaryVal, item.currency, 2) : '—';
      },
    });
    addValueCell(item.cpu_socket || 'peer');
    addCell({
      text: Number.isFinite(secondaryVal) ? fmtMoney(secondaryVal, item.currency, 2) : '—',
      label: secondaryLabel,
      numeric: true,
      rawValue: secondaryVal ?? '',
    });
  } else {
    const primaryVal = getGpuMetricValue(item, state.gpuMetric);
    const primaryLabel = state.gpuMetric === 'gb6_vulkan'
      ? '$/Vulkan'
      : state.gpuMetric === 'gb6_opencl'
        ? '$/OpenCL'
        : state.gpuMetric === 'vram'
          ? '$/VRAM'
          : state.gpuMetric === 'tflop'
            ? '$/TFLOP'
            : '$/G3D';
    const secondaryVal = state.gpuMetric === 'vram' ? item.price_per_g3d_1k : item.price_per_vram_gb;
    const secondaryLabel = state.gpuMetric === 'vram' ? '$/G3D' : '$/VRAM';
    const tertiaryVal = state.gpuMetric === 'tflop' ? item.price_per_g3d_1k : item.price_per_tflop;
    const tertiaryLabel = state.gpuMetric === 'tflop' ? '$/G3D' : '$/TFLOP';

    addCell({ label: '$', numeric: true, rawValue: item.total_price, build: renderPriceCell });
    addCell({
      label: primaryLabel,
      numeric: true,
      primary: true,
      rawValue: primaryVal ?? '',
      build: (td) => {
        td.textContent = Number.isFinite(primaryVal) ? fmtMoney(primaryVal, item.currency, 2) : '—';
      },
    });
    addValueCell(GPU_TIER_LABELS[item.gpu_tier] || item.gpu_tier || 'peer');
    addCell({
      text: Number.isFinite(secondaryVal) ? fmtMoney(secondaryVal, item.currency, 2) : '—',
      label: secondaryLabel,
      numeric: true,
      rawValue: secondaryVal ?? '',
    });
    addCell({
      text: Number.isFinite(tertiaryVal) ? fmtMoney(tertiaryVal, item.currency, 2) : '—',
      label: tertiaryLabel,
      numeric: true,
      rawValue: tertiaryVal ?? '',
    });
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
      if (item.is_snapshot) {
        const snap = document.createElement('span');
        snap.className = 'snap-tag';
        const dLabel = formatShortUtcDate(item.updated_at);
        snap.textContent = dLabel ? `Snap ${dLabel}` : 'Snapshot';
        snap.title = 'Static snapshot price — verify live price on retailer';
        td.append(snap);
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
      a.addEventListener('click', (e) => e.stopPropagation());
      const txt = document.createElement('span');
      txt.textContent = item.title;
      a.append(txt, makeExtIcon(12));
      td.append(a);

      const markers = document.createElement('span');
      markers.className = 'row-markers';
      renderRowMarkers(markers, item.id);
      td.append(markers);
    },
  });

  tr.addEventListener('click', (e) => {
    if (e.target.closest('a, button, input, select, label')) return;
    const sel = window.getSelection?.();
    if (sel && sel.type === 'Range' && sel.toString().trim().length > 0) return;
    toggleRowExpand(item, tr);
  });

  return tr;
}

function reorderRowsInPlace(container, orderedRows, detailMap = null) {
  const canMoveBefore = typeof container.moveBefore === 'function';
  const appendNode = (node) => {
    if (canMoveBefore) container.moveBefore(node, null);
    else container.appendChild(node);
  };
  for (const row of orderedRows) {
    appendNode(row);
    const detail = detailMap?.get(row.dataset.id);
    if (detail) appendNode(detail);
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
    } else if (state.category === 'gpu' && state.gpuPlannerSortCost) {
      state.gpuPlannerSortCost = false;
      if (els.gpuPlannerSortCost) els.gpuPlannerSortCost.checked = false;
    }
  }

  for (const header of els.tableHead.rows[0].cells) {
    header.removeAttribute('aria-sort');
  }
  th.setAttribute('aria-sort', nextDir);

  const filtered = getFilteredItems();
  if (filtered.length <= state.visibleLimit) {
    const colIndex = th.cellIndex;
    const detailMap = new Map();
    for (const dRow of els.tableBody.querySelectorAll(':scope > tr.detail-row')) {
      detailMap.set(dRow.dataset.detailFor, dRow);
    }
    const rows = [...els.tableBody.querySelectorAll(':scope > tr.item-row')];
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
    reorderRowsInPlace(els.tableBody, decorated.map((d) => d.row), detailMap);
  } else {
    renderTableBody(filtered);
  }

  writeStateToUrl();
  els.srStatus.textContent = `Sorted by ${button.textContent.trim()}, ${nextDir}, ${filtered.length} rows`;
}

function renderTableBody(filtered) {
  const plannerOn = isPlannerActive();
  const sortByBuild = plannerOn && (
    state.category === 'storage'
      ? state.plannerSortCost
      : state.category === 'gpu'
        ? state.gpuPlannerSortCost
        : state.ramPlannerSortCost
  );
  const sorted = [...filtered].sort((a, b) => {
    if (sortByBuild) {
      const ba = getBuildForItem(a);
      const bb = getBuildForItem(b);
      if (ba && bb && ba.totalCost !== bb.totalCost) return ba.totalCost - bb.totalCost;
    }
    return compareItems(a, b, state.sortKey, state.sortDir);
  });
  const limit = Math.min(sorted.length, state.visibleLimit);
  state.lastSorted = sorted;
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
      if (state.expandedIds.has(item.id)) {
        frag.append(buildDetailRowElement(item));
      }
    }
    els.tableBody.replaceChildren(frag);
  }

  if (els.postureLabel) els.postureLabel.textContent = 'Best Value';

  if (sorted.length > visible.length) {
    els.showAllBtn.hidden = false;
    els.showAllBtn.textContent = 'Show more';
  } else {
    els.showAllBtn.hidden = true;
  }

  if (sorted.length > 0) {
    if (plannerOn) {
      const bestBuildRow = [...sorted].sort((a, b) => (getBuildForItem(a)?.totalCost ?? 1e12) - (getBuildForItem(b)?.totalCost ?? 1e12))[0];
      const plan = getBuildForItem(bestBuildRow);
      els.postureLabel.textContent = state.category === 'storage'
        ? `${state.raidLayout.toUpperCase()} build`
        : state.category === 'gpu'
          ? `${state.gpuTargetVram} GB AI rig`
          : `${state.ramTargetGb} GB build`;
      els.postureBest.textContent = fmtMoney(plan.totalCost, bestBuildRow.currency, 0);
      els.postureSub.textContent = state.category === 'storage'
        ? `${plan.drives}× ${fmtStorageCap(bestBuildRow.capacity_gb)} · ${plan.usableTb} TB`
        : state.category === 'gpu'
          ? `${plan.cards}× ${bestBuildRow.gpu_model || bestBuildRow.title} · ${plan.totalVramGb} GB`
          : `${plan.kits}× (${plan.totalSticks} DIMMs) · ${bestBuildRow.retailer_name}`;

      els.bestDealBanner?.replaceChildren();
      els.bestDealBanner?.append(
        document.createTextNode('Build: '),
        Object.assign(document.createElement('strong'), { textContent: fmtMoney(plan.totalCost, bestBuildRow.currency, 0) }),
        document.createTextNode(
          state.category === 'storage'
            ? ` (${plan.drives}× ${fmtStorageCap(bestBuildRow.capacity_gb)} · ${fmtMoney(plan.usablePricePerTb, bestBuildRow.currency, 2)}/TB)`
            : state.category === 'gpu'
              ? ` (${plan.cards}× ${bestBuildRow.gpu_model || bestBuildRow.title} · ${plan.totalVramGb} GB VRAM${plan.totalTdp ? ` · ${plan.totalTdp}W` : ''})`
              : ` (${plan.kits}× ${bestBuildRow.kit_label} · ${plan.totalGb} GB)`
        )
      );
    } else if (state.category === 'cpu') {
      const scored = sorted.filter((x) => Number.isFinite(getCpuMetricValue(x, state.cpuMetric)));
      const best = scored.length > 0
        ? [...scored].sort((a, b) => getCpuMetricValue(a, state.cpuMetric) - getCpuMetricValue(b, state.cpuMetric))[0]
        : sorted[0];
      const metricVal = getCpuMetricValue(best, state.cpuMetric);
      const unit = state.cpuMetric === 'gb6_multi' ? '/GB' : state.cpuMetric === 'gb6_single' ? '/GB 1T' : '/PM';
      const labelStr = best.cpu_model || best.title;

      els.postureBest.textContent = Number.isFinite(metricVal)
        ? fmtMoney(metricVal, best.currency, 2)
        : fmtMoney(best.total_price, best.currency, 2);
      els.postureSub.textContent = `${labelStr} · ${best.retailer_name}`;

      els.bestDealBanner?.replaceChildren();
      els.bestDealBanner?.append(
        document.createTextNode('Best: '),
        Object.assign(document.createElement('strong'), {
          textContent: Number.isFinite(metricVal)
            ? `${fmtMoney(metricVal, best.currency, 2)}${unit}`
            : fmtMoney(best.total_price, best.currency, 2),
        }),
        document.createTextNode(` · ${labelStr} (${fmtMoney(best.total_price, best.currency, 0)}) · ${best.retailer_name}`)
      );
    } else if (state.category === 'gpu') {
      const scored = sorted.filter((x) => Number.isFinite(getGpuMetricValue(x, state.gpuMetric)));
      const best = scored.length > 0
        ? [...scored].sort((a, b) => getGpuMetricValue(a, state.gpuMetric) - getGpuMetricValue(b, state.gpuMetric))[0]
        : sorted[0];
      const metricVal = getGpuMetricValue(best, state.gpuMetric);
      const unit = state.gpuMetric === 'gb6_vulkan'
        ? '/Vulkan'
        : state.gpuMetric === 'gb6_opencl'
          ? '/OpenCL'
          : state.gpuMetric === 'vram'
            ? '/VRAM'
            : state.gpuMetric === 'tflop'
              ? '/TFLOP'
              : '/G3D';
      const labelStr = best.gpu_model || best.title;

      els.postureBest.textContent = Number.isFinite(metricVal)
        ? fmtMoney(metricVal, best.currency, 2)
        : fmtMoney(best.total_price, best.currency, 2);
      els.postureSub.textContent = `${labelStr} · ${best.retailer_name}`;

      els.bestDealBanner?.replaceChildren();
      els.bestDealBanner?.append(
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

      els.bestDealBanner?.replaceChildren();
      els.bestDealBanner?.append(
        document.createTextNode('Best: '),
        Object.assign(document.createElement('strong'), { textContent: `${bestPrice}${unit}` }),
        document.createTextNode(` · ${cap} · ${best.retailer_name}`)
      );
    }
  } else {
    els.postureBest.textContent = '—';
    els.postureSub.textContent = 'No matches';
    if (els.bestDealBanner) els.bestDealBanner.textContent = 'No matches';
  }
}

/* ---------------- XY Value Scatter Graph ---------------- */
let lastScatterFiltered = [];

function getDefaultXyYMode() {
  if (state.category === 'gpu') return state.gpuMetric;
  if (state.category === 'cpu') return state.cpuMetric;
  return 'capacity';
}

function jumpToTableRow(id) {
  const findRow = () => els.tableBody.querySelector(`tr.item-row[data-id="${CSS.escape(id)}"]`);
  let row = findRow();
  if (!row) {
    const idx = state.lastSorted.findIndex((x) => x.id === id);
    if (idx >= state.visibleLimit) {
      state.visibleLimit = Math.min(state.lastSorted.length, idx + 25);
      renderTableBody(lastScatterFiltered.length ? lastScatterFiltered : getFilteredItems());
      row = findRow();
    }
  }
  if (!row) return;
  if (!state.expandedIds.has(id)) {
    const item = getCurrentItems().find((x) => x.id === id);
    if (item) toggleRowExpand(item, row);
  }
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row.classList.remove('is-jump-highlight');
  void row.offsetWidth;
  row.classList.add('is-jump-highlight');
  setTimeout(() => row.classList.remove('is-jump-highlight'), 1900);
}

function renderXySelectedCard(point) {
  if (!point || !point.item) {
    els.xySelectedCard.hidden = true;
    els.xySelectedCard.replaceChildren();
    return;
  }
  const item = point.item;
  els.xySelectedCard.hidden = false;

  const info = document.createElement('div');
  info.className = 'xy-selected-info';

  const title = document.createElement('div');
  title.className = 'xy-selected-title';
  title.textContent = item.title;

  const meta = document.createElement('div');
  meta.className = 'xy-selected-meta';
  const metricSpan = document.createElement('span');
  metricSpan.className = 'xy-selected-metric';
  metricSpan.textContent = point.valueText;
  const priceSpan = document.createElement('span');
  priceSpan.textContent = fmtMoney(item.total_price, item.currency, 2);
  const retailerSpan = document.createElement('span');
  retailerSpan.textContent = `${item.retailer_name} · ${CONDITION_LABELS[item.condition] || item.condition}`;
  meta.append(metricSpan, priceSpan, retailerSpan);

  const specBits = [];
  if (state.category === 'gpu') {
    if (item.vram_gb) specBits.push(`${item.vram_gb}GB ${item.vram_type || ''}`.trim());
    if (item.est_tok_s) specBits.push(`~${item.est_tok_s} tok/s`);
    if (item.fp16_tflops) specBits.push(`${item.fp16_tflops} TF`);
    if (item.vram_bw_gbs) specBits.push(`${item.vram_bw_gbs} GB/s`);
    if (item.g3d_score) specBits.push(`G3D ${item.g3d_score.toLocaleString()}`);
  } else if (state.category === 'cpu') {
    if (item.passmark_score) specBits.push(`PM ${item.passmark_score.toLocaleString()}`);
    if (item.gb6_multi) specBits.push(`GB ${item.gb6_multi.toLocaleString()}`);
    if (item.cpu_cores) specBits.push(`${item.cpu_cores}C`);
    if (item.cpu_socket) specBits.push(item.cpu_socket);
  } else if (state.category === 'ram') {
    specBits.push(fmtRamCap(item.capacity_gb));
    if (item.ram_type) specBits.push(item.ram_type.toUpperCase());
    if (item.speed_mts) specBits.push(`${item.speed_mts} MT/s`);
  } else {
    specBits.push(fmtStorageCap(item.capacity_gb));
    if (item.form_factor) specBits.push(item.form_factor);
    if (item.recording_tech) specBits.push(formatRecordingTech(item.recording_tech));
  }
  if (specBits.length > 0) {
    const specEl = document.createElement('span');
    specEl.textContent = specBits.join(' · ');
    meta.append(specEl);
  }
  info.append(title, meta);

  const actions = document.createElement('div');
  actions.className = 'xy-selected-actions';

  const buyInfo = decorateOutboundListingUrl(item, state.affiliate, { placement: 'xy' });
  const buy = document.createElement('a');
  buy.className = 'btn btn-primary btn-xs';
  buy.href = safeUrl(buyInfo.url);
  buy.target = '_blank';
  buy.rel = buyInfo.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
  buy.append(document.createTextNode('Open'), makeExtIcon(12));
  actions.append(buy);

  const jumpBtn = document.createElement('button');
  jumpBtn.type = 'button';
  jumpBtn.className = 'btn btn-secondary btn-xs';
  jumpBtn.textContent = 'Row';
  jumpBtn.addEventListener('click', () => jumpToTableRow(item.id));
  actions.append(jumpBtn);

  const isPinned = state.pinned.has(item.id);
  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'btn btn-secondary btn-xs';
  pinBtn.textContent = isPinned ? 'Pinned' : 'Compare';
  pinBtn.addEventListener('click', () => {
    togglePin(item.id, null, item.title);
    renderTableBody(getFilteredItems());
    renderXyScatter(lastScatterFiltered);
  });
  actions.append(pinBtn);

  const isSaved = Boolean(state.savedMap[item.id]);
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-secondary btn-xs';
  saveBtn.textContent = isSaved ? '★ Saved' : '☆ Save';
  saveBtn.addEventListener('click', () => {
    toggleSaved(item, null);
    renderTableBody(getFilteredItems());
    renderXyScatter(lastScatterFiltered);
  });
  actions.append(saveBtn);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'link-btn';
  closeBtn.setAttribute('aria-label', 'Close selected item');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => {
    state.xySelectedId = null;
    renderXySelectedCard(null);
    renderXyScatter(lastScatterFiltered);
  });
  actions.append(closeBtn);

  els.xySelectedCard.replaceChildren(info, actions);
}

function syncXyToolbarTabindex() {
  if (!els.xyToolbar || 'focusGroup' in HTMLElement.prototype) return;
  const btns = [...els.xyToolbar.querySelectorAll('button:not([hidden])')].filter((b) => !b.closest('[hidden]'));
  if (btns.length === 0) return;
  const hasActive = btns.some((b) => b.tabIndex === 0);
  btns.forEach((b, i) => {
    if (!hasActive) b.tabIndex = i === 0 ? 0 : -1;
    else if (b.tabIndex !== 0) b.tabIndex = -1;
  });
}

function renderXyScatter(filtered) {
  lastScatterFiltered = filtered || [];
  const options = getScatterYOptions(state.category);
  const validIds = new Set(options.map((o) => o.id));
  if (!state.xyYMode || !validIds.has(state.xyYMode)) {
    state.xyYMode = validIds.has(getDefaultXyYMode()) ? getDefaultXyYMode() : options[0].id;
  }

  const showYPills = options.length > 1;
  if (els.xyYPills) {
    els.xyYPills.hidden = !showYPills;
    if (els.xyYSep) els.xyYSep.hidden = !showYPills;
    if (showYPills) {
      els.xyYPills.replaceChildren(
        ...options.map((o) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'xy-pill';
          btn.setAttribute('aria-pressed', String(state.xyYMode === o.id));
          btn.textContent = o.label;
          btn.addEventListener('click', () => {
            if (state.xyYMode === o.id) return;
            state.xyYMode = o.id;
            renderXyScatter(lastScatterFiltered);
          });
          return btn;
        })
      );
    } else {
      els.xyYPills.replaceChildren();
    }
  }

  if (els.xyLogX) els.xyLogX.setAttribute('aria-pressed', String(state.xyLogX));
  if (els.xyClipOutliers) els.xyClipOutliers.setAttribute('aria-pressed', String(state.xyClipOutliers));

  els.xySummaryLabel.textContent = 'XY Plot';
  if (els.xyPill) els.xyPill.textContent = '';

  if (els.xyClipOutliers) {
    els.xyClipOutliers.hidden = true;
  }

  if (!els.xyDetails.open && !state.xySelectedId) return;

  const model = buildScatterModel(lastScatterFiltered, {
    category: state.category,
    yMode: state.xyYMode,
    logX: state.xyLogX,
    clipOutliers: state.xyClipOutliers,
    hiddenSeries: state.xyHiddenSeries,
  });

  els.xyLegend.replaceChildren(
    ...model.seriesList.map((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xy-legend-btn';
      btn.setAttribute('aria-pressed', String(!s.hidden));
      const dot = document.createElement('span');
      dot.className = `xy-legend-swatch ${s.cls || 'xy-s-5'}`;
      const txt = document.createElement('span');
      txt.textContent = s.label;
      btn.append(dot, txt);
      btn.addEventListener('click', () => {
        if (state.xyHiddenSeries.has(s.id)) state.xyHiddenSeries.delete(s.id);
        else state.xyHiddenSeries.add(s.id);
        renderXyScatter(lastScatterFiltered);
      });
      return btn;
    })
  );
  syncXyToolbarTabindex();

  const selectedPt = state.xySelectedId
    ? model.points.find((p) => p.id === state.xySelectedId) || null
    : null;
  if (!selectedPt && state.xySelectedId) {
    state.xySelectedId = null;
  }
  renderXySelectedCard(selectedPt);

  if (!els.xyDetails.open) return;

  renderScatterSvg({
    svg: els.xySvg,
    tooltip: els.xyTooltip,
    model,
    category: state.category,
    yMode: state.xyYMode,
    selectedId: state.xySelectedId,
    pinnedIds: state.pinned,
    savedMap: state.savedMap,
    onSelect: (pt) => {
      state.xySelectedId = state.xySelectedId === pt.id ? null : pt.id;
      renderXyScatter(lastScatterFiltered);
    },
  });
}

let lastAmazonSpotlightKey = '';

function renderAmazonSpotlight() {
  if (!els.amazonPicksDetails || !els.amazonPicksGrid) return;
  const picks = buildAmazonSpotlightLinks(state.category, state.affiliate);
  if (picks.length === 0) {
    els.amazonPicksDetails.hidden = true;
    lastAmazonSpotlightKey = '';
    return;
  }
  els.amazonPicksDetails.hidden = false;
  const key = `${state.category}|${state.affiliate.amazonTag}`;
  if (key === lastAmazonSpotlightKey) return;
  lastAmazonSpotlightKey = key;

  if (els.amazonPicksPill) {
    const checked = picks[0]?.checkedAt ? ` · ${picks[0].checkedAt}` : '';
    els.amazonPicksPill.textContent = state.category === 'storage'
      ? `3 HDD · 3 SSD${checked}`
      : `${picks.length} RAM${checked}`;
  }

  const frag = document.createDocumentFragment();
  for (const pick of picks) {
    const li = document.createElement('li');
    li.className = 'amazon-pick-item';

    const link = document.createElement('a');
    link.className = 'amazon-pick-link';
    link.href = safeUrl(pick.url);
    link.target = '_blank';
    link.rel = pick.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';

    const card = document.createElement('article');
    card.className = 'amazon-pick-card';

    const meta = document.createElement('header');
    meta.className = 'amazon-pick-meta';

    const kind = document.createElement('span');
    kind.className = `amazon-pick-kind kind-${pick.kind.toLowerCase()}`;
    kind.textContent = pick.kind;

    const spec = document.createElement('span');
    spec.className = 'amazon-pick-spec';
    spec.textContent = pick.spec;

    meta.append(kind, spec);

    const title = document.createElement('h2');
    title.className = 'amazon-pick-title';
    title.textContent = pick.title;

    const footer = document.createElement('div');
    footer.className = 'amazon-pick-footer';

    const priceWrap = document.createElement('span');
    priceWrap.className = 'amazon-pick-price tabular';
    const unitEl = document.createElement('strong');
    unitEl.className = 'amazon-pick-unit';
    unitEl.textContent = pick.unitPrice;
    const totalEl = document.createElement('span');
    totalEl.className = 'amazon-pick-total';
    totalEl.textContent = `$${pick.price}`;
    priceWrap.append(unitEl, document.createTextNode(' · '), totalEl);

    const cta = document.createElement('span');
    cta.className = 'amazon-pick-cta';
    cta.append(document.createTextNode('Amazon'), makeExtIcon(12));

    footer.append(priceWrap, cta);
    card.append(meta, title, footer);
    link.append(card);
    li.append(link);
    frag.append(li);
  }
  els.amazonPicksGrid.replaceChildren(frag);
}

function applyAndRender() {
  ensurePeerStats();
  renderFilterControls();
  renderPlannerControls();
  renderPriceBreakdown();
  renderAmazonSpotlight();
  renderTableHeader();
  const filtered = getFilteredItems();
  renderXyScatter(filtered);
  renderTableBody(filtered);
  writeStateToUrl();
}

function syncCategoryBranding(cat) {
  const meta = CATEGORY_BRANDING[cat] || CATEGORY_BRANDING.storage;
  if (els.brandName) els.brandName.textContent = meta.brand;
  if (els.mobileBrandName) els.mobileBrandName.textContent = meta.brand;
  if (els.mainTitle) els.mainTitle.textContent = meta.brand;
  if (els.pageLead) els.pageLead.textContent = meta.lead;
  if (els.tableCaption) els.tableCaption.textContent = meta.caption;
  document.title = meta.title;
}

/* ---------------- Tabs ---------------- */
async function selectCategory(nextCat, { focusTab = false } = {}) {
  if (nextCat !== 'storage' && nextCat !== 'ram' && nextCat !== 'cpu' && nextCat !== 'gpu') return;
  const changed = state.category !== nextCat;
  state.category = nextCat;
  state.retailers = null;
  state.brand = 'all';
  state.cpuBrands = null;
  state.gpuBrands = null;
  state.ifaces = new Set(DEFAULT_INTERFACES);
  state.driveKind = 'all';
  state.cmrOnly = false;
  state.hideArrayPulls = false;
  state.singleDrivesOnly = false;
  state.ramTypes = new Set(DEFAULT_RAM_TYPES);
  state.cpuSockets = new Set(DEFAULT_CPU_SOCKETS);
  state.cpuBenchOnly = false;
  state.gpuTiers = new Set(GPU_TIER_OPTIONS.map((t) => t.id));
  state.gpuBenchOnly = false;
  state.gpuTensor3Only = false;
  state.gpuCooling = 'all';
  state.gpuLowPowerOnly = false;
  state.gpuPcieOnly = false;
  state.xyYMode = null;
  state.xyHiddenSeries.clear();
  state.xySelectedId = null;
  state.activePreset = null;
  state.dealsOnly = false;
  state.dropsOnly = false;
  state.low30dOnly = false;
  state.liveOnly = false;
  state.savedOnly = false;
  state.minCap = '';
  state.maxCap = '';
  state.pinned.clear();
  state.expandedIds.clear();
  updateCompareDock();
  state.visibleLimit = INITIAL_ROW_LIMIT;
  state.sidebarCacheKey = '';
  state.peerCacheKey = '';
  state.sortKey = nextCat === 'ram'
    ? 'price_per_gb'
    : nextCat === 'cpu'
      ? getCpuPrimarySortKey(state.cpuMetric)
      : nextCat === 'gpu'
        ? getGpuPrimarySortKey(state.gpuMetric)
        : 'price_per_tb';
  state.sortDir = 'ascending';

  syncCategoryBranding(nextCat);

  for (const tab of els.tabs) {
    const selected = tab.dataset.category === nextCat;
    tab.setAttribute('aria-selected', String(selected));
    tab.toggleAttribute('focusgroupstart', selected);
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus();
  }
  els.resultsPane.setAttribute('aria-labelledby', `tab-${nextCat}`);

  if (changed && state.itemsByCategory[nextCat].length === 0) {
    if (els.resultSummary) els.resultSummary.textContent = 'Loading…';
    await loadCategoryData(nextCat);
  }
  applyAndRender();
}

function initTabs() {
  for (const tab of els.tabs) {
    const prefetchTab = () => {
      const cat = tab.dataset.category;
      if (cat === state.category || getCategoryExternalUrl(cat)) return;
      if (state.itemsByCategory[cat]?.length === 0) {
        loadCategoryData(cat).catch(() => {});
      }
    };
    tab.addEventListener('pointerenter', prefetchTab, { passive: true });
    tab.addEventListener('focus', prefetchTab, { passive: true });
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      const cat = tab.dataset.category;
      if (cat === state.category && els.breakdownMenu) {
        els.breakdownMenu.hidden = !els.breakdownMenu.hidden;
        return;
      }
      if (els.breakdownMenu) els.breakdownMenu.hidden = true;
      const extUrl = getCategoryExternalUrl(cat);
      if (extUrl) {
        window.location.href = extUrl;
        return;
      }
      selectCategory(cat);
    });
  }
  els.breakdownCloseBtn?.addEventListener('click', () => {
    if (els.breakdownMenu) els.breakdownMenu.hidden = true;
  });
  document.addEventListener('click', (e) => {
    if (!els.breakdownMenu || els.breakdownMenu.hidden) return;
    if (els.breakdownMenu.contains(e.target) || e.target.closest('#category-tabs [role="tab"]')) return;
    els.breakdownMenu.hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.breakdownMenu && !els.breakdownMenu.hidden) {
      els.breakdownMenu.hidden = true;
    }
  });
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
    tdKind.textContent = s.kind === 'snapshot'
      ? 'Snapshot'
      : s.kind === 'official_api'
        ? 'Official Feed'
        : 'Public Catalog';

    const tdStatus = document.createElement('td');
    if (s.kind === 'snapshot') {
      tdStatus.textContent = 'Snapshot';
    } else if (s.status === 'ok') {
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
    const tdGpu = document.createElement('td');
    tdGpu.textContent = String(s.gpu_count || 0);
    const tdSync = document.createElement('td');
    tdSync.textContent = fmtRelativeTime(s.last_sync_at);

    tr.append(tdName, tdKind, tdStatus, tdStorage, tdRam, tdCpu, tdGpu, tdSync);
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

function openFeedsDialog() {
  if (els.feedsDialog && typeof els.feedsDialog.showModal === 'function') {
    els.feedsDialog.showModal();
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
  renderTableBody(getFilteredItems());
}

function openCompareDialog() {
  const items = getCurrentItems().filter((i) => state.pinned.has(i.id));
  if (items.length === 0) return;
  const bestMetric = Math.min(
    ...items.map((i) => {
      const v = state.category === 'cpu'
        ? getCpuMetricValue(i, state.cpuMetric)
        : state.category === 'gpu'
          ? getGpuMetricValue(i, state.gpuMetric)
          : i.price_per_gb;
      return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
    })
  );

  const cards = items.map((item) => {
    const itemMetric = state.category === 'cpu'
      ? getCpuMetricValue(item, state.cpuMetric)
      : state.category === 'gpu'
        ? getGpuMetricValue(item, state.gpuMetric)
        : item.price_per_gb;
    const card = document.createElement('article');
    card.className = 'compare-card' + (Number.isFinite(itemMetric) && itemMetric === bestMetric ? ' is-best' : '');

    const metric = document.createElement('div');
    metric.className = 'compare-metric';
    metric.textContent = state.category === 'storage'
      ? `${fmtMoney(item.price_per_tb, item.currency, 2)}/TB`
      : state.category === 'ram'
        ? `${fmtMoney(item.price_per_gb, item.currency, 2)}/GB`
        : state.category === 'gpu'
          ? (Number.isFinite(itemMetric)
            ? `${fmtMoney(itemMetric, item.currency, 2)}${state.gpuMetric === 'vram' ? '/VRAM' : state.gpuMetric === 'gb6_vulkan' ? '/Vulkan' : state.gpuMetric === 'gb6_opencl' ? '/OpenCL' : '/G3D'}`
            : fmtMoney(item.total_price, item.currency, 2))
          : Number.isFinite(itemMetric)
            ? `${fmtMoney(itemMetric, item.currency, 2)}/${state.cpuMetric === 'gb6_multi' ? 'GB' : state.cpuMetric === 'gb6_single' ? 'GB 1T' : 'PM'}`
            : fmtMoney(item.total_price, item.currency, 2);

    const title = document.createElement('div');
    title.className = 'compare-title';
    title.textContent = item.title;

    const dl = document.createElement('dl');
    dl.className = 'compare-dl';
    const specs = state.category === 'storage'
      ? [
          ['$', fmtMoney(item.total_price, item.currency, 2)],
          ['$/GB', fmtMoney(item.price_per_gb, item.currency, 3)],
          ['Capacity', fmtStorageCap(item.capacity_gb)],
          ['Form Factor', item.form_factor || '—'],
          ['Tech / Bus', item.interface ? `${item.technology} · ${item.interface}` : item.technology || '—'],
          ['Warranty', item.warranty || '—'],
          ['Condition', CONDITION_LABELS[item.condition] || item.condition],
          ['Retailer', item.retailer_name],
        ]
      : state.category === 'ram'
        ? [
            ['$', fmtMoney(item.total_price, item.currency, 2)],
            ['Capacity', fmtRamCap(item.capacity_gb)],
            ['Kit', item.kit_label || '—'],
            ['Gen', (item.ram_type || '').toUpperCase() || '—'],
            ['Speed', item.speed_mts ? `${item.speed_mts}${item.cas_latency ? ` CL${item.cas_latency}` : ''}` : '—'],
            ['Form / ECC', `${RAM_FF_LABELS[item.ram_form_factor] || item.ram_form_factor}${item.ecc ? ' · ECC' : ''}`],
            ['Condition', CONDITION_LABELS[item.condition] || item.condition],
            ['Retailer', item.retailer_name],
          ]
        : state.category === 'cpu'
          ? [
              ['$', fmtMoney(item.total_price, item.currency, 2)],
              ['PassMark', item.passmark_score ? `${item.passmark_score.toLocaleString()} (${fmtMoney(item.price_per_passmark_1k, item.currency, 2)}/PM)` : '—'],
              ['GB Multi', item.gb6_multi ? `${item.gb6_multi.toLocaleString()} (${fmtMoney(item.price_per_gb6_1k, item.currency, 2)}/GB)` : '—'],
              ['GB Single', item.gb6_single ? `${item.gb6_single.toLocaleString()} (${fmtMoney(item.price_per_gb6_single_1k, item.currency, 2)}/GB 1T)` : '—'],
              ['Cores', item.cpu_cores ? (item.cpu_threads ? `${item.cpu_cores}C / ${item.cpu_threads}T` : `${item.cpu_cores}C`) : '—'],
              ['Socket', item.cpu_socket || '—'],
              ['TDP', item.cpu_tdp ? `${item.cpu_tdp}W` : '—'],
              ['Condition', CONDITION_LABELS[item.condition] || item.condition],
              ['Retailer', item.retailer_name],
            ]
          : [
              ['$', fmtMoney(item.total_price, item.currency, 2)],
              ['PassMark G3D', item.g3d_score ? `${item.g3d_score.toLocaleString()} (${fmtMoney(item.price_per_g3d_1k, item.currency, 2)}/G3D)` : '—'],
              ['VRAM', item.vram_gb ? `${item.vram_gb} GB ${item.vram_type || ''}`.trim() : '—'],
              ['$/VRAM', Number.isFinite(item.price_per_vram_gb) ? fmtMoney(item.price_per_vram_gb, item.currency, 2) : '—'],
              ['FP16', Number.isFinite(item.fp16_tflops) ? `${item.fp16_tflops} TF (${fmtMoney(item.price_per_tflop, item.currency, 2)}/TF)` : '—'],
              ['Bandwidth', Number.isFinite(item.vram_bw_gbs) ? `${item.vram_bw_gbs.toLocaleString()} GB/s` : '—'],
              ['Est. LLM', Number.isFinite(item.est_tok_s) ? `~${item.est_tok_s} tok/s` : '—'],
              ['Tensor', formatTensorGen(item.tensor_gen) || '—'],
              ['Local LLM', estimateLocalLlmFit(item.vram_gb) || '—'],
              ['Cooling', formatGpuCooling(item.gpu_cooling) || '—'],
              ['TDP', item.gpu_tdp ? `${item.gpu_tdp}W` : '—'],
              ['Class', GPU_TIER_LABELS[item.gpu_tier] || item.gpu_tier || '—'],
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
    const amazonCheck = compareCheckLinks.find((l) => l.id === 'amazon') || null;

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

    const ctaGroup = document.createElement('div');
    ctaGroup.className = 'compare-cta-group';

    if (amazonCheck) {
      const amzBtn = document.createElement('a');
      amzBtn.className = 'btn btn-secondary btn-xs compare-amazon-btn';
      amzBtn.href = safeUrl(amazonCheck.url);
      amzBtn.target = '_blank';
      amzBtn.rel = amazonCheck.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
      amzBtn.setAttribute('aria-label', amazonCheck.ariaLabel);
      amzBtn.append(document.createTextNode('Check Amazon'), makeExtIcon(12));
      ctaGroup.append(amzBtn);
    }

    const buyInfo = decorateOutboundListingUrl(item, state.affiliate, { placement: 'compare' });
    const buy = document.createElement('a');
    buy.className = 'btn btn-primary btn-xs';
    buy.href = safeUrl(buyInfo.url);
    buy.target = '_blank';
    buy.rel = buyInfo.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
    buy.textContent = 'View listing';
    ctaGroup.append(buy);

    actions.append(removeBtn, ctaGroup);

    card.append(metric, title, dl, actions);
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
    ? ['price_per_tb', 'price_per_gb', 'price_per_drive', 'drive_count', 'total_price', 'currency', 'capacity_gb', 'drive_kind', 'recording_tech', 'helium', 'array_pull', 'pwdis', 'warranty', 'form_factor', 'technology', 'interface', 'condition', 'brand', 'retailer', 'title', 'url']
    : state.category === 'ram'
      ? ['price_per_gb', 'total_price', 'currency', 'capacity_gb', 'kit_label', 'ram_type', 'speed_mts', 'cas_latency', 'ram_form_factor', 'ecc', 'condition', 'brand', 'retailer', 'title', 'url']
      : state.category === 'gpu'
        ? ['price_per_g3d_1k', 'price_per_vram_gb', 'price_per_tflop', 'price_per_tok_s', 'price_per_gb6_vulkan_1k', 'price_per_gb6_opencl_1k', 'total_price', 'currency', 'g3d_score', 'fp16_tflops', 'vram_bw_gbs', 'est_tok_s', 'cards_for_70b', 'tensor_gen', 'gpu_cooling', 'gpu_form', 'gb6_vulkan', 'gb6_opencl', 'gpu_model', 'gpu_vendor', 'gpu_tier', 'vram_gb', 'vram_type', 'gpu_tdp', 'condition', 'retailer', 'title', 'url']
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
      state.visibleLimit = INITIAL_ROW_LIMIT;
      applyAndRender();
    }, 90);
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    const inField = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable);

    if (e.key === 'Escape') {
      if (els.xyTooltip && !els.xyTooltip.hidden) {
        els.xyTooltip.hidden = true;
      }
      if (els.colTooltips) {
        for (const tip of els.colTooltips.querySelectorAll('.col-tooltip')) {
          try {
            if (tip.matches(':popover-open')) tip.hidePopover();
          } catch {}
        }
      }
    }

    if (e.key === 'Escape' && active === els.searchInput && els.searchInput.value) {
      e.preventDefault();
      state.q = '';
      els.searchInput.value = '';
      applyAndRender();
      return;
    }

    if (inField || els.sourcesDialog.open || els.legalDialog.open || els.compareDialog.open || els.feedsDialog?.open) return;

    if (e.key === '/') {
      e.preventDefault();
      els.searchInput.focus();
      els.searchInput.select();
    } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      const map = { 1: 'storage', 2: 'ram', 3: 'cpu', 4: 'gpu' };
      const cat = map[e.key];
      const extUrl = getCategoryExternalUrl(cat);
      if (extUrl) window.location.href = extUrl;
      else selectCategory(cat);
    } else if (e.key === 'c' && state.pinned.size > 0) {
      e.preventDefault();
      openCompareDialog();
    } else if (e.key === '?') {
      e.preventDefault();
      openLegalDialog();
    }
  });

  // Planner event bindings
  els.raidLayout?.addEventListener('change', () => {
    state.raidLayout = els.raidLayout.value;
    applyAndRender();
  });
  els.raidTargetTb?.addEventListener('input', () => {
    state.raidTargetTb = els.raidTargetTb.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.raidMaxBays?.addEventListener('change', () => {
    state.raidMaxBays = Number(els.raidMaxBays.value || 0);
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.plannerSortCost?.addEventListener('change', () => {
    state.plannerSortCost = els.plannerSortCost.checked;
    applyAndRender();
  });
  els.clearPlannerBtn?.addEventListener('click', () => {
    state.raidTargetTb = '';
    state.raidMaxBays = 0;
    applyAndRender();
  });

  els.ramTargetGb?.addEventListener('input', () => {
    state.ramTargetGb = els.ramTargetGb.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.ramMaxSlots?.addEventListener('change', () => {
    state.ramMaxSlots = Number(els.ramMaxSlots.value || 0);
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.ramPlannerSortCost?.addEventListener('change', () => {
    state.ramPlannerSortCost = els.ramPlannerSortCost.checked;
    applyAndRender();
  });
  els.clearRamPlannerBtn?.addEventListener('click', () => {
    state.ramTargetGb = '';
    state.ramMaxSlots = 0;
    applyAndRender();
  });

  els.gpuTargetVram?.addEventListener('input', () => {
    state.gpuTargetVram = els.gpuTargetVram.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.gpuMaxCards?.addEventListener('change', () => {
    state.gpuMaxCards = Number(els.gpuMaxCards.value || 0);
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });
  els.gpuPlannerSortCost?.addEventListener('change', () => {
    state.gpuPlannerSortCost = els.gpuPlannerSortCost.checked;
    applyAndRender();
  });
  els.clearGpuPlannerBtn?.addEventListener('click', () => {
    state.gpuTargetVram = '';
    state.gpuMaxCards = 0;
    applyAndRender();
  });

  let rangeTimer;
  for (const [el, key] of [
    [els.minCap, 'minCap'],
    [els.maxCap, 'maxCap'],
    [els.minPrice, 'minPrice'],
    [els.maxPrice, 'maxPrice'],
  ]) {
    el.addEventListener('input', () => {
      clearTimeout(rangeTimer);
      rangeTimer = setTimeout(() => {
        state[key] = el.value;
        state.visibleLimit = INITIAL_ROW_LIMIT;
        applyAndRender();
      }, 120);
    });
  }

  els.clearCapBtn.addEventListener('click', () => {
    state.minCap = '';
    state.maxCap = '';
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.clearPriceBtn.addEventListener('click', () => {
    state.minPrice = '';
    state.maxPrice = '';
    state.dropsOnly = false;
    state.low30dOnly = false;
    state.liveOnly = false;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.dropsOnly?.addEventListener('change', () => {
    state.dropsOnly = els.dropsOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.low30dOnly?.addEventListener('change', () => {
    state.low30dOnly = els.low30dOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.liveOnly?.addEventListener('change', () => {
    state.liveOnly = els.liveOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.rssFeedBtn?.addEventListener('click', async () => {
    const rssParams = new URLSearchParams();
    rssParams.set('c', state.category);
    if (state.q.trim()) rssParams.set('q', state.q.trim());
    if (state.minCap !== '') rssParams.set('min_cap', state.minCap);
    if (state.maxCap !== '') rssParams.set('max_cap', state.maxCap);
    if (state.minPrice !== '') rssParams.set('min_price', state.minPrice);
    if (state.maxPrice !== '') rssParams.set('max_price', state.maxPrice);
    if (state.conditions.size !== CONDITION_OPTIONS.length) rssParams.set('condition', [...state.conditions].join(','));
    if (state.retailers !== null) rssParams.set('retailers', [...state.retailers].join(','));
    if (state.dropsOnly) rssParams.set('drops', '1');
    if (state.low30dOnly) rssParams.set('low30', '1');
    if (state.category === 'storage') {
      if (state.diskTypes.size !== ALL_DISK_TYPE_IDS.length) rssParams.set('disk_types', [...state.diskTypes].join(','));
      if (state.ifaces !== null) rssParams.set('iface', [...state.ifaces].join(','));
      if (state.driveKind !== 'all') rssParams.set('kind', state.driveKind);
      if (state.cmrOnly) rssParams.set('cmr', '1');
      if (state.hideArrayPulls) rssParams.set('no_array', '1');
      if (state.singleDrivesOnly) rssParams.set('single', '1');
    } else if (state.category === 'ram') {
      rssParams.set('ram_types', [...state.ramTypes].join(','));
      if (state.ramFormFactors.size !== RAM_FF_OPTIONS.length) rssParams.set('ram_ff', [...state.ramFormFactors].join(','));
      if (state.ecc !== 'all') rssParams.set('ecc', state.ecc);
      if (state.minSpeed > 0) rssParams.set('min_speed', String(state.minSpeed));
      if (state.kit !== 'all') rssParams.set('kit', state.kit);
    } else if (state.category === 'cpu') {
      if (state.cpuSockets !== null) rssParams.set('sockets', [...state.cpuSockets].join(','));
    } else if (state.category === 'gpu') {
      if (state.gpuTiers.size !== GPU_TIER_OPTIONS.length) rssParams.set('gpu_tiers', [...state.gpuTiers].join(','));
      if (state.gpuCooling !== 'all') rssParams.set('cooling', state.gpuCooling);
      if (state.gpuTensor3Only) rssParams.set('tensor3', '1');
      if (state.gpuLowPowerOnly) rssParams.set('low_power', '1');
      if (state.gpuPcieOnly) rssParams.set('pcie_only', '1');
    }
    const rssUrl = `${window.location.origin}/feeds/filter.xml?${rssParams.toString()}`;
    try {
      await navigator.clipboard.writeText(rssUrl);
      els.rssFeedBtn.textContent = 'Copied ✓';
      if (els.srStatus) els.srStatus.textContent = 'Filtered RSS feed URL copied.';
      setTimeout(() => {
        els.rssFeedBtn.textContent = 'RSS';
      }, 1600);
    } catch {
      window.open(rssUrl, '_blank', 'noopener');
    }
  });

  els.localeSelect?.addEventListener('change', () => {
    state.locale = els.localeSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.brandSelect.addEventListener('change', () => {
    state.brand = els.brandSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.driveKindSelect?.addEventListener('change', () => {
    state.driveKind = els.driveKindSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.cmrOnly.addEventListener('change', () => {
    state.cmrOnly = els.cmrOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.hideArrayPulls?.addEventListener('change', () => {
    state.hideArrayPulls = els.hideArrayPulls.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.singleDrivesOnly?.addEventListener('change', () => {
    state.singleDrivesOnly = els.singleDrivesOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.copyLinkBtn?.addEventListener('click', async () => {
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

  els.exportCsvBtn?.addEventListener('click', () => exportFilteredCsv());
  els.openCompareBtn.addEventListener('click', () => openCompareDialog());
  els.clearCompareBtn.addEventListener('click', () => clearPins());
  els.modalClearCompareBtn.addEventListener('click', () => {
    clearPins();
    els.compareDialog.close();
  });

  els.eccSelect.addEventListener('change', () => {
    state.ecc = els.eccSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.minSpeedSelect.addEventListener('change', () => {
    state.minSpeed = Number(els.minSpeedSelect.value || 0);
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.kitSelect.addEventListener('change', () => {
    state.kit = els.kitSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.cpuBenchOnly?.addEventListener('change', () => {
    state.cpuBenchOnly = els.cpuBenchOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.gpuBenchOnly?.addEventListener('change', () => {
    state.gpuBenchOnly = els.gpuBenchOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.gpuTensor3Only?.addEventListener('change', () => {
    state.gpuTensor3Only = els.gpuTensor3Only.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.gpuCoolingSelect?.addEventListener('change', () => {
    state.gpuCooling = els.gpuCoolingSelect.value;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.gpuLowPowerOnly?.addEventListener('change', () => {
    state.gpuLowPowerOnly = els.gpuLowPowerOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.gpuPcieOnly?.addEventListener('change', () => {
    state.gpuPcieOnly = els.gpuPcieOnly.checked;
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.xyLogX?.addEventListener('click', () => {
    state.xyLogX = !state.xyLogX;
    renderXyScatter(lastScatterFiltered);
  });

  els.xyClipOutliers?.addEventListener('click', () => {
    state.xyClipOutliers = !state.xyClipOutliers;
    renderXyScatter(lastScatterFiltered);
  });

  if (els.xyToolbar && !('focusGroup' in HTMLElement.prototype)) {
    const getToolbarBtns = () => [...els.xyToolbar.querySelectorAll('button:not([hidden])')].filter((b) => !b.closest('[hidden]'));
    els.xyToolbar.addEventListener('focusin', ({ target }) => {
      const btns = getToolbarBtns();
      if (btns.includes(target)) btns.forEach((b) => { b.tabIndex = b === target ? 0 : -1; });
    });
    els.xyToolbar.addEventListener('keydown', (e) => {
      const btns = getToolbarBtns();
      const idx = btns.indexOf(document.activeElement);
      if (idx === -1) return;
      const rtl = getComputedStyle(els.xyToolbar).direction === 'rtl';
      let next = -1;
      if (e.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + btns.length) % btns.length;
      else if (e.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + btns.length) % btns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      if (next !== -1) {
        e.preventDefault();
        btns[next].focus();
      }
    });
  }

  els.xyDetails.addEventListener('toggle', () => {
    if (els.xyDetails.open) renderXyScatter(lastScatterFiltered);
  });

  els.xySvg.addEventListener('click', () => {
    if (state.xySelectedId) {
      state.xySelectedId = null;
      renderXyScatter(lastScatterFiltered);
    }
  });

  if (typeof ResizeObserver === 'function' && els.xyStage) {
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (!els.xyDetails.open) return;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => renderXyScatter(lastScatterFiltered));
    });
    ro.observe(els.xyStage);
  }

  els.resetFiltersBtn.addEventListener('click', () => {
    resetCategoryFilters();
    state.raidTargetTb = '';
    state.raidMaxBays = 0;
    state.ramTargetGb = '';
    state.ramMaxSlots = 0;
    state.gpuTargetVram = '';
    state.gpuMaxCards = 0;
    state.visibleLimit = INITIAL_ROW_LIMIT;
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
    } else if (grp === 'brand') {
      if (state.category === 'gpu') state.gpuBrands = mode === 'all' ? null : new Set();
      else state.cpuBrands = mode === 'all' ? null : new Set();
    } else if (grp === 'interface') {
      state.ifaces = mode === 'all' ? null : new Set();
    } else if (grp === 'disk_type') {
      state.diskTypes = mode === 'all' ? new Set(ALL_DISK_TYPE_IDS) : new Set();
    } else if (grp === 'ram_type') {
      state.ramTypes = mode === 'all' ? new Set(RAM_TYPE_OPTIONS.map((r) => r.id)) : new Set();
    } else if (grp === 'ram_ff') {
      state.ramFormFactors = mode === 'all' ? new Set(RAM_FF_OPTIONS.map((r) => r.id)) : new Set();
    } else if (grp === 'cpu_socket') {
      state.cpuSockets = mode === 'all' ? null : new Set();
    } else if (grp === 'gpu_tier') {
      state.gpuTiers = mode === 'all' ? new Set(GPU_TIER_OPTIONS.map((t) => t.id)) : new Set();
    }
    state.visibleLimit = INITIAL_ROW_LIMIT;
    applyAndRender();
  });

  els.showAllBtn.addEventListener('click', () => {
    const prevCount = Math.min(state.lastSorted.length, state.visibleLimit);
    state.visibleLimit = Math.min(state.lastSorted.length, state.visibleLimit + ROW_PAGE_STEP);
    const nextSlice = state.lastSorted.slice(prevCount, state.visibleLimit);
    if (nextSlice.length > 0) {
      const frag = document.createDocumentFragment();
      for (const item of nextSlice) {
        frag.append(buildRowElement(item));
        if (state.expandedIds.has(item.id)) {
          frag.append(buildDetailRowElement(item));
        }
      }
      els.tableBody.append(frag);
    }
    els.showAllBtn.hidden = state.visibleLimit >= state.lastSorted.length;
  });

  els.mobileFiltersToggle.addEventListener('click', () => {
    const open = els.sidebarPanel.classList.toggle('is-open');
    els.mobileFiltersToggle.setAttribute('aria-expanded', String(open));
  });

  els.sourcesBtn.addEventListener('click', () => openSourcesDialog());
  els.legalBtn.addEventListener('click', () => openLegalDialog());
  els.footerLegalBtn.addEventListener('click', () => openLegalDialog());
  els.feedsBtn?.addEventListener('click', () => openFeedsDialog());
  els.footerFeedsBtn?.addEventListener('click', () => openFeedsDialog());

  for (const btn of document.querySelectorAll('button[data-copy-feed]')) {
    btn.addEventListener('click', async () => {
      const feedUrl = btn.dataset.copyFeed;
      try {
        await navigator.clipboard.writeText(feedUrl);
        btn.textContent = 'Copied!';
        els.srStatus.textContent = `Copied ${feedUrl}`;
        setTimeout(() => { btn.textContent = 'Copy URL'; }, 1500);
      } catch {
        els.srStatus.textContent = feedUrl;
      }
    });
  }

  els.syncNowBtn.addEventListener('click', async () => {
    els.syncNowBtn.disabled = true;
    els.syncStatus.textContent = 'Syncing retailers…';
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.sources = data.sources || [];
      renderSourcesTable();
      await Promise.all([loadCategoryData('storage'), loadCategoryData('ram'), loadCategoryData('cpu'), loadCategoryData('gpu')]);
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
  try {
    const rep = JSON.parse(sessionStorage.getItem('dp_reported_v1') || '[]');
    if (Array.isArray(rep)) state.reportedIds = new Set(rep);
  } catch {}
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
  syncCategoryBranding(state.category);

  try {
    await loadCategoryData(state.category);
    if (!state.affiliateConfigured) {
      loadAffiliateConfig().catch(() => {});
    }
    applyAndRender();
  } catch (err) {
    els.tableBody.replaceChildren();
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = getActiveColumns().length + 1;
    td.className = 'empty-cell';
    td.textContent = `Failed to load listings: ${err.message}`;
    tr.append(td);
    els.tableBody.append(tr);
  }
}

boot();
