// Curated reference drive catalog for HDD lines and enterprise/NAS/desktop classification.
// Recording technology (CMR vs SMR vs mixed), drive kind, helium-fill, PWDIS (3.3V pin), and workload ratings
// are derived from manufacturer datasheets and public drive specs.

export const DRIVE_CATALOG = [
  // ---- Seagate Enterprise ----
  {
    id: 'seagate-exos-x',
    maker: 'Seagate',
    line: 'Exos X',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bexos\s+x(?:10|12|14|16|18|20|22|24)\b|\bst(?:10|12|14|16|18|20|22|24)000nm/i,
  },
  {
    id: 'seagate-exos-m',
    maker: 'Seagate',
    line: 'Exos M',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bexos\s+m\b|\bst(?:26|28|30|32|36)000nm/i,
  },
  {
    id: 'seagate-exos-2x',
    maker: 'Seagate',
    line: 'Exos 2X',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bexos\s+2x(?:14|18)\b/i,
  },
  {
    id: 'seagate-exos-5e8',
    maker: 'Seagate',
    line: 'Exos 5E8',
    kind: 'enterprise',
    recording: 'SMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\bexos\s+5e8\b|\bst8000as0003\b/i,
  },
  {
    id: 'seagate-exos-7e',
    maker: 'Seagate',
    line: 'Exos 7E',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bexos\s+7e(?:2|8|10|2000)\b|\bexos\b(?!\s+5e8)/i,
  },
  {
    id: 'seagate-exos-10e-15e',
    maker: 'Seagate',
    line: 'Exos 10E / 15E',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bexos\s+(?:10e|15e)\d+\b|\bsavvio\b|\bcheetah\b/i,
  },
  {
    id: 'seagate-constellation',
    maker: 'Seagate',
    line: 'Constellation / Enterprise Capacity',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bconstellation\b|\benterprise\s+capacity\s+3\.5\b/i,
  },
  {
    id: 'seagate-archive',
    maker: 'Seagate',
    line: 'Archive HDD',
    kind: 'desktop',
    recording: 'SMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\bseagate\s+archive\b|\bst[568]000as000\d\b/i,
  },
  // ---- Seagate NAS & Surveillance & Desktop ----
  {
    id: 'seagate-ironwolf-pro',
    maker: 'Seagate',
    line: 'IronWolf Pro',
    kind: 'nas',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bironwolf\s+pro\b|\bst\d+000ne\d/i,
  },
  {
    id: 'seagate-ironwolf',
    maker: 'Seagate',
    line: 'IronWolf',
    kind: 'nas',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\bironwolf\b|\bst\d+000vn\d/i,
  },
  {
    id: 'seagate-skyhawk-ai',
    maker: 'Seagate',
    line: 'SkyHawk AI',
    kind: 'surveillance',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bskyhawk\s+ai\b|\bst\d+000ve\d/i,
  },
  {
    id: 'seagate-skyhawk',
    maker: 'Seagate',
    line: 'SkyHawk',
    kind: 'surveillance',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\bskyhawk\b|\bst\d+000vx\d/i,
  },
  {
    id: 'seagate-barracuda-pro',
    maker: 'Seagate',
    line: 'BarraCuda Pro',
    kind: 'desktop',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 300,
    re: /\bbarracuda\s+pro\b|\bst\d+000dm000\d\b/i,
  },
  {
    id: 'seagate-barracuda',
    maker: 'Seagate',
    line: 'BarraCuda',
    kind: 'desktop',
    recording: 'mixed',
    helium: false,
    pwdis: false,
    workloadTbyr: 55,
    re: /\bbarracuda\b|\bst[2-8]000dm00[4-9]\b/i,
  },

  // ---- Western Digital / HGST Enterprise ----
  {
    id: 'wd-ultrastar-hc600',
    maker: 'Western Digital',
    line: 'Ultrastar DC HC600',
    kind: 'enterprise',
    recording: 'SMR',
    helium: true,
    pwdis: true,
    workloadTbyr: 550,
    re: /\bhc6[25789]0\b|\bwsh72\d{2}/i,
  },
  {
    id: 'wd-ultrastar-hc500',
    maker: 'Western Digital',
    line: 'Ultrastar DC HC500',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: true,
    workloadTbyr: 550,
    re: /\bhc5[12356789]0\b|\bwuh72(?:14|16|18|20|22|24|26)/i,
  },
  {
    id: 'wd-ultrastar-he',
    maker: 'HGST',
    line: 'Ultrastar He',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: true,
    workloadTbyr: 550,
    re: /\bultrastar\s+he(?:6|8|10|12)\b|\bhuh72(?:80|10|12)/i,
  },
  {
    id: 'wd-ultrastar-hc300',
    maker: 'Western Digital',
    line: 'Ultrastar DC HC300 / 7K',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: true,
    workloadTbyr: 550,
    re: /\bhc3[123]0\b|\bhus72\d{4}|\bultrastar\b/i,
  },
  {
    id: 'wd-gold',
    maker: 'Western Digital',
    line: 'WD Gold',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\b(?:wd|western\s+digital)\s+gold\b|\bwd\d+1kryz\b|\bwd\d+2kryz\b|\bwd\d+3kryz\b/i,
  },
  // ---- Western Digital NAS, Surveillance & Desktop ----
  {
    id: 'wd-red-pro',
    maker: 'Western Digital',
    line: 'WD Red Pro',
    kind: 'nas',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\b(?:wd|western\s+digital)\s+red\s+pro\b|\bwd\d+0[0-9]ff[bp]x\b|\bwd\d+1kfgx\b/i,
  },
  {
    id: 'wd-red-plus',
    maker: 'Western Digital',
    line: 'WD Red Plus',
    kind: 'nas',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\b(?:wd|western\s+digital)\s+red\s+plus\b|\bwd\d+0ef[pzr]x\b/i,
  },
  {
    id: 'wd-red-mixed',
    maker: 'Western Digital',
    line: 'WD Red',
    kind: 'nas',
    recording: 'mixed',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\b(?:wd|western\s+digital)\s+red\b(?!\s+(?:plus|pro))|\bwd[2-6]0efax\b/i,
  },
  {
    id: 'wd-purple-pro',
    maker: 'Western Digital',
    line: 'WD Purple Pro',
    kind: 'surveillance',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\b(?:wd|western\s+digital)\s+purple\s+pro\b|\bwd\d+01purp\b/i,
  },
  {
    id: 'wd-purple',
    maker: 'Western Digital',
    line: 'WD Purple',
    kind: 'surveillance',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\b(?:wd|western\s+digital)\s+purple\b|\bwd\d+purz\b/i,
  },
  {
    id: 'wd-black-hdd',
    maker: 'Western Digital',
    line: 'WD Black HDD',
    kind: 'desktop',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: null,
    re: /\b(?:wd|western\s+digital)\s+black\b(?=.*\b(?:hdd|rpm|7200|3\.5)\b)|\bwd\d+03fzex\b/i,
  },
  {
    id: 'wd-blue-hdd',
    maker: 'Western Digital',
    line: 'WD Blue HDD',
    kind: 'desktop',
    recording: 'mixed',
    helium: false,
    pwdis: false,
    workloadTbyr: null,
    re: /\b(?:wd|western\s+digital)\s+blue\b(?=.*\b(?:hdd|rpm|5400|7200|3\.5|sata\s+hard)\b)|\bwd[2-8]0e[az][az]x\b/i,
  },

  // ---- Toshiba Enterprise, NAS & Desktop ----
  {
    id: 'toshiba-mg-helium',
    maker: 'Toshiba',
    line: 'MG07–MG11 Enterprise',
    kind: 'enterprise',
    recording: 'CMR',
    helium: true,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bmg(?:0[789]|1[01])[a-z0-9]*\b/i,
  },
  {
    id: 'toshiba-mg-air',
    maker: 'Toshiba',
    line: 'MG04–MG06 Enterprise',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bmg0[456][a-z0-9]*\b|\btoshiba\s+mg\b/i,
  },
  {
    id: 'toshiba-al',
    maker: 'Toshiba',
    line: 'Enterprise Performance 10K/15K',
    kind: 'enterprise',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 550,
    re: /\bal1[345]se[a-z0-9]*\b/i,
  },
  {
    id: 'toshiba-n300',
    maker: 'Toshiba',
    line: 'N300 NAS',
    kind: 'nas',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: 180,
    re: /\btoshiba\s+n300\b|\bhdwg\d+/i,
  },
  {
    id: 'toshiba-x300',
    maker: 'Toshiba',
    line: 'X300 Performance',
    kind: 'desktop',
    recording: 'CMR',
    helium: false,
    pwdis: false,
    workloadTbyr: null,
    re: /\btoshiba\s+x300\b|\bhdwr\d+/i,
  },
  {
    id: 'toshiba-p300',
    maker: 'Toshiba',
    line: 'P300 Desktop',
    kind: 'desktop',
    recording: 'mixed',
    helium: false,
    pwdis: false,
    workloadTbyr: null,
    re: /\btoshiba\s+p300\b/i,
  },
];

