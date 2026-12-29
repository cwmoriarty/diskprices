// Curated reference benchmark & ML compute table for desktop, workstation, and datacenter GPUs.
// PassMark G3D Mark (videocardbenchmark.net), Geekbench 6 GPU (OpenCL / Vulkan),
// FP16 compute (TFLOPS), memory bandwidth (GB/s), and Tensor core generation (0-5).
// Static curated data avoids runtime scraping and bot challenges while keeping value sorting consistent.

// Format: [canonicalModel, vendor, tier, vramGb, memType, tdp, g3d, gb6OpenCL, gb6Vulkan, fp16Tflops, bandwidthGbs, tensorGen]
const RAW_GPU_BENCHMARKS = [
  // ---- NVIDIA GeForce RTX 50 Series (Blackwell — Gen 5 Tensor) ----
  ['NVIDIA GeForce RTX 5090', 'NVIDIA', 'desktop', 32, 'GDDR7', 575, 39048, 390000, 395000, 104.8, 1792, 5],
  ['NVIDIA GeForce RTX 5080', 'NVIDIA', 'desktop', 16, 'GDDR7', 360, 35653, 265000, 264000, 56.3, 960, 5],
  ['NVIDIA GeForce RTX 5070 Ti', 'NVIDIA', 'desktop', 16, 'GDDR7', 300, 32340, 234000, 229000, 44.0, 896, 5],
  ['NVIDIA GeForce RTX 5070', 'NVIDIA', 'desktop', 12, 'GDDR7', 250, 28688, 188000, 192000, 30.8, 672, 5],
  ['NVIDIA GeForce RTX 5060 Ti 16GB', 'NVIDIA', 'desktop', 16, 'GDDR7', 180, 22641, 146000, 150000, 23.7, 448, 5],
  ['NVIDIA GeForce RTX 5060 Ti 8GB', 'NVIDIA', 'desktop', 8, 'GDDR7', 180, 21662, 142000, 146000, 23.7, 448, 5],
  ['NVIDIA GeForce RTX 5060', 'NVIDIA', 'desktop', 8, 'GDDR7', 145, 20569, 122000, 126000, 19.2, 448, 5],
  ['NVIDIA GeForce RTX 5050', 'NVIDIA', 'desktop', 8, 'GDDR6', 130, 15400, 88000, 92000, 13.1, 320, 5],

  // ---- NVIDIA GeForce RTX 40 Series (Ada Lovelace — Gen 4 Tensor) ----
  ['NVIDIA GeForce RTX 4090', 'NVIDIA', 'desktop', 24, 'GDDR6X', 450, 38380, 315000, 320000, 82.6, 1008, 4],
  ['NVIDIA GeForce RTX 4080 Super', 'NVIDIA', 'desktop', 16, 'GDDR6X', 320, 34450, 246000, 268000, 52.2, 736, 4],
  ['NVIDIA GeForce RTX 4080', 'NVIDIA', 'desktop', 16, 'GDDR6X', 320, 34120, 236000, 260000, 48.7, 717, 4],
  ['NVIDIA GeForce RTX 4070 Ti Super', 'NVIDIA', 'desktop', 16, 'GDDR6X', 285, 31980, 202000, 236000, 44.1, 672, 4],
  ['NVIDIA GeForce RTX 4070 Ti', 'NVIDIA', 'desktop', 12, 'GDDR6X', 285, 31450, 192000, 218000, 40.1, 504, 4],
  ['NVIDIA GeForce RTX 4070 Super', 'NVIDIA', 'desktop', 12, 'GDDR6X', 220, 30010, 185000, 205000, 35.5, 504, 4],
  ['NVIDIA GeForce RTX 4070', 'NVIDIA', 'desktop', 12, 'GDDR6X', 200, 26940, 168000, 186000, 29.1, 504, 4],
  ['NVIDIA GeForce RTX 4060 Ti 16GB', 'NVIDIA', 'desktop', 16, 'GDDR6', 165, 22950, 134000, 146000, 22.1, 288, 4],
  ['NVIDIA GeForce RTX 4060 Ti 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 160, 22690, 132000, 144000, 22.1, 288, 4],
  ['NVIDIA GeForce RTX 4060', 'NVIDIA', 'desktop', 8, 'GDDR6', 115, 19610, 102000, 112000, 15.1, 272, 4],

  // ---- NVIDIA GeForce RTX 30 Series (Ampere — Gen 3 Tensor) ----
  ['NVIDIA GeForce RTX 3090 Ti', 'NVIDIA', 'desktop', 24, 'GDDR6X', 450, 29480, 224000, 222000, 40.0, 1008, 3],
  ['NVIDIA GeForce RTX 3090', 'NVIDIA', 'desktop', 24, 'GDDR6X', 350, 26780, 204000, 202000, 35.6, 936, 3],
  ['NVIDIA GeForce RTX 3080 Ti', 'NVIDIA', 'desktop', 12, 'GDDR6X', 350, 26950, 196000, 195000, 34.1, 912, 3],
  ['NVIDIA GeForce RTX 3080 12GB', 'NVIDIA', 'desktop', 12, 'GDDR6X', 350, 25540, 179000, 178000, 30.6, 912, 3],
  ['NVIDIA GeForce RTX 3080', 'NVIDIA', 'desktop', 10, 'GDDR6X', 320, 25010, 172000, 172000, 29.8, 760, 3],
  ['NVIDIA GeForce RTX 3070 Ti', 'NVIDIA', 'desktop', 8, 'GDDR6X', 290, 23490, 144000, 145000, 21.7, 608, 3],
  ['NVIDIA GeForce RTX 3070', 'NVIDIA', 'desktop', 8, 'GDDR6', 220, 22360, 136000, 138000, 20.3, 448, 3],
  ['NVIDIA GeForce RTX 3060 Ti', 'NVIDIA', 'desktop', 8, 'GDDR6', 200, 20510, 119000, 121000, 16.2, 448, 3],
  ['NVIDIA GeForce RTX 3060 12GB', 'NVIDIA', 'desktop', 12, 'GDDR6', 170, 17110, 89000, 92000, 12.7, 360, 3],
  ['NVIDIA GeForce RTX 3060 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 170, 15980, 82000, 85000, 12.7, 240, 3],
  ['NVIDIA GeForce RTX 3050 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 130, 12830, 62000, 64000, 9.1, 224, 3],
  ['NVIDIA GeForce RTX 3050 6GB', 'NVIDIA', 'desktop', 6, 'GDDR6', 70, 10750, 50000, 52000, 6.8, 168, 3],

  // ---- NVIDIA GeForce RTX 20 / TITAN / GTX 16 / GTX 10 / GTX 9 / GT ----
  ['NVIDIA TITAN RTX', 'NVIDIA', 'workstation', 24, 'GDDR6', 280, 22550, 145000, 148000, 32.6, 672, 2],
  ['NVIDIA TITAN V', 'NVIDIA', 'workstation', 12, 'HBM2', 250, 17950, 142000, 134000, 29.8, 653, 1],
  ['NVIDIA TITAN Xp', 'NVIDIA', 'desktop', 12, 'GDDR5X', 250, 18920, 99000, 94000, 12.1, 548, 0],
  ['NVIDIA GeForce RTX 2080 Ti', 'NVIDIA', 'desktop', 11, 'GDDR6', 250, 21800, 132000, 134000, 26.9, 616, 2],
  ['NVIDIA GeForce RTX 2080 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 250, 19450, 108000, 112000, 22.3, 496, 2],
  ['NVIDIA GeForce RTX 2080', 'NVIDIA', 'desktop', 8, 'GDDR6', 215, 18740, 101000, 105000, 20.1, 448, 2],
  ['NVIDIA GeForce RTX 2070 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 215, 18170, 96000, 100000, 18.1, 448, 2],
  ['NVIDIA GeForce RTX 2070', 'NVIDIA', 'desktop', 8, 'GDDR6', 175, 16120, 86000, 89000, 14.9, 448, 2],
  ['NVIDIA GeForce RTX 2060 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 175, 16560, 85000, 88000, 14.4, 448, 2],
  ['NVIDIA GeForce RTX 2060 12GB', 'NVIDIA', 'desktop', 12, 'GDDR6', 185, 14650, 77000, 80000, 13.7, 336, 2],
  ['NVIDIA GeForce RTX 2060', 'NVIDIA', 'desktop', 6, 'GDDR6', 160, 14120, 74000, 77000, 12.9, 336, 2],
  ['NVIDIA GeForce GTX 1660 Ti', 'NVIDIA', 'desktop', 6, 'GDDR6', 120, 12010, 61000, 63000, 10.9, 288, 0],
  ['NVIDIA GeForce GTX 1660 Super', 'NVIDIA', 'desktop', 6, 'GDDR6', 125, 12690, 59000, 61000, 10.1, 336, 0],
  ['NVIDIA GeForce GTX 1660', 'NVIDIA', 'desktop', 6, 'GDDR5', 120, 11640, 54000, 56000, 10.1, 192, 0],
  ['NVIDIA GeForce GTX 1650 Super', 'NVIDIA', 'desktop', 4, 'GDDR6', 100, 9910, 48000, 49000, 8.8, 192, 0],
  ['NVIDIA GeForce GTX 1650', 'NVIDIA', 'desktop', 4, 'GDDR6', 75, 7850, 38000, 40000, 6.0, 192, 0],
  ['NVIDIA GeForce GTX 1080 Ti', 'NVIDIA', 'desktop', 11, 'GDDR5X', 250, 18480, 96000, 90000, 11.3, 484, 0],
  ['NVIDIA GeForce GTX 1080', 'NVIDIA', 'desktop', 8, 'GDDR5X', 180, 15510, 75000, 70000, 8.9, 320, 0],
  ['NVIDIA GeForce GTX 1070 Ti', 'NVIDIA', 'desktop', 8, 'GDDR5', 180, 14680, 68000, 65000, 8.2, 256, 0],
  ['NVIDIA GeForce GTX 1070', 'NVIDIA', 'desktop', 8, 'GDDR5', 150, 13470, 61000, 58000, 6.5, 256, 0],
  ['NVIDIA GeForce GTX 1060 6GB', 'NVIDIA', 'desktop', 6, 'GDDR5', 120, 10040, 43000, 41000, 4.4, 192, 0],
  ['NVIDIA GeForce GTX 1060 3GB', 'NVIDIA', 'desktop', 3, 'GDDR5', 120, 9450, 39000, 37000, 3.9, 192, 0],
  ['NVIDIA GeForce GTX 1050 Ti', 'NVIDIA', 'desktop', 4, 'GDDR5', 75, 6340, 27000, 26000, 2.1, 112, 0],
  ['NVIDIA GeForce GTX 980 Ti', 'NVIDIA', 'desktop', 6, 'GDDR5', 250, 13650, 52000, 48000, 6.1, 336, 0],
  ['NVIDIA GeForce GT 1030', 'NVIDIA', 'desktop', 2, 'GDDR5', 30, 2610, 13000, 12500, 1.1, 48, 0],
  ['NVIDIA GeForce GT 730', 'NVIDIA', 'desktop', 2, 'DDR3', 38, 920, 3500, 3200, 0.7, 14, 0],
  ['NVIDIA GeForce GT 710', 'NVIDIA', 'desktop', 2, 'DDR3', 19, 640, 2400, 2100, 0.4, 14, 0],

  // ---- AMD Radeon RX 9000 Series (RDNA 4) ----
  ['AMD Radeon RX 9070 XT', 'AMD', 'desktop', 16, 'GDDR6', 304, 26930, 182000, 224000, 48.7, 640, 0],
  ['AMD Radeon RX 9070', 'AMD', 'desktop', 16, 'GDDR6', 220, 24650, 158000, 196000, 36.1, 640, 0],
  ['AMD Radeon RX 9060 XT 16GB', 'AMD', 'desktop', 16, 'GDDR6', 160, 20149, 114000, 142000, 25.6, 320, 0],
  ['AMD Radeon RX 9060 XT 8GB', 'AMD', 'desktop', 8, 'GDDR6', 150, 19650, 111000, 138000, 25.6, 320, 0],

  // ---- AMD Radeon RX 7000 Series (RDNA 3) ----
  ['AMD Radeon RX 7900 XTX', 'AMD', 'desktop', 24, 'GDDR6', 355, 31550, 214000, 210000, 61.4, 960, 0],
  ['AMD Radeon RX 7900 XT', 'AMD', 'desktop', 20, 'GDDR6', 315, 29050, 186000, 188000, 51.6, 800, 0],
  ['AMD Radeon RX 7900 GRE', 'AMD', 'desktop', 16, 'GDDR6', 260, 25510, 162000, 168000, 46.0, 576, 0],
  ['AMD Radeon RX 7800 XT', 'AMD', 'desktop', 16, 'GDDR6', 263, 24230, 136000, 152000, 37.3, 624, 0],
  ['AMD Radeon RX 7700 XT', 'AMD', 'desktop', 12, 'GDDR6', 245, 22580, 118000, 134000, 35.2, 432, 0],
  ['AMD Radeon RX 7600 XT', 'AMD', 'desktop', 16, 'GDDR6', 190, 17490, 86000, 96000, 22.6, 288, 0],
  ['AMD Radeon RX 7600', 'AMD', 'desktop', 8, 'GDDR6', 165, 16560, 82000, 92000, 21.8, 288, 0],

  // ---- AMD Radeon RX 6000 / 5000 / 500 Series ----
  ['AMD Radeon RX 6950 XT', 'AMD', 'desktop', 16, 'GDDR6', 335, 26780, 156000, 168000, 47.3, 576, 0],
  ['AMD Radeon RX 6900 XT', 'AMD', 'desktop', 16, 'GDDR6', 300, 25450, 148000, 159000, 46.1, 512, 0],
  ['AMD Radeon RX 6800 XT', 'AMD', 'desktop', 16, 'GDDR6', 300, 23650, 135000, 146000, 41.5, 512, 0],
  ['AMD Radeon RX 6800', 'AMD', 'desktop', 16, 'GDDR6', 250, 20670, 114000, 124000, 32.3, 512, 0],
  ['AMD Radeon RX 6750 XT', 'AMD', 'desktop', 12, 'GDDR6', 250, 18740, 94000, 102000, 26.6, 432, 0],
  ['AMD Radeon RX 6700 XT', 'AMD', 'desktop', 12, 'GDDR6', 230, 16850, 88000, 96000, 26.4, 384, 0],
  ['AMD Radeon RX 6700', 'AMD', 'desktop', 10, 'GDDR6', 175, 15950, 81000, 88000, 22.6, 320, 0],
  ['AMD Radeon RX 6650 XT', 'AMD', 'desktop', 8, 'GDDR6', 180, 15450, 74000, 82000, 21.6, 280, 0],
  ['AMD Radeon RX 6600 XT', 'AMD', 'desktop', 8, 'GDDR6', 160, 15020, 71000, 78000, 21.2, 256, 0],
  ['AMD Radeon RX 6600', 'AMD', 'desktop', 8, 'GDDR6', 132, 13410, 62000, 68000, 17.9, 224, 0],
  ['AMD Radeon RX 6500 XT', 'AMD', 'desktop', 4, 'GDDR6', 107, 9460, 38000, 42000, 11.5, 144, 0],
  ['AMD Radeon RX 6400', 'AMD', 'desktop', 4, 'GDDR6', 53, 6670, 31000, 35000, 7.1, 128, 0],
  ['AMD Radeon RX 5700 XT', 'AMD', 'desktop', 8, 'GDDR6', 225, 16850, 72000, 76000, 19.5, 448, 0],
  ['AMD Radeon RX 5700', 'AMD', 'desktop', 8, 'GDDR6', 180, 14850, 64000, 68000, 15.9, 448, 0],
  ['AMD Radeon RX 5600 XT', 'AMD', 'desktop', 6, 'GDDR6', 150, 12950, 56000, 60000, 14.4, 336, 0],
  ['AMD Radeon RX 580', 'AMD', 'desktop', 8, 'GDDR5', 185, 8890, 42000, 40000, 6.2, 256, 0],
  ['AMD Radeon RX 570', 'AMD', 'desktop', 4, 'GDDR5', 150, 7150, 36000, 34000, 5.1, 224, 0],
  ['AMD Radeon RX 550', 'AMD', 'desktop', 4, 'GDDR5', 50, 2410, 14000, 13000, 1.2, 112, 0],

  // ---- Intel Arc (Battlemage & Alchemist — XMX) ----
  ['Intel Arc B580', 'Intel', 'desktop', 12, 'GDDR6', 190, 16097, 102000, 118000, 23.7, 456, 2],
  ['Intel Arc B570', 'Intel', 'desktop', 10, 'GDDR6', 150, 14120, 88000, 102000, 19.4, 380, 2],
  ['Intel Arc A770 16GB', 'Intel', 'desktop', 16, 'GDDR6', 225, 15150, 99000, 104000, 19.7, 560, 1],
  ['Intel Arc A770 8GB', 'Intel', 'desktop', 8, 'GDDR6', 225, 14890, 96000, 101000, 19.7, 512, 1],
  ['Intel Arc A750', 'Intel', 'desktop', 8, 'GDDR6', 225, 13680, 91000, 96000, 17.2, 512, 1],
  ['Intel Arc A580', 'Intel', 'desktop', 8, 'GDDR6', 185, 11890, 79000, 83000, 12.3, 512, 1],
  ['Intel Arc A380', 'Intel', 'desktop', 6, 'GDDR6', 75, 5710, 35000, 38000, 4.2, 186, 1],
  ['Intel Arc A310', 'Intel', 'desktop', 4, 'GDDR6', 50, 3920, 24000, 26000, 2.5, 124, 1],
  ['Intel Arc Pro A60', 'Intel', 'workstation', 12, 'GDDR6', 130, 10450, 68000, 72000, 10.0, 384, 1],
  ['Intel Arc Pro A50', 'Intel', 'workstation', 6, 'GDDR6', 75, 5450, 34000, 37000, 4.8, 192, 1],
  ['Intel Arc Pro A40', 'Intel', 'workstation', 6, 'GDDR6', 50, 5210, 32000, 35000, 3.5, 192, 1],

  // ---- NVIDIA Workstation (RTX Blackwell/Ada/A-Series, Quadro, T-Series, NVS) ----
  ['NVIDIA RTX PRO 6000 Blackwell', 'NVIDIA', 'workstation', 96, 'GDDR7', 600, 38500, 405000, 410000, 126.0, 1792, 5],
  ['NVIDIA RTX PRO 5000 Blackwell', 'NVIDIA', 'workstation', 48, 'GDDR7', 300, 33800, 305000, 312000, 72.0, 1344, 5],
  ['NVIDIA RTX PRO 4500 Blackwell', 'NVIDIA', 'workstation', 32, 'GDDR7', 200, 29400, 245000, 250000, 52.0, 896, 5],
  ['NVIDIA RTX PRO 4000 Blackwell', 'NVIDIA', 'workstation', 24, 'GDDR7', 140, 25600, 198000, 204000, 38.0, 672, 5],
  ['NVIDIA RTX 6000 Ada', 'NVIDIA', 'workstation', 48, 'GDDR6', 300, 28532, 305000, 315000, 91.1, 960, 4],
  ['NVIDIA RTX 5000 Ada', 'NVIDIA', 'workstation', 32, 'GDDR6', 250, 26890, 248000, 255000, 65.3, 576, 4],
  ['NVIDIA RTX 4500 Ada', 'NVIDIA', 'workstation', 24, 'GDDR6', 210, 25120, 198000, 205000, 39.6, 432, 4],
  ['NVIDIA RTX 4000 Ada', 'NVIDIA', 'workstation', 20, 'GDDR6', 130, 23630, 152000, 160000, 26.7, 360, 4],
  ['NVIDIA RTX 4000 SFF Ada', 'NVIDIA', 'workstation', 20, 'GDDR6', 70, 19850, 128000, 134000, 19.2, 280, 4],
  ['NVIDIA RTX 2000 Ada', 'NVIDIA', 'workstation', 16, 'GDDR6', 70, 16972, 92000, 98000, 12.0, 224, 4],
  ['NVIDIA RTX A6000', 'NVIDIA', 'workstation', 48, 'GDDR6', 300, 22606, 204000, 208000, 38.7, 768, 3],
  ['NVIDIA RTX A5500', 'NVIDIA', 'workstation', 24, 'GDDR6', 230, 23180, 186000, 190000, 34.1, 768, 3],
  ['NVIDIA RTX A5000', 'NVIDIA', 'workstation', 24, 'GDDR6', 230, 22808, 164000, 168000, 27.8, 768, 3],
  ['NVIDIA RTX A4500', 'NVIDIA', 'workstation', 20, 'GDDR6', 200, 21450, 146000, 150000, 23.7, 640, 3],
  ['NVIDIA RTX A4000', 'NVIDIA', 'workstation', 16, 'GDDR6', 140, 19267, 118000, 122000, 19.2, 448, 3],
  ['NVIDIA RTX A2000 12GB', 'NVIDIA', 'workstation', 12, 'GDDR6', 70, 13580, 74000, 78000, 8.0, 288, 3],
  ['NVIDIA RTX A2000 6GB', 'NVIDIA', 'workstation', 6, 'GDDR6', 70, 13417, 72000, 76000, 8.0, 288, 3],
  ['NVIDIA RTX A1000', 'NVIDIA', 'workstation', 8, 'GDDR6', 50, 9850, 52000, 54000, 6.7, 192, 3],
  ['NVIDIA RTX A400', 'NVIDIA', 'workstation', 4, 'GDDR6', 50, 5650, 30000, 32000, 2.7, 96, 3],
  ['NVIDIA Quadro RTX 8000', 'NVIDIA', 'workstation', 48, 'GDDR6', 260, 18980, 134000, 136000, 32.6, 672, 2],
  ['NVIDIA Quadro RTX 6000', 'NVIDIA', 'workstation', 24, 'GDDR6', 260, 18720, 132000, 134000, 32.6, 672, 2],
  ['NVIDIA Quadro RTX 5000', 'NVIDIA', 'workstation', 16, 'GDDR6', 230, 16650, 102000, 105000, 22.3, 448, 2],
  ['NVIDIA Quadro RTX 4000', 'NVIDIA', 'workstation', 8, 'GDDR6', 125, 14450, 82000, 84000, 14.2, 416, 2],
  ['NVIDIA Quadro GV100', 'NVIDIA', 'workstation', 32, 'HBM2', 250, 15420, 148000, 138000, 29.6, 870, 1],
  ['NVIDIA Quadro GP100', 'NVIDIA', 'workstation', 16, 'HBM2', 235, 13920, 98000, 92000, 20.7, 717, 0],
  ['NVIDIA Quadro P6000', 'NVIDIA', 'workstation', 24, 'GDDR5X', 250, 16650, 98000, 94000, 12.0, 432, 0],
  ['NVIDIA Quadro P5000', 'NVIDIA', 'workstation', 16, 'GDDR5X', 180, 13340, 72000, 69000, 8.9, 288, 0],
  ['NVIDIA Quadro P4000', 'NVIDIA', 'workstation', 8, 'GDDR5', 105, 11360, 54000, 52000, 5.3, 243, 0],
  ['NVIDIA Quadro P2200', 'NVIDIA', 'workstation', 5, 'GDDR5X', 75, 8160, 39000, 37000, 3.8, 200, 0],
  ['NVIDIA Quadro P2000', 'NVIDIA', 'workstation', 5, 'GDDR5', 75, 7820, 36000, 34000, 3.0, 140, 0],
  ['NVIDIA Quadro P1000', 'NVIDIA', 'workstation', 4, 'GDDR5', 47, 5050, 22000, 21000, 1.9, 82, 0],
  ['NVIDIA Quadro P620', 'NVIDIA', 'workstation', 2, 'GDDR5', 40, 4120, 18000, 17500, 1.4, 80, 0],
  ['NVIDIA Quadro P600', 'NVIDIA', 'workstation', 2, 'GDDR5', 40, 3290, 14500, 14000, 1.2, 64, 0],
  ['NVIDIA Quadro P400', 'NVIDIA', 'workstation', 2, 'GDDR5', 30, 2280, 10500, 10000, 0.6, 32, 0],
  ['NVIDIA T1000', 'NVIDIA', 'workstation', 8, 'GDDR6', 50, 6820, 34000, 36000, 5.0, 160, 0],
  ['NVIDIA T600', 'NVIDIA', 'workstation', 4, 'GDDR6', 40, 5350, 26000, 27500, 3.4, 160, 0],
  ['NVIDIA T400', 'NVIDIA', 'workstation', 4, 'GDDR6', 30, 3460, 17000, 18000, 2.2, 80, 0],
  ['NVIDIA Quadro M6000', 'NVIDIA', 'workstation', 24, 'GDDR5', 250, 10280, 54000, 49000, 6.8, 317, 0],
  ['NVIDIA Quadro M5000', 'NVIDIA', 'workstation', 8, 'GDDR5', 150, 7790, 39000, 36000, 4.3, 211, 0],
  ['NVIDIA Quadro M4000', 'NVIDIA', 'workstation', 8, 'GDDR5', 120, 6510, 32000, 29000, 2.6, 192, 0],
  ['NVIDIA Quadro M2000', 'NVIDIA', 'workstation', 4, 'GDDR5', 75, 4430, 21000, 19500, 1.8, 106, 0],
  ['NVIDIA Quadro K6000', 'NVIDIA', 'workstation', 12, 'GDDR5', 225, 7610, 37000, 33000, 5.2, 288, 0],
  ['NVIDIA Quadro K5200', 'NVIDIA', 'workstation', 8, 'GDDR5', 150, 5650, 28000, 25000, 3.1, 192, 0],
  ['NVIDIA Quadro K5000', 'NVIDIA', 'workstation', 4, 'GDDR5', 122, 4350, 19500, 17500, 2.2, 173, 0],
  ['NVIDIA Quadro K4200', 'NVIDIA', 'workstation', 4, 'GDDR5', 108, 4390, 20000, 18000, 2.1, 173, 0],
  ['NVIDIA Quadro K2200', 'NVIDIA', 'workstation', 4, 'GDDR5', 68, 3240, 15000, 14000, 1.4, 80, 0],
  ['NVIDIA Quadro K620', 'NVIDIA', 'workstation', 2, 'DDR3', 45, 1690, 8200, 7500, 0.9, 29, 0],
  ['NVIDIA NVS 510', 'NVIDIA', 'workstation', 2, 'DDR3', 35, 710, 3200, null, 0.3, 29, 0],
  ['NVIDIA NVS 315', 'NVIDIA', 'workstation', 1, 'DDR3', 19, 320, null, null, null, 14, 0],
  ['NVIDIA NVS 310', 'NVIDIA', 'workstation', 1, 'DDR3', 19, 260, null, null, null, 14, 0],
  ['NVIDIA NVS 295', 'NVIDIA', 'workstation', 0.25, 'GDDR3', 23, 140, null, null, null, 11, 0],
  ['NVIDIA NVS 290', 'NVIDIA', 'workstation', 0.25, 'GDDR2', 21, 95, null, null, null, 6, 0],

  // ---- NVIDIA Datacenter / AI Accelerators ----
  ['NVIDIA H200', 'NVIDIA', 'datacenter', 141, 'HBM3e', 700, 29500, 395000, 380000, 989.0, 4800, 4],
  ['NVIDIA H100', 'NVIDIA', 'datacenter', 80, 'HBM3', 350, 26500, 365000, 350000, 756.0, 3350, 4],
  ['NVIDIA L40S', 'NVIDIA', 'datacenter', 48, 'GDDR6', 350, 20076, 298000, 305000, 362.0, 864, 4],
  ['NVIDIA L40', 'NVIDIA', 'datacenter', 48, 'GDDR6', 300, 19450, 282000, 290000, 181.0, 864, 4],
  ['NVIDIA L4', 'NVIDIA', 'datacenter', 24, 'GDDR6', 72, 11869, 126000, 132000, 121.0, 300, 4],
  ['NVIDIA A100 80GB', 'NVIDIA', 'datacenter', 80, 'HBM2e', 300, 13850, 224000, 215000, 77.9, 2039, 3],
  ['NVIDIA A100 40GB', 'NVIDIA', 'datacenter', 40, 'HBM2', 250, 13326, 206000, 198000, 77.9, 1555, 3],
  ['NVIDIA A40', 'NVIDIA', 'datacenter', 48, 'GDDR6', 300, 18450, 198000, 202000, 149.7, 696, 3],
  ['NVIDIA A30', 'NVIDIA', 'datacenter', 24, 'HBM2', 165, 12800, 148000, 145000, 165.0, 933, 3],
  ['NVIDIA A16', 'NVIDIA', 'datacenter', 64, 'GDDR6', 250, 11200, 112000, 115000, 36.0, 800, 3],
  ['NVIDIA A10', 'NVIDIA', 'datacenter', 24, 'GDDR6', 150, 17950, 152000, 156000, 125.0, 600, 3],
  ['NVIDIA A2', 'NVIDIA', 'datacenter', 16, 'GDDR6', 60, 6150, 42000, 44000, 18.0, 200, 3],
  ['NVIDIA Tesla V100 32GB', 'NVIDIA', 'datacenter', 32, 'HBM2', 250, 12850, 144000, 135000, 28.0, 900, 1],
  ['NVIDIA Tesla V100 16GB', 'NVIDIA', 'datacenter', 16, 'HBM2', 250, 12589, 139000, 131000, 28.0, 900, 1],
  ['NVIDIA Tesla P100', 'NVIDIA', 'datacenter', 16, 'HBM2', 250, 11840, 94000, 88000, 19.0, 732, 0],
  ['NVIDIA Tesla P40', 'NVIDIA', 'datacenter', 24, 'GDDR5', 250, 12950, 92000, 86000, 11.8, 346, 0],
  ['NVIDIA Tesla P4', 'NVIDIA', 'datacenter', 8, 'GDDR5', 75, 7650, 42000, 40000, 5.5, 192, 0],
  ['NVIDIA Tesla T4', 'NVIDIA', 'datacenter', 16, 'GDDR6', 70, 9730, 68000, 71000, 65.0, 320, 2],
  ['NVIDIA Tesla M60', 'NVIDIA', 'datacenter', 16, 'GDDR5', 300, 7450, 44000, 41000, 9.7, 320, 0],
  ['NVIDIA Tesla M40', 'NVIDIA', 'datacenter', 24, 'GDDR5', 250, 8250, 49000, 46000, 6.8, 288, 0],
  ['NVIDIA Tesla M10', 'NVIDIA', 'datacenter', 32, 'GDDR5', 225, 4250, 26000, 24000, 2.9, 332, 0],
  ['NVIDIA Tesla K80', 'NVIDIA', 'datacenter', 24, 'GDDR5', 300, 4980, 32000, 28000, 8.7, 480, 0],
  ['NVIDIA Tesla K40', 'NVIDIA', 'datacenter', 12, 'GDDR5', 235, 4420, 26000, 23000, 4.3, 288, 0],
  ['NVIDIA Tesla K20X', 'NVIDIA', 'datacenter', 6, 'GDDR5', 235, 3690, 21000, null, 3.9, 250, 0],
  ['NVIDIA Tesla K20', 'NVIDIA', 'datacenter', 5, 'GDDR5', 225, 3420, 19500, null, 3.5, 208, 0],
  ['NVIDIA Tesla M2090', 'NVIDIA', 'datacenter', 6, 'GDDR5', 225, 2150, 11000, null, 1.3, 177, 0],
  ['NVIDIA GRID K2', 'NVIDIA', 'datacenter', 8, 'GDDR5', 225, 4100, 24000, null, 4.6, 320, 0],

  // ---- AMD Radeon PRO & Instinct ----
  ['AMD Radeon PRO W7900', 'AMD', 'workstation', 48, 'GDDR6', 295, 29450, 198000, 205000, 61.3, 864, 0],
  ['AMD Radeon PRO W7800', 'AMD', 'workstation', 32, 'GDDR6', 260, 25820, 166000, 174000, 45.2, 576, 0],
  ['AMD Radeon PRO W7700', 'AMD', 'workstation', 16, 'GDDR6', 190, 20950, 118000, 132000, 28.3, 576, 0],
  ['AMD Radeon PRO W7600', 'AMD', 'workstation', 8, 'GDDR6', 130, 15250, 76000, 85000, 20.0, 288, 0],
  ['AMD Radeon PRO W7500', 'AMD', 'workstation', 8, 'GDDR6', 70, 11650, 58000, 64000, 12.2, 173, 0],
  ['AMD Radeon PRO W6800', 'AMD', 'workstation', 32, 'GDDR6', 250, 19450, 108000, 118000, 35.7, 512, 0],
  ['AMD Radeon PRO W6600', 'AMD', 'workstation', 8, 'GDDR6', 100, 11680, 56000, 62000, 20.8, 224, 0],
  ['AMD Radeon PRO W6400', 'AMD', 'workstation', 4, 'GDDR6', 50, 6250, 29000, 32000, 7.1, 128, 0],
  ['AMD Radeon PRO W5700', 'AMD', 'workstation', 8, 'GDDR6', 205, 13850, 62000, 66000, 17.8, 448, 0],
  ['AMD Radeon PRO W5500', 'AMD', 'workstation', 8, 'GDDR6', 125, 10240, 44000, 48000, 10.7, 224, 0],
  ['AMD Radeon PRO VII', 'AMD', 'workstation', 16, 'HBM2', 250, 16950, 106000, 104000, 26.5, 1024, 0],
  ['AMD Radeon PRO WX 7100', 'AMD', 'workstation', 8, 'GDDR5', 130, 7820, 38000, 36000, 5.7, 224, 0],
  ['AMD Radeon PRO WX 5100', 'AMD', 'workstation', 8, 'GDDR5', 75, 6190, 30000, 29000, 3.9, 160, 0],
  ['AMD Radeon PRO WX 4100', 'AMD', 'workstation', 4, 'GDDR5', 50, 4390, 21000, 20000, 2.5, 112, 0],
  ['AMD Radeon PRO WX 3200', 'AMD', 'workstation', 4, 'GDDR5', 50, 2960, 15000, 14500, 1.7, 96, 0],
  ['AMD Radeon PRO WX 3100', 'AMD', 'workstation', 4, 'GDDR5', 50, 2610, 13000, 12500, 1.2, 96, 0],
  ['AMD Radeon PRO WX 2100', 'AMD', 'workstation', 2, 'GDDR5', 35, 1890, 9500, 9000, 1.2, 48, 0],
  ['AMD Instinct MI300X', 'AMD', 'datacenter', 192, 'HBM3', 750, null, 380000, 360000, 1307.0, 5300, 4],
  ['AMD Instinct MI250', 'AMD', 'datacenter', 128, 'HBM2e', 500, null, 245000, 230000, 362.1, 3277, 3],
  ['AMD Instinct MI210', 'AMD', 'datacenter', 64, 'HBM2e', 300, null, 185000, 175000, 181.0, 1638, 3],
  ['AMD Instinct MI100', 'AMD', 'datacenter', 32, 'HBM2', 300, null, 138000, 130000, 184.6, 1229, 3],
  ['AMD Instinct MI50 32GB', 'AMD', 'datacenter', 32, 'HBM2', 300, 11900, 90000, 86000, 26.5, 1024, 0],
  ['AMD Instinct MI50', 'AMD', 'datacenter', 16, 'HBM2', 300, 11900, 88000, 84000, 26.5, 1024, 0],
];

const LOW_PROFILE_MODELS = new Set([
  'NVIDIA RTX 4000 SFF Ada',
  'NVIDIA RTX 2000 Ada',
  'NVIDIA RTX A2000 12GB',
  'NVIDIA RTX A2000 6GB',
  'NVIDIA RTX A1000',
  'NVIDIA RTX A400',
  'NVIDIA T1000',
  'NVIDIA T600',
  'NVIDIA T400',
  'NVIDIA Quadro P1000',
  'NVIDIA Quadro P620',
  'NVIDIA Quadro P600',
  'NVIDIA Quadro P400',
  'NVIDIA Quadro K620',
  'NVIDIA NVS 510',
  'NVIDIA NVS 315',
  'NVIDIA NVS 310',
  'NVIDIA L4',
  'NVIDIA A2',
  'NVIDIA Tesla T4',
  'NVIDIA Tesla P4',
  'AMD Radeon RX 6400',
  'AMD Radeon PRO W6400',
  'AMD Radeon PRO WX 4100',
  'AMD Radeon PRO WX 3200',
  'AMD Radeon PRO WX 3100',
  'AMD Radeon PRO WX 2100',
  'Intel Arc A310',
  'Intel Arc Pro A40',
  'NVIDIA GeForce GT 1030',
  'NVIDIA GeForce GT 730',
  'NVIDIA GeForce GT 710',
]);

// Estimate single-stream Q4_K_M 8B LLM decode throughput (tokens/sec) from memory bandwidth & architecture.
// Memory-bandwidth-bound decode formula: (bandwidth_GB_s * arch_efficiency) / 4.9 GB weights.
export function estimateLlmTokPerSec({ vendor, model, vramGb, bandwidthGbs, tensorGen }) {
  if (!Number.isFinite(vramGb) || vramGb < 6 || !Number.isFinite(bandwidthGbs) || bandwidthGbs < 120) {
    return null;
  }
  const m = String(model || '');
  // Exclude pre-Pascal legacy cards (Kepler / Maxwell) lacking modern llama.cpp kernel efficiency
  if (/\b(k20|k40|k80|k2\b|k6000|k5200|m10|m40|m60|m6000|m5000|m4000|980\s*ti)\b/i.test(m)) {
    return null;
  }
  let eff = 0.62;
  if (vendor === 'NVIDIA') {
    if (tensorGen >= 3) eff = 0.78;
    else if (tensorGen >= 1) eff = 0.72;
    else eff = 0.64; // Pascal (GTX 10 / Quadro P / Tesla P40/P100)
  } else if (vendor === 'AMD') {
    eff = /\b(rx\s*(?:90|7[6-9]|6[6-9])|w7\d{3}|w6\d{3}|mi[23]\d0)\b/i.test(m) ? 0.64 : 0.56;
  } else if (vendor === 'Intel') {
    eff = 0.58;
  }
  return Number(((bandwidthGbs * eff) / 4.9).toFixed(1));
}

function defaultCoolingFor(tier) {
  if (tier === 'datacenter') return 'passive';
  if (tier === 'workstation') return 'blower';
  return 'active';
}

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\b(nvidia|amd|intel|geforce|radeon|generation|gen|founders\s+edition|fe|pcie|sxm\d?|oam|nvl)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const GPU_BENCHMARKS = new Map();
const GPU_BENCHMARK_BY_BASE = new Map();

for (const [model, vendor, tier, vramGb, memType, tdp, g3d, gb6OpenCL, gb6Vulkan, fp16Tflops, bandwidthGbs, tensorGen] of RAW_GPU_BENCHMARKS) {
  const entry = {
    model,
    vendor,
    tier,
    vramGb,
    memType,
    tdp,
    g3d,
    gb6OpenCL,
    gb6Vulkan,
    fp16Tflops: fp16Tflops ?? null,
    bandwidthGbs: bandwidthGbs ?? null,
    tensorGen: tensorGen ?? 0,
    cooling: defaultCoolingFor(tier),
    lowProfile: LOW_PROFILE_MODELS.has(model),
    estTokS: estimateLlmTokPerSec({ vendor, model, vramGb, bandwidthGbs, tensorGen: tensorGen ?? 0 }),
  };
  const key = normKey(model);
  GPU_BENCHMARKS.set(key, entry);

  // Also index without trailing VRAM suffix (e.g. "rtx 5060 ti" -> default variant)
  const baseKey = key.replace(/\s+\d+gb$/, '').trim();
  if (baseKey && !GPU_BENCHMARK_BY_BASE.has(baseKey)) {
    GPU_BENCHMARK_BY_BASE.set(baseKey, entry);
  }
}

export function lookupGpuBenchmark(modelName, vramGb = null) {
  if (!modelName) return null;
  const key = normKey(modelName);
  if (vramGb) {
    const withVram = `${key} ${vramGb}gb`;
    if (GPU_BENCHMARKS.has(withVram)) return GPU_BENCHMARKS.get(withVram);
  }
  if (GPU_BENCHMARKS.has(key)) return GPU_BENCHMARKS.get(key);
  if (GPU_BENCHMARK_BY_BASE.has(key)) return GPU_BENCHMARK_BY_BASE.get(key);
  return null;
}
