import { cleanTitle, detectBrand, normalizeCondition, parseWarranty, roundPrice, sanitizeImageUrl, stripHtml } from './common.mjs';
import { detectArrayPull, detectDriveKind, detectWhiteLabel, lookupDriveCatalog } from '../data/drive-catalog.mjs';

const REJECT_TITLE_RE = new RegExp([
  '\\b(enclosure|caddy|sled|bracket|mounting\\s+kit|rail\\s+kit|bezel|backplane)\\b',
  '\\b(adapter|converter|cable|cord|dock|docking\\s+station|duplicator|cloner)\\b',
  '\\b(card\\s+reader|usb\\s+hub|multi-port\\s+hub|charger|power\\s+adapter|power\\s+supply)\\b',
  '\\b(heatsink\\s+only|thermal\\s+pad|cooling\\s+fan|handheld\\s+fan|earbuds|speaker)\\b',
  '\\b(carrying\\s+case|travel\\s+case|protective\\s+case|hard\\s*disk\\s+case|hdd\\s+case|ssd\\s+case|drive\\s+case|disk\\s+case|sleeve|pouch|bag|sticker)\\b',
  '\\b(raid\\s+controller|hba\\s+card|pcie\\s+card|riser\\s+card|network\\s+card|nic)\\b',
  '\\b(diskless|empty\\s+bay|no\\s+drive|drives?\\s+not\\s+included|barebone|chassis)\\b',
  '\\b(tray\\s+only|caddy\\s+only|replacement\\s+tray|hard\\s+drive\\s+tray)\\b',
  '\\b(for\\s+m\\.2|for\\s+2\\.5|for\\s+3\\.5)\\b.*\\b(enclosure|case|dock|adapter)\\b',
  '\\b(server\\s+design\\s+lab|configure-to-order|1u\\s+server|2u\\s+server|4u\\s+server|tower\\s+server)\\b',
  '\\b(motherboard|cpu\\s+cooler|graphics\\s+card|gpu|webcam|keyboard|mouse|monitor|laptop|desktop\\s+pc)\\b',
  '\\b(hm[\\s-]?smr|host[\\s-]?managed(?:\\s*[-–]?\\s*smr)?|zoned\\s+block)\\b',
  '\\b(for\\s+parts|parts\\s+only|not\\s+working|broken|untested|pcb\\s+only|logic\\s+board\\s+only|box\\s+only|empty\\s+box)\\b',
].join('|'), 'i');

const RAM_ONLY_RE = /\b(ddr[2345]l?|rdimm|lrdimm|udimm|so-?dimm|pc[2345]l?-\d{4,5})\b/i;
const DRIVE_SIGNAL_RE = /\b(hdd|ssd|nvme|hard\s*drive|solid\s*state|exos|ultrastar|ironwolf|barracuda|skyhawk|red\s+plus|red\s+pro|micro\s*sd(?:xc|hc)?|sdxc|sdhc|cfexpress|cfast|compact\s*flash|flash\s*drive|thumb\s*drive|usb\s*flash|lto-?[3-9]|bd-?re?|dvd-?r|cd-?r|u\.2|u\.3|m\.2|sas\s*12g|sata\s*6g|7\.?2k\s*rpm|10k\s*rpm|15k\s*rpm|5400\s*rpm|7200\s*rpm)\b/i;

