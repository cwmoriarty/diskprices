import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGpuListing } from '../src/parsers/gpu.mjs';
import {
  buildPeerMedians,
  computeMarketBreakdown,
  estimateLocalLlmFit,
  formatTensorGen,
  getGpuMetricValue,
  getPeerDiscountPct,
} from '../public/planner.mjs';

test('GPU parser extracts desktop RTX/Radeon/Arc specs and computes $/1k G3D, GB6, and $/GB VRAM', () => {
  const rtx = parseGpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'gpu-1',
    title: 'GIGABYTE GeForce RTX 5080 Gaming OC 16G Graphics Card | 16GB GDDR7 | PCIe 5.0',
    vendor: 'Gigabyte',
    sku: 'GV-N5080GAMING',
    price: 1199.99,
    url: 'https://aaawave.com/products/rtx-5080',
  });
  assert.ok(rtx);
  assert.equal(rtx.category, 'gpu');
  assert.equal(rtx.gpu_model, 'NVIDIA GeForce RTX 5080');
  assert.equal(rtx.gpu_vendor, 'NVIDIA');
  assert.equal(rtx.gpu_tier, 'desktop');
  assert.equal(rtx.vram_gb, 16);
  assert.equal(rtx.vram_type, 'GDDR7');
  assert.equal(rtx.interface, 'PCIe 5.0');
  assert.ok(rtx.g3d_score > 30000);
  assert.ok(rtx.gb6_vulkan > 200000);
  assert.equal(rtx.price_per_vram_gb, 75);
  assert.equal(rtx.price_per_g3d_1k, Number(((1199.99 / rtx.g3d_score) * 1000).toFixed(2)));

  const rx = parseGpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'gpu-2',
    title: 'Sapphire PULSE AMD Radeon RX 9060 XT Gaming OC 16GB GDDR6 PCIe 5.0 Graphics Card',
    vendor: 'Sapphire',
    price: 399.99,
    url: 'https://aaawave.com/products/rx-9060-xt',
  });
  assert.ok(rx);
  assert.equal(rx.gpu_model, 'AMD Radeon RX 9060 XT 16GB');
  assert.equal(rx.gpu_vendor, 'AMD');
  assert.equal(rx.vram_gb, 16);
  assert.ok(rx.g3d_score > 18000);
});

test('GPU parser handles workstation and datacenter accelerators including Cisco UCSC SKUs', () => {
  const a5000 = parseGpuListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'gpu-3',
    title: 'PNY Nvidia RTX A5000 VCNRTXA5000 24GB GDDR6 PCIe Gen 4.0 x16 Refurbished Workstation Graphics Card',
    price: 2499,
    url: 'https://serverpartdeals.com/products/rtx-a5000',
  });
  assert.ok(a5000);
  assert.equal(a5000.gpu_model, 'NVIDIA RTX A5000');
  assert.equal(a5000.gpu_tier, 'workstation');
  assert.equal(a5000.vram_gb, 24);
  assert.equal(a5000.condition, 'refurbished');

  const t4 = parseGpuListing({
    retailer: 'core4solutions',
    retailerName: 'Core 4 Solutions',
    externalId: 'gpu-4',
    title: 'CISCO UCSC-GPU-T4-16 699-2G183-0200-212',
    price: 599,
    url: 'https://core4solutions.com/products/t4',
  });
  assert.ok(t4);
  assert.equal(t4.gpu_model, 'NVIDIA Tesla T4');
  assert.equal(t4.gpu_tier, 'datacenter');
  assert.equal(t4.vram_gb, 16);
  assert.ok(t4.g3d_score > 9000);
});