// Genuine storage array pulls (may use 520-byte sectors or OEM array firmware).
// Intentionally excludes standard Dell EMC PowerEdge servers.
const ARRAY_PULL_RE = /\b(netapp|equallogic|compellent|3par|nimble|isilon|vnx|vnxe|unity\s+\d|symmetrix|clariion|vmax|powervault\s+md|storwize|ibm\s+xiv|520[\s-]?byte|520b\b|520bps|x\d{3}a-r[56])\b/i;
const EMC_NON_POWEREDGE_RE = /\bemc\b/i;
const DELL_POWEREDGE_RE = /\bdell\s+emc\s+poweredge\b|\bpoweredge\b/i;

const WHITE_LABEL_RE = /\b(white[\s-]?label|whitelabel|wl\d{2,}[a-z0-9]*|goharddrive\s+wl|md\d{2,}000?g[a-z0-9]*|shucked)\b/i;

export function lookupDriveCatalog(title = '') {
  const s = String(title || '');
  for (const entry of DRIVE_CATALOG) {
    if (entry.re.test(s)) return entry;
  }
  return null;
}

export function detectArrayPull(title = '', sku = '') {
  const s = `${title || ''} ${sku || ''}`;
  if (ARRAY_PULL_RE.test(s)) return true;
  if (EMC_NON_POWEREDGE_RE.test(s) && !DELL_POWEREDGE_RE.test(s)) return true;
  return false;
}

