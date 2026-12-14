// Curated reference benchmark table for desktop, workstation, and datacenter GPUs.
// PassMark G3D Mark (videocardbenchmark.net) and Geekbench 6 GPU (OpenCL / Vulkan) reference averages.
// Static curated data avoids runtime scraping and bot challenges while keeping value sorting consistent.

// Format: [canonicalModel, vendor, tier, vramGb, memType, tdp, g3d, gb6OpenCL, gb6Vulkan]
const RAW_GPU_BENCHMARKS = [
  // ---- NVIDIA GeForce RTX 50 Series (Blackwell) ----
  ['NVIDIA GeForce RTX 5090', 'NVIDIA', 'desktop', 32, 'GDDR7', 575, 39048, 390000, 395000],
  ['NVIDIA GeForce RTX 5080', 'NVIDIA', 'desktop', 16, 'GDDR7', 360, 35653, 265000, 264000],
  ['NVIDIA GeForce RTX 5070 Ti', 'NVIDIA', 'desktop', 16, 'GDDR7', 300, 32340, 234000, 229000],
  ['NVIDIA GeForce RTX 5070', 'NVIDIA', 'desktop', 12, 'GDDR7', 250, 28688, 188000, 192000],
  ['NVIDIA GeForce RTX 5060 Ti 16GB', 'NVIDIA', 'desktop', 16, 'GDDR7', 180, 22641, 146000, 150000],
  ['NVIDIA GeForce RTX 5060 Ti 8GB', 'NVIDIA', 'desktop', 8, 'GDDR7', 180, 21662, 142000, 146000],
  ['NVIDIA GeForce RTX 5060', 'NVIDIA', 'desktop', 8, 'GDDR7', 145, 20569, 122000, 126000],
  ['NVIDIA GeForce RTX 5050', 'NVIDIA', 'desktop', 8, 'GDDR6', 130, 15400, 88000, 92000],

  // ---- NVIDIA GeForce RTX 40 Series (Ada Lovelace) ----
  ['NVIDIA GeForce RTX 4090', 'NVIDIA', 'desktop', 24, 'GDDR6X', 450, 38380, 315000, 320000],
  ['NVIDIA GeForce RTX 4080 Super', 'NVIDIA', 'desktop', 16, 'GDDR6X', 320, 34450, 246000, 268000],
  ['NVIDIA GeForce RTX 4080', 'NVIDIA', 'desktop', 16, 'GDDR6X', 320, 34120, 236000, 260000],
  ['NVIDIA GeForce RTX 4070 Ti Super', 'NVIDIA', 'desktop', 16, 'GDDR6X', 285, 31980, 202000, 236000],
  ['NVIDIA GeForce RTX 4070 Ti', 'NVIDIA', 'desktop', 12, 'GDDR6X', 285, 31450, 192000, 218000],
  ['NVIDIA GeForce RTX 4070 Super', 'NVIDIA', 'desktop', 12, 'GDDR6X', 220, 30010, 185000, 205000],
  ['NVIDIA GeForce RTX 4070', 'NVIDIA', 'desktop', 12, 'GDDR6X', 200, 26940, 168000, 186000],
  ['NVIDIA GeForce RTX 4060 Ti 16GB', 'NVIDIA', 'desktop', 16, 'GDDR6', 165, 22950, 134000, 146000],
  ['NVIDIA GeForce RTX 4060 Ti 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 160, 22690, 132000, 144000],
  ['NVIDIA GeForce RTX 4060', 'NVIDIA', 'desktop', 8, 'GDDR6', 115, 19610, 102000, 112000],

  // ---- NVIDIA GeForce RTX 30 Series (Ampere) ----
  ['NVIDIA GeForce RTX 3090 Ti', 'NVIDIA', 'desktop', 24, 'GDDR6X', 450, 29480, 224000, 222000],
  ['NVIDIA GeForce RTX 3090', 'NVIDIA', 'desktop', 24, 'GDDR6X', 350, 26780, 204000, 202000],
  ['NVIDIA GeForce RTX 3080 Ti', 'NVIDIA', 'desktop', 12, 'GDDR6X', 350, 26950, 196000, 195000],
  ['NVIDIA GeForce RTX 3080 12GB', 'NVIDIA', 'desktop', 12, 'GDDR6X', 350, 25540, 179000, 178000],
  ['NVIDIA GeForce RTX 3080', 'NVIDIA', 'desktop', 10, 'GDDR6X', 320, 25010, 172000, 172000],
  ['NVIDIA GeForce RTX 3070 Ti', 'NVIDIA', 'desktop', 8, 'GDDR6X', 290, 23490, 144000, 145000],
  ['NVIDIA GeForce RTX 3070', 'NVIDIA', 'desktop', 8, 'GDDR6', 220, 22360, 136000, 138000],
  ['NVIDIA GeForce RTX 3060 Ti', 'NVIDIA', 'desktop', 8, 'GDDR6', 200, 20510, 119000, 121000],
  ['NVIDIA GeForce RTX 3060 12GB', 'NVIDIA', 'desktop', 12, 'GDDR6', 170, 17110, 89000, 92000],
  ['NVIDIA GeForce RTX 3060 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 170, 15980, 82000, 85000],
  ['NVIDIA GeForce RTX 3050 8GB', 'NVIDIA', 'desktop', 8, 'GDDR6', 130, 12830, 62000, 64000],
  ['NVIDIA GeForce RTX 3050 6GB', 'NVIDIA', 'desktop', 6, 'GDDR6', 70, 10750, 50000, 52000],

  // ---- NVIDIA GeForce RTX 20 / GTX 16 / GTX 10 / GT ----
  ['NVIDIA GeForce RTX 2080 Ti', 'NVIDIA', 'desktop', 11, 'GDDR6', 250, 21800, 132000, 134000],
  ['NVIDIA GeForce RTX 2080 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 250, 19450, 108000, 112000],
  ['NVIDIA GeForce RTX 2080', 'NVIDIA', 'desktop', 8, 'GDDR6', 215, 18740, 101000, 105000],
  ['NVIDIA GeForce RTX 2070 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 215, 18170, 96000, 100000],
  ['NVIDIA GeForce RTX 2070', 'NVIDIA', 'desktop', 8, 'GDDR6', 175, 16120, 86000, 89000],
  ['NVIDIA GeForce RTX 2060 Super', 'NVIDIA', 'desktop', 8, 'GDDR6', 175, 16560, 85000, 88000],
  ['NVIDIA GeForce RTX 2060', 'NVIDIA', 'desktop', 6, 'GDDR6', 160, 14120, 74000, 77000],
  ['NVIDIA GeForce GTX 1660 Ti', 'NVIDIA', 'desktop', 6, 'GDDR6', 120, 12010, 61000, 63000],
  ['NVIDIA GeForce GTX 1660 Super', 'NVIDIA', 'desktop', 6, 'GDDR6', 125, 12690, 59000, 61000],
  ['NVIDIA GeForce GTX 1660', 'NVIDIA', 'desktop', 6, 'GDDR5', 120, 11640, 54000, 56000],
  ['NVIDIA GeForce GTX 1650 Super', 'NVIDIA', 'desktop', 4, 'GDDR6', 100, 9910, 48000, 49000],
  ['NVIDIA GeForce GTX 1650', 'NVIDIA', 'desktop', 4, 'GDDR6', 75, 7850, 38000, 40000],
  ['NVIDIA GeForce GTX 1080 Ti', 'NVIDIA', 'desktop', 11, 'GDDR5X', 250, 18480, 96000, 90000],
  ['NVIDIA GeForce GTX 1080', 'NVIDIA', 'desktop', 8, 'GDDR5X', 180, 15510, 75000, 70000],
  ['NVIDIA GeForce GTX 1070 Ti', 'NVIDIA', 'desktop', 8, 'GDDR5', 180, 14680, 68000, 65000],
  ['NVIDIA GeForce GTX 1070', 'NVIDIA', 'desktop', 8, 'GDDR5', 150, 13470, 61000, 58000],
  ['NVIDIA GeForce GTX 1060 6GB', 'NVIDIA', 'desktop', 6, 'GDDR5', 120, 10040, 43000, 41000],
  ['NVIDIA GeForce GTX 1050 Ti', 'NVIDIA', 'desktop', 4, 'GDDR5', 75, 6340, 27000, 26000],
  ['NVIDIA GeForce GT 1030', 'NVIDIA', 'desktop', 2, 'GDDR5', 30, 2610, 13000, 12500],
  ['NVIDIA GeForce GT 730', 'NVIDIA', 'desktop', 2, 'DDR3', 38, 920, 3500, 3200],
  ['NVIDIA GeForce GT 710', 'NVIDIA', 'desktop', 2, 'DDR3', 19, 640, 2400, 2100],

  // ---- AMD Radeon RX 9000 Series (RDNA 4) ----
  ['AMD Radeon RX 9070 XT', 'AMD', 'desktop', 16, 'GDDR6', 304, 26930, 182000, 224000],
  ['AMD Radeon RX 9070', 'AMD', 'desktop', 16, 'GDDR6', 220, 24650, 158000, 196000],
  ['AMD Radeon RX 9060 XT 16GB', 'AMD', 'desktop', 16, 'GDDR6', 160, 20149, 114000, 142000],
  ['AMD Radeon RX 9060 XT 8GB', 'AMD', 'desktop', 8, 'GDDR6', 150, 19650, 111000, 138000],

  // ---- AMD Radeon RX 7000 Series (RDNA 3) ----
  ['AMD Radeon RX 7900 XTX', 'AMD', 'desktop', 24, 'GDDR6', 355, 31550, 214000, 210000],
  ['AMD Radeon RX 7900 XT', 'AMD', 'desktop', 20, 'GDDR6', 315, 29050, 186000, 188000],
  ['AMD Radeon RX 7900 GRE', 'AMD', 'desktop', 16, 'GDDR6', 260, 25510, 162000, 168000],
  ['AMD Radeon RX 7800 XT', 'AMD', 'desktop', 16, 'GDDR6', 263, 24230, 136000, 152000],
  ['AMD Radeon RX 7700 XT', 'AMD', 'desktop', 12, 'GDDR6', 245, 22580, 118000, 134000],
  ['AMD Radeon RX 7600 XT', 'AMD', 'desktop', 16, 'GDDR6', 190, 17490, 86000, 96000],
  ['AMD Radeon RX 7600', 'AMD', 'desktop', 8, 'GDDR6', 165, 16560, 82000, 92000],

  // ---- AMD Radeon RX 6000 / 5000 / 500 Series ----
  ['AMD Radeon RX 6950 XT', 'AMD', 'desktop', 16, 'GDDR6', 335, 26780, 156000, 168000],
  ['AMD Radeon RX 6900 XT', 'AMD', 'desktop', 16, 'GDDR6', 300, 25450, 148000, 159000],
  ['AMD Radeon RX 6800 XT', 'AMD', 'desktop', 16, 'GDDR6', 300, 23650, 135000, 146000],
  ['AMD Radeon RX 6800', 'AMD', 'desktop', 16, 'GDDR6', 250, 20670, 114000, 124000],
  ['AMD Radeon RX 6750 XT', 'AMD', 'desktop', 12, 'GDDR6', 250, 18740, 94000, 102000],
  ['AMD Radeon RX 6700 XT', 'AMD', 'desktop', 12, 'GDDR6', 230, 16850, 88000, 96000],
  ['AMD Radeon RX 6650 XT', 'AMD', 'desktop', 8, 'GDDR6', 180, 15450, 74000, 82000],
  ['AMD Radeon RX 6600 XT', 'AMD', 'desktop', 8, 'GDDR6', 160, 15020, 71000, 78000],
  ['AMD Radeon RX 6600', 'AMD', 'desktop', 8, 'GDDR6', 132, 13410, 62000, 68000],
  ['AMD Radeon RX 6500 XT', 'AMD', 'desktop', 4, 'GDDR6', 107, 9460, 38000, 42000],
  ['AMD Radeon RX 6400', 'AMD', 'desktop', 4, 'GDDR6', 53, 6670, 31000, 35000],
  ['AMD Radeon RX 5700 XT', 'AMD', 'desktop', 8, 'GDDR6', 225, 16850, 72000, 76000],
  ['AMD Radeon RX 580', 'AMD', 'desktop', 8, 'GDDR5', 185, 8890, 42000, 40000],
  ['AMD Radeon RX 570', 'AMD', 'desktop', 4, 'GDDR5', 150, 7150, 36000, 34000],
  ['AMD Radeon RX 550', 'AMD', 'desktop', 4, 'GDDR5', 50, 2410, 14000, 13000],

  // ---- Intel Arc (Battlemage & Alchemist) ----
  ['Intel Arc B580', 'Intel', 'desktop', 12, 'GDDR6', 190, 16097, 102000, 118000],
  ['Intel Arc B570', 'Intel', 'desktop', 10, 'GDDR6', 150, 14120, 88000, 102000],
  ['Intel Arc A770 16GB', 'Intel', 'desktop', 16, 'GDDR6', 225, 15150, 99000, 104000],
  ['Intel Arc A770 8GB', 'Intel', 'desktop', 8, 'GDDR6', 225, 14890, 96000, 101000],
  ['Intel Arc A750', 'Intel', 'desktop', 8, 'GDDR6', 225, 13680, 91000, 96000],
  ['Intel Arc A580', 'Intel', 'desktop', 8, 'GDDR6', 185, 11890, 79000, 83000],
  ['Intel Arc A380', 'Intel', 'desktop', 6, 'GDDR6', 75, 5710, 35000, 38000],
  ['Intel Arc A310', 'Intel', 'desktop', 4, 'GDDR6', 50, 3920, 24000, 26000],
  ['Intel Arc Pro A60', 'Intel', 'workstation', 12, 'GDDR6', 130, 10450, 68000, 72000],
  ['Intel Arc Pro A50', 'Intel', 'workstation', 6, 'GDDR6', 75, 5450, 34000, 37000],
  ['Intel Arc Pro A40', 'Intel', 'workstation', 6, 'GDDR6', 50, 5210, 32000, 35000],

  // ---- NVIDIA Workstation (RTX Ada, RTX A-Series, Quadro, T-Series, NVS) ----
  ['NVIDIA RTX PRO 6000 Blackwell', 'NVIDIA', 'workstation', 96, 'GDDR7', 600, 38500, 405000, 410000],
  ['NVIDIA RTX 6000 Ada', 'NVIDIA', 'workstation', 48, 'GDDR6', 300, 28532, 305000, 315000],
  ['NVIDIA RTX 5000 Ada', 'NVIDIA', 'workstation', 32, 'GDDR6', 250, 26890, 248000, 255000],
  ['NVIDIA RTX 4500 Ada', 'NVIDIA', 'workstation', 24, 'GDDR6', 210, 25120, 198000, 205000],
  ['NVIDIA RTX 4000 Ada', 'NVIDIA', 'workstation', 20, 'GDDR6', 130, 23630, 152000, 160000],
  ['NVIDIA RTX 4000 SFF Ada', 'NVIDIA', 'workstation', 20, 'GDDR6', 70, 19850, 128000, 134000],
  ['NVIDIA RTX 2000 Ada', 'NVIDIA', 'workstation', 16, 'GDDR6', 70, 16972, 92000, 98000],
  ['NVIDIA RTX A6000', 'NVIDIA', 'workstation', 48, 'GDDR6', 300, 22606, 204000, 208000],
  ['NVIDIA RTX A5500', 'NVIDIA', 'workstation', 24, 'GDDR6', 230, 23180, 186000, 190000],
  ['NVIDIA RTX A5000', 'NVIDIA', 'workstation', 24, 'GDDR6', 230, 22808, 164000, 168000],
  ['NVIDIA RTX A4500', 'NVIDIA', 'workstation', 20, 'GDDR6', 200, 21450, 146000, 150000],
  ['NVIDIA RTX A4000', 'NVIDIA', 'workstation', 16, 'GDDR6', 140, 19267, 118000, 122000],
  ['NVIDIA RTX A2000 12GB', 'NVIDIA', 'workstation', 12, 'GDDR6', 70, 13580, 74000, 78000],
  ['NVIDIA RTX A2000 6GB', 'NVIDIA', 'workstation', 6, 'GDDR6', 70, 13417, 72000, 76000],
  ['NVIDIA RTX A1000', 'NVIDIA', 'workstation', 8, 'GDDR6', 50, 9850, 52000, 54000],
  ['NVIDIA RTX A400', 'NVIDIA', 'workstation', 4, 'GDDR6', 50, 5650, 30000, 32000],
  ['NVIDIA Quadro RTX 8000', 'NVIDIA', 'workstation', 48, 'GDDR6', 260, 18980, 134000, 136000],
  ['NVIDIA Quadro RTX 6000', 'NVIDIA', 'workstation', 24, 'GDDR6', 260, 18720, 132000, 134000],
  ['NVIDIA Quadro RTX 5000', 'NVIDIA', 'workstation', 16, 'GDDR6', 230, 16650, 102000, 105000],
  ['NVIDIA Quadro RTX 4000', 'NVIDIA', 'workstation', 8, 'GDDR6', 125, 14450, 82000, 84000],
  ['NVIDIA Quadro GV100', 'NVIDIA', 'workstation', 32, 'HBM2', 250, 15420, 148000, 138000],
  ['NVIDIA Quadro GP100', 'NVIDIA', 'workstation', 16, 'HBM2', 235, 13920, 98000, 92000],
  ['NVIDIA Quadro P6000', 'NVIDIA', 'workstation', 24, 'GDDR5X', 250, 16650, 98000, 94000],
  ['NVIDIA Quadro P5000', 'NVIDIA', 'workstation', 16, 'GDDR5X', 180, 13340, 72000, 69000],
  ['NVIDIA Quadro P4000', 'NVIDIA', 'workstation', 8, 'GDDR5', 105, 11360, 54000, 52000],
  ['NVIDIA Quadro P2200', 'NVIDIA', 'workstation', 5, 'GDDR5X', 75, 8160, 39000, 37000],
  ['NVIDIA Quadro P2000', 'NVIDIA', 'workstation', 5, 'GDDR5', 75, 7820, 36000, 34000],
  ['NVIDIA Quadro P1000', 'NVIDIA', 'workstation', 4, 'GDDR5', 47, 5050, 22000, 21000],
  ['NVIDIA Quadro P620', 'NVIDIA', 'workstation', 2, 'GDDR5', 40, 4120, 18000, 17500],
  ['NVIDIA Quadro P600', 'NVIDIA', 'workstation', 2, 'GDDR5', 40, 3290, 14500, 14000],
  ['NVIDIA Quadro P400', 'NVIDIA', 'workstation', 2, 'GDDR5', 30, 2280, 10500, 10000],
  ['NVIDIA T1000', 'NVIDIA', 'workstation', 8, 'GDDR6', 50, 6820, 34000, 36000],
  ['NVIDIA T600', 'NVIDIA', 'workstation', 4, 'GDDR6', 40, 5350, 26000, 27500],
  ['NVIDIA T400', 'NVIDIA', 'workstation', 4, 'GDDR6', 30, 3460, 17000, 18000],
  ['NVIDIA Quadro M6000', 'NVIDIA', 'workstation', 24, 'GDDR5', 250, 10280, 54000, 49000],
  ['NVIDIA Quadro M5000', 'NVIDIA', 'workstation', 8, 'GDDR5', 150, 7790, 39000, 36000],
  ['NVIDIA Quadro M4000', 'NVIDIA', 'workstation', 8, 'GDDR5', 120, 6510, 32000, 29000],
  ['NVIDIA Quadro M2000', 'NVIDIA', 'workstation', 4, 'GDDR5', 75, 4430, 21000, 19500],
  ['NVIDIA Quadro K6000', 'NVIDIA', 'workstation', 12, 'GDDR5', 225, 7610, 37000, 33000],
  ['NVIDIA Quadro K5200', 'NVIDIA', 'workstation', 8, 'GDDR5', 150, 5650, 28000, 25000],
  ['NVIDIA Quadro K5000', 'NVIDIA', 'workstation', 4, 'GDDR5', 122, 4350, 19500, 17500],
  ['NVIDIA Quadro K4200', 'NVIDIA', 'workstation', 4, 'GDDR5', 108, 4390, 20000, 18000],
  ['NVIDIA Quadro K2200', 'NVIDIA', 'workstation', 4, 'GDDR5', 68, 3240, 15000, 14000],
  ['NVIDIA Quadro K620', 'NVIDIA', 'workstation', 2, 'DDR3', 45, 1690, 8200, 7500],
  ['NVIDIA NVS 510', 'NVIDIA', 'workstation', 2, 'DDR3', 35, 710, 3200, null],
  ['NVIDIA NVS 310', 'NVIDIA', 'workstation', 1, 'DDR3', 19, 260, null, null],

  // ---- NVIDIA Datacenter / AI Accelerators ----
  ['NVIDIA H200', 'NVIDIA', 'datacenter', 141, 'HBM3e', 700, 29500, 395000, 380000],
  ['NVIDIA H100', 'NVIDIA', 'datacenter', 80, 'HBM3', 350, 26500, 365000, 350000],
  ['NVIDIA L40S', 'NVIDIA', 'datacenter', 48, 'GDDR6', 350, 20076, 298000, 305000],
  ['NVIDIA L40', 'NVIDIA', 'datacenter', 48, 'GDDR6', 300, 19450, 282000, 290000],
  ['NVIDIA L4', 'NVIDIA', 'datacenter', 24, 'GDDR6', 72, 11869, 126000, 132000],
  ['NVIDIA A100 80GB', 'NVIDIA', 'datacenter', 80, 'HBM2e', 300, 13850, 224000, 215000],
  ['NVIDIA A100 40GB', 'NVIDIA', 'datacenter', 40, 'HBM2', 250, 13326, 206000, 198000],
  ['NVIDIA A40', 'NVIDIA', 'datacenter', 48, 'GDDR6', 300, 18450, 198000, 202000],
  ['NVIDIA A30', 'NVIDIA', 'datacenter', 24, 'HBM2', 165, 12800, 148000, 145000],
  ['NVIDIA A16', 'NVIDIA', 'datacenter', 64, 'GDDR6', 250, 11200, 112000, 115000],
  ['NVIDIA A10', 'NVIDIA', 'datacenter', 24, 'GDDR6', 150, 17950, 152000, 156000],
  ['NVIDIA A2', 'NVIDIA', 'datacenter', 16, 'GDDR6', 60, 6150, 42000, 44000],
  ['NVIDIA Tesla V100 32GB', 'NVIDIA', 'datacenter', 32, 'HBM2', 250, 12850, 144000, 135000],
  ['NVIDIA Tesla V100 16GB', 'NVIDIA', 'datacenter', 16, 'HBM2', 250, 12589, 139000, 131000],
  ['NVIDIA Tesla P100', 'NVIDIA', 'datacenter', 16, 'HBM2', 250, 11840, 94000, 88000],
  ['NVIDIA Tesla P40', 'NVIDIA', 'datacenter', 24, 'GDDR5', 250, 12950, 92000, 86000],
  ['NVIDIA Tesla P4', 'NVIDIA', 'datacenter', 8, 'GDDR5', 75, 7650, 42000, 40000],
  ['NVIDIA Tesla T4', 'NVIDIA', 'datacenter', 16, 'GDDR6', 70, 9730, 68000, 71000],
  ['NVIDIA Tesla M60', 'NVIDIA', 'datacenter', 16, 'GDDR5', 300, 7450, 44000, 41000],
  ['NVIDIA Tesla M40', 'NVIDIA', 'datacenter', 24, 'GDDR5', 250, 8250, 49000, 46000],
  ['NVIDIA Tesla M10', 'NVIDIA', 'datacenter', 32, 'GDDR5', 225, 4250, 26000, 24000],
  ['NVIDIA Tesla K80', 'NVIDIA', 'datacenter', 24, 'GDDR5', 300, 4980, 32000, 28000],
  ['NVIDIA Tesla K40', 'NVIDIA', 'datacenter', 12, 'GDDR5', 235, 4420, 26000, 23000],
  ['NVIDIA Tesla K20X', 'NVIDIA', 'datacenter', 6, 'GDDR5', 235, 3690, 21000, null],

  // ---- AMD Radeon PRO & Instinct ----
  ['AMD Radeon PRO W7900', 'AMD', 'workstation', 48, 'GDDR6', 295, 29450, 198000, 205000],
  ['AMD Radeon PRO W7800', 'AMD', 'workstation', 32, 'GDDR6', 260, 25820, 166000, 174000],
  ['AMD Radeon PRO W7700', 'AMD', 'workstation', 16, 'GDDR6', 190, 20950, 118000, 132000],
  ['AMD Radeon PRO W7600', 'AMD', 'workstation', 8, 'GDDR6', 130, 15250, 76000, 85000],
  ['AMD Radeon PRO W7500', 'AMD', 'workstation', 8, 'GDDR6', 70, 11650, 58000, 64000],
  ['AMD Radeon PRO W6800', 'AMD', 'workstation', 32, 'GDDR6', 250, 19450, 108000, 118000],
  ['AMD Radeon PRO W6600', 'AMD', 'workstation', 8, 'GDDR6', 100, 11680, 56000, 62000],
  ['AMD Radeon PRO W6400', 'AMD', 'workstation', 4, 'GDDR6', 50, 6250, 29000, 32000],
  ['AMD Radeon PRO W5700', 'AMD', 'workstation', 8, 'GDDR6', 205, 13850, 62000, 66000],
  ['AMD Radeon PRO W5500', 'AMD', 'workstation', 8, 'GDDR6', 125, 10240, 44000, 48000],
  ['AMD Radeon PRO WX 7100', 'AMD', 'workstation', 8, 'GDDR5', 130, 7820, 38000, 36000],
  ['AMD Radeon PRO WX 5100', 'AMD', 'workstation', 8, 'GDDR5', 75, 6190, 30000, 29000],
  ['AMD Radeon PRO WX 4100', 'AMD', 'workstation', 4, 'GDDR5', 50, 4390, 21000, 20000],
  ['AMD Radeon PRO WX 3200', 'AMD', 'workstation', 4, 'GDDR5', 50, 2960, 15000, 14500],
  ['AMD Radeon PRO WX 3100', 'AMD', 'workstation', 4, 'GDDR5', 50, 2610, 13000, 12500],
  ['AMD Radeon PRO WX 2100', 'AMD', 'workstation', 2, 'GDDR5', 35, 1890, 9500, 9000],
  ['AMD Instinct MI300X', 'AMD', 'datacenter', 192, 'HBM3', 750, null, 380000, 360000],
  ['AMD Instinct MI250', 'AMD', 'datacenter', 128, 'HBM2e', 500, null, 245000, 230000],
  ['AMD Instinct MI210', 'AMD', 'datacenter', 64, 'HBM2e', 300, null, 185000, 175000],
  ['AMD Instinct MI100', 'AMD', 'datacenter', 32, 'HBM2', 300, null, 138000, 130000],
  ['AMD Instinct MI50', 'AMD', 'datacenter', 16, 'HBM2', 300, 11900, 88000, 84000],
];

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\b(nvidia|amd|intel|geforce|radeon|generation|gen|founders\s+edition|fe|pcie|sxm\d?|oam|nvl)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const GPU_BENCHMARKS = new Map();
const GPU_BENCHMARK_BY_BASE = new Map();

for (const [model, vendor, tier, vramGb, memType, tdp, g3d, gb6OpenCL, gb6Vulkan] of RAW_GPU_BENCHMARKS) {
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
