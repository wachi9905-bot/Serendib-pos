(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});

  if (typeof global.Dexie === 'undefined') {
    throw new Error('Dexie.js failed to load. Please check your internet connection or CDN availability.');
  }

  const db = new global.Dexie('SerendibPOS_DB');

  db.version(1).stores({
    categories: '++id, name, slug, sortOrder',
    vendors: '++id, name, phone, active',
    products: '++id, sku, name, categoryId, sourcingType, vendorId, active, isQuickAdd',
    vendorPurchases: '++id, vendorId, productId, purchaseDate, createdAt',
    stockAdjustments: '++id, productId, type, referenceId, createdAt',
    sales: '++id, billNumber, status, paymentMethod, createdAt',
    saleItems: '++id, saleId, productId, sourcingType',
    settings: 'key'
  });

  const DEFAULT_SETTINGS = {
    shopName: 'Serendib Craft & Bloom',
    shopTagline: 'Jewelry • Flower Pots & Bouquets • Natural Honey',
    shopAddress: 'No. 45, Peradeniya Road, Kandy',
    shopPhone: '077 456 7890',
    receiptFooter: 'Thank you for supporting local craft! / ස්තුතියි, නැවත එන්න!',
    currencySymbol: 'Rs.',
    paymentMethods: ['Cash', 'Bank Transfer / QR', 'Card'],
    languageMode: 'bilingual',
    allowStockOverride: true
  };

  async function getSettings() {
    const rows = await db.settings.toArray();
    const map = Object.assign({}, DEFAULT_SETTINGS);
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  }

  async function saveSettings(partial) {
    const entries = Object.entries(partial).map(([key, value]) => ({ key, value }));
    await db.settings.bulkPut(entries);
    return getSettings();
  }

  async function seedInitialData(forceDemo = false) {
    const catCount = await db.categories.count();
    if (catCount > 0 && !forceDemo) {
      // Ensure all default settings keys exist
      const existingSettings = await db.settings.toArray();
      const existingKeys = new Set(existingSettings.map((s) => s.key));
      const missing = Object.entries(DEFAULT_SETTINGS)
        .filter(([k]) => !existingKeys.has(k))
        .map(([key, value]) => ({ key, value }));
      if (missing.length > 0) {
        await db.settings.bulkPut(missing);
      }

      // One-time cleanup of untouched auto-seeded demo data + replace 🪴 with 🌱 for Windows 10 compatibility
      const cleanedFlag = existingSettings.find((s) => s.key === 'initialCleanCheckDone');
      if (!cleanedFlag) {
        const allCats = await db.categories.toArray();
        for (const c of allCats) {
          if (c.icon === '🪴') {
            await db.categories.update(c.id, { icon: '🌱' });
          }
        }

        const DEMO_SKUS = new Set([
          'JWL-001', 'JWL-002', 'BNG-001', 'BNG-002',
          'POT-001', 'POT-002', 'BQT-001', 'BQT-002',
          'HNY-350', 'HNY-750', 'HNY-KG', 'GFT-001'
        ]);
        const [allProds, allSales] = await Promise.all([db.products.toArray(), db.sales.toArray()]);
        const onlyDemoProds = allProds.length > 0 && allProds.every((p) => DEMO_SKUS.has(p.sku));
        const onlyDemoSales = allSales.every((s) => s.customerNote === 'Sample walk-in customer bill');

        if (onlyDemoProds && onlyDemoSales) {
          await db.transaction(
            'rw',
            db.vendors,
            db.products,
            db.vendorPurchases,
            db.stockAdjustments,
            db.sales,
            db.saleItems,
            async () => {
              await Promise.all([
                db.vendors.clear(),
                db.products.clear(),
                db.vendorPurchases.clear(),
                db.stockAdjustments.clear(),
                db.sales.clear(),
                db.saleItems.clear()
              ]);
            }
          );
        }
        await db.settings.put({ key: 'initialCleanCheckDone', value: true });
      }
      return false;
    }

    const now = new Date().toISOString();

    if (!forceDemo) {
      // Fresh clean first launch: only seed settings and empty categories (no fake products/prices/sales)
      await db.transaction('rw', db.categories, db.settings, async () => {
        await db.settings.bulkPut(
          Object.entries(DEFAULT_SETTINGS)
            .map(([key, value]) => ({ key, value }))
            .concat([{ key: 'initialCleanCheckDone', value: true }])
        );
        await db.categories.bulkAdd([
          { name: 'Necklaces', sinhalaName: 'මාල', slug: 'necklaces', color: 'rose', icon: '📿', sortOrder: 1 },
          { name: 'Bangles', sinhalaName: 'වළලු', slug: 'bangles', color: 'amber', icon: '⭕', sortOrder: 2 },
          { name: 'Flower Pots', sinhalaName: 'මල් පෝච්චි', slug: 'flower-pots', color: 'emerald', icon: '🌱', sortOrder: 3 },
          { name: 'Bouquets', sinhalaName: 'මල් පොකුරු', slug: 'bouquets', color: 'pink', icon: '💐', sortOrder: 4 },
          { name: 'Honey', sinhalaName: 'මීපැණි', slug: 'honey', color: 'yellow', icon: '🍯', sortOrder: 5 },
          { name: 'Gifts & Crafts', sinhalaName: 'අත්කම් සහ තෑගි', slug: 'gifts', color: 'indigo', icon: '🎁', sortOrder: 6 }
        ]);
      });
      return true;
    }

    await db.transaction(
      'rw',
      db.categories,
      db.vendors,
      db.products,
      db.vendorPurchases,
      db.stockAdjustments,
      db.sales,
      db.saleItems,
      db.settings,
      async () => {
        if (forceDemo) {
          await Promise.all([
            db.categories.clear(),
            db.vendors.clear(),
            db.products.clear(),
            db.vendorPurchases.clear(),
            db.stockAdjustments.clear(),
            db.sales.clear(),
            db.saleItems.clear(),
            db.settings.clear()
          ]);
        }

        // 1. Settings
        await db.settings.bulkPut(
          Object.entries(DEFAULT_SETTINGS)
            .map(([key, value]) => ({ key, value }))
            .concat([{ key: 'initialCleanCheckDone', value: true }])
        );

        // 2. Categories
        const catIds = await db.categories.bulkAdd(
          [
            { name: 'Necklaces', sinhalaName: 'මාල', slug: 'necklaces', color: 'rose', icon: '📿', sortOrder: 1 },
            { name: 'Bangles', sinhalaName: 'වළලු', slug: 'bangles', color: 'amber', icon: '⭕', sortOrder: 2 },
            { name: 'Flower Pots', sinhalaName: 'මල් පෝච්චි', slug: 'flower-pots', color: 'emerald', icon: '🌱', sortOrder: 3 },
            { name: 'Bouquets', sinhalaName: 'මල් පොකුරු', slug: 'bouquets', color: 'pink', icon: '💐', sortOrder: 4 },
            { name: 'Honey', sinhalaName: 'මීපැණි', slug: 'honey', color: 'yellow', icon: '🍯', sortOrder: 5 },
            { name: 'Gifts & Crafts', sinhalaName: 'අත්කම් සහ තෑගි', slug: 'gifts', color: 'indigo', icon: '🎁', sortOrder: 6 }
          ],
          { allKeys: true }
        );

        const [catNeck, catBangle, catPot, catBouquet, catHoney, catGift] = catIds;

        // 3. Vendors
        const vendorIds = await db.vendors.bulkAdd(
          [
            {
              name: 'Kandy Bead & Jewelry Wholesalers',
              phone: '077 234 5678',
              notes: 'Supplies chains, clasps, and semi-finished bangles every Tuesday.',
              active: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              name: 'Matale Pottery & Ceramic Mart',
              phone: '071 845 1122',
              notes: 'Glazed ceramic planters & indoor pots. Bulk discount on 20+ units.',
              active: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              name: 'Mahiyangana Wild Honey Collectors',
              phone: '076 912 3344',
              notes: 'Certified pure forest bee honey in 350ml, 750ml & bulk cans.',
              active: 1,
              createdAt: now,
              updatedAt: now
            }
          ],
          { allKeys: true }
        );

        const [vJewel, vPot, vHoney] = vendorIds;

        // 4. Products (Mix of HANDMADE and VENDOR_RESALE)
        const productIds = await db.products.bulkAdd(
          [
            {
              sku: 'JWL-001',
              name: 'Pearl & Brass Handmade Necklace / මුතු අත්කම් මාලය',
              categoryId: catNeck,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 680,
              sellingPrice: 1450,
              stockQty: 14,
              allowDecimal: false,
              lowStockThreshold: 4,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'JWL-002',
              name: 'Gold-Plated Lotus Pendant Chain / නෙළුම් පෙන්ඩන්ට් මාලය',
              categoryId: catNeck,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vJewel,
              costPrice: 950,
              sellingPrice: 1750,
              stockQty: 9,
              allowDecimal: false,
              lowStockThreshold: 3,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'BNG-001',
              name: 'Handwoven Silk Thread Bangles (Set of 4) / නූල් වළලු කට්ටලය',
              categoryId: catBangle,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 320,
              sellingPrice: 750,
              stockQty: 18,
              allowDecimal: false,
              lowStockThreshold: 5,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'BNG-002',
              name: 'Traditional Brass Kandy Bangles (Pair) / සාම්ප්‍රදායික වළලු',
              categoryId: catBangle,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vJewel,
              costPrice: 540,
              sellingPrice: 980,
              stockQty: 3,
              allowDecimal: false,
              lowStockThreshold: 4,
              active: 1,
              isQuickAdd: 0,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'POT-001',
              name: 'Hand-Painted Terracotta Pot (Medium) / පින්තාරු මැටි පෝච්චිය',
              categoryId: catPot,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 420,
              sellingPrice: 950,
              stockQty: 11,
              allowDecimal: false,
              lowStockThreshold: 4,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'POT-002',
              name: 'Glazed Ceramic Table Planter / සෙරමික් මල් පෝච්චිය',
              categoryId: catPot,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vPot,
              costPrice: 780,
              sellingPrice: 1350,
              stockQty: 7,
              allowDecimal: false,
              lowStockThreshold: 3,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'BQT-001',
              name: 'Fresh Rose & Baby-Breath Bouquet / නැවුම් රෝස මල් පොකුර',
              categoryId: catBouquet,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 1100,
              sellingPrice: 2400,
              stockQty: 5,
              allowDecimal: false,
              lowStockThreshold: 3,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'BQT-002',
              name: 'Mini Sunflower Gift Bouquet / සූරියකාන්ත තෑගි පොකුර',
              categoryId: catBouquet,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 650,
              sellingPrice: 1500,
              stockQty: 2,
              allowDecimal: false,
              lowStockThreshold: 3,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'HNY-350',
              name: 'Pure Wild Forest Honey 350ml / පිරිසිදු වන මීපැණි 350ml',
              categoryId: catHoney,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vHoney,
              costPrice: 950,
              sellingPrice: 1450,
              stockQty: 16,
              allowDecimal: false,
              lowStockThreshold: 5,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'HNY-750',
              name: 'Pure Wild Forest Honey 750ml / පිරිසිදු වන මීපැණි 750ml',
              categoryId: catHoney,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vHoney,
              costPrice: 1850,
              sellingPrice: 2800,
              stockQty: 8,
              allowDecimal: false,
              lowStockThreshold: 3,
              active: 1,
              isQuickAdd: 1,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'HNY-KG',
              name: 'Loose Wild Honey (per kg) / කිලෝ මීපැණි',
              categoryId: catHoney,
              sourcingType: 'VENDOR_RESALE',
              vendorId: vHoney,
              costPrice: 2400,
              sellingPrice: 3600,
              stockQty: 4.5,
              allowDecimal: true,
              lowStockThreshold: 2,
              active: 1,
              isQuickAdd: 0,
              createdAt: now,
              updatedAt: now
            },
            {
              sku: 'GFT-001',
              name: 'Beeswax Scented Jar Candle (Handmade) / මීඉටි සුවඳ ඉටිපන්දම',
              categoryId: catGift,
              sourcingType: 'HANDMADE',
              vendorId: null,
              costPrice: 380,
              sellingPrice: 850,
              stockQty: 12,
              allowDecimal: false,
              lowStockThreshold: 4,
              active: 1,
              isQuickAdd: 0,
              createdAt: now,
              updatedAt: now
            }
          ],
          { allKeys: true }
        );

        const [pNeckHandmade, , pBangleHandmade, , pPotHandmade, , pBouquet, , pHoney350] = productIds;

        // 5. Initial Vendor Purchase Log
        await db.vendorPurchases.add({
          vendorId: vHoney,
          productId: pHoney350,
          quantity: 16,
          unitCost: 950,
          totalCost: 15200,
          updateProductCost: 'LATEST',
          note: 'Initial forest harvest batch',
          purchaseDate: now.slice(0, 10),
          createdAt: now
        });

        // 6. Initial Handmade Craft Batch Log
        await db.stockAdjustments.add({
          productId: pNeckHandmade,
          type: 'HANDMADE_BATCH',
          quantityDelta: 14,
          previousQty: 0,
          newQty: 14,
          unitCost: 680,
          note: 'Initial handmade jewelry stock',
          referenceId: null,
          createdAt: now
        });

        // 7. Sample Today's Sale so Reports & History immediately showcase real data
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const datePart = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
        const sampleSaleTime = new Date(d.getTime() - 45 * 60 * 1000).toISOString();

        const saleId = await db.sales.add({
          billNumber: `INV-${datePart}-0001`,
          status: 'COMPLETED',
          paymentMethod: 'Cash',
          subtotal: 4800,
          discountType: 'FIXED',
          discountValue: 0,
          discountAmount: 0,
          totalAmount: 4800,
          totalCost: 2730,
          totalProfit: 2070,
          cashReceived: 5000,
          changeAmount: 200,
          customerNote: 'Sample walk-in customer bill',
          voidReason: null,
          voidedAt: null,
          createdAt: sampleSaleTime
        });

        await db.saleItems.bulkAdd([
          {
            saleId,
            productId: pBouquet,
            sku: 'BQT-001',
            productName: 'Fresh Rose & Baby-Breath Bouquet / නැවුම් රෝස මල් පොකුර',
            categoryName: 'Bouquets / මල් පොකුරු',
            sourcingType: 'HANDMADE',
            quantity: 1,
            costPriceAtSale: 1100,
            sellingPriceAtSale: 2400,
            originalPrice: 2400,
            lineTotal: 2400,
            lineCost: 1100,
            lineProfit: 1300
          },
          {
            saleId,
            productId: pPotHandmade,
            sku: 'POT-001',
            productName: 'Hand-Painted Terracotta Pot (Medium) / පින්තාරු මැටි පෝච්චිය',
            categoryName: 'Flower Pots / මල් පෝච්චි',
            sourcingType: 'HANDMADE',
            quantity: 1,
            costPriceAtSale: 420,
            sellingPriceAtSale: 950,
            originalPrice: 950,
            lineTotal: 950,
            lineCost: 420,
            lineProfit: 530
          },
          {
            saleId,
            productId: pHoney350,
            sku: 'HNY-350',
            productName: 'Pure Wild Forest Honey 350ml / පිරිසිදු වන මීපැණි 350ml',
            categoryName: 'Honey / මීපැණි',
            sourcingType: 'VENDOR_RESALE',
            quantity: 1,
            costPriceAtSale: 950,
            sellingPriceAtSale: 1450,
            originalPrice: 1450,
            lineTotal: 1450,
            lineCost: 950,
            lineProfit: 500
          }
        ]);
        // Adjust sale 1 cost/profit accurately: 1100+420+950 = 2470 cost, 4800-2470 = 2330 profit
        await db.sales.update(saleId, { totalCost: 2470, totalProfit: 2330 });

        await db.stockAdjustments.bulkAdd([
          {
            productId: pBangleHandmade,
            type: 'HANDMADE_BATCH',
            quantityDelta: 18,
            previousQty: 0,
            newQty: 18,
            unitCost: 320,
            note: 'Initial craft batch',
            referenceId: null,
            createdAt: sampleSaleTime
          },
          {
            productId: pBouquet,
            type: 'SALE',
            quantityDelta: -1,
            previousQty: 6,
            newQty: 5,
            unitCost: 1100,
            note: `Sold on INV-${datePart}-0001`,
            referenceId: saleId,
            createdAt: sampleSaleTime
          }
        ]);
      }
    );

    return true;
  }

  async function clearAllDataKeepSettings() {
    const currentSettings = await getSettings();
    await db.transaction(
      'rw',
      db.categories,
      db.vendors,
      db.products,
      db.vendorPurchases,
      db.stockAdjustments,
      db.sales,
      db.saleItems,
      db.settings,
      async () => {
        await Promise.all([
          db.categories.clear(),
          db.vendors.clear(),
          db.products.clear(),
          db.vendorPurchases.clear(),
          db.stockAdjustments.clear(),
          db.sales.clear(),
          db.saleItems.clear(),
          db.settings.clear()
        ]);
        await db.settings.bulkPut(
          Object.entries(currentSettings).map(([key, value]) => ({ key, value }))
        );
        // Keep default empty categories so user can start adding items immediately
        await db.categories.bulkAdd([
          { name: 'Necklaces', sinhalaName: 'මාල', slug: 'necklaces', color: 'rose', icon: '📿', sortOrder: 1 },
          { name: 'Bangles', sinhalaName: 'වළලු', slug: 'bangles', color: 'amber', icon: '⭕', sortOrder: 2 },
          { name: 'Flower Pots', sinhalaName: 'මල් පෝච්චි', slug: 'flower-pots', color: 'emerald', icon: '🌱', sortOrder: 3 },
          { name: 'Bouquets', sinhalaName: 'මල් පොකුරු', slug: 'bouquets', color: 'pink', icon: '💐', sortOrder: 4 },
          { name: 'Honey', sinhalaName: 'මීපැණි', slug: 'honey', color: 'yellow', icon: '🍯', sortOrder: 5 }
        ]);
      }
    );
  }

  POS.db = db;
  POS.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
  POS.getSettings = getSettings;
  POS.saveSettings = saveSettings;
  POS.seedInitialData = seedInitialData;
  POS.clearAllDataKeepSettings = clearAllDataKeepSettings;
})(window);