export const DISK_TYPES = [
  { id: 'internal_hdd', label: 'Internal 3.5" HDD', group: 'Hard Drives', formFactor: 'Internal 3.5"', technology: 'HDD' },
  { id: 'internal_hdd25', label: 'Internal 2.5" HDD', group: 'Hard Drives', formFactor: 'Internal 2.5"', technology: 'HDD' },
  { id: 'internal_sas', label: 'Internal SAS HDD', group: 'Hard Drives', formFactor: 'Internal SAS', technology: 'HDD' },
  { id: 'internal_sshd', label: 'Internal SSHD', group: 'Hard Drives', formFactor: 'Internal Hybrid', technology: 'SSHD' },
  { id: 'external_hdd', label: 'External 3.5" HDD', group: 'Hard Drives', formFactor: 'External 3.5"', technology: 'HDD' },
  { id: 'external_hdd25', label: 'External 2.5" HDD', group: 'Hard Drives', formFactor: 'External 2.5"', technology: 'HDD' },
  { id: 'm2_nvme', label: 'M.2 NVMe SSD', group: 'Solid State', formFactor: 'M.2 NVMe', technology: 'SSD' },
  { id: 'm2_ssd', label: 'M.2 SATA SSD', group: 'Solid State', formFactor: 'M.2 SATA', technology: 'SSD' },
  { id: 'internal_ssd', label: 'Internal 2.5" SSD', group: 'Solid State', formFactor: 'Internal 2.5"', technology: 'SSD' },
  { id: 'u2', label: 'U.2 / U.3 NVMe SSD', group: 'Solid State', formFactor: 'U.2 / U.3', technology: 'SSD' },
  { id: 'external_ssd', label: 'External SSD', group: 'Solid State', formFactor: 'External', technology: 'SSD' },
  { id: 'microsd', label: 'microSD', group: 'Flash & Media', formFactor: 'microSD', technology: 'Flash' },
  { id: 'sd_card', label: 'SD Card', group: 'Flash & Media', formFactor: 'SD Card', technology: 'Flash' },
  { id: 'cfexpress', label: 'CFexpress', group: 'Flash & Media', formFactor: 'CFexpress', technology: 'Flash' },
  { id: 'cfast_card', label: 'CFast', group: 'Flash & Media', formFactor: 'CFast', technology: 'Flash' },
  { id: 'cf_card', label: 'CompactFlash', group: 'Flash & Media', formFactor: 'CompactFlash', technology: 'Flash' },
  { id: 'usb_flash', label: 'USB Flash', group: 'Flash & Media', formFactor: 'USB Flash', technology: 'Flash' },
  { id: 'tape', label: 'LTO Tape', group: 'Flash & Media', formFactor: 'Tape', technology: 'Tape' },
  { id: 'optical', label: 'Optical (BD/DVD)', group: 'Flash & Media', formFactor: 'Optical', technology: 'Optical' },
];

const DISK_TYPE_MAP = new Map(DISK_TYPES.map((d) => [d.id, d]));

function scrubCapacityNoise(title) {
  return String(title || '')
    .replace(/\b(?:supports?\s+)?(?:up\s+to|max(?:imum)?|fits?)\s+\d+(?:\.\d+)?\s*(?:tb|gb)\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:gb|mb|kb)\s*\/\s*s(?:ec)?\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:gbps|mbps|gbit)\b/gi, ' ')
    .replace(/\b\d+\s*mb\s*(?:cache|buffer|dram)\b/gi, ' ');
}

export function extractStorageDriveCount(title) {
  const scrubbed = scrubCapacityNoise(title);

  // 1. Explicit total + kit like "16TB (2x8TB)" or "8TB (2 x 4TB)"
  const totalWithKit = scrubbed.match(/\b\d+(?:\.\d+)?\s*(?:tb|gb)\s*[\(\[]\s*(\d{1,2})\s*[x×]\s*\d+(?:\.\d+)?\s*(?:tb|gb)\s*[\)\]]/i);
  if (totalWithKit) {
    const qty = Number(totalWithKit[1]);
    if (qty >= 2 && qty <= 24) return qty;
  }

  // 2. Multiplier kit without explicit total: "2x 4TB", "4x8TB"
  const multKit = scrubbed.match(/\b(\d{1,2})\s*[x×]\s*(\d+(?:\.\d+)?)\s*(tb|gb)\b/i);
  if (multKit) {
    const qty = Number(multKit[1]);
    const unitGb = toDecimalGb(Number(multKit[2]), multKit[3]);
    if (qty >= 2 && qty <= 24 && unitGb >= 16) return qty;
  }

  // 3. Explicit pack or lot multiplier: "(10 Pack)", "2-Pack", "Pack of 4", "Lot of 8", "Qty 4"
  const packMatch = scrubbed.match(/\b(\d{1,2})\s*[-]?\s*pack\b|\b(?:pack|lot)\s+of\s+(\d{1,2})\b|\bqty\.?\s*(\d{1,2})\b/i);
  if (packMatch) {
    const n = Number(packMatch[1] || packMatch[2] || packMatch[3]);
    if (n >= 2 && n <= 24) return n;
  }

  return 1;
}

