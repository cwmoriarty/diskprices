import { cleanTitle, normalizeCondition, parseWarranty, roundPrice, sanitizeImageUrl, stripHtml } from './common.mjs';
import { estimateLlmTokPerSec, lookupGpuBenchmark } from '../data/gpu-benchmarks.mjs';

const EXCLUDE_GPU_RE =
  /\b(water\s*block|waterblock|gpu\s*block|backplate|riser\s*card|pcie\s*riser|gpu\s*riser|gpu\s*bracket|support\s*bracket|retention\s*bracket|rear\s*bracket|mounting\s*bracket|i\/?o\s*bracket|pci[e]?\s*bracket|slot\s*bracket|extender\s*bracket|(?:high|low|full|half)[\s-]?profile\s+bracket|(?:full|half)[\s-]?height\s+bracket|bracket\s+for|w\/?\s*screws|with\s+screws|screw\s+kit|faceplate|baffle|anti[-\s]?sag|vertical\s*mount|power\s*cable|12vhpwr|16[-\s]?pin\s*cable|adapter\s*cable|mezzanine\s+gpu\s+adapter|gpu\s+adapter|nvlink\s*bridge|sli\s*bridge|replacement\s*fan|cooling\s*fan|heat\s*dissipation|cooling\s*(?:mod|kit|shroud)|fan\s*(?:mod|shroud|kit|replacement)|modification|shunt\s*mod|cooler\s*only|shroud|heatsink\s*only|thermal\s*pad|dummy\s*card|box\s*only|empty\s*box|pcb\s*only|no\s*gpu|for\s*parts|parts\s*only|not\s*working|defective|broken|untested|artifacts?|mxm(?:\s*3\.\d)?|dgff|mobile\s+gpu|laptop\s+gpu|precision\s+7\d{3}|zbook\s+\d+|clevo|egpu\s*enclosure|thunderbolt\s*enclosure|docking\s*station|gpu\s*rack|compute\s*nodes?|baseboard|gpu\s*server|server\s*chassis|barebone|workstation\s*pc|gaming\s*pc|desktop\s*pc|laptop|notebook|motherboard|power\s*supply|\d+x\s*(a100|h100|h200|l40|rtx|v100))\b/i;

// Catch standalone bracket listings ("Dell Rear Bracket RTX A4000") while keeping real GPUs
// that include a bracket ("Quadro RTX 4000 GPU with Bracket" / "GPU w/ Low Profile Bracket").
function isBracketAccessory(text) {
  const withoutIncluded = String(text || '').replace(
    /\b(?:with|w\/|w|incl(?:uding|udes)?|plus|\+)\s+(?:(?:full|half|low|high)[\s-]?(?:height|profile)\s+|rear\s+|retention\s+|i\/?o\s+|pci[e]?\s+){0,2}brackets?\b/gi,
    ' '
  );
  return /\bbrackets?\b/i.test(withoutIncluded);
}

const BOARD_PARTNERS = [
  ['ASUS', /\b(asus|rog\s+strix|rog\s+matrix|tuf\s+gaming|proart|dual\s+rtx)\b/i],
  ['MSI', /\b(msi|ventus|suprim|gaming\s+trio|gaming\s+x)\b/i],
  ['Gigabyte', /\b(gigabyte|aorus|windforce|aero\s+oc|eagle\s+oc)\b/i],
  ['PNY', /\b(pny|xlr8|verto|vcnrtx|vcnvs)\b/i],
  ['ZOTAC', /\b(zotac|twin\s+edge|amp\s+extreme)\b/i],
  ['Sapphire', /\b(sapphire|nitro\+|pulse)\b/i],
  ['XFX', /\b(xfx|merc|qick|swft|swift)\b/i],
  ['PowerColor', /\b(powercolor|red\s+devil|hellhound|fighter)\b/i],
  ['ASRock', /\b(asrock|taichi|phantom\s+gaming|steel\s+legend|challenger)\b/i],
  ['EVGA', /\b(evga|ftw3|xc3)\b/i],
  ['Sparkle', /\b(sparkle|titan\s+oc)\b/i],
  ['Yeston', /\b(yeston|sakura)\b/i],
  ['HP', /\b(hpe|hp\s+enterprise|\bhp\b)/i],
  ['Dell', /\b(dell|poweredge)\b/i],
  ['Lenovo', /\b(lenovo|thinksystem)\b/i],
];

