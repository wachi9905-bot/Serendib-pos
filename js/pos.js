(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});
  const db = POS.db;

  function findCartItem(productId) {
    return POS.state.pos.cart.find((item) => Number(item.productId) === Number(productId));
  }

  function addToCart(productId, qtyToAdd = 1) {
    const product = POS.state.products.find((p) => Number(p.id) === Number(productId));
    if (!product || product.active !== 1) {
      throw new Error('Product is not available.');
    }

    const cat = POS.state.categories.find((c) => Number(c.id) === Number(product.categoryId));
    const categoryName = cat ? `${cat.name}${cat.sinhalaName ? ' / ' + cat.sinhalaName : ''}` : 'Uncategorized';

    const existing = findCartItem(product.id);
    const available = Number(product.stockQty) || 0;
    const step = Number(qtyToAdd) || 1;

    if (existing) {
      const nextQty = POS.roundQty(existing.quantity + step, product.allowDecimal);
      if (nextQty > available && !existing.overrideStock) {
        return { status: 'STOCK_WARNING', item: existing, available, attemptedQty: nextQty };
      }
      existing.quantity = nextQty;
      return { status: 'OK', item: existing };
    }

    const initialQty = product.allowDecimal && available > 0 && available < 1 ? available : step;
    const needsOverride = initialQty > available;
    if (needsOverride && !POS.state.settings.allowStockOverride) {
      return { status: 'OUT_OF_STOCK', available };
    }

    const newItem = {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      categoryName,
      sourcingType: product.sourcingType,
      allowDecimal: Boolean(product.allowDecimal),
      availableStock: available,
      costPrice: Number(product.costPrice) || 0,
      originalPrice: Number(product.sellingPrice) || 0,
      unitPrice: Number(product.sellingPrice) || 0,
      quantity: initialQty,
      overrideStock: false
    };

    if (needsOverride) {
      return { status: 'OUT_OF_STOCK_CONFIRM', product, newItem, available };
    }

    POS.state.pos.cart.push(newItem);
    return { status: 'OK', item: newItem };
  }

  function forceAddOutOfStock(productId) {
    const product = POS.state.products.find((p) => Number(p.id) === Number(productId));
    if (!product) return;
    const cat = POS.state.categories.find((c) => Number(c.id) === Number(product.categoryId));
    const categoryName = cat ? `${cat.name}${cat.sinhalaName ? ' / ' + cat.sinhalaName : ''}` : 'Uncategorized';
    const existing = findCartItem(product.id);
    if (existing) {
      existing.overrideStock = true;
      existing.quantity = POS.roundQty(existing.quantity + 1, product.allowDecimal);
    } else {
      POS.state.pos.cart.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        categoryName,
        sourcingType: product.sourcingType,
        allowDecimal: Boolean(product.allowDecimal),
        availableStock: Number(product.stockQty) || 0,
        costPrice: Number(product.costPrice) || 0,
        originalPrice: Number(product.sellingPrice) || 0,
        unitPrice: Number(product.sellingPrice) || 0,
        quantity: 1,
        overrideStock: true
      });
    }
  }

  function updateCartQuantity(productId, nextQty, allowOverride = null) {
    const item = findCartItem(productId);
    if (!item) return { status: 'NOT_FOUND' };

    const parsed = POS.roundQty(Number(nextQty), item.allowDecimal);
    if (!(parsed > 0)) {
      removeFromCart(productId);
      return { status: 'REMOVED' };
    }

    if (allowOverride !== null) {
      item.overrideStock = Boolean(allowOverride);
    }

    // Refresh latest stock snapshot
    const liveProd = POS.state.products.find((p) => Number(p.id) === Number(productId));
    if (liveProd) item.availableStock = Number(liveProd.stockQty) || 0;

    if (parsed > item.availableStock && !item.overrideStock) {
      return { status: 'STOCK_WARNING', item, available: item.availableStock, attemptedQty: parsed };
    }

    item.quantity = parsed;
    return { status: 'OK', item };
  }

  function toggleItemOverride(productId, enabled) {
    const item = findCartItem(productId);
    if (!item) return;
    item.overrideStock = Boolean(enabled);
  }

  function updateCartItemPrice(productId, nextPrice) {
    const item = findCartItem(productId);
    if (!item) return;
    const p = POS.round2(Math.max(0, Number(nextPrice) || 0));
    item.unitPrice = p;
  }

  function removeFromCart(productId) {
    POS.state.pos.cart = POS.state.pos.cart.filter((i) => Number(i.productId) !== Number(productId));
  }

  function clearCart() {
    POS.state.pos.cart = [];
    POS.state.pos.discountType = 'FIXED';
    POS.state.pos.discountValue = 0;
    POS.state.pos.cashReceived = '';
    POS.state.pos.customerNote = '';
  }

  function getCartSummary() {
    const cart = POS.state.pos.cart;
    let subtotal = 0;
    let totalCost = 0;
    let itemCount = 0;
    let hasStockIssues = false;

    for (const item of cart) {
      const liveProd = POS.state.products.find((p) => Number(p.id) === Number(item.productId));
      if (liveProd) {
        item.availableStock = Number(liveProd.stockQty) || 0;
      }
      if (item.quantity > item.availableStock && !item.overrideStock) {
        hasStockIssues = true;
      }
      const lineTotal = POS.round2(item.unitPrice * item.quantity);
      const lineCost = POS.round2(item.costPrice * item.quantity);
      subtotal = POS.round2(subtotal + lineTotal);
      totalCost = POS.round2(totalCost + lineCost);
      itemCount += item.allowDecimal ? 1 : item.quantity;
    }

    const discountType = POS.state.pos.discountType === 'PERCENT' ? 'PERCENT' : 'FIXED';
    const rawDiscountVal = Math.max(0, Number(POS.state.pos.discountValue) || 0);
    let discountAmount = 0;
    if (discountType === 'PERCENT') {
      const cappedPct = Math.min(100, rawDiscountVal);
      discountAmount = POS.round2((subtotal * cappedPct) / 100);
    } else {
      discountAmount = POS.round2(Math.min(subtotal, rawDiscountVal));
    }

    const totalAmount = POS.round2(Math.max(0, subtotal - discountAmount));
    const totalProfit = POS.round2(totalAmount - totalCost);

    const cashStr = POS.state.pos.cashReceived;
    const cashReceived = cashStr === '' || cashStr === null ? null : POS.round2(Math.max(0, Number(cashStr) || 0));
    const changeAmount = cashReceived !== null ? POS.round2(cashReceived - totalAmount) : 0;

    return {
      subtotal,
      discountType,
      discountValue: rawDiscountVal,
      discountAmount,
      totalAmount,
      totalCost,
      totalProfit,
      itemCount: POS.roundQty(itemCount, true),
      lineCount: cart.length,
      cashReceived,
      changeAmount,
      hasStockIssues
    };
  }

  async function generateNextBillNumber() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateKey = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const prefix = `INV-${dateKey}-`;
    const todaysBills = await db.sales.where('billNumber').startsWith(prefix).toArray();
    let maxSeq = 0;
    for (const s of todaysBills) {
      const m = (s.billNumber || '').match(/-(\d+)$/);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  }

  async function completeSale() {
    const cart = POS.state.pos.cart;
    if (!cart || cart.length === 0) {
      throw new Error('Cart is empty. Add items before completing the sale.');
    }

    const summary = getCartSummary();
    const paymentMethod = POS.state.pos.paymentMethod || 'Cash';
    const isCash = paymentMethod.toLowerCase().includes('cash');

    let cashReceived = summary.cashReceived;
    let changeAmount = 0;

    if (isCash) {
      if (cashReceived === null) {
        // If cashier leaves Cash Received blank, treat as exact payment
        cashReceived = summary.totalAmount;
        changeAmount = 0;
      } else if (cashReceived < summary.totalAmount) {
        throw new Error(`Cash received (${POS.formatMoney(cashReceived)}) is less than Final Total (${POS.formatMoney(summary.totalAmount)}).`);
      } else {
        changeAmount = POS.round2(cashReceived - summary.totalAmount);
      }
    } else {
      cashReceived = summary.totalAmount;
      changeAmount = 0;
    }

    const billNumber = await generateNextBillNumber();
    const now = new Date().toISOString();
    const allowOverrideSetting = Boolean(POS.state.settings.allowStockOverride);

    let savedSale = null;
    let savedItems = [];

    await db.transaction('rw', db.sales, db.saleItems, db.products, db.stockAdjustments, async () => {
      // Verify live stock inside transaction
      const productRecords = new Map();
      for (const line of cart) {
        const prod = await db.products.get(Number(line.productId));
        if (!prod) {
          throw new Error(`Product "${line.name}" no longer exists.`);
        }
        const avail = Number(prod.stockQty) || 0;
        if (line.quantity > avail) {
          if (!line.overrideStock || !allowOverrideSetting) {
            throw new Error(
              `Insufficient stock for "${prod.name}". Available: ${avail}, Requested: ${line.quantity}. Enable stock override on the line or reduce quantity.`
            );
          }
        }
        productRecords.set(prod.id, prod);
      }

      const saleRecord = {
        billNumber,
        status: 'COMPLETED',
        paymentMethod,
        subtotal: summary.subtotal,
        discountType: summary.discountType,
        discountValue: summary.discountValue,
        discountAmount: summary.discountAmount,
        totalAmount: summary.totalAmount,
        totalCost: summary.totalCost,
        totalProfit: summary.totalProfit,
        cashReceived,
        changeAmount,
        customerNote: (POS.state.pos.customerNote || '').trim(),
        voidReason: null,
        voidedAt: null,
        createdAt: now
      };

      const saleId = await db.sales.add(saleRecord);
      savedSale = Object.assign({ id: saleId }, saleRecord);

      // Proportional bill discount allocation for accurate line-level net revenue/profit if needed
      const discountRatio = summary.subtotal > 0 ? summary.discountAmount / summary.subtotal : 0;

      for (const line of cart) {
        const prod = productRecords.get(Number(line.productId));
        const prevQty = Number(prod.stockQty) || 0;
        const newQty = POS.roundQty(prevQty - line.quantity, prod.allowDecimal);

        const lineGross = POS.round2(line.unitPrice * line.quantity);
        const lineDiscountShare = POS.round2(lineGross * discountRatio);
        const lineNet = POS.round2(lineGross - lineDiscountShare);
        const lineCost = POS.round2(line.costPrice * line.quantity);
        const lineProfit = POS.round2(lineNet - lineCost);

        const itemRow = {
          saleId,
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          categoryName: line.categoryName,
          sourcingType: prod.sourcingType,
          quantity: line.quantity,
          costPriceAtSale: Number(prod.costPrice) || 0,
          sellingPriceAtSale: line.unitPrice,
          originalPrice: line.originalPrice,
          lineTotal: lineGross,
          lineDiscountShare,
          lineNetTotal: lineNet,
          lineCost,
          lineProfit
        };

        const itemId = await db.saleItems.add(itemRow);
        savedItems.push(Object.assign({ id: itemId }, itemRow));

        await db.products.update(prod.id, {
          stockQty: newQty,
          updatedAt: now
        });

        await db.stockAdjustments.add({
          productId: prod.id,
          type: 'SALE',
          quantityDelta: -line.quantity,
          previousQty: prevQty,
          newQty,
          unitCost: Number(prod.costPrice) || 0,
          note: `Sold on ${billNumber}${line.overrideStock ? ' (stock override)' : ''}`,
          referenceId: saleId,
          createdAt: now
        });
      }
    });

    clearCart();
    await POS.refreshCaches();
    return { sale: savedSale, items: savedItems };
  }

  POS.pos = {
    addToCart,
    forceAddOutOfStock,
    updateCartQuantity,
    toggleItemOverride,
    updateCartItemPrice,
    removeFromCart,
    clearCart,
    getCartSummary,
    completeSale
  };
})(window);