export function extractStorageCapacityGb(title) {
  // Strip "supports up to X TB", "up to X TB", "max X TB", read/write speeds like "7000MB/s", "12Gb/s", "6Gbps", "512MB cache"
  const scrubbed = scrubCapacityNoise(title);

  // 1. Explicit total + kit like "16TB (2x8TB)" or "8TB (2 x 4TB)"
  const totalWithKit = scrubbed.match(/\b(\d+(?:\.\d+)?)\s*(tb|gb)\s*[\(\[]\s*\d+\s*[x×]\s*\d+(?:\.\d+)?\s*(?:tb|gb)\s*[\)\]]/i);
  if (totalWithKit) {
    return toDecimalGb(Number(totalWithKit[1]), totalWithKit[2]);
  }

  // 2. Multiplier kit without explicit total: "2x 4TB", "2 x 16TB", "4x2TB"
  const multKit = scrubbed.match(/\b(\d{1,2})\s*[x×]\s*(\d+(?:\.\d+)?)\s*(tb|gb)\b/i);
  if (multKit) {
    const qty = Number(multKit[1]);
    const unitGb = toDecimalGb(Number(multKit[2]), multKit[3]);
    if (qty >= 1 && qty <= 24 && unitGb >= 16) {
      return qty * unitGb;
    }
  }

  // 3. Explicit pack or lot multiplier: "(2-Pack) ... 4TB", "Lot of 4 8TB", "128GB (5 Pack)"
  let packMultiplier = 1;
  const packMatch = scrubbed.match(/\b(\d{1,2})\s*[-]?\s*pack\b|\b(?:pack|lot)\s+of\s+(\d{1,2})\b/i);
  if (packMatch) {
    const n = Number(packMatch[1] || packMatch[2]);
    if (n >= 2 && n <= 24) packMultiplier = n;
  }

  // 4. Find standard TB or GB token (prefer TB over GB if both appear, e.g. "4TB ... 256MB cache" or "1.92TB")
  const tbMatches = [...scrubbed.matchAll(/\b(\d+(?:\.\d+)?)\s*tb\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 0.1 && n <= 128);
  if (tbMatches.length > 0) {
    return tbMatches[0] * 1000 * packMultiplier;
  }

  const gbMatches = [...scrubbed.matchAll(/\b(\d+(?:\.\d+)?)\s*gb\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 16 && n <= 100000);
  if (gbMatches.length > 0) {
    return gbMatches[0] * packMultiplier;
  }

  return null;
}

function toDecimalGb(val, unit) {
  return unit.toLowerCase() === 'tb' ? val * 1000 : val;
}

function stripNegatedTerms(text) {
  return String(text || '')
    .replace(/\[\s*not\s+(?:a\s+|an\s+|for\s+)?(?:nvme|m\.2|sata|sas|hdd|ssd|hard\s*drive)(?:\s*\/\s*(?:nvme|m\.2|sata|sas|hdd|ssd))*\s*\]/gi, ' ')
    .replace(/\(\s*not\s+(?:a\s+|an\s+|for\s+)?(?:nvme|m\.2|sata|sas|hdd|ssd|hard\s*drive)(?:\s*\/\s*(?:nvme|m\.2|sata|sas|hdd|ssd))*\s*\)/gi, ' ')
    .replace(/\bnot\s+(?:a\s+|an\s+|for\s+)?(?:nvme|m\.2|sata|sas)(?:\s*\/\s*(?:nvme|m\.2|sata|sas))*\b/gi, ' ')
    .replace(/\b(?:faster|better|quieter|smaller|quicker)\s+than\s+(?:a\s+|an\s+|standard\s+|traditional\s+)?(?:desktop\s+|external\s+|portable\s+)?(?:hdd|hard\s*drive|ssd|nvme)\b/gi, ' ');
}

export function classifyDiskType(title, productType = '', tags = '') {
  const s = stripNegatedTerms(`${title || ''} ${productType || ''} ${tags || ''}`).toLowerCase();

  if (/\blto[\s-]?[3-9]\b|\bultrium\b|\btape\s+cartridge\b/.test(s)) return 'tape';
  if (/\b(bd-?re?|dvd[+-]rw?|cd-?rw?|blu-?ray\s+disc)\b/.test(s)) return 'optical';
  if (/\b(micro\s*sd|microsdxc|microsdhc|tf\s+card)\b/.test(s)) return 'microsd';
  if (/\bcfexpress\b/.test(s)) return 'cfexpress';
  if (/\bcfast\b/.test(s)) return 'cfast_card';
  if (/\b(compact\s*flash|cf\s+card)\b/.test(s)) return 'cf_card';
  if (/\b(sdxc|sdhc|sd\s+card|sd\s+memory\s+card)\b/.test(s)) return 'sd_card';
  if (/\b(usb\s+(?:3\.[012]|2\.0|c|type-c)?\s*flash\s+drive|flash\s+drive|thumb\s+drive|pendrive|jumpdrive)\b/.test(s)) {
    return 'usb_flash';
  }

  const isBareShuckedInternal = /\b3\.5\s*(?:in|inch|"|'')?\b/.test(s)
    && /\b(sata|sas[\s-]?[123]?)\b/.test(s)
    && /\b(wd\d{2,3}e[a-z]{3}|huh\d+|hus\d+|wuh\d+|st\d+000nm|shucked|white[\s-]?label)\b/.test(s)
    && !/\b(usb\s*[234]|usb-c|type-c|thunderbolt|enclosure|desktop\s+external|my\s+book|elements\s+desktop|expansion\s+desktop)\b/.test(s);
  const isExternal = !isBareShuckedInternal
    && /\b(external|externe|externes|externa|portable|rugged|pocket|game\s+drive|my\s+book|my\s+passport|elements\s+desktop|easystore|canvio|expansion\s+desktop|one\s+touch|multibay|minipro|novis|mobius|fortis|shadow\s+dura|helix)\b/.test(s);
  const isSsd = /\b(ssd|solid\s*state|nvme|3d\s*tlc|3d\s*nand|qlc|mlc|dwpd)\b/.test(s);
  const isSpinningSignal = /\b(hdd|7\.?2k|7200\s*rpm|5400\s*rpm|10k\s*rpm|15k\s*rpm|cmr|smr|helium|exos|ultrastar|ironwolf|barracuda|skyhawk|red\s+plus|red\s+pro|gold\s+enterprise|n300|mg0\d)\b/.test(s);
  const isHdd = isSpinningSignal || /\bhard\s*drive\b/.test(s);
  const isU2 = /\b(u\.2|u\.3|sff-8639)\b/.test(s);
  const isM2 = /\b(m\.2|2280|2242|2230|2260|22110)\b/.test(s);
  const isNvme = /\b(nvme|pcie|gen\s*[345](?:\.0)?\s*x4)\b/.test(s);
  const isSas = /\b(sas[\s-]?[123]?|12gb\/s|12g\s+sas|24g\s+sas)\b/.test(s);
  const is25 = /\b(2\.5(?:\s*in|\s*inch|"|'')?|sff\b)\b/.test(s);
  const is35 = /\b(3\.5(?:\s*in|\s*inch|"|'')?|lff\b)\b/.test(s);

  if (isU2 && isSsd) return 'u2';
  if (isExternal) {
    // Marketing titles like "External SSD Portable Hard Drive" should still classify as external_ssd
    if (isSsd && !isSpinningSignal) return 'external_ssd';
    if (is25 && !is35) return 'external_hdd25';
    return 'external_hdd';
  }
  if (isM2) {
    if (isNvme || !/\bsata\b/.test(s)) return 'm2_nvme';
    return 'm2_ssd';
  }
  if (isNvme && isSsd && !isU2) return 'm2_nvme';
  if (/\b(sshd|hybrid\s+hard\s+drive|firecuda\s+2\.5.*sshd)\b/.test(s)) return 'internal_sshd';
  if (isSsd && !/\bhybrid\s+hdd\b/.test(s)) {
    if (isU2) return 'u2';
    return 'internal_ssd';
  }
  if (isSas && !isSsd) return 'internal_sas';
  if (is25 && !is35 && isHdd) return 'internal_hdd25';
  if (isHdd || is35) return 'internal_hdd';
  return null;
}

export function detectInterface(title, diskType) {
  const s = stripNegatedTerms(title).toLowerCase();
  if (/\bpcie\s*(?:gen\s*)?5(?:\.0)?\b|\bgen\s*5x4\b/.test(s)) return 'PCIe 5.0';
  if (/\bpcie\s*(?:gen\s*)?4(?:\.0)?\b|\bgen\s*4x4\b/.test(s)) return 'PCIe 4.0';
  if (/\bpcie\s*(?:gen\s*)?3(?:\.0)?\b|\bgen\s*3x4\b/.test(s)) return 'PCIe 3.0';
  if (/\bthunderbolt\s*[345]?\b/.test(s)) return 'Thunderbolt';
  if (/\busb4\b|\busb\s*4\b/.test(s)) return 'USB4';
  if (/\busb[\s-]*c\b|\btype[\s-]*c\b|\busb\s*3\.2\b/.test(s)) return 'USB-C / 3.2';
  if (/\busb\s*3\.[01]\b|\busb\s*3\b/.test(s)) return 'USB 3.0';
  if (/\busb\s*2\.0\b|\busb\s*2\b/.test(s)) return 'USB 2.0';
  if (/\bsas[\s-]?[123]?\b|\b12gb\/s\b|\b12g\b/.test(s)) return 'SAS';
  if (/\bsata\b|\b6gb\/s\b/.test(s)) return 'SATA';
  if (/\bnvme\b/.test(s)) return 'NVMe';
  if (diskType === 'm2_nvme' || diskType === 'u2') return 'NVMe';
  if (diskType === 'internal_sas') return 'SAS';
  if (diskType === 'internal_hdd' || diskType === 'internal_hdd25' || diskType === 'internal_ssd' || diskType === 'm2_ssd') {
    return 'SATA';
  }
  if (diskType === 'external_hdd' || diskType === 'external_hdd25' || diskType === 'external_ssd' || diskType === 'usb_flash') {
    return 'USB 3.0';
  }
  if (diskType === 'cfexpress') return 'CFexpress';
  if (diskType === 'cfast_card') return 'CFast';
  if (diskType === 'microsd') return 'microSD';
  if (diskType === 'sd_card') return /\buhs-?ii\b/.test(s) ? 'SD UHS-II' : 'SD';
  if (diskType === 'cf_card') return 'CF';
  if (diskType === 'tape') return 'LTO';
  return '';
}

export function detectRpm(title) {
  const s = String(title || '').toLowerCase();
  if (/\b15k\b|\b15000\s*rpm\b/.test(s)) return 15000;
  if (/\b10k\b|\b10000\s*rpm\b/.test(s)) return 10000;
  if (/\b7\.2k\b|\b7200\s*rpm\b/.test(s)) return 7200;
  if (/\b5\.9k\b|\b5900\s*rpm\b/.test(s)) return 5900;
  if (/\b5\.4k\b|\b5400\s*rpm\b/.test(s)) return 5400;
  return null;
}

const VERIFIED_CMR_FAMILY_RE = /\b(exos|ultrastar|(?:wd|western\s+digital)\s+(?:gold|red\s+(?:plus|pro)|purple\s+pro)|ironwolf|skyhawk\s+ai|toshiba\s+(?:mg\b|n300|x300)|mg0[4-9][a-z0-9]*|helium|sas\s*12gb?(?:\/s|ps)?|12gb\/s\s*sas|nearline|enterprise\s+(?:capacity|hdd|hard\s*drive|drive))\b/i;

export function detectRecordingTech(title) {
  const s = String(title || '').toLowerCase();
  if (/\b(smr|hm-?smr|host[\s-]managed|hc6\d0)\b/.test(s)) return 'SMR';
  const entry = lookupDriveCatalog(title);
  if (entry) {
    if (entry.recording === 'SMR') return 'SMR';
    if (entry.recording === 'CMR') return 'CMR';
    if (entry.recording === 'mixed') {
      return /\bcmr\b/.test(s) ? 'CMR' : 'possible_smr';
    }
  }
  if (/\bcmr\b/.test(s)) return 'CMR';
  if (VERIFIED_CMR_FAMILY_RE.test(s)) return 'CMR';
  return '';
}

export function parseStorageListing(raw) {
  const title = cleanTitle(raw.title);
  if (!title) return null;

  const productType = cleanTitle(raw.productType || '');
  const tags = Array.isArray(raw.tags) ? raw.tags.join(' ') : String(raw.tags || '');
  const body = stripHtml(raw.body || '');

  // Reject RAM listings and non-drive accessories
  if (RAM_ONLY_RE.test(title) && !/\b(ssd|hdd|nvme|hard\s*drive|solid\s*state)\b/i.test(title)) {
    return null;
  }
  if (REJECT_TITLE_RE.test(title)) {
    // Allow enterprise drives mounted in a tray (e.g. "Enterprise Drive in Gen11 Tray" or "with Tray")
    const isDriveInTray = /\b(ssd|hdd|hard\s*drive|solid\s*state)\b/i.test(title) && /\b(in\s+\w+\s+tray|with\s+tray|w\/\s*tray)\b/i.test(title);
    if (!isDriveInTray) return null;
  }
  if (!DRIVE_SIGNAL_RE.test(`${title} ${productType} ${tags}`)) {
    return null;
  }

  const price = Number(raw.price);
  const shipping = Math.max(0, Number(raw.shipping || 0));
  if (!Number.isFinite(price) || price <= 0) return null;
  const totalPrice = roundPrice(price + shipping, 2);
  if (totalPrice < 3 || totalPrice > 25000) return null;

  const capSource = `${title} ${raw.variantTitle || ''}`;
  const capacityGb = extractStorageCapacityGb(capSource);
  if (!capacityGb || capacityGb < 16 || capacityGb > 200000) return null;
  const driveCount = extractStorageDriveCount(capSource);
  const pricePerDrive = roundPrice(totalPrice / driveCount, 2);

  const diskType = raw.diskTypeHint || classifyDiskType(title, productType, tags);
  if (!diskType || !DISK_TYPE_MAP.has(diskType)) return null;

  const pricePerGb = totalPrice / capacityGb;
  const pricePerTb = pricePerGb * 1000;

  // Reject impossible prices (typically enclosures or accessories leaking capacity)
  if (pricePerTb < 2.5 || pricePerTb > 5000) return null;
  // Reject tiny capacities for 3.5" / 2.5" HDD/SSD
  if (['internal_hdd', 'external_hdd', 'internal_sas'].includes(diskType) && capacityGb < 250) {
    return null;
  }

  const meta = DISK_TYPE_MAP.get(diskType);
  const brand = detectBrand(title, raw.vendor);
  // Reject counterfeit/scam SSD pricing (e.g. $35 4TB or $33 1TB unbranded portable SSDs, even if title says "Hard Drive")
  const isSsdListing = meta.technology === 'SSD' || /\b(ssd|solid\s*state)\b/i.test(stripNegatedTerms(title));
  if (isSsdListing && capacityGb >= 2000 && pricePerTb < 28) {
    return null;
  }
  if (isSsdListing && diskType === 'external_ssd' && capacityGb >= 900 && (pricePerTb < 32 || (!brand && pricePerTb < 52))) {
    return null;
  }
  // Reject range variation titles (e.g. "1TB-16TB", "256GB-4TB")
  const scrubbedTitle = scrubCapacityNoise(title);
  if (/\b\d+(?:\.\d+)?\s*(?:tb|gb)\s*[-–~]\s*\d+(?:\.\d+)?\s*tb\b/i.test(scrubbedTitle)) {
    return null;
  }
  // Reject multi-option variation titles listing 3+ distinct capacity sizes across TB and GB (>=32GB),
  // or 2+ distinct TB sizes when not an explicit kit/pack (e.g. "Portable SSD 1TB ... 2TB")
  const distinctSizesGb = new Set();
  const distinctTbVals = new Set();
  for (const m of scrubbedTitle.matchAll(/\b(\d+(?:\.\d+)?)\s*(tb|gb)\b/gi)) {
    const gb = toDecimalGb(Number(m[1]), m[2]);
    if (gb >= 32) distinctSizesGb.add(Math.round(gb));
    if (m[2].toLowerCase() === 'tb' && Number(m[1]) >= 0.5) distinctTbVals.add(Number(m[1]));
  }
  if (distinctSizesGb.size >= 3) {
    return null;
  }
  if (distinctTbVals.size >= 2 && driveCount === 1 && !/\b\d+(?:\.\d+)?\s*tb\s*[\(\[]/i.test(scrubbedTitle)) {
    return null;
  }
  const condition = normalizeCondition(
    `${raw.condition || ''} ${title} ${tags}`,
    raw.defaultCondition || 'new'
  );
  let warranty = parseWarranty(`${title} ${tags} ${body}`, raw.defaultWarranty || '');
  if (!warranty && raw.retailer === 'serverpartdeals') {
    if (condition === 'recertified') warranty = '2 yrs';
    else if (condition === 'refurbished') warranty = '90 days';
  }

  const iface = detectInterface(title, diskType);
  const catalogEntry = meta.technology === 'HDD' ? lookupDriveCatalog(title) : null;
  const driveKind = detectDriveKind(title, diskType, catalogEntry);
  const whiteLabel = detectWhiteLabel(title) ? 1 : 0;
  const arrayPull = detectArrayPull(title, raw.sku) ? 1 : 0;
  const helium = meta.technology === 'HDD' && (catalogEntry?.helium || /\b(helium|he(?:6|8|10|12))\b/i.test(title)) ? 1 : 0;
  const pwdis = meta.technology === 'HDD' && iface === 'SATA' && (catalogEntry?.pwdis || whiteLabel === 1 || /\bpwdis\b|\bpower\s+disable\b/i.test(title)) ? 1 : 0;
  const workloadTbyr = catalogEntry?.workloadTbyr ?? null;

  return {
    id: `${raw.retailer}:${raw.externalId}`,
    category: 'storage',
    retailer: raw.retailer,
    retailer_name: raw.retailerName,
    locale: raw.locale || 'us',
    currency: raw.currency || 'USD',
    title,
    url: raw.url,
    image_url: sanitizeImageUrl(raw.imageUrl),
    brand,
    sku: cleanTitle(raw.sku || ''),
    price: roundPrice(price, 2),
    shipping: roundPrice(shipping, 2),
    total_price: totalPrice,
    capacity_gb: roundPrice(capacityGb, 3),
    price_per_gb: roundPrice(pricePerGb, 4),
    price_per_tb: roundPrice(pricePerTb, 2),
    drive_count: driveCount,
    price_per_drive: pricePerDrive,
    condition,
    warranty,
    in_stock: raw.inStock !== false,
    buying_option: raw.buyingOption || 'buy_now',
    seller: cleanTitle(raw.seller || ''),
    seller_rating: raw.sellerRating != null ? Number(raw.sellerRating) : null,
    disk_type: diskType,
    form_factor: meta.formFactor,
    technology: meta.technology,
    interface: iface,
    rpm: meta.technology === 'HDD' ? detectRpm(title) : null,
    recording_tech: meta.technology === 'HDD' ? detectRecordingTech(title) : '',
    drive_kind: driveKind,
    helium,
    pwdis,
    array_pull: arrayPull,
    white_label: whiteLabel,
    workload_tbyr: workloadTbyr,
    ram_type: '',
    ram_form_factor: '',
    ecc: 0,
    buffered: '',
    speed_mts: null,
    cas_latency: null,
    modules: null,
    module_gb: null,
    kit_label: '',
    updated_at: raw.updatedAt || new Date().toISOString(),
  };
}
