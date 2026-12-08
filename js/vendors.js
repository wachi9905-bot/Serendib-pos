(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});
  const db = POS.db;

  async function saveVendor(data, editingId = null) {
    const name = (data.name || '').trim();
    if (!name) throw new Error('Vendor name is required.');

    const phone = (data.phone || '').trim();
    const notes = (data.notes || '').trim();
    const now = new Date().toISOString();

    if (editingId) {
      await db.vendors.update(Number(editingId), {
        name,
        phone,
        notes,
        updatedAt: now
      });
      await POS.refreshCaches();
      return Number(editingId);
    } else {
      const newId = await db.vendors.add({
        name,
        phone,
        notes,
        active: 1,
        createdAt: now,
        updatedAt: now
      });
      await POS.refreshCaches();
      return newId;
    }
  }

  async function recordVendorRestock({
    vendorId,
    productId,
    quantity,
    unitCost,
    costUpdateMode = 'LATEST', // 'LATEST' | 'AVERAGE' | 'KEEP'
    purchaseDate,
    note = ''
  }) {
    const vId = Number(vendorId);
    const pId = Number(productId);
    if (!vId) throw new Error('Please select a vendor.');
    if (!pId) throw new Error('Please select a product.');

    const [vendor, product] = await Promise.all([db.vendors.get(vId), db.products.get(pId)]);
    if (!vendor) throw new Error('Vendor not found.');
    if (!product) throw new Error('Product not found.');

    const qty = POS.roundQty(Number(quantity), product.allowDecimal);
    if (!(qty > 0)) throw new Error('Restock quantity must be greater than 0.');

    const cost = POS.round2(Number(unitCost));
    if (cost < 0) throw new Error('Unit purchase cost cannot be negative.');

    const prevQty = Number(product.stockQty) || 0;
    const newQty = POS.roundQty(prevQty + qty, product.allowDecimal);
    const totalCost = POS.round2(qty * cost);

    let nextCostPrice = Number(product.costPrice) || 0;
    if (costUpdateMode === 'LATEST') {
      nextCostPrice = cost;
    } else if (costUpdateMode === 'AVERAGE') {
      const prevVal = Math.max(0, prevQty) * nextCostPrice;
      const newVal = qty * cost;
      const denom = Math.max(0, prevQty) + qty;
      nextCostPrice = denom > 0 ? POS.round2((prevVal + newVal) / denom) : cost;
    }

    const now = new Date().toISOString();
    const pDate = purchaseDate || POS.todayISO();

    let purchaseId = null;
    await db.transaction('rw', db.products, db.vendorPurchases, db.stockAdjustments, async () => {
      purchaseId = await db.vendorPurchases.add({
        vendorId: vId,
        productId: pId,
        quantity: qty,
        unitCost: cost,
        totalCost,
        updateProductCost: costUpdateMode,
        note: note.trim(),
        purchaseDate: pDate,
        createdAt: now
      });

      await db.products.update(pId, {
        stockQty: newQty,
        costPrice: nextCostPrice,
        vendorId: product.vendorId || vId,
        updatedAt: now
      });

      await db.stockAdjustments.add({
        productId: pId,
        type: 'VENDOR_RESTOCK',
        quantityDelta: qty,
        previousQty: prevQty,
        newQty,
        unitCost: cost,
        note: `Restock from ${vendor.name}${note.trim() ? ': ' + note.trim() : ''}`,
        referenceId: purchaseId,
        createdAt: now
      });
    });

    await POS.refreshCaches();
    return { purchaseId, prevQty, newQty, nextCostPrice, totalCost };
  }

  async function getVendorPurchases(vendorId = null) {
    let list;
    if (vendorId) {
      list = await db.vendorPurchases.where('vendorId').equals(Number(vendorId)).toArray();
    } else {
      list = await db.vendorPurchases.toArray();
    }
    list.sort((a, b) => {
      const dDiff = new Date(b.purchaseDate || b.createdAt) - new Date(a.purchaseDate || a.createdAt);
      if (dDiff !== 0) return dDiff;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    return list;
  }

  async function getVendorStatsMap() {
    const purchases = await db.vendorPurchases.toArray();
    const stats = {};
    for (const v of POS.state.vendors) {
      stats[v.id] = {
        suppliedProductsCount: POS.state.products.filter((p) => Number(p.vendorId) === Number(v.id) && p.active === 1).length,
        purchaseCount: 0,
        totalSpent: 0,
        lastPurchaseDate: null
      };
    }
    for (const pur of purchases) {
      if (!stats[pur.vendorId]) {
        stats[pur.vendorId] = { suppliedProductsCount: 0, purchaseCount: 0, totalSpent: 0, lastPurchaseDate: null };
      }
      const s = stats[pur.vendorId];
      s.purchaseCount += 1;
      s.totalSpent = POS.round2(s.totalSpent + (Number(pur.totalCost) || 0));
      if (!s.lastPurchaseDate || pur.purchaseDate > s.lastPurchaseDate) {
        s.lastPurchaseDate = pur.purchaseDate;
      }
    }
    return stats;
  }

  POS.vendors = {
    saveVendor,
    recordVendorRestock,
    getVendorPurchases,
    getVendorStatsMap
  };
})(window);