export function extractGpuVramGb(text) {
  const s = String(text || '');
  // Match "24GB", "16G", "48 GB GDDR6", "141GB HBM3e", avoiding "256-bit" or "12Gbps" or "28 Gbps"
  const gbMatches = [...s.matchAll(/\b(\d{1,3})\s*(?:GB|G)\b(?!\s*(?:bps|b\/s|Hz))/gi)];
  const valid = new Set([1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 16, 20, 24, 32, 40, 48, 64, 72, 80, 94, 96, 128, 141, 192]);
  for (const m of gbMatches) {
    const n = Number(m[1]);
    if (valid.has(n)) return n;
  }
  const mbMatch = s.match(/\b(256|512)\s*MB\b/i);
  if (mbMatch) return Number((Number(mbMatch[1]) / 1024).toFixed(2));
  return null;
}

export function extractGpuMemType(text) {
  const m = String(text || '').match(/\b(GDDR7|GDDR6X|GDDR6|GDDR5X|GDDR5|HBM3e|HBM3|HBM2e|HBM2|DDR4|DDR3)\b/i);
  if (!m) return '';
  const up = m[1].toUpperCase();
  if (up === 'HBM3E') return 'HBM3e';
  if (up === 'HBM2E') return 'HBM2e';
  return up;
}

export function extractGpuInterface(text) {
  const s = String(text || '');
  if (/\bsxm5\b/i.test(s)) return 'SXM5';
  if (/\bsxm4\b/i.test(s)) return 'SXM4';
  if (/\bsxm2\b/i.test(s)) return 'SXM2';
  if (/\boam\b/i.test(s)) return 'OAM';
  const pcie = s.match(/\bpci[-\s]?e(?:xpress)?\s*(?:gen\s*)?(5|4|3|2)(?:\.0)?\b/i);
  if (pcie) return `PCIe ${pcie[1]}.0`;
  if (/\bpci[-\s]?e/i.test(s)) return 'PCIe';
  return '';
}

