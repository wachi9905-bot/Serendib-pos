(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});
  const db = POS.db;

  function generateSku(categoryId) {
    const cat = POS.state.categories.find((c) => Number(c.id) === Number(categoryId));
    let prefix = 'ITM';
    if (cat && cat.name) {
      prefix = cat.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'ITM';
    }
    const existing = POS.state.products
      .map((p) => p.sku || '')
      .filter((s) => s.startsWith(prefix + '-'));
    let maxNum = 0;
    for (const s of existing) {
      const m = s.match(/-(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function getLowStockProducts() {
    return POS.state.products.filter(
      (p) => p.active === 1 && Number(p.stockQty) <= Number(p.lowStockThreshold || 0)
    );
  }

  function getInventoryValuation() {
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let activeCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of POS.state.products) {
      if (p.active !== 1) continue;
      activeCount++;
      const qty = Math.max(0, Number(p.stockQty) || 0);
      totalCostValue += qty * (Number(p.costPrice) || 0);
      totalRetailValue += qty * (Number(p.sellingPrice) || 0);
      if (qty <= 0) {
        outOfStockCount++;
      }
      if (qty <= Number(p.lowStockThreshold || 0)) {
        lowStockCount++;
      }
    }

    return {
      activeCount,
      lowStockCount,
      outOfStockCount,
      totalCostValue: POS.round2(totalCostValue),
      totalRetailValue: POS.round2(totalRetailValue),
      potentialProfit: POS.round2(totalRetailValue - totalCostValue)
    };
  }

  async function saveProduct(data, editingId = null) {
    const name = (data.name || '').trim();
    if (!name) throw new Error('Product name is required.');

    const categoryId = Number(data.categoryId);
    if (!categoryId) throw new Error('Please select a category.');

    const sourcingType = data.sourcingType === 'VENDOR_RESALE' ? 'VENDOR_RESALE' : 'HANDMADE';
    const vendorId = sourcingType === 'VENDOR_RESALE' && data.vendorId ? Number(data.vendorId) : null;

    const costPrice = POS.round2(Number(data.costPrice) || 0);
    const sellingPrice = POS.round2(Number(data.sellingPrice) || 0);
    if (costPrice < 0 || sellingPrice < 0) {
      throw new Error('Prices cannot be negative.');
    }

    const allowDecimal = Boolean(data.allowDecimal);
    const stockQty = POS.roundQty(Number(data.stockQty) || 0, allowDecimal);
    const lowStockThreshold = POS.roundQty(Number(data.lowStockThreshold) || 0, allowDecimal);

    let sku = (data.sku || '').trim().toUpperCase();
    if (!sku) {
      sku = generateSku(categoryId);
    }

    // Check SKU uniqueness
    const dup = await db.products.where('sku').equalsIgnoreCase(sku).first();
    if (dup && Number(dup.id) !== Number(editingId)) {
      throw new Error(`SKU "${sku}" is already used by "${dup.name}".`);
    }

    const now = new Date().toISOString();

    if (editingId) {
      const existing = await db.products.get(Number(editingId));
      if (!existing) throw new Error('Product not found.');

      const prevQty = Number(existing.stockQty) || 0;
      const qtyDelta = POS.roundQty(stockQty - prevQty, allowDecimal);

      await db.transaction('rw', db.products, db.stockAdjustments, async () => {
        await db.products.update(Number(editingId), {
          sku,
          name,
          categoryId,
          sourcingType,
          vendorId,
          costPrice,
          sellingPrice,
          stockQty,
          allowDecimal,
          lowStockThreshold,
          isQuickAdd: data.isQuickAdd ? 1 : 0,
          updatedAt: now
        });

        if (qtyDelta !== 0) {
          await db.stockAdjustments.add({
            productId: Number(editingId),
            type: 'MANUAL_ADJUSTMENT',
            quantityDelta: qtyDelta,
            previousQty: prevQty,
            newQty: stockQty,
            unitCost: costPrice,
            note: (data.stockAdjustmentNote || 'Edited via product form').trim(),
            referenceId: null,
            createdAt: now
          });
        }
      });
      await POS.refreshCaches();
      return Number(editingId);
    } else {
      let newId = null;
      await db.transaction('rw', db.products, db.stockAdjustments, async () => {
        newId = await db.products.add({
          sku,
          name,
          categoryId,
          sourcingType,
          vendorId,
          costPrice,
          sellingPrice,
          stockQty,
          allowDecimal,
          lowStockThreshold,
          active: 1,
          isQuickAdd: data.isQuickAdd ? 1 : 0,
          createdAt: now,
          updatedAt: now
        });

        if (stockQty > 0) {
          await db.stockAdjustments.add({
            productId: newId,
            type: sourcingType === 'HANDMADE' ? 'HANDMADE_BATCH' : 'MANUAL_ADJUSTMENT',
            quantityDelta: stockQty,
            previousQty: 0,
            newQty: stockQty,
            unitCost: costPrice,
            note: 'Initial opening stock',
            referenceId: null,
            createdAt: now
          });
        }
      });
      await POS.refreshCaches();
      return newId;
    }
  }

  async function toggleArchiveProduct(productId) {
    const p = await db.products.get(Number(productId));
    if (!p) throw new Error('Product not found.');
    const nextActive = p.active === 1 ? 0 : 1;
    await db.products.update(p.id, {
      active: nextActive,
      updatedAt: new Date().toISOString()
    });
    await POS.refreshCaches();
    return nextActive;
  }

  async function canHardDeleteProduct(productId) {
    const id = Number(productId);
    const [saleItemCount, purchaseCount] = await Promise.all([
      db.saleItems.where('productId').equals(id).count(),
      db.vendorPurchases.where('productId').equals(id).count()
    ]);
    return saleItemCount === 0 && purchaseCount === 0;
  }

  async function hardDeleteProduct(productId) {
    const id = Number(productId);
    const allowed = await canHardDeleteProduct(id);
    if (!allowed) {
      throw new Error('Cannot permanently delete a product that appears on past sales bills or vendor purchases. Archive it instead.');
    }
    await db.transaction('rw', db.products, db.stockAdjustments, async () => {
      await db.stockAdjustments.where('productId').equals(id).delete();
      await db.products.delete(id);
    });
    await POS.refreshCaches();
  }

  async function recordHandmadeBatch({ productId, quantity, unitCost, costUpdateMode = 'LATEST', note = '' }) {
    const id = Number(productId);
    const product = await db.products.get(id);
    if (!product) throw new Error('Product not found.');

    const qty = POS.roundQty(Number(quantity), product.allowDecimal);
    if (!(qty > 0)) throw new Error('Produced quantity must be greater than 0.');

    const cost = POS.round2(Number(unitCost));
    if (cost < 0) throw new Error('Unit cost cannot be negative.');

    const now = new Date().toISOString();
    const prevQty = Number(product.stockQty) || 0;
    const newQty = POS.roundQty(prevQty + qty, product.allowDecimal);

    let nextCostPrice = Number(product.costPrice) || 0;
    if (costUpdateMode === 'LATEST') {
      nextCostPrice = cost;
    } else if (costUpdateMode === 'AVERAGE') {
      const existingVal = Math.max(0, prevQty) * nextCostPrice;
      const newVal = qty * cost;
      const denom = Math.max(0, prevQty) + qty;
      nextCostPrice = denom > 0 ? POS.round2((existingVal + newVal) / denom) : cost;
    }

    await db.transaction('rw', db.products, db.stockAdjustments, async () => {
      await db.products.update(id, {
        stockQty: newQty,
        costPrice: nextCostPrice,
        updatedAt: now
      });

      await db.stockAdjustments.add({
        productId: id,
        type: 'HANDMADE_BATCH',
        quantityDelta: qty,
        previousQty: prevQty,
        newQty,
        unitCost: cost,
        note: note.trim() || 'Craft batch completed',
        referenceId: null,
        createdAt: now
      });
    });

    await POS.refreshCaches();
    return { prevQty, newQty, nextCostPrice };
  }

  async function recordManualAdjustment({ productId, newQty, note = '' }) {
    const id = Number(productId);
    const product = await db.products.get(id);
    if (!product) throw new Error('Product not found.');

    const prevQty = Number(product.stockQty) || 0;
    const targetQty = POS.roundQty(Number(newQty), product.allowDecimal);
    if (targetQty < 0) throw new Error('Stock quantity cannot be negative.');

    const delta = POS.roundQty(targetQty - prevQty, product.allowDecimal);
    if (delta === 0) return { prevQty, newQty: targetQty };

    const now = new Date().toISOString();
    await db.transaction('rw', db.products, db.stockAdjustments, async () => {
      await db.products.update(id, {
        stockQty: targetQty,
        updatedAt: now
      });
      await db.stockAdjustments.add({
        productId: id,
        type: 'MANUAL_ADJUSTMENT',
        quantityDelta: delta,
        previousQty: prevQty,
        newQty: targetQty,
        unitCost: product.costPrice,
        note: note.trim() || 'Manual stock count adjustment',
        referenceId: null,
        createdAt: now
      });
    });

    await POS.refreshCaches();
    return { prevQty, newQty: targetQty };
  }

  async function getProductHistory(productId) {
    const rows = await db.stockAdjustments.where('productId').equals(Number(productId)).toArray();
    rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return rows;
  }

  async function saveCategory(data, editingId = null) {
    const name = (data.name || '').trim();
    const sinhalaName = (data.sinhalaName || '').trim();
    const icon = (data.icon || '📦').trim();
    if (!name) throw new Error('Category name is required.');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'cat';
    if (editingId) {
      await db.categories.update(Number(editingId), { name, sinhalaName, icon, slug });
    } else {
      const maxOrder = POS.state.categories.reduce((m, c) => Math.max(m, Number(c.sortOrder) || 0), 0);
      await db.categories.add({ name, sinhalaName, icon, slug, color: 'slate', sortOrder: maxOrder + 1 });
    }
    await POS.refreshCaches();
  }

  async function deleteCategory(categoryId) {
    const id = Number(categoryId);
    const usedCount = await db.products.where('categoryId').equals(id).count();
    if (usedCount > 0) {
      throw new Error(`Cannot delete category: ${usedCount} product(s) are assigned to it.`);
    }
    await db.categories.delete(id);
    await POS.refreshCaches();
  }

  POS.inventory = {
    generateSku,
    getLowStockProducts,
    getInventoryValuation,
    saveProduct,
    toggleArchiveProduct,
    canHardDeleteProduct,
    hardDeleteProduct,
    recordHandmadeBatch,
    recordManualAdjustment,
    getProductHistory,
    saveCategory,
    deleteCategory
  };
})(window);