test('GPU parser rejects multi-GPU racks, baseboards, waterblocks, risers, and adapters', () => {
  const badTitles = [
    { title: 'NVIDIA A100 40GB GPU Rack: 4 Compute Nodes, 32x A100 SXM4 GPUs', price: 199999 },
    { title: 'NVIDIA 699-24612-100-301 8x A100 SXM4 GPU BASEBOARD', price: 10995 },
    { title: 'HP 786055-002 NVIDIA MXM TYPE-B PCIE MEZZANINE GPU ADAPTER', price: 49.99 },
    { title: 'EK-Quantum Vector2 RTX 4090 Water Block Backplate', price: 189.99 },
    { title: 'PCIe 4.0 x16 Vertical GPU Riser Cable Bracket', price: 39.99 },
    { title: 'Custom Gaming PC with NVIDIA RTX 5080 and Ryzen 7 9800X3D', price: 2999 },
    { title: 'NVIDIA TESLA p40 m40 K80 graphics card heat dissipation modification', price: 45 },
    { title: 'Dell Precision 7560 8GB GDDR6 nVidia RTX A4000 Video Card Graphics GPU RRCT6', price: 160 },
    { title: 'Clevo NVIDIA RTX 2080 8GB MXM 3.1 GPU N18E-G3', price: 390 },
    { title: 'High Profile Bracket for NVIDIA RTX A1000 RTX A400 Graphics Video GPU', price: 18.99 },
    { title: 'Low Profile Bracket for Quadro P1000 P620 T1000', price: 15.99 },
    { title: 'Dell Rear Retention Bracket w/Screws Nvidia RTX A4000 Graphics Video Card GPU', price: 24.95 },
    { title: 'HP Metal Clip for NVIDIA RTX A4000 16GB Graphics Card', price: 24.95 },
    { title: 'NVIDIA GeForce RTX 4090 24GB Empty Box Only', price: 45 },
    { title: 'NVIDIA RTX 3080 10GB For Parts Not Working Broken', price: 95 },
  ];
  for (const item of badTitles) {
    assert.equal(
      parseGpuListing({
        retailer: 'test',
        retailerName: 'Test',
        externalId: item.title,
        title: item.title,
        price: item.price,
        url: 'https://example.com/item',
      }),
      null,
      `Expected reject: ${item.title}`
    );
  }

  // Real GPUs that include a bracket ("with Bracket" / "w Bracket") must NOT be rejected
  const realWithBracket = parseGpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'rtx4000-with-bracket',
    title: 'HP Nvidia Quadro RTX 4000 8GB GDDR6 Graphics Video Card GPU with Bracket',
    price: 249.99,
    url: 'https://example.com/rtx4000',
  });
  assert.ok(realWithBracket);
  assert.equal(realWithBracket.gpu_model, 'NVIDIA Quadro RTX 4000');

  // Real GPU variants with 72GB and 94GB VRAM must keep accurate VRAM
  const h100Nvl = parseGpuListing({
    retailer: 'bytestock',
    retailerName: 'Bytestock',
    externalId: 'h100-94',
    title: 'NVIDIA H-Series H100, NVL, PCIe, Datacenter GPU - DELL, 94GB, MM3MP',
    price: 33900,
    url: 'https://example.com/h100-nvl',
  });
  assert.equal(h100Nvl.vram_gb, 94);

  const rtxPro5000 = parseGpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'pro-5000-72',
    title: 'NVIDIA RTX PRO 5000 Blackwell 72GB GDDR7 PCIe 5.0 Retail Graphics Card New',
    price: 9999.95,
    url: 'https://example.com/pro-5000-72',
  });
  assert.equal(rtxPro5000.vram_gb, 72);
});

test('GPU peer medians and market breakdown compute per-class discounts', () => {
  const items = [
    { gpu_tier: 'desktop', price_per_g3d_1k: 15, price_per_vram_gb: 25 },
    { gpu_tier: 'desktop', price_per_g3d_1k: 22, price_per_vram_gb: 40 },
    { gpu_tier: 'desktop', price_per_g3d_1k: 24, price_per_vram_gb: 45 },
    { gpu_tier: 'desktop', price_per_g3d_1k: 28, price_per_vram_gb: 55 },
    { gpu_tier: 'workstation', price_per_g3d_1k: 60, price_per_vram_gb: 80 },
  ];
  const medians = buildPeerMedians(items, 'gpu', 'g3d');
  assert.equal(medians.get('desktop'), 23);
  assert.equal(getPeerDiscountPct(items[0], 'gpu', medians, 'g3d'), 35);
  assert.equal(getGpuMetricValue(items[0], 'vram'), 25);

  const breakdown = computeMarketBreakdown(items, 'gpu', { desktop: 'Desktop', workstation: 'Workstation' }, 'g3d');
  assert.equal(breakdown[0].key, 'desktop');
  assert.equal(breakdown[0].min, 15);
});