export function extractGpuModel(title) {
  const s = String(title || '').replace(/[™®]/g, ' ');

  // 1. NVIDIA GeForce RTX 50/40/30/20 & GTX 16/10 & GT
  let m = s.match(/\b(?:GeForce\s+)?RTX\s+(5090|5080|5070\s*Ti|5070|5060\s*Ti|5060|5050|4090|4080\s*Super|4080|4070\s*Ti\s*Super|4070\s*Ti|4070\s*Super|4070|4060\s*Ti|4060|3090\s*Ti|3090|3080\s*Ti|3080|3070\s*Ti|3070|3060\s*Ti|3060|3050|2080\s*Ti|2080\s*Super|2080|2070\s*Super|2070|2060\s*Super|2060)\b/i);
  if (m) return `NVIDIA GeForce RTX ${m[1].replace(/\s+/g, ' ').replace(/\bti\b/i, 'Ti').replace(/\bsuper\b/i, 'Super')}`;

  m = s.match(/\b(?:GeForce\s+)?GTX\s+(1660\s*Ti|1660\s*Super|1660|1650\s*Super|1650|1080\s*Ti|1080|1070\s*Ti|1070|1060|1050\s*Ti|1050|980\s*Ti)\b/i);
  if (m) return `NVIDIA GeForce GTX ${m[1].replace(/\s+/g, ' ').replace(/\bti\b/i, 'Ti').replace(/\bsuper\b/i, 'Super')}`;

  m = s.match(/\bTITAN\s+(RTX|Xp|V)\b/i);
  if (m) return `NVIDIA TITAN ${m[1].toUpperCase() === 'XP' ? 'Xp' : m[1].toUpperCase()}`;

  m = s.match(/\b(?:GeForce\s+)?GT\s+(1030|730|710)\b/i);
  if (m) return `NVIDIA GeForce GT ${m[1]}`;

  // 2. NVIDIA RTX PRO Blackwell & RTX Ada Generation
  m = s.match(/\bRTX\s+PRO\s+(6000|5000|4500|4000)\b/i);
  if (m) return `NVIDIA RTX PRO ${m[1]} Blackwell`;

  m = s.match(/\bRTX\s+(6000|5000|4500|4000|2000)\s*(SFF\s+)?Ada\b/i);
  if (m) return `NVIDIA RTX ${m[1]}${m[2] ? ' SFF' : ''} Ada`;

  // 3. NVIDIA RTX A-Series workstation (A6000, A5500, A5000, A4500, A4000, A2000, A1000, A400)
  m = s.match(/\bRTX\s+(A6000|A5500|A5000|A4500|A4000|A2000|A1000|A400)\b/i);
  if (m) return `NVIDIA RTX ${m[1].toUpperCase()}`;

  // 4. NVIDIA Quadro RTX / GV / GP / P / M / K / NVS / T-Series
  m = s.match(/\bQuadro\s+RTX\s+(8000|6000|5000|4000)\b/i);
  if (m) return `NVIDIA Quadro RTX ${m[1]}`;

  m = s.match(/\bQuadro\s+(GV100|GP100|P6000|P5000|P4000|P2200|P2000|P1000|P620|P600|P400|M6000|M5000|M4000|M2000|K6000|K5200|K5000|K4200|K2200|K620)\b/i);
  if (m) return `NVIDIA Quadro ${m[1].toUpperCase()}`;

  m = s.match(/\b(?:NVIDIA\s+|Quadro\s+)?(NVS\s*(?:510|315|310|295|290))\b/i);
  if (m) return `NVIDIA ${m[1].toUpperCase().replace(/\s+/g, ' ').replace(/NVS(\d)/, 'NVS $1')}`;

  m = s.match(/\b(?:NVIDIA\s+|Quadro\s+)?(K620|K2200|K4200|K5200|K6000|P400|P600|P620|P1000|P2000|P2200|P4000|P5000|P6000|M2000|M4000|M5000|M6000)\b/i);
  if (m && /\b(nvidia|quadro|graphics|video|gpu|pcie|pci-e|fh|hh)\b/i.test(s)) {
    return `NVIDIA Quadro ${m[1].toUpperCase()}`;
  }

  m = s.match(/\b(?:NVIDIA|PNY|Dell|HP|HPE|Lenovo)\b.*\b(T1000|T600|T400)\b/i);
  if (m && !/\bpoweredge\s+t\d+/i.test(s)) return `NVIDIA ${m[1].toUpperCase()}`;

  // 5. NVIDIA Datacenter / AI (H200, H100, L40S, L40, L4, A100, A40, A30, A16, A10, A2, Tesla V100/P100/P40/P4/T4/M60/M40/M10/K80/K40/K20X)
  m = s.match(/\b(?:NVIDIA|H-Series|L-Series|A-Series|Tesla)\b.*?\b(H200|H100|L40S|L40|L4|A100|A40|A30|A16|A10|A2)\b/i);
  if (m) return `NVIDIA ${m[1].toUpperCase()}`;

  m = s.match(/\bTesla\s+(V100|P100|P40|P4|T4|M60|M40|M10|M2090|K80|K40|K20X|K20)\b/i);
  if (m) return `NVIDIA Tesla ${m[1].toUpperCase()}`;

  m = s.match(/\bGRID\s+(K2)\b/i);
  if (m) return `NVIDIA GRID ${m[1].toUpperCase()}`;

  m = s.match(/\bUCSC-GPU-(H200|H100|L40S|L40|L4|A100|A40|A30|A16|A10|A2|V100|P100|P40|P4|T4)\b/i);
  if (m) {
    const code = m[1].toUpperCase();
    return /^(V100|P100|P40|P4|T4)$/.test(code) ? `NVIDIA Tesla ${code}` : `NVIDIA ${code}`;
  }

  // 6. AMD Radeon RX 9000 / 7000 / 6000 / 5000 / 500
  m = s.match(/\b(?:Radeon\s+)?RX\s+(9070\s*XT|9070|9060\s*XT|9060|7900\s*XTX|7900\s*XT|7900\s*GRE|7800\s*XT|7700\s*XT|7600\s*XT|7600|6950\s*XT|6900\s*XT|6800\s*XT|6800|6750\s*XT|6700\s*XT|6650\s*XT|6600\s*XT|6600|6500\s*XT|6400|5700\s*XT|5700|5600\s*XT|5500\s*XT|590|580|570|560|550)\b/i);
  if (m) return `AMD Radeon RX ${m[1].replace(/\s+/g, ' ').toUpperCase()}`;

  // 7. AMD Radeon PRO & Instinct
  m = s.match(/\bRadeon\s+Pro\s+(VII|W7900|W7800|W7700|W7600|W7500|W6800|W6600|W6400|W5700|W5500|WX\s*7100|WX\s*5100|WX\s*4100|WX\s*3200|WX\s*3100|WX\s*2100)\b/i);
  if (m) return `AMD Radeon PRO ${m[1].toUpperCase().replace(/WX(\d)/, 'WX $1')}`;

  m = s.match(/\bInstinct\s+(MI300X|MI250X|MI250|MI210|MI100|MI50)\b/i);
  if (m) return `AMD Instinct ${m[1].toUpperCase()}`;

  // 8. Intel Arc
  m = s.match(/\bArc\s+Pro\s+(A60|A50|A40)\b/i);
  if (m) return `Intel Arc Pro ${m[1].toUpperCase()}`;

  m = s.match(/\bArc\s+(B580|B570|A770|A750|A580|A380|A310)\b/i);
  if (m) return `Intel Arc ${m[1].toUpperCase()}`;

  return '';
}

