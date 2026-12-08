(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});
  const db = POS.db;

  function getDateRangeBounds(preset, customFrom, customTo) {
    const now = new Date();
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

    if (preset === 'ALL') {
      return { from: null, to: null };
    }
    if (preset === 'TODAY') {
      return { from: startOfDay(now), to: endOfDay(now) };
    }
    if (preset === 'YESTERDAY') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { from: startOfDay(y), to: endOfDay(y) };
    }
    if (preset === 'WEEK') {
      const w = new Date(now);
      const day = w.getDay();
      const diffToMonday = day === 0 ? 6 : day - 1;
      w.setDate(w.getDate() - diffToMonday);
      return { from: startOfDay(w), to: endOfDay(now) };
    }
    if (preset === 'MONTH') {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: startOfDay(m), to: endOfDay(now) };
    }

    // CUSTOM
    const fromDate = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    const toDate = customTo ? new Date(`${customTo}T23:59:59.999`) : null;
    return {
      from: fromDate && !Number.isNaN(fromDate.getTime()) ? fromDate : null,
      to: toDate && !Number.isNaN(toDate.getTime()) ? toDate : null
    };
  }

  async function getPeriodReport({ preset = 'TODAY', dateFrom, dateTo, search = '', statusFilter = 'ALL' }) {
    const { from, to } = getDateRangeBounds(preset, dateFrom, dateTo);
    const allSales = await db.sales.toArray();
    allSales.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const inRangeSales = allSales.filter((s) => {
      const t = new Date(s.createdAt);
      if (from && t < from) return false;
      if (to && t > to) return false;
      return true;
    });

    const completedSales = inRangeSales.filter((s) => s.status === 'COMPLETED');
    const voidedSales = inRangeSales.filter((s) => s.status === 'VOIDED');

    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;
    let totalDiscount = 0;
    const byPayment = {};

    const completedIds = completedSales.map((s) => s.id);
    for (const s of completedSales) {
      totalRevenue = POS.round2(totalRevenue + (Number(s.totalAmount) || 0));
      totalCost = POS.round2(totalCost + (Number(s.totalCost) || 0));
      totalProfit = POS.round2(totalProfit + (Number(s.totalProfit) || 0));
      totalDiscount = POS.round2(totalDiscount + (Number(s.discountAmount) || 0));
      const pm = s.paymentMethod || 'Other';
      if (!byPayment[pm]) byPayment[pm] = { count: 0, amount: 0 };
      byPayment[pm].count += 1;
      byPayment[pm].amount = POS.round2(byPayment[pm].amount + (Number(s.totalAmount) || 0));
    }

    // Breakdown by sourcingType (HANDMADE vs VENDOR_RESALE) from frozen saleItems
    const sourcing = {
      HANDMADE: { revenue: 0, cost: 0, profit: 0, units: 0 },
      VENDOR_RESALE: { revenue: 0, cost: 0, profit: 0, units: 0 }
    };

    if (completedIds.length > 0) {
      const items = await db.saleItems.where('saleId').anyOf(completedIds).toArray();
      for (const it of items) {
        const key = it.sourcingType === 'VENDOR_RESALE' ? 'VENDOR_RESALE' : 'HANDMADE';
        const netRev = it.lineNetTotal !== undefined && it.lineNetTotal !== null ? Number(it.lineNetTotal) : Number(it.lineTotal) || 0;
        sourcing[key].revenue = POS.round2(sourcing[key].revenue + netRev);
        sourcing[key].cost = POS.round2(sourcing[key].cost + (Number(it.lineCost) || 0));
        sourcing[key].profit = POS.round2(sourcing[key].profit + (Number(it.lineProfit) || 0));
        sourcing[key].units = POS.roundQty(sourcing[key].units + (Number(it.quantity) || 0), true);
      }
    }

    const q = (search || '').trim().toLowerCase();
    const filteredHistory = inRangeSales.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.billNumber || ''} ${s.customerNote || ''} ${s.paymentMethod || ''} ${s.voidReason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const profitMarginPct = totalRevenue > 0 ? POS.round2((totalProfit / totalRevenue) * 100) : 0;
    const avgBillValue = completedSales.length > 0 ? POS.round2(totalRevenue / completedSales.length) : 0;

    return {
      summary: {
        totalRevenue,
        totalCost,
        totalProfit,
        totalDiscount,
        profitMarginPct,
        avgBillValue,
        completedCount: completedSales.length,
        voidedCount: voidedSales.length,
        byPayment,
        sourcing
      },
      history: filteredHistory
    };
  }

  async function getSaleWithItems(saleId) {
    const id = Number(saleId);
    const [sale, items] = await Promise.all([
      db.sales.get(id),
      db.saleItems.where('saleId').equals(id).toArray()
    ]);
    if (!sale) throw new Error('Sale record not found.');
    return { sale, items };
  }

  async function voidSale(saleId, reason) {
    const id = Number(saleId);
    const cleanReason = (reason || '').trim();
    if (!cleanReason) {
      throw new Error('Please provide a reason for voiding/cancelling this bill.');
    }

    const now = new Date().toISOString();
    await db.transaction('rw', db.sales, db.saleItems, db.products, db.stockAdjustments, async () => {
      const sale = await db.sales.get(id);
      if (!sale) throw new Error('Bill not found.');
      if (sale.status === 'VOIDED') throw new Error('This bill has already been voided.');

      const items = await db.saleItems.where('saleId').equals(id).toArray();
      for (const item of items) {
        const prod = await db.products.get(Number(item.productId));
        if (prod) {
          const prevQty = Number(prod.stockQty) || 0;
          const restoredQty = POS.roundQty(prevQty + (Number(item.quantity) || 0), prod.allowDecimal);
          await db.products.update(prod.id, {
            stockQty: restoredQty,
            updatedAt: now
          });
          await db.stockAdjustments.add({
            productId: prod.id,
            type: 'VOID_RESTORE',
            quantityDelta: Number(item.quantity) || 0,
            previousQty: prevQty,
            newQty: restoredQty,
            unitCost: Number(item.costPriceAtSale) || 0,
            note: `Voided ${sale.billNumber}: ${cleanReason}`,
            referenceId: sale.id,
            createdAt: now
          });
        }
      }

      await db.sales.update(id, {
        status: 'VOIDED',
        voidReason: cleanReason,
        voidedAt: now
      });
    });

    await POS.refreshCaches();
  }

  POS.reports = {
    getPeriodReport,
    getSaleWithItems,
    voidSale
  };
})(window);