test('GPU parser enriches FP16 TFLOPS, memory bandwidth, Tensor gen, $/TFLOP, and local LLM fit', () => {
  const rtx3090 = parseGpuListing({
    retailer: 'techmikeny',
    retailerName: 'TechMikeNY',
    externalId: 'ml-3090',
    title: 'NVIDIA GeForce RTX 3090 24GB GDDR6X PCIe 4.0 GPU',
    price: 712,
    url: 'https://techmikeny.com/products/rtx-3090',
  });
  assert.ok(rtx3090);
  assert.equal(rtx3090.fp16_tflops, 35.6);
  assert.equal(rtx3090.vram_bw_gbs, 936);
  assert.equal(rtx3090.tensor_gen, 3);
  assert.equal(rtx3090.price_per_tflop, 20);
  assert.equal(getGpuMetricValue(rtx3090, 'tflop'), 20);
  assert.equal(estimateLocalLlmFit(rtx3090.vram_gb), '30B–32B Q4');
  assert.equal(formatTensorGen(rtx3090.tensor_gen), 'Gen 3 (BF16/TF32)');

  const p40 = parseGpuListing({
    retailer: 'unixsurplus',
    retailerName: 'Unix Surplus',
    externalId: 'ml-p40',
    title: 'NVIDIA Tesla P40 24GB GDDR5 PCIe 3.0 Accelerator',
    price: 236,
    url: 'https://unixsurplus.com/tesla-p40/',
  });
  assert.ok(p40);
  assert.equal(p40.fp16_tflops, 11.8);
  assert.equal(p40.vram_bw_gbs, 346);
  assert.equal(p40.tensor_gen, 0);
  assert.equal(p40.price_per_tflop, 20);
  assert.equal(formatTensorGen(p40.tensor_gen), 'None (no Tensor hw)');

  const proVii = parseGpuListing({
    retailer: 'unixsurplus',
    retailerName: 'Unix Surplus',
    externalId: 'ml-provii',
    title: 'AMD Radeon Pro VII 16GB HBM2 Workstation GPU',
    price: 350,
    url: 'https://unixsurplus.com/radeon-pro-vii/',
  });
  assert.ok(proVii);
  assert.equal(proVii.gpu_model, 'AMD Radeon PRO VII');
  assert.equal(proVii.vram_bw_gbs, 1024);
  assert.equal(proVii.fp16_tflops, 26.5);
  assert.equal(estimateLocalLlmFit(80), '70B Q8 / 120B+ Q4');
  assert.equal(estimateLocalLlmFit(48), '70B Q4');
});

test('GPU parser detects cooling, form factor, LLM decode speed, and 70B card counts', () => {
  const p40 = parseGpuListing({
    retailer: 'unixsurplus',
    retailerName: 'Unix Surplus',
    externalId: 'cool-p40',
    title: 'NVIDIA Tesla P40 24GB GDDR5 PCIe 3.0 Accelerator',
    price: 240,
    url: 'https://example.com/p40',
  });
  assert.equal(p40.gpu_cooling, 'passive');
  assert.equal(p40.gpu_form, 'pcie');
  assert.equal(p40.cards_for_70b, 2);
  assert.ok(p40.est_tok_s > 40 && p40.est_tok_s < 55);
  assert.ok(p40.price_per_tok_s > 0);

  const a100Sxm = parseGpuListing({
    retailer: 'core4solutions',
    retailerName: 'Core 4 Solutions',
    externalId: 'cool-sxm',
    title: 'NVIDIA A100 80GB HBM2e SXM4 GPU Accelerator',
    price: 7500,
    url: 'https://example.com/a100-sxm',
  });
  assert.equal(a100Sxm.gpu_form, 'sxm');
  assert.equal(a100Sxm.gpu_cooling, 'passive');
  assert.equal(a100Sxm.cards_for_70b, 1);

  const t4 = parseGpuListing({
    retailer: 'core4solutions',
    retailerName: 'Core 4 Solutions',
    externalId: 'cool-t4',
    title: 'NVIDIA Tesla T4 16GB GDDR6 PCIe Low Profile GPU',
    price: 550,
    url: 'https://example.com/t4',
  });
  assert.equal(t4.gpu_form, 'low_profile');
  assert.equal(t4.gpu_tdp, 70);
  assert.equal(t4.cards_for_70b, 3);

  const a5000 = parseGpuListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'cool-a5000',
    title: 'PNY NVIDIA RTX A5000 24GB GDDR6 Workstation GPU',
    price: 1800,
    url: 'https://example.com/a5000',
  });
  assert.equal(a5000.gpu_cooling, 'blower');
  assert.equal(a5000.gpu_form, 'pcie');
  assert.ok(a5000.est_tok_s > 110);
});