function detectGpuVendor(model, title, vendor) {
  const hay = `${model} ${title} ${vendor}`.toLowerCase();
  if (/\b(nvidia|geforce|rtx|gtx|quadro|tesla|nvs|h100|h200|l40|a100)\b/.test(hay)) return 'NVIDIA';
  if (/\b(amd|radeon|instinct|rdna|rx\s*\d{3,4})\b/.test(hay)) return 'AMD';
  if (/\b(intel|arc\s+[ab]\d{3})\b/.test(hay)) return 'Intel';
  return '';
}

function detectBoardPartner(title, vendor, gpuVendor) {
  const hay = `${title} ${vendor}`;
  for (const [name, re] of BOARD_PARTNERS) {
    if (re.test(hay)) return name;
  }
  return gpuVendor || '';
}

function inferGpuTier(model, title) {
  const hay = `${model} ${title}`.toLowerCase();
  if (/\b(h200|h100|l40s?|l4|a100|a40|a30|a16|a10|a2|tesla|instinct|datacenter|data\s*center|accelerator|sxm\d|oam)\b/.test(hay)) {
    return 'datacenter';
  }
  if (/\b(quadro|rtx\s+a\d{3,4}|rtx\s+\d{4}\s*(?:sff\s+)?ada|rtx\s+pro|radeon\s+pro|arc\s+pro|nvs|workstation|\bt(?:1000|600|400)\b)\b/.test(hay)) {
    return 'workstation';
  }
  return 'desktop';
}

export function detectGpuCooling(title, bench, gpuTier) {
  const s = String(title || '').toLowerCase();
  if (/\b(passive|fanless|no\s+fan|heatsink\s+cooled)\b/.test(s)) return 'passive';
  if (/\b(blower|turbo\s+edition)\b/.test(s)) return 'blower';
  if (/\b(active\s+cool|active\s+fan|dual[\s-]?fan|triple[\s-]?fan|twin\s+edge|windforce|ventus|suprim|tuf\s+gaming|rog\s+strix|liquid\s+cool|aio)\b/.test(s)) {
    return 'active';
  }
  if (bench?.cooling) return bench.cooling;
  if (gpuTier === 'datacenter') return 'passive';
  if (gpuTier === 'workstation') return 'blower';
  return 'active';
}