export function detectWhiteLabel(title = '') {
  return WHITE_LABEL_RE.test(String(title || ''));
}

export function detectDriveKind(title = '', diskType = '', catalogEntry = null) {
  if (detectWhiteLabel(title)) return 'white_label';
  if (diskType === 'external_hdd' || diskType === 'external_hdd25' || diskType === 'external_ssd') {
    return 'external';
  }
  if (catalogEntry?.kind) return catalogEntry.kind;
  const s = String(title || '').toLowerCase();
  if (/\b(enterprise|datacenter|data\s*center|nearline|sas\s*12g|12gb\/s\s*sas|10k\s*rpm|15k\s*rpm|u\.2|u\.3|poweredge|proliant|thinksystem|server\s+(?:hdd|ssd|drive))\b/.test(s)) {
    return 'enterprise';
  }
  if (/\b(nas|synology|qnap|truenas|raid\s+edition)\b/.test(s)) return 'nas';
  if (/\b(surveillance|dvr|nvr|cctv)\b/.test(s)) return 'surveillance';
  if (diskType === 'internal_sas' || diskType === 'u2') return 'enterprise';
  if (diskType === 'internal_hdd' || diskType === 'internal_hdd25' || diskType === 'm2_nvme' || diskType === 'internal_ssd') {
    return 'desktop';
  }
  return '';
}