export function detectGpuForm(title, iface, bench) {
  const s = String(title || '').toLowerCase();
  if (/^sxm|^oam/i.test(iface || '') || /\b(sxm[245]?|oam)\b/.test(s)) return 'sxm';
  if (bench?.lowProfile || /\b(low[\s-]?profile|half[\s-]?height|\blp\b|\bhhhl\b|\bsff\b)\b/.test(s)) {
    return 'low_profile';
  }
  return 'pcie';
}

export function parseGpuListing(raw) {
  const title = cleanTitle(raw.title);
  if (!title) return null;

  const price = Number(raw.price);
  const shipping = Math.max(0, Number.isFinite(Number(raw.shipping)) ? Number(raw.shipping) : 0);
  if (!Number.isFinite(price) || price < 15 || price > 60000) return null;
  const totalPrice = Number((price + shipping).toFixed(2));

  const fullText = `${title} ${raw.variantTitle || ''} ${raw.productType || ''} ${(raw.tags || []).join(' ')}`;
  if (EXCLUDE_GPU_RE.test(fullText) || isBracketAccessory(title)) return null;

  const model = extractGpuModel(fullText);
  const rawVram = extractGpuVramGb(fullText);
  const bench = lookupGpuBenchmark(model, rawVram);

  if (!model && !bench) return null;

  const gpuVendor = bench?.vendor || detectGpuVendor(model, title, raw.vendor);
  if (!gpuVendor) return null;

  const canonicalModel = bench?.model || model;
  const vramGb = rawVram || bench?.vramGb || null;
  const memType = extractGpuMemType(fullText) || bench?.memType || '';
  const gpuTier = bench?.tier || inferGpuTier(canonicalModel, fullText);
  const tdp = bench?.tdp || null;
  const iface = extractGpuInterface(fullText) || 'PCIe';
  const partner = detectBoardPartner(title, raw.vendor, gpuVendor);

  const g3d = bench?.g3d || null;
  const gb6OpenCL = bench?.gb6OpenCL || null;
  const gb6Vulkan = bench?.gb6Vulkan || null;
  const fp16Tflops = bench?.fp16Tflops ?? null;
  const vramBwGbs = bench?.bandwidthGbs ?? null;
  const tensorGen = bench ? (bench.tensorGen ?? 0) : null;
  const gpuCooling = detectGpuCooling(fullText, bench, gpuTier);
  const gpuForm = detectGpuForm(fullText, iface, bench);
  const estTokS = bench?.estTokS ?? estimateLlmTokPerSec({
    vendor: gpuVendor,
    model: canonicalModel,
    vramGb,
    bandwidthGbs: vramBwGbs,
    tensorGen: tensorGen ?? 0,
  });
  const cardsFor70b = vramGb && vramGb >= 6 ? Math.ceil(46 / vramGb) : null;

  const pricePerG3d1k = g3d ? Number(((totalPrice / g3d) * 1000).toFixed(2)) : null;

  // Impossible-price floor: reject accessories, empty boxes, or dead parts whose price is
  // physically impossible for a working GPU of that benchmark tier (even with novel phrasing).
  if (g3d) {
    if (g3d >= 8000 && pricePerG3d1k < 3.0) return null;
    if (g3d >= 15000 && totalPrice < 75) return null;
    if (g3d >= 25000 && totalPrice < 180) return null;
  }

  const pricePerGb6OpenCL1k = gb6OpenCL ? Number(((totalPrice / gb6OpenCL) * 1000).toFixed(2)) : null;
  const pricePerGb6Vulkan1k = gb6Vulkan ? Number(((totalPrice / gb6Vulkan) * 1000).toFixed(2)) : null;
  const pricePerVramGb = vramGb && vramGb >= 1 ? Number((totalPrice / vramGb).toFixed(2)) : null;
  const pricePerTflop = fp16Tflops && fp16Tflops > 0 ? Number((totalPrice / fp16Tflops).toFixed(2)) : null;
  const pricePerTokS = estTokS && estTokS > 0 ? Number((totalPrice / estTokS).toFixed(2)) : null;

  // Primary unit metric stored in price_per_gb for consistent backend sorting
  const primarySortMetric = pricePerG3d1k ?? pricePerGb6Vulkan1k ?? pricePerVramGb ?? totalPrice;

  const condition = normalizeCondition(`${raw.condition || ''} ${fullText}`, raw.defaultCondition || 'new');
  const warranty = parseWarranty(`${title} ${stripHtml(raw.body || '')}`, raw.defaultWarranty || '');

  return {
    id: `${raw.retailer}:${raw.externalId || raw.url}`,
    category: 'gpu',
    retailer: raw.retailer,
    retailer_name: raw.retailerName,
    locale: raw.locale || 'us',
    currency: raw.currency || 'USD',
    title,
    brand: gpuVendor,
    sku: cleanTitle(raw.sku || ''),
    price: roundPrice(price, 2),
    shipping: roundPrice(Number.isFinite(shipping) ? shipping : 0, 2),
    total_price: totalPrice,
    capacity_gb: vramGb || 0,
    price_per_gb: roundPrice(primarySortMetric, 4),
    price_per_tb: roundPrice(primarySortMetric, 4),
    condition,
    warranty,
    in_stock: raw.inStock !== false,
    buying_option: raw.buyingOption || 'buy_now',
    seller: cleanTitle(raw.seller || ''),
    seller_rating: raw.sellerRating != null ? Number(raw.sellerRating) : null,
    url: raw.url,
    image_url: sanitizeImageUrl(raw.imageUrl),
    // Storage/RAM/CPU fields left empty
    disk_type: '',
    form_factor: gpuTier === 'datacenter' ? 'Datacenter' : gpuTier === 'workstation' ? 'Workstation' : 'Desktop',
    technology: memType,
    interface: iface,
    rpm: null,
    recording_tech: '',
    ram_type: '',
    ram_form_factor: '',
    buffered: '',
    modules: null,
    module_gb: null,
    kit_label: '',
    speed_mts: null,
    cas_latency: null,
    ecc: 0,
    cpu_model: '',
    cpu_socket: '',
    cpu_cores: null,
    cpu_threads: null,
    cpu_base_ghz: null,
    cpu_tdp: null,
    passmark_score: null,
    passmark_single: null,
    gb6_multi: null,
    gb6_single: null,
    price_per_passmark_1k: null,
    price_per_gb6_1k: null,
    price_per_gb6_single_1k: null,
    price_per_core: null,
    // GPU-specific fields
    gpu_model: canonicalModel,
    gpu_vendor: gpuVendor,
    gpu_partner: partner,
    gpu_tier: gpuTier,
    vram_gb: vramGb,
    vram_type: memType,
    gpu_tdp: tdp,
    g3d_score: g3d,
    gb6_opencl: gb6OpenCL,
    gb6_vulkan: gb6Vulkan,
    price_per_g3d_1k: pricePerG3d1k,
    price_per_gb6_opencl_1k: pricePerGb6OpenCL1k,
    price_per_gb6_vulkan_1k: pricePerGb6Vulkan1k,
    price_per_vram_gb: pricePerVramGb,
    fp16_tflops: fp16Tflops,
    vram_bw_gbs: vramBwGbs,
    tensor_gen: tensorGen,
    price_per_tflop: pricePerTflop,
    gpu_cooling: gpuCooling,
    gpu_form: gpuForm,
    est_tok_s: estTokS,
    cards_for_70b: cardsFor70b,
    price_per_tok_s: pricePerTokS,
  };
}
