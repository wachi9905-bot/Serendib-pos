(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});

  // ---------- Toast & Modal Core ----------
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const colors = {
      success: 'bg-emerald-900 text-white border-emerald-700',
      error: 'bg-rose-900 text-white border-rose-700',
      warning: 'bg-amber-800 text-white border-amber-600',
      info: 'bg-slate-900 text-white border-slate-700'
    };

    const el = document.createElement('div');
    el.className = `pointer-events-auto animate-toast-in px-4 py-3 rounded-xl shadow-lg border text-sm font-medium flex items-center justify-between gap-3 ${colors[type] || colors.info}`;
    el.innerHTML = `<span>${POS.esc(message)}</span><button type="button" class="opacity-70 hover:opacity-100 text-xs font-bold">✕</button>`;
    el.querySelector('button').addEventListener('click', () => el.remove());
    container.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 3800);
  }

  function openModal(html, maxWidthClass = 'max-w-2xl') {
    const root = document.getElementById('modal-root');
    const card = document.getElementById('modal-card');
    card.className = `bg-white rounded-2xl shadow-2xl border border-stone-200 w-full ${maxWidthClass} max-h-[92vh] flex flex-col overflow-hidden animate-modal-in`;
    card.innerHTML = html;
    root.classList.remove('hidden');
    root.classList.add('flex');
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    const card = document.getElementById('modal-card');
    root.classList.add('hidden');
    root.classList.remove('flex');
    card.innerHTML = '';
  }

  // ---------- Header, Navigation & Badges ----------
  function syncHeaderAndNav() {
    const s = POS.state.settings;
    const shopEl = document.getElementById('header-shop-name');
    const tagEl = document.getElementById('header-shop-tagline');
    if (shopEl) shopEl.textContent = s.shopName || 'Serendib Craft & Bloom';
    if (tagEl) tagEl.textContent = s.shopTagline || '';

    const tabLabels = {
      pos: POS.t('posTab'),
      inventory: POS.t('inventoryTab'),
      vendors: POS.t('vendorsTab'),
      reports: POS.t('reportsTab'),
      settings: POS.t('settingsTab')
    };

    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      const tab = btn.getAttribute('data-tab');
      btn.classList.toggle('active', tab === POS.state.activeTab);
      const span = btn.querySelector('span:first-child');
      if (span && tabLabels[tab]) {
        span.textContent = tabLabels[tab];
      } else if (!span && tabLabels[tab]) {
        btn.textContent = tabLabels[tab];
      }
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const isActive = btn.getAttribute('data-lang') === POS.state.lang;
      btn.classList.toggle('bg-white', isActive);
      btn.classList.toggle('text-brand-700', isActive);
      btn.classList.toggle('shadow-sm', isActive);
      btn.classList.toggle('text-slate-600', !isActive);
    });

    const lowCount = POS.inventory.getLowStockProducts().length;
    ['nav-low-stock-badge', 'mobile-low-stock-badge'].forEach((id) => {
      const badge = document.getElementById(id);
      if (!badge) return;
      if (lowCount > 0) {
        badge.textContent = lowCount;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    });

    const backupLabelEl = document.querySelector('[data-i18n="backupShort"]');
    if (backupLabelEl) {
      backupLabelEl.textContent = POS.t('backupShort');
    }
  }

  async function switchTab(tabName) {
    POS.state.activeTab = tabName;
    syncHeaderAndNav();
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== `view-${tabName}`);
    });
    await renderActiveView();
  }

  async function renderActiveView() {
    syncHeaderAndNav();
    const tab = POS.state.activeTab;
    if (tab === 'pos') renderPosView();
    else if (tab === 'inventory') renderInventoryView();
    else if (tab === 'vendors') await renderVendorsView();
    else if (tab === 'reports') await renderReportsView();
    else if (tab === 'settings') renderSettingsView();
  }

  // ---------- 1. POS BILLING VIEW ----------
  function renderPosView() {
    const container = document.getElementById('view-pos');
    const categories = POS.state.categories;
    const pState = POS.state.pos;

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- Left Pane: Product Search, Filters & Catalog Grid -->
        <div class="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
          <!-- Search & Quick Filter Bar -->
          <div class="bg-white rounded-2xl border border-stone-200 p-3 shadow-sm flex flex-col gap-3">
            <div class="flex flex-col sm:flex-row gap-2">
              <div class="relative flex-1">
                <svg class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                </svg>
                <input id="pos-search-input" type="text" value="${POS.esc(pState.search)}"
                  placeholder="${POS.esc(POS.label('Search product name, SKU or press Enter to scan...', 'භාණ්ඩයේ නම හෝ කේතය සොයන්න...'))}"
                  class="w-full pl-10 pr-9 py-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none text-sm transition" />
                <button id="pos-search-clear" type="button" class="${pState.search ? '' : 'hidden'} absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold">✕</button>
              </div>
              <button id="pos-quick-toggle" type="button"
                class="px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1.5 shrink-0 ${
                  pState.quickOnly
                    ? 'bg-amber-50 border-amber-300 text-amber-800 shadow-sm'
                    : 'bg-white border-stone-200 text-slate-600 hover:bg-stone-50'
                }">
                <span>⭐</span>
                <span>${POS.esc(POS.label('Quick Add', 'ඉක්මන් භාණ්ඩ'))}</span>
              </button>
            </div>

            <!-- Category Pills -->
            <div id="pos-category-pills" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button type="button" data-cat="ALL" class="pos-cat-pill shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                pState.categoryId === 'ALL'
                  ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                  : 'bg-stone-50 text-slate-700 border-stone-200 hover:bg-stone-100'
              }">${POS.esc(POS.label('All Items', 'සියල්ල'))}</button>
              ${categories
                .map(
                  (c) => `
                  <button type="button" data-cat="${c.id}" class="pos-cat-pill shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition flex items-center gap-1.5 ${
                    String(pState.categoryId) === String(c.id)
                      ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                      : 'bg-stone-50 text-slate-700 border-stone-200 hover:bg-stone-100'
                  }">
                    <span>${POS.esc(c.icon || '📦')}</span>
                    <span>${POS.esc(POS.categoryDisplay(c))}</span>
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <!-- Product Grid -->
          <div id="pos-product-grid" class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5"></div>
        </div>

        <!-- Right Pane: Sticky Current Bill / Cart -->
        <div class="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
          <div id="pos-cart-panel" class="bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col overflow-hidden"></div>
        </div>
      </div>
    `;

    bindPosStaticEvents();
    renderPosGrid();
    renderPosCart();
  }

  function bindPosStaticEvents() {
    const searchInput = document.getElementById('pos-search-input');
    const clearBtn = document.getElementById('pos-search-clear');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        POS.state.pos.search = e.target.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !e.target.value);
        renderPosGrid();
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const q = POS.state.pos.search.trim().toLowerCase();
          if (!q) return;
          const active = POS.state.products.filter((p) => p.active === 1);
          const exactSku = active.find((p) => (p.sku || '').toLowerCase() === q);
          const target = exactSku || (getFilteredPosProducts().length === 1 ? getFilteredPosProducts()[0] : null);
          if (target) {
            handleAddProductToCart(target.id);
            POS.state.pos.search = '';
            searchInput.value = '';
            if (clearBtn) clearBtn.classList.add('hidden');
            renderPosGrid();
          }
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        POS.state.pos.search = '';
        if (searchInput) {
          searchInput.value = '';
          searchInput.focus();
        }
        clearBtn.classList.add('hidden');
        renderPosGrid();
      });
    }

    const quickBtn = document.getElementById('pos-quick-toggle');
    if (quickBtn) {
      quickBtn.addEventListener('click', () => {
        POS.state.pos.quickOnly = !POS.state.pos.quickOnly;
        renderPosView();
      });
    }

    document.querySelectorAll('.pos-cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        POS.state.pos.categoryId = btn.getAttribute('data-cat');
        renderPosView();
      });
    });
  }

  function getFilteredPosProducts() {
    const { search, categoryId, quickOnly } = POS.state.pos;
    const q = (search || '').trim().toLowerCase();

    return POS.state.products.filter((p) => {
      if (p.active !== 1) return false;
      if (quickOnly && !p.isQuickAdd) return false;
      if (categoryId !== 'ALL' && String(p.categoryId) !== String(categoryId)) return false;
      if (q) {
        const hay = `${p.name || ''} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderPosGrid() {
    const grid = document.getElementById('pos-product-grid');
    if (!grid) return;

    const list = getFilteredPosProducts();
    const catMap = new Map(POS.state.categories.map((c) => [String(c.id), c]));

    const activeTotal = POS.state.products.filter((p) => p.active === 1).length;
    if (activeTotal === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-stone-300 p-8 sm:p-10 text-center space-y-3">
          <div class="text-4xl">🛍️</div>
          <h3 class="text-base font-bold text-slate-800">${POS.esc(POS.label('Your shop catalog is clean & ready!', 'ඔබේ වෙළඳසැලේ භාණ්ඩ තවම ඇතුළත් කර නැත!'))}</h3>
          <p class="text-xs text-slate-500 max-w-md mx-auto">${POS.esc(
            POS.label('Add your own handmade crafts, flower pots, jewelry, or honey items with your real prices and stock.', 'ඔබේ භාණ්ඩ, මිල ගණන් සහ තොග ප්‍රමාණ ඇතුළත් කර බිල්පත් නිකුත් කිරීම අරඹන්න.')
          )}</p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button id="pos-empty-add-btn" type="button" class="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition">
              ${POS.esc(POS.t('addProduct'))}
            </button>
            <button id="pos-empty-demo-btn" type="button" class="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 border border-stone-200 text-xs font-semibold transition">
              Load Sample Demo Items
            </button>
          </div>
        </div>
      `;
      const addBtn = document.getElementById('pos-empty-add-btn');
      if (addBtn) addBtn.addEventListener('click', () => openProductModal(null));
      const demoBtn = document.getElementById('pos-empty-demo-btn');
      if (demoBtn) {
        demoBtn.addEventListener('click', async () => {
          await POS.backup.resetToDemoData();
          syncHeaderAndNav();
          renderPosView();
          showToast('Sample demo items loaded!', 'success');
        });
      }
      return;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-stone-300 p-10 text-center">
          <p class="text-slate-500 font-medium text-sm">${POS.esc(POS.label('No matching products found.', 'ගැලපෙන භාණ්ඩ හමු නොවීය.'))}</p>
          <button id="pos-reset-filters-btn" type="button" class="mt-3 px-3.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-slate-700">Reset Filters</button>
        </div>
      `;
      const resetBtn = document.getElementById('pos-reset-filters-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          POS.state.pos.search = '';
          POS.state.pos.categoryId = 'ALL';
          POS.state.pos.quickOnly = false;
          renderPosView();
        });
      }
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const cat = catMap.get(String(p.categoryId));
        const stock = Number(p.stockQty) || 0;
        const low = Number(p.lowStockThreshold) || 0;
        const isOut = stock <= 0;
        const isLow = !isOut && stock <= low;
        const inCart = POS.state.pos.cart.find((c) => Number(c.productId) === Number(p.id));

        const stockClass = isOut
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : isLow
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

        const sourcingBadge =
          p.sourcingType === 'HANDMADE'
            ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-honey-100 text-honey-600">Handmade</span>`
            : `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">Resale</span>`;

        return `
          <button type="button" data-prod-id="${p.id}"
            class="pos-product-card group relative text-left bg-white rounded-2xl border ${
              inCart ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-stone-200 hover:border-brand-300'
            } p-3 shadow-sm hover:shadow transition-all flex flex-col justify-between gap-2.5 ${isOut ? 'opacity-80' : ''}">
            ${
              inCart
                ? `<span class="absolute -top-2 -right-2 min-w-6 h-6 px-1.5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center shadow">${POS.esc(
                    POS.formatQty(inCart.quantity, p.allowDecimal)
                  )}</span>`
                : ''
            }
            <div>
              <div class="flex items-center justify-between gap-1 mb-1.5">
                <span class="text-base leading-none">${POS.esc(cat ? cat.icon : '📦')}</span>
                ${sourcingBadge}
              </div>
              <h3 class="font-semibold text-xs sm:text-[13px] text-slate-900 leading-snug line-clamp-2 group-hover:text-brand-700">${POS.esc(
                p.name
              )}</h3>
              <p class="text-[11px] text-slate-400 font-mono mt-0.5">${POS.esc(p.sku)}</p>
            </div>
            <div class="pt-2 border-t border-stone-100 flex items-end justify-between gap-1">
              <span class="font-bold text-sm text-brand-700 tabular-nums">${POS.esc(POS.formatMoney(p.sellingPrice))}</span>
              <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${stockClass}">
                ${isOut ? 'Out' : POS.formatQty(stock, p.allowDecimal)}
              </span>
            </div>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('.pos-product-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = Number(card.getAttribute('data-prod-id'));
        handleAddProductToCart(id);
      });
    });
  }

  function handleAddProductToCart(productId) {
    try {
      const res = POS.pos.addToCart(productId, 1);
      if (res.status === 'OK') {
        renderPosGrid();
        renderPosCart();
      } else if (res.status === 'OUT_OF_STOCK') {
        showToast('Product is out of stock (0 available).', 'error');
      } else if (res.status === 'OUT_OF_STOCK_CONFIRM' || res.status === 'STOCK_WARNING') {
        const prodName = res.product ? res.product.name : res.item.name;
        openModal(
          `
          <div class="p-5 border-b border-stone-200 flex items-center justify-between">
            <h3 class="font-bold text-base text-amber-800 flex items-center gap-2">⚠️ Stock Limit Warning</h3>
            <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
          </div>
          <div class="p-5 space-y-3 text-sm text-slate-700">
            <p><strong>${POS.esc(prodName)}</strong> currently has <span class="font-bold text-rose-600">${POS.esc(
              res.available
            )}</span> unit(s) in stock.</p>
            <p class="text-xs text-slate-500">Do you want to override the stock limit and still add this item to the bill?</p>
          </div>
          <div class="p-4 bg-stone-50 border-t border-stone-200 flex justify-end gap-2">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700 hover:bg-stone-100">Cancel</button>
            <button id="confirm-stock-override-btn" type="button" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">Yes, Override &amp; Add</button>
          </div>
        `,
          'max-w-md'
        );
        document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
        document.getElementById('confirm-stock-override-btn').addEventListener('click', () => {
          POS.pos.forceAddOutOfStock(productId);
          closeModal();
          renderPosGrid();
          renderPosCart();
          showToast('Added with stock override.', 'warning');
        });
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderPosCart() {
    const panel = document.getElementById('pos-cart-panel');
    if (!panel) return;

    const cart = POS.state.pos.cart;
    const summary = POS.pos.getCartSummary();
    const methods = POS.state.settings.paymentMethods || ['Cash', 'Bank Transfer / QR', 'Card'];
    const isCash = (POS.state.pos.paymentMethod || '').toLowerCase().includes('cash');

    panel.innerHTML = `
      <!-- Cart Header -->
      <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <h2 class="font-bold text-sm text-slate-900">${POS.esc(POS.t('currentBill'))}</h2>
          <span class="px-2 py-0.5 rounded-full bg-brand-100 text-brand-700 text-xs font-bold tabular-nums">${summary.lineCount}</span>
        </div>
        <button id="pos-clear-cart" type="button" class="${
          cart.length ? '' : 'hidden'
        } text-xs font-semibold text-rose-600 hover:text-rose-800 px-2 py-1 rounded-lg hover:bg-rose-50 transition">
          ${POS.esc(POS.label('Clear', 'හිස් කරන්න'))}
        </button>
      </div>

      <!-- Cart Items List -->
      <div class="max-h-[340px] lg:max-h-[38vh] overflow-y-auto custom-scroll divide-y divide-stone-100">
        ${
          cart.length === 0
            ? `<div class="p-8 text-center text-slate-400">
                <div class="text-3xl mb-2">🧾</div>
                <p class="text-sm font-medium text-slate-500">${POS.esc(POS.label('Cart is empty', 'බිල්පත හිස්ය'))}</p>
                <p class="text-xs mt-1">${POS.esc(POS.label('Click any item on the left to start billing.', 'වම් පසින් භාණ්ඩ තෝරන්න.'))}</p>
              </div>`
            : cart
                .map((item) => {
                  const lineTotal = POS.round2(item.unitPrice * item.quantity);
                  const exceeds = item.quantity > item.availableStock;
                  const priceChanged = item.unitPrice !== item.originalPrice;

                  return `
                  <div class="p-3 hover:bg-stone-50/70 transition">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <div class="text-xs font-semibold text-slate-900 leading-snug">${POS.esc(item.name)}</div>
                        <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                          <span class="font-mono">${POS.esc(item.sku)}</span>
                          <span>• Stock: ${POS.formatQty(item.availableStock, item.allowDecimal)}</span>
                          ${
                            exceeds
                              ? `<span class="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-semibold">${
                                  item.overrideStock ? 'Override ON' : 'Exceeds Stock!'
                                }</span>`
                              : ''
                          }
                        </div>
                      </div>
                      <button type="button" data-remove-id="${item.productId}" class="pos-remove-item text-slate-400 hover:text-rose-600 text-xs font-bold p-1" title="Remove">✕</button>
                    </div>

                    <div class="mt-2 flex items-center justify-between gap-2">
                      <!-- Qty Controls -->
                      <div class="flex items-center border border-stone-200 rounded-lg bg-white overflow-hidden">
                        <button type="button" data-dec-id="${item.productId}" class="pos-qty-dec px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-stone-100">−</button>
                        <input type="number" step="${item.allowDecimal ? '0.1' : '1'}" min="0" data-qty-id="${item.productId}"
                          value="${item.quantity}"
                          class="pos-qty-input w-14 text-center text-xs font-bold tabular-nums py-1 outline-none border-x border-stone-200" />
                        <button type="button" data-inc-id="${item.productId}" class="pos-qty-inc px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-stone-100">+</button>
                      </div>

                      <!-- Editable Unit Price -->
                      <div class="flex items-center gap-1">
                        <span class="text-[11px] text-slate-400">@</span>
                        <input type="number" step="1" min="0" data-price-id="${item.productId}"
                          value="${item.unitPrice}"
                          title="Adjust unit selling price"
                          class="pos-price-input w-20 text-right text-xs font-semibold tabular-nums px-2 py-1 rounded-lg border ${
                            priceChanged ? 'border-amber-400 bg-amber-50/50' : 'border-stone-200 bg-white'
                          } focus:border-brand-500 outline-none" />
                      </div>

                      <!-- Line Total -->
                      <div class="text-right min-w-[78px]">
                        <div class="text-xs font-bold text-slate-900 tabular-nums">${POS.esc(POS.formatMoney(lineTotal))}</div>
                      </div>
                    </div>
                  </div>`;
                })
                .join('')
        }
      </div>

      <!-- Discount, Totals, Payment & Checkout -->
      <div class="p-4 bg-stone-50/70 border-t border-stone-200 space-y-3">
        <!-- Bill Discount & Note -->
        <div class="grid grid-cols-12 gap-2 items-center">
          <div class="col-span-5 text-xs font-semibold text-slate-600">${POS.esc(POS.t('discount'))}</div>
          <div class="col-span-7 flex items-center gap-1.5">
            <div class="flex rounded-lg border border-stone-200 bg-white overflow-hidden text-xs font-bold shrink-0">
              <button type="button" data-dtype="FIXED" class="pos-dtype-btn px-2 py-1.5 ${
                POS.state.pos.discountType === 'FIXED' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-stone-100'
              }">${POS.esc(POS.state.settings.currencySymbol || 'Rs.')}</button>
              <button type="button" data-dtype="PERCENT" class="pos-dtype-btn px-2 py-1.5 ${
                POS.state.pos.discountType === 'PERCENT' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-stone-100'
              }">%</button>
            </div>
            <input id="pos-discount-input" type="number" min="0" step="any" value="${POS.state.pos.discountValue || ''}" placeholder="0"
              class="w-full text-right text-xs font-semibold tabular-nums px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white focus:border-brand-500 outline-none" />
          </div>
        </div>

        <input id="pos-customer-note" type="text" value="${POS.esc(POS.state.pos.customerNote)}"
          placeholder="${POS.esc(POS.label('Optional customer / bill note...', 'සටහනක් (අවශ්‍ය නම්)...'))}"
          class="w-full text-xs px-3 py-2 rounded-xl border border-stone-200 bg-white focus:border-brand-500 outline-none" />

        <!-- Totals Box (Updated live without losing input focus) -->
        <div id="pos-totals-box" class="bg-white rounded-xl border border-stone-200 p-3 space-y-1.5"></div>

        <!-- Payment Method -->
        <div>
          <label class="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">${POS.esc(
            POS.label('Payment Method', 'ගෙවීම් ක්‍රමය')
          )}</label>
          <div class="flex flex-wrap gap-1.5">
            ${methods
              .map(
                (m) => `
                <button type="button" data-pm="${POS.esc(m)}" class="pos-pm-btn px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  POS.state.pos.paymentMethod === m
                    ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                    : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                }">${POS.esc(m)}</button>`
              )
              .join('')}
          </div>
        </div>

        <!-- Cash Received & Quick Denominations -->
        <div id="pos-cash-section" class="${isCash ? '' : 'hidden'} space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label for="pos-cash-received" class="text-xs font-semibold text-slate-700">${POS.esc(POS.t('cashReceived'))}</label>
            <input id="pos-cash-received" type="number" min="0" step="any" value="${POS.esc(POS.state.pos.cashReceived)}"
              placeholder="${summary.totalAmount.toFixed(2)}"
              class="w-36 text-right text-sm font-bold tabular-nums px-3 py-1.5 rounded-xl border border-stone-300 bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none" />
          </div>
          <div class="flex flex-wrap gap-1.5 justify-end">
            <button type="button" data-cash-exact="1" class="pos-quick-cash px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">Exact</button>
            <button type="button" data-cash-add="100" class="pos-quick-cash px-2 py-1 rounded-md bg-white hover:bg-stone-100 text-slate-700 border border-stone-200 text-[11px] font-semibold">+100</button>
            <button type="button" data-cash-add="500" class="pos-quick-cash px-2 py-1 rounded-md bg-white hover:bg-stone-100 text-slate-700 border border-stone-200 text-[11px] font-semibold">+500</button>
            <button type="button" data-cash-add="1000" class="pos-quick-cash px-2 py-1 rounded-md bg-white hover:bg-stone-100 text-slate-700 border border-stone-200 text-[11px] font-semibold">+1000</button>
            <button type="button" data-cash-add="5000" class="pos-quick-cash px-2 py-1 rounded-md bg-white hover:bg-stone-100 text-slate-700 border border-stone-200 text-[11px] font-semibold">+5000</button>
          </div>
          <div id="pos-change-box" class="flex items-center justify-between text-xs pt-1"></div>
        </div>

        <!-- Checkout Action Buttons -->
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button id="pos-complete-btn" type="button" ${cart.length === 0 ? 'disabled' : ''}
            class="py-3 px-3 rounded-xl font-bold text-xs sm:text-sm bg-brand-600 hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-sm transition">
            ${POS.esc(POS.t('completeSale'))}
          </button>
          <button id="pos-complete-print-btn" type="button" ${cart.length === 0 ? 'disabled' : ''}
            class="py-3 px-3 rounded-xl font-bold text-xs sm:text-sm bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-sm transition flex items-center justify-center gap-1.5">
            <span>🖨️</span>
            <span>${POS.esc(POS.label('Save & Print', 'මුද්‍රණය'))}</span>
          </button>
        </div>
      </div>
    `;

    updatePosTotalsDisplay();
    bindPosCartEvents();
  }

  function updatePosTotalsDisplay() {
    const summary = POS.pos.getCartSummary();
    const totalsBox = document.getElementById('pos-totals-box');
    const changeBox = document.getElementById('pos-change-box');

    if (totalsBox) {
      totalsBox.innerHTML = `
        <div class="flex justify-between text-xs text-slate-600">
          <span>${POS.esc(POS.t('subtotal'))}</span>
          <span class="font-semibold tabular-nums">${POS.esc(POS.formatMoney(summary.subtotal))}</span>
        </div>
        <div class="flex justify-between text-xs text-slate-600">
          <span>${POS.esc(POS.t('discount'))}</span>
          <span class="font-semibold tabular-nums text-rose-600">− ${POS.esc(POS.formatMoney(summary.discountAmount))}</span>
        </div>
        <div class="border-t border-stone-100 pt-1.5 flex justify-between items-baseline">
          <span class="text-sm font-bold text-slate-900">${POS.esc(POS.t('finalTotal'))}</span>
          <span class="text-lg font-extrabold text-brand-700 tabular-nums">${POS.esc(POS.formatMoney(summary.totalAmount))}</span>
        </div>
      `;
    }

    if (changeBox) {
      if (summary.cashReceived === null) {
        changeBox.innerHTML = `<span class="text-slate-500">${POS.esc(POS.t('changeBalance'))}</span><span class="font-semibold text-slate-500">Exact payment</span>`;
      } else if (summary.changeAmount < 0) {
        changeBox.innerHTML = `<span class="text-rose-600 font-semibold">Balance Short</span><span class="font-bold text-rose-600 tabular-nums">${POS.esc(
          POS.formatMoney(summary.changeAmount)
        )}</span>`;
      } else {
        changeBox.innerHTML = `<span class="text-slate-700 font-semibold">${POS.esc(POS.t('changeBalance'))}</span><span class="font-extrabold text-emerald-700 text-sm tabular-nums">${POS.esc(
          POS.formatMoney(summary.changeAmount)
        )}</span>`;
      }
    }
  }

  function bindPosCartEvents() {
    const clearBtn = document.getElementById('pos-clear-cart');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        POS.pos.clearCart();
        renderPosGrid();
        renderPosCart();
      });
    }

    document.querySelectorAll('.pos-remove-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        POS.pos.removeFromCart(Number(btn.getAttribute('data-remove-id')));
        renderPosGrid();
        renderPosCart();
      });
    });

    document.querySelectorAll('.pos-qty-dec').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-dec-id'));
        const item = POS.state.pos.cart.find((i) => Number(i.productId) === id);
        if (!item) return;
        const step = item.allowDecimal ? 0.5 : 1;
        POS.pos.updateCartQuantity(id, Math.max(0, item.quantity - step));
        renderPosGrid();
        renderPosCart();
      });
    });

    document.querySelectorAll('.pos-qty-inc').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-inc-id'));
        const item = POS.state.pos.cart.find((i) => Number(i.productId) === id);
        if (!item) return;
        const step = item.allowDecimal ? 0.5 : 1;
        const res = POS.pos.updateCartQuantity(id, item.quantity + step);
        if (res.status === 'STOCK_WARNING') {
          handleAddProductToCart(id);
          return;
        }
        renderPosGrid();
        renderPosCart();
      });
    });

    document.querySelectorAll('.pos-qty-input').forEach((input) => {
      input.addEventListener('change', () => {
        const id = Number(input.getAttribute('data-qty-id'));
        const val = Number(input.value);
        const res = POS.pos.updateCartQuantity(id, val);
        if (res.status === 'STOCK_WARNING') {
          if (!POS.state.settings.allowStockOverride) {
            showToast(`Only ${res.available} unit(s) available in stock.`, 'error');
            renderPosGrid();
            renderPosCart();
            return;
          }
          showToast(`Requested qty (${val}) exceeds available stock (${res.available}). Enable override on confirmation if needed.`, 'warning');
          POS.pos.updateCartQuantity(id, res.available);
          renderPosGrid();
          renderPosCart();
          handleAddProductToCart(id);
          return;
        }
        renderPosGrid();
        renderPosCart();
      });
    });

    document.querySelectorAll('.pos-price-input').forEach((input) => {
      input.addEventListener('change', () => {
        const id = Number(input.getAttribute('data-price-id'));
        POS.pos.updateCartItemPrice(id, input.value);
        renderPosCart();
      });
    });

    document.querySelectorAll('.pos-dtype-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        POS.state.pos.discountType = btn.getAttribute('data-dtype');
        renderPosCart();
      });
    });

    const discountInput = document.getElementById('pos-discount-input');
    if (discountInput) {
      discountInput.addEventListener('input', (e) => {
        POS.state.pos.discountValue = e.target.value;
        updatePosTotalsDisplay();
      });
    }

    const noteInput = document.getElementById('pos-customer-note');
    if (noteInput) {
      noteInput.addEventListener('input', (e) => {
        POS.state.pos.customerNote = e.target.value;
      });
    }

    document.querySelectorAll('.pos-pm-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        POS.state.pos.paymentMethod = btn.getAttribute('data-pm');
        renderPosCart();
      });
    });

    const cashInput = document.getElementById('pos-cash-received');
    if (cashInput) {
      cashInput.addEventListener('input', (e) => {
        POS.state.pos.cashReceived = e.target.value;
        updatePosTotalsDisplay();
      });
    }

    document.querySelectorAll('.pos-quick-cash').forEach((btn) => {
      btn.addEventListener('click', () => {
        const summary = POS.pos.getCartSummary();
        if (btn.hasAttribute('data-cash-exact')) {
          POS.state.pos.cashReceived = String(summary.totalAmount);
        } else {
          const add = Number(btn.getAttribute('data-cash-add')) || 0;
          const current = Number(POS.state.pos.cashReceived) || 0;
          POS.state.pos.cashReceived = String(POS.round2(current + add));
        }
        const el = document.getElementById('pos-cash-received');
        if (el) el.value = POS.state.pos.cashReceived;
        updatePosTotalsDisplay();
      });
    });

    const completeBtn = document.getElementById('pos-complete-btn');
    const completePrintBtn = document.getElementById('pos-complete-print-btn');

    const handleCheckout = async (openReceipt) => {
      try {
        const result = await POS.pos.completeSale();
        showToast(`Bill ${result.sale.billNumber} completed!`, 'success');
        syncHeaderAndNav();
        renderPosGrid();
        renderPosCart();
        if (openReceipt) {
          openReceiptModal(result.sale, result.items);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    if (completeBtn) completeBtn.addEventListener('click', () => handleCheckout(false));
    if (completePrintBtn) completePrintBtn.addEventListener('click', () => handleCheckout(true));
  }

  // ---------- 2. INVENTORY & CRAFT VIEW ----------
  function renderInventoryView() {
    const container = document.getElementById('view-inventory');
    const val = POS.inventory.getInventoryValuation();
    const inv = POS.state.inventory;

    container.innerHTML = `
      <div class="space-y-4">
        <!-- Header & Primary Actions -->
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-slate-900">${POS.esc(POS.label('Inventory & Handmade Production', 'තොග සහ අත්කම් නිෂ්පාදන'))}</h2>
            <p class="text-xs text-slate-500 mt-0.5">${POS.esc(
              POS.label('Manage handmade crafts, vendor resale items, costs, profit margins & stock alerts.', 'නිෂ්පාදන පිරිවැය, ලාභ ආන්තිකය සහ තොග පාලනය කරන්න.')
            )}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="inv-manage-cats-btn" type="button" class="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-slate-700">
              🏷️ ${POS.esc(POS.label('Categories', 'වර්ග'))}
            </button>
            <button id="inv-craft-batch-btn" type="button" class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm">
              ${POS.esc(POS.t('craftBatch'))}
            </button>
            <button id="inv-restock-btn" type="button" class="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm">
              ${POS.esc(POS.t('restock'))}
            </button>
            <button id="inv-add-product-btn" type="button" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm">
              ${POS.esc(POS.t('addProduct'))}
            </button>
          </div>
        </div>

        <!-- KPI Strip -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Active Products', 'සක්‍රිය භාණ්ඩ'))}</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${val.activeCount}</div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Low / Out of Stock', 'අඩු / අවසන් තොග'))}</div>
            <div class="text-2xl font-extrabold mt-1 tabular-nums ${val.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}">
              ${val.lowStockCount} <span class="text-xs font-semibold text-rose-600">(${val.outOfStockCount} out)</span>
            </div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Stock Cost Value', 'තොග පිරිවැය වටිනාකම'))}</div>
            <div class="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">${POS.esc(POS.formatMoney(val.totalCostValue))}</div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Stock Retail Value', 'විකුණුම් වටිනාකම'))}</div>
            <div class="text-xl font-extrabold text-brand-700 mt-1 tabular-nums">${POS.esc(POS.formatMoney(val.totalRetailValue))}</div>
          </div>
        </div>

        <!-- Filters -->
        <div class="bg-white rounded-2xl border border-stone-200 p-3 shadow-sm flex flex-col lg:flex-row gap-2.5">
          <input id="inv-search-input" type="text" value="${POS.esc(inv.search)}"
            placeholder="${POS.esc(POS.label('Search by product name or SKU...', 'නම හෝ SKU කේතය සොයන්න...'))}"
            class="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:border-brand-500 outline-none text-xs sm:text-sm" />
          <div class="flex flex-wrap gap-2">
            <select id="inv-cat-filter" class="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 outline-none">
              <option value="ALL">All Categories</option>
              ${POS.state.categories
                .map(
                  (c) =>
                    `<option value="${c.id}" ${String(inv.categoryId) === String(c.id) ? 'selected' : ''}>${POS.esc(
                      POS.categoryDisplay(c)
                    )}</option>`
                )
                .join('')}
            </select>
            <select id="inv-source-filter" class="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 outline-none">
              <option value="ALL" ${inv.sourcingType === 'ALL' ? 'selected' : ''}>All Sources</option>
              <option value="HANDMADE" ${inv.sourcingType === 'HANDMADE' ? 'selected' : ''}>Handmade Only</option>
              <option value="VENDOR_RESALE" ${inv.sourcingType === 'VENDOR_RESALE' ? 'selected' : ''}>Vendor Resale Only</option>
            </select>
            <select id="inv-stock-filter" class="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 outline-none">
              <option value="ACTIVE" ${inv.stockFilter === 'ACTIVE' ? 'selected' : ''}>Active Items</option>
              <option value="LOW_STOCK" ${inv.stockFilter === 'LOW_STOCK' ? 'selected' : ''}>Low Stock Alerts</option>
              <option value="OUT_OF_STOCK" ${inv.stockFilter === 'OUT_OF_STOCK' ? 'selected' : ''}>Out of Stock</option>
              <option value="ARCHIVED" ${inv.stockFilter === 'ARCHIVED' ? 'selected' : ''}>Archived</option>
            </select>
          </div>
        </div>

        <!-- Product Table -->
        <div id="inv-table-wrap" class="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden"></div>
      </div>
    `;

    document.getElementById('inv-add-product-btn').addEventListener('click', () => openProductModal(null));
    document.getElementById('inv-craft-batch-btn').addEventListener('click', () => openCraftBatchModal(null));
    document.getElementById('inv-restock-btn').addEventListener('click', () => openVendorRestockModal(null, null));
    document.getElementById('inv-manage-cats-btn').addEventListener('click', () => openCategoryManagerModal());

    document.getElementById('inv-search-input').addEventListener('input', (e) => {
      POS.state.inventory.search = e.target.value;
      renderInventoryTable();
    });
    document.getElementById('inv-cat-filter').addEventListener('change', (e) => {
      POS.state.inventory.categoryId = e.target.value;
      renderInventoryTable();
    });
    document.getElementById('inv-source-filter').addEventListener('change', (e) => {
      POS.state.inventory.sourcingType = e.target.value;
      renderInventoryTable();
    });
    document.getElementById('inv-stock-filter').addEventListener('change', (e) => {
      POS.state.inventory.stockFilter = e.target.value;
      renderInventoryTable();
    });

    renderInventoryTable();
  }

  function renderInventoryTable() {
    const wrap = document.getElementById('inv-table-wrap');
    if (!wrap) return;

    const { search, categoryId, sourcingType, stockFilter } = POS.state.inventory;
    const q = (search || '').trim().toLowerCase();
    const catMap = new Map(POS.state.categories.map((c) => [String(c.id), c]));
    const vendorMap = new Map(POS.state.vendors.map((v) => [String(v.id), v]));

    const filtered = POS.state.products.filter((p) => {
      if (stockFilter === 'ARCHIVED') {
        if (p.active === 1) return false;
      } else {
        if (p.active !== 1) return false;
        if (stockFilter === 'LOW_STOCK' && Number(p.stockQty) > Number(p.lowStockThreshold || 0)) return false;
        if (stockFilter === 'OUT_OF_STOCK' && Number(p.stockQty) > 0) return false;
      }
      if (categoryId !== 'ALL' && String(p.categoryId) !== String(categoryId)) return false;
      if (sourcingType !== 'ALL' && p.sourcingType !== sourcingType) return false;
      if (q) {
        const hay = `${p.name || ''} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      wrap.innerHTML = `<div class="p-10 text-center text-sm text-slate-500">No products match your current filters.</div>`;
      return;
    }

    wrap.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th class="px-4 py-3">Product / SKU</th>
              <th class="px-4 py-3">Source</th>
              <th class="px-4 py-3 text-right">Cost</th>
              <th class="px-4 py-3 text-right">Selling</th>
              <th class="px-4 py-3 text-right">Profit / Margin</th>
              <th class="px-4 py-3 text-right">Stock</th>
              <th class="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-stone-100 text-xs sm:text-sm">
            ${filtered
              .map((p) => {
                const cat = catMap.get(String(p.categoryId));
                const vendor = p.vendorId ? vendorMap.get(String(p.vendorId)) : null;
                const { profit, marginPct } = POS.calcMargin(p.costPrice, p.sellingPrice);
                const stock = Number(p.stockQty) || 0;
                const low = Number(p.lowStockThreshold) || 0;
                const stockBadge =
                  stock <= 0
                    ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">${POS.formatQty(
                        stock,
                        p.allowDecimal
                      )} (Out)</span>`
                    : stock <= low
                    ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">${POS.formatQty(
                        stock,
                        p.allowDecimal
                      )} (Low)</span>`
                    : `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">${POS.formatQty(
                        stock,
                        p.allowDecimal
                      )}</span>`;

                return `
                  <tr class="hover:bg-stone-50/80 transition">
                    <td class="px-4 py-3">
                      <div class="flex items-start gap-2">
                        <span class="text-lg leading-none mt-0.5">${POS.esc(cat ? cat.icon : '📦')}</span>
                        <div>
                          <div class="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>${POS.esc(p.name)}</span>
                            ${p.isQuickAdd ? '<span title="Quick-Add Favorite">⭐</span>' : ''}
                          </div>
                          <div class="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span class="font-mono font-semibold">${POS.esc(p.sku)}</span>
                            <span>• ${POS.esc(POS.categoryDisplay(cat))}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      ${
                        p.sourcingType === 'HANDMADE'
                          ? `<span class="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-honey-100 text-honey-600">Handmade</span>`
                          : `<span class="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-700">Vendor Resale</span>
                             ${vendor ? `<div class="text-[11px] text-slate-500 mt-0.5 truncate max-w-[160px]">${POS.esc(vendor.name)}</div>` : ''}`
                      }
                    </td>
                    <td class="px-4 py-3 text-right tabular-nums text-slate-600">${POS.esc(POS.formatMoney(p.costPrice))}</td>
                    <td class="px-4 py-3 text-right tabular-nums font-bold text-slate-900">${POS.esc(POS.formatMoney(p.sellingPrice))}</td>
                    <td class="px-4 py-3 text-right tabular-nums">
                      <div class="font-semibold ${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${POS.esc(
                        POS.formatMoney(profit)
                      )}</div>
                      <div class="text-[11px] text-slate-500">${marginPct.toFixed(1)}%</div>
                    </td>
                    <td class="px-4 py-3 text-right tabular-nums">
                      ${stockBadge}
                      <div class="text-[10px] text-slate-400 mt-0.5">Min: ${POS.formatQty(low, p.allowDecimal)}</div>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="inline-flex flex-wrap justify-end gap-1">
                        ${
                          p.active === 1
                            ? p.sourcingType === 'HANDMADE'
                              ? `<button type="button" data-craft-id="${p.id}" class="inv-craft-btn px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">+Craft</button>`
                              : `<button type="button" data-restock-id="${p.id}" class="inv-restock-btn px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-semibold">+Restock</button>`
                            : ''
                        }
                        <button type="button" data-history-id="${p.id}" class="inv-history-btn px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-semibold">History</button>
                        <button type="button" data-edit-id="${p.id}" class="inv-edit-btn px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-semibold">Edit</button>
                        <button type="button" data-archive-id="${p.id}" class="inv-archive-btn px-2 py-1 rounded-lg bg-stone-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-semibold">${
                          p.active === 1 ? 'Archive' : 'Restore'
                        }</button>
                      </div>
                    </td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.inv-craft-btn').forEach((b) =>
      b.addEventListener('click', () => openCraftBatchModal(Number(b.getAttribute('data-craft-id'))))
    );
    wrap.querySelectorAll('.inv-restock-btn').forEach((b) =>
      b.addEventListener('click', () => {
        const prod = POS.state.products.find((x) => Number(x.id) === Number(b.getAttribute('data-restock-id')));
        openVendorRestockModal(prod ? prod.vendorId : null, prod ? prod.id : null);
      })
    );
    wrap.querySelectorAll('.inv-history-btn').forEach((b) =>
      b.addEventListener('click', () => openProductHistoryModal(Number(b.getAttribute('data-history-id'))))
    );
    wrap.querySelectorAll('.inv-edit-btn').forEach((b) =>
      b.addEventListener('click', () => openProductModal(Number(b.getAttribute('data-edit-id'))))
    );
    wrap.querySelectorAll('.inv-archive-btn').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = Number(b.getAttribute('data-archive-id'));
        const nextActive = await POS.inventory.toggleArchiveProduct(id);
        showToast(nextActive === 1 ? 'Product restored to active catalog.' : 'Product archived.', 'info');
        syncHeaderAndNav();
        renderInventoryView();
      })
    );
  }

  // ---------- 3. VENDORS & RESTOCKS VIEW ----------
  async function renderVendorsView() {
    const container = document.getElementById('view-vendors');
    const [statsMap, purchases] = await Promise.all([
      POS.vendors.getVendorStatsMap(),
      POS.vendors.getVendorPurchases(POS.state.vendorsView.selectedVendorId)
    ]);

    const vendors = POS.state.vendors;
    const selectedId = POS.state.vendorsView.selectedVendorId;
    const selectedVendor = selectedId ? vendors.find((v) => Number(v.id) === Number(selectedId)) : null;
    const prodMap = new Map(POS.state.products.map((p) => [String(p.id), p]));
    const vendorMap = new Map(vendors.map((v) => [String(v.id), v]));

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-slate-900">${POS.esc(POS.label('Vendors & Stock Purchases', 'සැපයුම්කරුවන් සහ තොග මිලදී ගැනීම්'))}</h2>
            <p class="text-xs text-slate-500 mt-0.5">${POS.esc(
              POS.label('Track external suppliers, resale items supplied, and purchase history.', 'බාහිර සැපයුම්කරුවන් සහ තොග ගැනීම් කළමනාකරණය කරන්න.')
            )}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button id="v-restock-btn" type="button" class="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm">
              ${POS.esc(POS.t('restock'))}
            </button>
            <button id="v-add-vendor-btn" type="button" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm">
              ${POS.esc(POS.t('addVendor'))}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <!-- Vendor Directory -->
          <div class="lg:col-span-5 space-y-2.5">
            ${
              vendors.length === 0
                ? `<div class="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-slate-500">No vendors added yet.</div>`
                : vendors
                    .map((v) => {
                      const st = statsMap[v.id] || { suppliedProductsCount: 0, purchaseCount: 0, totalSpent: 0 };
                      const isSelected = Number(selectedId) === Number(v.id);
                      const suppliedItems = POS.state.products.filter((p) => Number(p.vendorId) === Number(v.id) && p.active === 1);

                      return `
                      <div class="bg-white rounded-2xl border ${
                        isSelected ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-stone-200'
                      } p-4 shadow-sm space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                          <div>
                            <h3 class="font-bold text-sm text-slate-900">${POS.esc(v.name)}</h3>
                            <div class="text-xs text-slate-500 mt-0.5">📞 ${POS.esc(v.phone || 'No phone')}</div>
                          </div>
                          <div class="flex gap-1 shrink-0">
                            <button type="button" data-v-edit="${v.id}" class="v-edit-btn px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-slate-700">Edit</button>
                            <button type="button" data-v-restock="${v.id}" class="v-restock-vendor-btn px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold">+Restock</button>
                          </div>
                        </div>
                        ${v.notes ? `<p class="text-xs text-slate-600 bg-stone-50 rounded-lg px-2.5 py-1.5">${POS.esc(v.notes)}</p>` : ''}
                        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs">
                          <span class="text-slate-600">Items: <strong>${suppliedItems.length}</strong> • Purchases: <strong>${
                        st.purchaseCount
                      }</strong></span>
                          <span class="font-bold text-slate-900 tabular-nums">${POS.esc(POS.formatMoney(st.totalSpent))}</span>
                        </div>
                        <button type="button" data-v-select="${v.id}" class="v-select-btn w-full py-1.5 rounded-lg text-xs font-semibold border transition ${
                          isSelected
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-stone-50 hover:bg-stone-100 text-slate-700 border-stone-200'
                        }">
                          ${isSelected ? 'Showing This Vendor History (Click to Show All)' : 'View Purchase History & Items'}
                        </button>
                      </div>`;
                    })
                    .join('')
            }
          </div>

          <!-- Purchase History & Supplied Items Panel -->
          <div class="lg:col-span-7 bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div class="px-4 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
              <h3 class="font-bold text-sm text-slate-900">
                ${
                  selectedVendor
                    ? `Purchase History — ${POS.esc(selectedVendor.name)}`
                    : POS.esc(POS.label('All Vendor Restock History', 'සියලුම සැපයුම් මිලදී ගැනීම්'))
                }
              </h3>
              ${
                selectedVendor
                  ? `<button id="v-clear-selection" type="button" class="text-xs font-semibold text-brand-700 hover:underline">Show All Vendors</button>`
                  : ''
              }
            </div>

            ${
              selectedVendor
                ? `<div class="px-4 py-3 border-b border-stone-100 bg-sky-50/40">
                    <div class="text-[11px] font-bold uppercase text-slate-500 mb-1.5">Items Linked to This Vendor</div>
                    <div class="flex flex-wrap gap-1.5">
                      ${
                        POS.state.products
                          .filter((p) => Number(p.vendorId) === Number(selectedVendor.id) && p.active === 1)
                          .map(
                            (p) =>
                              `<span class="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-xs font-medium text-slate-700">${POS.esc(
                                p.name
                              )} <strong class="text-brand-700">(${POS.formatQty(p.stockQty, p.allowDecimal)} in stock)</strong></span>`
                          )
                          .join('') || '<span class="text-xs text-slate-400">No items linked yet.</span>'
                      }
                    </div>
                  </div>`
                : ''
            }

            <div class="overflow-x-auto">
              ${
                purchases.length === 0
                  ? `<div class="p-8 text-center text-sm text-slate-400">No vendor restock entries recorded yet.</div>`
                  : `<table class="w-full text-left border-collapse">
                      <thead>
                        <tr class="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-slate-500">
                          <th class="px-4 py-2.5">Date</th>
                          <th class="px-4 py-2.5">Vendor / Item</th>
                          <th class="px-4 py-2.5 text-right">Qty</th>
                          <th class="px-4 py-2.5 text-right">Unit Cost</th>
                          <th class="px-4 py-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-stone-100 text-xs">
                        ${purchases
                          .map((pur) => {
                            const prod = prodMap.get(String(pur.productId));
                            const vend = vendorMap.get(String(pur.vendorId));
                            return `
                              <tr class="hover:bg-stone-50">
                                <td class="px-4 py-2.5 whitespace-nowrap text-slate-600">${POS.esc(pur.purchaseDate || POS.formatDate(pur.createdAt))}</td>
                                <td class="px-4 py-2.5">
                                  <div class="font-semibold text-slate-900">${POS.esc(prod ? prod.name : 'Unknown Product')}</div>
                                  <div class="text-[11px] text-slate-500">${POS.esc(vend ? vend.name : '')}${
                              pur.note ? ' • ' + POS.esc(pur.note) : ''
                            }</div>
                                </td>
                                <td class="px-4 py-2.5 text-right font-bold tabular-nums">+${POS.formatQty(
                                  pur.quantity,
                                  prod ? prod.allowDecimal : false
                                )}</td>
                                <td class="px-4 py-2.5 text-right tabular-nums">${POS.esc(POS.formatMoney(pur.unitCost))}</td>
                                <td class="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">${POS.esc(POS.formatMoney(pur.totalCost))}</td>
                              </tr>`;
                          })
                          .join('')}
                      </tbody>
                    </table>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('v-add-vendor-btn').addEventListener('click', () => openVendorModal(null));
    document.getElementById('v-restock-btn').addEventListener('click', () =>
      openVendorRestockModal(POS.state.vendorsView.selectedVendorId, null)
    );
    const clr = document.getElementById('v-clear-selection');
    if (clr) {
      clr.addEventListener('click', () => {
        POS.state.vendorsView.selectedVendorId = null;
        renderVendorsView();
      });
    }

    container.querySelectorAll('.v-edit-btn').forEach((b) =>
      b.addEventListener('click', () => openVendorModal(Number(b.getAttribute('data-v-edit'))))
    );
    container.querySelectorAll('.v-restock-vendor-btn').forEach((b) =>
      b.addEventListener('click', () => openVendorRestockModal(Number(b.getAttribute('data-v-restock')), null))
    );
    container.querySelectorAll('.v-select-btn').forEach((b) =>
      b.addEventListener('click', () => {
        const id = Number(b.getAttribute('data-v-select'));
        POS.state.vendorsView.selectedVendorId = POS.state.vendorsView.selectedVendorId === id ? null : id;
        renderVendorsView();
      })
    );
  }

  // ---------- 4. SALES HISTORY & DASHBOARD VIEW ----------
  async function renderReportsView() {
    const container = document.getElementById('view-reports');
    const rState = POS.state.reports;
    const report = await POS.reports.getPeriodReport(rState);
    const s = report.summary;
    const lowStock = POS.inventory.getLowStockProducts();

    const hmSharePct = s.totalRevenue > 0 ? Math.round((s.sourcing.HANDMADE.revenue / s.totalRevenue) * 100) : 0;
    const vrSharePct = s.totalRevenue > 0 ? 100 - hmSharePct : 0;

    container.innerHTML = `
      <div class="space-y-4">
        <!-- Header & Period Filter -->
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-slate-900">${POS.esc(POS.label('Sales Summary, Profit & Bill History', 'විකුණුම්, ලාභ සහ බිල්පත් වාර්තා'))}</h2>
            <p class="text-xs text-slate-500 mt-0.5">${POS.esc(
              POS.label('Frozen cost & margin tracking across Handmade and Vendor Resale items.', 'අත්කම් සහ වෙළඳ භාණ්ඩවල නිවැරදි ලාභ වාර්තා.')
            )}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${[
              ['TODAY', 'Today'],
              ['YESTERDAY', 'Yesterday'],
              ['WEEK', 'This Week'],
              ['MONTH', 'This Month'],
              ['ALL', 'All Time'],
              ['CUSTOM', 'Custom']
            ]
              .map(
                ([key, label]) => `
                <button type="button" data-preset="${key}" class="rep-preset-btn px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  rState.preset === key
                    ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                    : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
                }">${label}</button>`
              )
              .join('')}
          </div>
        </div>

        ${
          rState.preset === 'CUSTOM'
            ? `<div class="bg-white rounded-2xl border border-stone-200 p-3 flex flex-wrap items-center gap-3 text-xs">
                <label class="font-semibold text-slate-600">From: <input id="rep-date-from" type="date" value="${POS.esc(
                  rState.dateFrom
                )}" class="ml-1 px-2.5 py-1.5 rounded-lg border border-stone-200" /></label>
                <label class="font-semibold text-slate-600">To: <input id="rep-date-to" type="date" value="${POS.esc(
                  rState.dateTo
                )}" class="ml-1 px-2.5 py-1.5 rounded-lg border border-stone-200" /></label>
              </div>`
            : ''
        }

        <!-- KPI Summary Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Total Sales Revenue', 'මුළු විකුණුම් ආදායම'))}</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${POS.esc(POS.formatMoney(s.totalRevenue))}</div>
            <div class="text-[11px] text-slate-400 mt-1">Discounts given: ${POS.esc(POS.formatMoney(s.totalDiscount))}</div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Estimated Gross Profit', 'ඇස්තමේන්තුගත දළ ලාභය'))}</div>
            <div class="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">${POS.esc(POS.formatMoney(s.totalProfit))}</div>
            <div class="text-[11px] text-emerald-700 font-semibold mt-1">Margin: ${s.profitMarginPct.toFixed(1)}% • Cost: ${POS.esc(
      POS.formatMoney(s.totalCost)
    )}</div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Completed Bills', 'සම්පූර්ණ බිල්පත්'))}</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${s.completedCount}</div>
            <div class="text-[11px] text-rose-600 font-medium mt-1">Voided: ${s.voidedCount}</div>
          </div>
          <div class="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
            <div class="text-xs font-medium text-slate-500">${POS.esc(POS.label('Average Bill Value', 'සාමාන්‍ය බිල් වටිනාකම'))}</div>
            <div class="text-2xl font-extrabold text-brand-700 mt-1 tabular-nums">${POS.esc(POS.formatMoney(s.avgBillValue))}</div>
            <div class="text-[11px] text-slate-400 mt-1">Completed invoices</div>
          </div>
        </div>

        <!-- Breakdown Row: Handmade vs Vendor Resale + Payments + Low Stock Alerts -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Handmade vs Vendor Resale -->
          <div class="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="font-bold text-sm text-slate-900">${POS.esc(POS.label('Handmade vs Vendor Resale', 'අත්කම් සහ වෙළඳ භාණ්ඩ විශ්ලේෂණය'))}</h3>
            </div>
            <div class="w-full h-2.5 rounded-full bg-stone-100 overflow-hidden flex">
              <div class="bg-amber-500 h-full" style="width: ${hmSharePct}%"></div>
              <div class="bg-sky-600 h-full" style="width: ${vrSharePct}%"></div>
            </div>
            <div class="grid grid-cols-2 gap-3 text-xs">
              <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                <div class="font-bold text-amber-800">🖐️ Handmade (${hmSharePct}%)</div>
                <div class="text-slate-600">Rev: <strong class="text-slate-900 tabular-nums">${POS.esc(
                  POS.formatMoney(s.sourcing.HANDMADE.revenue)
                )}</strong></div>
                <div class="text-slate-600">Profit: <strong class="text-emerald-700 tabular-nums">${POS.esc(
                  POS.formatMoney(s.sourcing.HANDMADE.profit)
                )}</strong></div>
                <div class="text-[11px] text-slate-500">Units sold: ${POS.formatQty(s.sourcing.HANDMADE.units, true)}</div>
              </div>
              <div class="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-1">
                <div class="font-bold text-sky-800">📦 Vendor Resale (${vrSharePct}%)</div>
                <div class="text-slate-600">Rev: <strong class="text-slate-900 tabular-nums">${POS.esc(
                  POS.formatMoney(s.sourcing.VENDOR_RESALE.revenue)
                )}</strong></div>
                <div class="text-slate-600">Profit: <strong class="text-emerald-700 tabular-nums">${POS.esc(
                  POS.formatMoney(s.sourcing.VENDOR_RESALE.profit)
                )}</strong></div>
                <div class="text-[11px] text-slate-500">Units sold: ${POS.formatQty(s.sourcing.VENDOR_RESALE.units, true)}</div>
              </div>
            </div>
          </div>

          <!-- Payment Methods -->
          <div class="lg:col-span-3 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2.5">
            <h3 class="font-bold text-sm text-slate-900">${POS.esc(POS.label('By Payment Method', 'ගෙවීම් ක්‍රම අනුව'))}</h3>
            ${
              Object.keys(s.byPayment).length === 0
                ? '<p class="text-xs text-slate-400 py-4 text-center">No completed sales in range.</p>'
                : Object.entries(s.byPayment)
                    .map(
                      ([pm, info]) => `
                      <div class="flex items-center justify-between text-xs p-2 rounded-xl bg-stone-50 border border-stone-100">
                        <div>
                          <div class="font-semibold text-slate-800">${POS.esc(pm)}</div>
                          <div class="text-[11px] text-slate-500">${info.count} bill(s)</div>
                        </div>
                        <div class="font-bold text-slate-900 tabular-nums">${POS.esc(POS.formatMoney(info.amount))}</div>
                      </div>`
                    )
                    .join('')
            }
          </div>

          <!-- Low Stock Alerts -->
          <div class="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-col">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <span>⚠️</span>
                <span>${POS.esc(POS.label('Low Stock Alerts', 'අඩු තොග දැනුම්දීම්'))}</span>
              </h3>
              <span class="px-2 py-0.5 rounded-full text-xs font-bold ${
                lowStock.length > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
              }">${lowStock.length}</span>
            </div>
            <div class="max-h-40 overflow-y-auto custom-scroll space-y-1.5 flex-1">
              ${
                lowStock.length === 0
                  ? '<p class="text-xs text-emerald-700 py-4 text-center font-medium">All active items are well-stocked!</p>'
                  : lowStock
                      .map(
                        (p) => `
                        <div class="flex items-center justify-between gap-2 text-xs p-2 rounded-xl bg-amber-50/50 border border-amber-200/70">
                          <div class="min-w-0">
                            <div class="font-semibold text-slate-800 truncate">${POS.esc(p.name)}</div>
                            <div class="text-[11px] text-rose-700 font-semibold">Left: ${POS.formatQty(
                              p.stockQty,
                              p.allowDecimal
                            )} (Min: ${POS.formatQty(p.lowStockThreshold, p.allowDecimal)})</div>
                          </div>
                          ${
                            p.sourcingType === 'HANDMADE'
                              ? `<button type="button" data-dash-craft="${p.id}" class="dash-craft-btn shrink-0 px-2 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold">+Craft</button>`
                              : `<button type="button" data-dash-restock="${p.id}" class="dash-restock-btn shrink-0 px-2 py-1 rounded-lg bg-sky-700 text-white text-[11px] font-semibold">+Order</button>`
                          }
                        </div>`
                      )
                      .join('')
              }
            </div>
          </div>
        </div>

        <!-- Sales / Bills History Table -->
        <div class="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div class="p-3 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-stone-50">
            <h3 class="font-bold text-sm text-slate-900">${POS.esc(POS.label('Bills & Invoice History', 'බිල්පත් ඉතිහාසය'))}</h3>
            <div class="flex flex-wrap gap-2">
              <input id="rep-search-input" type="text" value="${POS.esc(rState.search)}"
                placeholder="Search Bill # or note..."
                class="px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs outline-none focus:border-brand-500" />
              <select id="rep-status-filter" class="px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 outline-none">
                <option value="ALL" ${rState.statusFilter === 'ALL' ? 'selected' : ''}>All Statuses</option>
                <option value="COMPLETED" ${rState.statusFilter === 'COMPLETED' ? 'selected' : ''}>Completed Only</option>
                <option value="VOIDED" ${rState.statusFilter === 'VOIDED' ? 'selected' : ''}>Voided Only</option>
              </select>
            </div>
          </div>

          <div class="overflow-x-auto">
            ${
              report.history.length === 0
                ? `<div class="p-10 text-center text-sm text-slate-400">No bills found for this period and filter.</div>`
                : `<table class="w-full text-left border-collapse">
                    <thead>
                      <tr class="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-slate-500">
                        <th class="px-4 py-3">Bill #</th>
                        <th class="px-4 py-3">Date &amp; Time</th>
                        <th class="px-4 py-3">Payment</th>
                        <th class="px-4 py-3">Status</th>
                        <th class="px-4 py-3 text-right">Total</th>
                        <th class="px-4 py-3 text-right">Profit</th>
                        <th class="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-stone-100 text-xs sm:text-sm">
                      ${report.history
                        .map((bill) => {
                          const isVoid = bill.status === 'VOIDED';
                          return `
                            <tr class="hover:bg-stone-50/70 ${isVoid ? 'bg-rose-50/30 text-slate-400' : ''}">
                              <td class="px-4 py-3 font-mono font-bold text-slate-900 ${isVoid ? 'line-through text-slate-400' : ''}">${POS.esc(
                                bill.billNumber
                              )}</td>
                              <td class="px-4 py-3 text-xs text-slate-600">${POS.esc(POS.formatDateTime(bill.createdAt))}</td>
                              <td class="px-4 py-3 text-xs">${POS.esc(bill.paymentMethod)}</td>
                              <td class="px-4 py-3">
                                ${
                                  isVoid
                                    ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">VOIDED</span>`
                                    : `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">COMPLETED</span>`
                                }
                              </td>
                              <td class="px-4 py-3 text-right font-bold tabular-nums ${isVoid ? 'line-through' : 'text-slate-900'}">${POS.esc(
                                POS.formatMoney(bill.totalAmount)
                              )}</td>
                              <td class="px-4 py-3 text-right font-semibold tabular-nums ${
                                isVoid ? 'line-through' : 'text-emerald-700'
                              }">${POS.esc(POS.formatMoney(bill.totalProfit))}</td>
                              <td class="px-4 py-3 text-right whitespace-nowrap">
                                <div class="inline-flex gap-1">
                                  <button type="button" data-inspect-sale="${bill.id}" class="rep-inspect-btn px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs font-semibold">Inspect</button>
                                  <button type="button" data-print-sale="${bill.id}" class="rep-print-btn px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold">Print</button>
                                  ${
                                    !isVoid
                                      ? `<button type="button" data-void-sale="${bill.id}" class="rep-void-btn px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold">Void</button>`
                                      : ''
                                  }
                                </div>
                              </td>
                            </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>`
            }
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('.rep-preset-btn').forEach((b) =>
      b.addEventListener('click', () => {
        POS.state.reports.preset = b.getAttribute('data-preset');
        renderReportsView();
      })
    );
    const dFrom = document.getElementById('rep-date-from');
    const dTo = document.getElementById('rep-date-to');
    if (dFrom) dFrom.addEventListener('change', (e) => { POS.state.reports.dateFrom = e.target.value; renderReportsView(); });
    if (dTo) dTo.addEventListener('change', (e) => { POS.state.reports.dateTo = e.target.value; renderReportsView(); });

    const rSearch = document.getElementById('rep-search-input');
    if (rSearch) {
      rSearch.addEventListener('input', (e) => {
        POS.state.reports.search = e.target.value;
        // Re-render only on small debounce or Enter? Let's re-render cleanly preserving focus
        const val = e.target.value;
        const pos = e.target.selectionStart;
        renderReportsView().then(() => {
          const inp = document.getElementById('rep-search-input');
          if (inp) {
            inp.focus();
            inp.setSelectionRange(pos, pos);
          }
        });
      });
    }
    const rStatus = document.getElementById('rep-status-filter');
    if (rStatus) {
      rStatus.addEventListener('change', (e) => {
        POS.state.reports.statusFilter = e.target.value;
        renderReportsView();
      });
    }

    container.querySelectorAll('.dash-craft-btn').forEach((b) =>
      b.addEventListener('click', () => openCraftBatchModal(Number(b.getAttribute('data-dash-craft'))))
    );
    container.querySelectorAll('.dash-restock-btn').forEach((b) =>
      b.addEventListener('click', () => {
        const prod = POS.state.products.find((p) => Number(p.id) === Number(b.getAttribute('data-dash-restock')));
        openVendorRestockModal(prod ? prod.vendorId : null, prod ? prod.id : null);
      })
    );

    container.querySelectorAll('.rep-inspect-btn').forEach((b) =>
      b.addEventListener('click', () => openInspectSaleModal(Number(b.getAttribute('data-inspect-sale'))))
    );
    container.querySelectorAll('.rep-print-btn').forEach((b) =>
      b.addEventListener('click', async () => {
        const { sale, items } = await POS.reports.getSaleWithItems(Number(b.getAttribute('data-print-sale')));
        openReceiptModal(sale, items);
      })
    );
    container.querySelectorAll('.rep-void-btn').forEach((b) =>
      b.addEventListener('click', () => openVoidSaleModal(Number(b.getAttribute('data-void-sale'))))
    );
  }

  // ---------- 5. BACKUP & SETTINGS VIEW ----------
  function renderSettingsView() {
    const container = document.getElementById('view-settings');
    const s = POS.state.settings;

    container.innerHTML = `
      <div class="max-w-4xl mx-auto space-y-5">
        <div>
          <h2 class="text-xl font-bold text-slate-900">${POS.esc(POS.label('Backup, Restore & Shop Settings', 'දත්ත උපස්ථ සහ වෙළඳසැල් සැකසුම්'))}</h2>
          <p class="text-xs text-slate-500 mt-0.5">All data is stored locally inside this browser (IndexedDB via Dexie.js). Export regular JSON backups to keep your records safe.</p>
        </div>

        <!-- Desktop & Mobile Software Install Card -->
        <div class="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <h3 class="font-bold text-base text-slate-900">🖥️ ${POS.esc(POS.label('Install as Desktop / Mobile Software', 'මෘදුකාංගයක් ලෙස ස්ථාපනය කරන්න'))}</h3>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${
                POS.install && POS.install.isRunningStandalone()
                  ? 'bg-emerald-100 text-emerald-800'
                  : POS.install && POS.install.hasNativePrompt()
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-stone-100 text-slate-700'
              }">
                ${
                  POS.install && POS.install.isRunningStandalone()
                    ? 'Installed App Mode'
                    : POS.install && POS.install.hasNativePrompt()
                    ? 'Ready to Install'
                    : window.location.protocol === 'file:'
                    ? 'File Mode'
                    : 'PWA Ready'
                }
              </span>
            </div>
            <p class="text-xs text-slate-500">
              ${
                window.location.protocol === 'file:'
                  ? 'Run <strong>Launch-POS-App.bat</strong> (or <strong>Install-Desktop-Shortcut.bat</strong>) in your POS folder to launch in a standalone Windows app window with full offline PWA install.'
                  : 'Install Serendib POS onto your Windows Desktop, Start Menu, or Android/iOS home screen for 1-click offline use.'
              }
            </p>
          </div>
          ${
            POS.install && POS.install.isRunningStandalone()
              ? `<span class="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">✓ Running as App</span>`
              : `<button id="set-install-app-btn" type="button" class="shrink-0 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition">
                  ⬇ ${POS.install && POS.install.hasNativePrompt() ? 'Install Software Now' : 'Install / Setup Guide'}
                </button>`
          }
        </div>

        <!-- Backup & Restore Card -->
        <div class="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="font-bold text-base text-slate-900">💾 ${POS.esc(POS.label('Data Backup & Restore (JSON)', 'දත්ත උපස්ථ කිරීම සහ ප්‍රතිසාධනය'))}</h3>
              <p class="text-xs text-slate-500 mt-1">Download all products, vendors, sales bills, stock adjustments &amp; settings as a single dated <code>.json</code> file for USB pendrive or cloud backup.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between gap-3">
              <div>
                <div class="font-bold text-sm text-emerald-900">Export Full Backup</div>
                <p class="text-xs text-emerald-800/80 mt-1">Saves everything in your local POS database to your Downloads folder.</p>
              </div>
              <button id="set-export-btn" type="button" class="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition">
                ⬇ Download JSON Backup
              </button>
            </div>

            <div class="p-4 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-col justify-between gap-3">
              <div>
                <div class="font-bold text-sm text-sky-900">Restore From Backup</div>
                <p class="text-xs text-sky-800/80 mt-1">Upload a previously saved <code>.json</code> backup file. You will confirm before overwriting current data.</p>
              </div>
              <label class="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-sm text-center cursor-pointer transition">
                ⬆ Choose Backup File (.json)
                <input id="set-import-input" type="file" accept=".json,application/json" class="hidden" />
              </label>
            </div>
          </div>
        </div>

        <!-- Shop Profile & POS Settings Form -->
        <form id="settings-form" class="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
          <h3 class="font-bold text-base text-slate-900">🏪 ${POS.esc(POS.label('Shop Profile & Receipt Settings', 'වෙළඳසැල් විස්තර සහ රිසිට්පත් සැකසුම්'))}</h3>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Shop Name</label>
              <input name="shopName" type="text" required value="${POS.esc(s.shopName)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Shop Phone</label>
              <input name="shopPhone" type="text" value="${POS.esc(s.shopPhone)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-600 mb-1">Tagline / Subtitle</label>
              <input name="shopTagline" type="text" value="${POS.esc(s.shopTagline)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-600 mb-1">Shop Address (Shown on Receipts)</label>
              <input name="shopAddress" type="text" value="${POS.esc(s.shopAddress)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-600 mb-1">Receipt Footer Message</label>
              <input name="receiptFooter" type="text" value="${POS.esc(s.receiptFooter)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Currency Symbol</label>
              <input name="currencySymbol" type="text" required value="${POS.esc(s.currencySymbol)}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Payment Methods (comma-separated)</label>
              <input name="paymentMethods" type="text" required value="${POS.esc((s.paymentMethods || []).join(', '))}"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
            </div>
            <div class="sm:col-span-2 flex items-center gap-2 pt-1">
              <input id="set-override-chk" name="allowStockOverride" type="checkbox" ${s.allowStockOverride ? 'checked' : ''} class="w-4 h-4 rounded text-brand-600" />
              <label for="set-override-chk" class="text-xs font-medium text-slate-700">Allow explicit cashier override when selling above available stock (shows warning first)</label>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition">Save Settings</button>
          </div>
        </form>

        <!-- Danger Zone: Demo Reset / Wipe -->
        <div class="bg-white rounded-2xl border border-rose-200 p-5 shadow-sm space-y-3">
          <h3 class="font-bold text-base text-rose-800">⚠️ Reset &amp; Setup Zone (Double Confirmation Required)</h3>
          <p class="text-xs text-slate-600">Use these options only during initial shop setup or testing. Always download a JSON backup first.</p>
          <div class="flex flex-wrap gap-2.5 pt-1">
            <button id="set-reset-demo-btn" type="button" class="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold">
              Restore Sample Demo Data
            </button>
            <button id="set-wipe-all-btn" type="button" class="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold">
              Clear All Products, Vendors &amp; Sales (Fresh Start)
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('set-export-btn').addEventListener('click', handleQuickBackup);

    const setInstallBtn = document.getElementById('set-install-app-btn');
    if (setInstallBtn && POS.install) {
      setInstallBtn.addEventListener('click', POS.install.triggerInstallApp);
    }

    document.getElementById('set-import-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = POS.backup.parseAndValidateBackup(reader.result);
          openRestoreConfirmModal(parsed, file.name);
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const pmList = String(fd.get('paymentMethods') || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      await POS.saveSettings({
        shopName: String(fd.get('shopName') || '').trim() || 'Serendib Craft & Bloom',
        shopPhone: String(fd.get('shopPhone') || '').trim(),
        shopTagline: String(fd.get('shopTagline') || '').trim(),
        shopAddress: String(fd.get('shopAddress') || '').trim(),
        receiptFooter: String(fd.get('receiptFooter') || '').trim(),
        currencySymbol: String(fd.get('currencySymbol') || '').trim() || 'Rs.',
        paymentMethods: pmList.length > 0 ? pmList : ['Cash'],
        allowStockOverride: Boolean(fd.get('allowStockOverride'))
      });
      await POS.refreshCaches();
      syncHeaderAndNav();
      showToast('Shop settings saved!', 'success');
    });

    document.getElementById('set-reset-demo-btn').addEventListener('click', () => openDoubleConfirmResetModal('DEMO'));
    document.getElementById('set-wipe-all-btn').addEventListener('click', () => openDoubleConfirmResetModal('WIPE'));
  }

  async function handleQuickBackup() {
    try {
      const res = await POS.backup.downloadBackupJson();
      showToast(`Backup downloaded: ${res.filename}`, 'success');
    } catch (err) {
      showToast('Backup failed: ' + err.message, 'error');
    }
  }

  // ---------- MODALS ----------
  async function openProductModal(productId) {
    const isEdit = Boolean(productId);
    const p = isEdit ? POS.state.products.find((x) => Number(x.id) === Number(productId)) : null;
    const canDelete = isEdit ? await POS.inventory.canHardDeleteProduct(productId) : false;

    const defaultCatId = p ? p.categoryId : POS.state.categories[0] ? POS.state.categories[0].id : '';
    const sourcing = p ? p.sourcingType : 'HANDMADE';

    openModal(`
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">${isEdit ? 'Edit Product' : 'Add New Product'}</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="product-modal-form" class="p-4 sm:p-5 overflow-y-auto custom-scroll space-y-4 text-xs sm:text-sm">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-slate-600 mb-1">Product Name (English / සිංහල) *</label>
            <input name="name" type="text" required value="${POS.esc(p ? p.name : '')}" placeholder="e.g. Handmade Rose Bouquet / රෝස මල් පොකුර"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">SKU / Code</label>
            <div class="flex gap-1">
              <input id="pm-sku" name="sku" type="text" value="${POS.esc(p ? p.sku : '')}" placeholder="Auto"
                class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none font-mono uppercase" />
              <button id="pm-auto-sku" type="button" class="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-slate-700 shrink-0">Auto</button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
            <select id="pm-category" name="categoryId" required class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:border-brand-500 outline-none">
              ${POS.state.categories
                .map(
                  (c) =>
                    `<option value="${c.id}" ${String(defaultCatId) === String(c.id) ? 'selected' : ''}>${POS.esc(
                      (c.icon || '') + ' ' + POS.categoryDisplay(c)
                    )}</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Sourcing Type *</label>
            <select id="pm-sourcing" name="sourcingType" class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:border-brand-500 outline-none">
              <option value="HANDMADE" ${sourcing === 'HANDMADE' ? 'selected' : ''}>🖐️ Handmade / In-House Crafted</option>
              <option value="VENDOR_RESALE" ${sourcing === 'VENDOR_RESALE' ? 'selected' : ''}>📦 Vendor Resale (External Supplier)</option>
            </select>
          </div>
        </div>

        <div id="pm-vendor-wrap" class="${sourcing === 'VENDOR_RESALE' ? '' : 'hidden'}">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Linked Vendor / Supplier</label>
          <select name="vendorId" class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:border-brand-500 outline-none">
            <option value="">-- Select Vendor (Optional) --</option>
            ${POS.state.vendors
              .map(
                (v) =>
                  `<option value="${v.id}" ${p && String(p.vendorId) === String(v.id) ? 'selected' : ''}>${POS.esc(v.name)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label id="pm-cost-label" class="block text-xs font-semibold text-slate-600 mb-1">${
              sourcing === 'HANDMADE' ? 'Material + Craft Cost' : 'Vendor Cost Price'
            }</label>
            <input id="pm-cost" name="costPrice" type="number" step="0.01" min="0" required value="${p ? p.costPrice : ''}" placeholder="0.00"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Selling Price *</label>
            <input id="pm-sell" name="sellingPrice" type="number" step="0.01" min="0" required value="${p ? p.sellingPrice : ''}" placeholder="0.00"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
          <div class="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div class="text-[11px] text-slate-500">Unit Profit &amp; Margin</div>
            <div id="pm-margin-preview" class="text-xs font-bold text-emerald-700 tabular-nums mt-0.5">--</div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Current Stock Qty *</label>
            <input name="stockQty" type="number" step="any" min="0" required value="${p ? p.stockQty : 0}"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Low-Stock Reorder Level</label>
            <input name="lowStockThreshold" type="number" step="any" min="0" value="${p ? p.lowStockThreshold : 3}"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
        </div>

        <div class="flex flex-wrap gap-4 pt-1">
          <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input name="isQuickAdd" type="checkbox" ${!p || p.isQuickAdd ? 'checked' : ''} class="w-4 h-4 rounded text-brand-600" />
            <span>⭐ Show in Quick-Add Favorites</span>
          </label>
          <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input name="allowDecimal" type="checkbox" ${p && p.allowDecimal ? 'checked' : ''} class="w-4 h-4 rounded text-brand-600" />
            <span>Allow decimal qty (e.g. 0.5 kg honey)</span>
          </label>
        </div>

        <div class="pt-3 border-t border-stone-200 flex items-center justify-between gap-2">
          <div>
            ${
              isEdit && canDelete
                ? `<button id="pm-delete-btn" type="button" class="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold">Delete Permanently</button>`
                : isEdit
                ? `<span class="text-[11px] text-slate-400">Appears on history — use Archive instead of delete.</span>`
                : ''
            }
          </div>
          <div class="flex gap-2">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700 hover:bg-stone-50">Cancel</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm">Save Product</button>
          </div>
        </div>
      </form>
    `);

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));

    const costEl = document.getElementById('pm-cost');
    const sellEl = document.getElementById('pm-sell');
    const previewEl = document.getElementById('pm-margin-preview');
    const updatePreview = () => {
      const { profit, marginPct } = POS.calcMargin(costEl.value, sellEl.value);
      previewEl.className = `text-xs font-bold tabular-nums mt-0.5 ${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`;
      previewEl.textContent = `${POS.formatMoney(profit)} (${marginPct.toFixed(1)}%)`;
    };
    costEl.addEventListener('input', updatePreview);
    sellEl.addEventListener('input', updatePreview);
    updatePreview();

    const sourceSel = document.getElementById('pm-sourcing');
    const vendorWrap = document.getElementById('pm-vendor-wrap');
    const costLabel = document.getElementById('pm-cost-label');
    sourceSel.addEventListener('change', () => {
      const isResale = sourceSel.value === 'VENDOR_RESALE';
      vendorWrap.classList.toggle('hidden', !isResale);
      costLabel.textContent = isResale ? 'Vendor Cost Price' : 'Material + Craft Cost';
    });

    document.getElementById('pm-auto-sku').addEventListener('click', () => {
      const catId = document.getElementById('pm-category').value;
      document.getElementById('pm-sku').value = POS.inventory.generateSku(catId);
    });

    const delBtn = document.getElementById('pm-delete-btn');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        try {
          await POS.inventory.hardDeleteProduct(productId);
          closeModal();
          showToast('Product permanently deleted.', 'info');
          syncHeaderAndNav();
          renderActiveView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    document.getElementById('product-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await POS.inventory.saveProduct(
          {
            name: fd.get('name'),
            sku: fd.get('sku'),
            categoryId: fd.get('categoryId'),
            sourcingType: fd.get('sourcingType'),
            vendorId: fd.get('vendorId'),
            costPrice: fd.get('costPrice'),
            sellingPrice: fd.get('sellingPrice'),
            stockQty: fd.get('stockQty'),
            lowStockThreshold: fd.get('lowStockThreshold'),
            isQuickAdd: Boolean(fd.get('isQuickAdd')),
            allowDecimal: Boolean(fd.get('allowDecimal'))
          },
          productId
        );
        closeModal();
        showToast(isEdit ? 'Product updated!' : 'Product added!', 'success');
        syncHeaderAndNav();
        renderActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openCraftBatchModal(preselectedProductId) {
    const handmadeItems = POS.state.products.filter((p) => p.active === 1 && p.sourcingType === 'HANDMADE');
    if (handmadeItems.length === 0) {
      showToast('No active Handmade products found. Add a Handmade product first.', 'warning');
      return;
    }

    const chosen =
      (preselectedProductId && handmadeItems.find((p) => Number(p.id) === Number(preselectedProductId))) || handmadeItems[0];

    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">🖐️ Record Handmade Craft Batch</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="craft-batch-form" class="p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Handmade Item *</label>
          <select id="cb-product" name="productId" class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white outline-none">
            ${handmadeItems
              .map(
                (p) =>
                  `<option value="${p.id}" data-cost="${p.costPrice}" ${Number(p.id) === Number(chosen.id) ? 'selected' : ''}>${POS.esc(
                    p.name
                  )} (Stock: ${POS.formatQty(p.stockQty, p.allowDecimal)})</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Quantity Produced *</label>
            <input name="quantity" type="number" step="any" min="0.001" required placeholder="e.g. 10"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Unit Craft Cost *</label>
            <input id="cb-cost" name="unitCost" type="number" step="0.01" min="0" required value="${chosen.costPrice}"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none tabular-nums" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Cost Price Update Rule</label>
          <select name="costUpdateMode" class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white outline-none">
            <option value="LATEST">Update product cost to this batch's cost</option>
            <option value="AVERAGE">Calculate weighted average cost</option>
            <option value="KEEP">Keep existing product cost price</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Production Note</label>
          <input name="note" type="text" placeholder="e.g. Morning bouquet assembly / painted batch"
            class="w-full px-3 py-2 rounded-xl border border-stone-200 outline-none" />
        </div>

        <div class="pt-3 border-t border-stone-200 flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm">Add Crafted Stock</button>
        </div>
      </form>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    const sel = document.getElementById('cb-product');
    const costInp = document.getElementById('cb-cost');
    sel.addEventListener('change', () => {
      const opt = sel.options[sel.selectedIndex];
      if (opt) costInp.value = opt.getAttribute('data-cost') || 0;
    });

    document.getElementById('craft-batch-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await POS.inventory.recordHandmadeBatch({
          productId: fd.get('productId'),
          quantity: fd.get('quantity'),
          unitCost: fd.get('unitCost'),
          costUpdateMode: fd.get('costUpdateMode'),
          note: fd.get('note')
        });
        closeModal();
        showToast(`Craft batch added! Stock updated: ${res.prevQty} → ${res.newQty}`, 'success');
        syncHeaderAndNav();
        renderActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openVendorModal(vendorId) {
    const isEdit = Boolean(vendorId);
    const v = isEdit ? POS.state.vendors.find((x) => Number(x.id) === Number(vendorId)) : null;

    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">${isEdit ? 'Edit Vendor' : 'Add New Vendor'}</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="vendor-modal-form" class="p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Vendor / Supplier Name *</label>
          <input name="name" type="text" required value="${POS.esc(v ? v.name : '')}" placeholder="e.g. Kandy Bead Suppliers"
            class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Phone / Contact</label>
          <input name="phone" type="text" value="${POS.esc(v ? v.phone : '')}" placeholder="077 123 4567"
            class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
          <textarea name="notes" rows="3" placeholder="Delivery schedule, terms, items supplied..."
            class="w-full px-3 py-2 rounded-xl border border-stone-200 focus:border-brand-500 outline-none">${POS.esc(
              v ? v.notes : ''
            )}</textarea>
        </div>
        <div class="pt-3 border-t border-stone-200 flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm">Save Vendor</button>
        </div>
      </form>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('vendor-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await POS.vendors.saveVendor(
          {
            name: fd.get('name'),
            phone: fd.get('phone'),
            notes: fd.get('notes')
          },
          vendorId
        );
        closeModal();
        showToast(isEdit ? 'Vendor updated!' : 'Vendor added!', 'success');
        renderActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openVendorRestockModal(preVendorId, preProductId) {
    if (POS.state.vendors.length === 0) {
      showToast('Please add a vendor first.', 'warning');
      return;
    }
    const activeProds = POS.state.products.filter((p) => p.active === 1);
    if (activeProds.length === 0) {
      showToast('Please add products first.', 'warning');
      return;
    }

    // Prefer VENDOR_RESALE items first
    const sortedProds = [...activeProds].sort((a, b) => {
      if (a.sourcingType === b.sourcingType) return a.name.localeCompare(b.name);
      return a.sourcingType === 'VENDOR_RESALE' ? -1 : 1;
    });

    const chosenProd =
      (preProductId && sortedProds.find((p) => Number(p.id) === Number(preProductId))) || sortedProds[0];
    const chosenVendorId = preVendorId || chosenProd.vendorId || POS.state.vendors[0].id;

    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">📦 Record Vendor Restock / Purchase</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="vendor-restock-form" class="p-4 sm:p-5 space-y-3.5 text-xs sm:text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Vendor *</label>
          <select name="vendorId" required class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white outline-none">
            ${POS.state.vendors
              .map(
                (v) =>
                  `<option value="${v.id}" ${Number(v.id) === Number(chosenVendorId) ? 'selected' : ''}>${POS.esc(v.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Product *</label>
          <select id="vr-prod" name="productId" required class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white outline-none">
            ${sortedProds
              .map(
                (p) =>
                  `<option value="${p.id}" data-cost="${p.costPrice}" ${Number(p.id) === Number(chosenProd.id) ? 'selected' : ''}>${POS.esc(
                    p.name
                  )} [${p.sourcingType === 'VENDOR_RESALE' ? 'Resale' : 'Handmade'}] (Stock: ${POS.formatQty(
                    p.stockQty,
                    p.allowDecimal
                  )})</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Qty Purchased *</label>
            <input id="vr-qty" name="quantity" type="number" step="any" min="0.001" required placeholder="e.g. 12"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 outline-none tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Unit Cost *</label>
            <input id="vr-cost" name="unitCost" type="number" step="0.01" min="0" required value="${chosenProd.costPrice}"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 outline-none tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Date</label>
            <input name="purchaseDate" type="date" value="${POS.todayISO()}"
              class="w-full px-3 py-2 rounded-xl border border-stone-200 outline-none" />
          </div>
        </div>

        <div class="p-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between text-xs">
          <span class="font-semibold text-sky-900">Purchase Total Cost</span>
          <span id="vr-total-preview" class="font-extrabold text-sky-900 tabular-nums">Rs. 0.00</span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Product Cost Price Update Policy</label>
          <select name="costUpdateMode" class="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white outline-none">
            <option value="LATEST">Update product cost to latest purchase cost</option>
            <option value="AVERAGE">Calculate weighted average cost</option>
            <option value="KEEP">Keep existing product cost price</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Note / Invoice Ref</label>
          <input name="note" type="text" placeholder="e.g. Vendor Bill #452"
            class="w-full px-3 py-2 rounded-xl border border-stone-200 outline-none" />
        </div>

        <div class="pt-3 border-t border-stone-200 flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-sm">Save Restock</button>
        </div>
      </form>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    const prodSel = document.getElementById('vr-prod');
    const qtyInp = document.getElementById('vr-qty');
    const costInp = document.getElementById('vr-cost');
    const totEl = document.getElementById('vr-total-preview');

    const updateTot = () => {
      const t = POS.round2((Number(qtyInp.value) || 0) * (Number(costInp.value) || 0));
      totEl.textContent = POS.formatMoney(t);
    };
    prodSel.addEventListener('change', () => {
      const opt = prodSel.options[prodSel.selectedIndex];
      if (opt) costInp.value = opt.getAttribute('data-cost') || 0;
      updateTot();
    });
    qtyInp.addEventListener('input', updateTot);
    costInp.addEventListener('input', updateTot);

    document.getElementById('vendor-restock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await POS.vendors.recordVendorRestock({
          vendorId: fd.get('vendorId'),
          productId: fd.get('productId'),
          quantity: fd.get('quantity'),
          unitCost: fd.get('unitCost'),
          costUpdateMode: fd.get('costUpdateMode'),
          purchaseDate: fd.get('purchaseDate'),
          note: fd.get('note')
        });
        closeModal();
        showToast(`Restock saved! Stock: ${res.prevQty} → ${res.newQty}`, 'success');
        syncHeaderAndNav();
        renderActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function openProductHistoryModal(productId) {
    const product = POS.state.products.find((p) => Number(p.id) === Number(productId));
    if (!product) return;
    const rows = await POS.inventory.getProductHistory(productId);

    openModal(`
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <div>
          <h3 class="font-bold text-base text-slate-900">Stock Movement History</h3>
          <p class="text-xs text-slate-500">${POS.esc(product.name)} (${POS.esc(product.sku)})</p>
        </div>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <div class="p-4 sm:p-5 overflow-y-auto custom-scroll space-y-4">
        <!-- Quick Manual Stock Correction -->
        <form id="manual-adj-form" class="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label class="block font-semibold text-slate-600 mb-1">Set Exact Stock</label>
            <input name="newQty" type="number" step="any" min="0" value="${product.stockQty}" required
              class="w-24 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-bold tabular-nums" />
          </div>
          <div class="flex-1 min-w-[160px]">
            <label class="block font-semibold text-slate-600 mb-1">Adjustment Reason</label>
            <input name="note" type="text" placeholder="e.g. Physical count / damaged flower"
              class="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white" />
          </div>
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold">Adjust Stock</button>
        </form>

        <div class="overflow-x-auto border border-stone-200 rounded-xl">
          ${
            rows.length === 0
              ? `<div class="p-6 text-center text-xs text-slate-400">No stock adjustment history recorded yet.</div>`
              : `<table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-slate-500">
                      <th class="px-3 py-2">Date</th>
                      <th class="px-3 py-2">Type</th>
                      <th class="px-3 py-2 text-right">Change</th>
                      <th class="px-3 py-2 text-right">Stock After</th>
                      <th class="px-3 py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-stone-100">
                    ${rows
                      .map((r) => {
                        const isPos = r.quantityDelta > 0;
                        return `
                          <tr>
                            <td class="px-3 py-2 whitespace-nowrap text-slate-500">${POS.esc(POS.formatDateTime(r.createdAt))}</td>
                            <td class="px-3 py-2 font-semibold text-slate-700">${POS.esc(r.type.replace(/_/g, ' '))}</td>
                            <td class="px-3 py-2 text-right font-bold tabular-nums ${isPos ? 'text-emerald-700' : 'text-rose-600'}">
                              ${isPos ? '+' : ''}${POS.formatQty(r.quantityDelta, product.allowDecimal)}
                            </td>
                            <td class="px-3 py-2 text-right font-semibold tabular-nums">${POS.formatQty(
                              r.newQty,
                              product.allowDecimal
                            )}</td>
                            <td class="px-3 py-2 text-slate-600">${POS.esc(r.note || '-')}</td>
                          </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
      <div class="p-4 bg-stone-50 border-t border-stone-200 flex justify-end">
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Close</button>
      </div>
    `);

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('manual-adj-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await POS.inventory.recordManualAdjustment({
          productId,
          newQty: fd.get('newQty'),
          note: fd.get('note')
        });
        showToast('Stock adjusted!', 'success');
        syncHeaderAndNav();
        renderActiveView();
        openProductHistoryModal(productId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openCategoryManagerModal() {
    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">🏷️ Manage Product Categories</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <div class="p-4 sm:p-5 overflow-y-auto custom-scroll space-y-4">
        <form id="cat-add-form" class="p-3 rounded-xl bg-stone-50 border border-stone-200 grid grid-cols-12 gap-2 items-end text-xs">
          <div class="col-span-2">
            <label class="block font-semibold text-slate-600 mb-1">Icon</label>
            <input name="icon" type="text" value="✨" class="w-full px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-center" />
          </div>
          <div class="col-span-4">
            <label class="block font-semibold text-slate-600 mb-1">English Name *</label>
            <input name="name" type="text" required placeholder="e.g. Earrings" class="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white" />
          </div>
          <div class="col-span-4">
            <label class="block font-semibold text-slate-600 mb-1">Sinhala Name</label>
            <input name="sinhalaName" type="text" placeholder="e.g. කරාබු" class="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white" />
          </div>
          <div class="col-span-2">
            <button type="submit" class="w-full py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-bold">Add</button>
          </div>
        </form>

        <div class="divide-y divide-stone-100 border border-stone-200 rounded-xl">
          ${POS.state.categories
            .map(
              (c) => `
              <div class="px-3 py-2.5 flex items-center justify-between text-xs">
                <div class="flex items-center gap-2">
                  <span class="text-lg">${POS.esc(c.icon || '📦')}</span>
                  <div>
                    <div class="font-semibold text-slate-900">${POS.esc(c.name)}</div>
                    <div class="text-slate-500">${POS.esc(c.sinhalaName || '')}</div>
                  </div>
                </div>
                <button type="button" data-del-cat="${c.id}" class="cat-del-btn px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold">Delete</button>
              </div>`
            )
            .join('')}
        </div>
      </div>
      <div class="p-4 bg-stone-50 border-t border-stone-200 flex justify-end">
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Done</button>
      </div>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('cat-add-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await POS.inventory.saveCategory({
          icon: fd.get('icon'),
          name: fd.get('name'),
          sinhalaName: fd.get('sinhalaName')
        });
        showToast('Category added!', 'success');
        renderActiveView();
        openCategoryManagerModal();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.querySelectorAll('.cat-del-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await POS.inventory.deleteCategory(Number(b.getAttribute('data-del-cat')));
          showToast('Category deleted.', 'info');
          renderActiveView();
          openCategoryManagerModal();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function openInspectSaleModal(saleId) {
    try {
      const { sale, items } = await POS.reports.getSaleWithItems(saleId);
      const isVoid = sale.status === 'VOIDED';

      openModal(`
        <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h3 class="font-bold text-base text-slate-900 flex items-center gap-2">
              <span>Bill ${POS.esc(sale.billNumber)}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${
                isVoid ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
              }">${POS.esc(sale.status)}</span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">${POS.esc(POS.formatDateTime(sale.createdAt))} • ${POS.esc(sale.paymentMethod)}</p>
          </div>
          <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
        </div>

        <div class="p-4 sm:p-5 overflow-y-auto custom-scroll space-y-4 text-xs">
          ${
            isVoid
              ? `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  <strong>Voided at ${POS.esc(POS.formatDateTime(sale.voidedAt))}:</strong> ${POS.esc(sale.voidReason)}
                </div>`
              : ''
          }
          ${
            sale.customerNote
              ? `<div class="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-slate-700">Note: ${POS.esc(sale.customerNote)}</div>`
              : ''
          }

          <div class="overflow-x-auto border border-stone-200 rounded-xl">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-slate-500">
                  <th class="px-3 py-2">Item (Frozen Snapshot)</th>
                  <th class="px-3 py-2 text-right">Qty</th>
                  <th class="px-3 py-2 text-right">Cost</th>
                  <th class="px-3 py-2 text-right">Sold @</th>
                  <th class="px-3 py-2 text-right">Line Total</th>
                  <th class="px-3 py-2 text-right">Profit</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                ${items
                  .map(
                    (it) => `
                    <tr>
                      <td class="px-3 py-2">
                        <div class="font-semibold text-slate-900">${POS.esc(it.productName)}</div>
                        <div class="text-[11px] text-slate-400">${POS.esc(it.sku)} • ${
                      it.sourcingType === 'HANDMADE' ? 'Handmade' : 'Vendor Resale'
                    }</div>
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums font-semibold">${POS.formatQty(it.quantity, true)}</td>
                      <td class="px-3 py-2 text-right tabular-nums text-slate-500">${POS.esc(POS.formatMoney(it.costPriceAtSale))}</td>
                      <td class="px-3 py-2 text-right tabular-nums">${POS.esc(POS.formatMoney(it.sellingPriceAtSale))}</td>
                      <td class="px-3 py-2 text-right tabular-nums font-bold text-slate-900">${POS.esc(POS.formatMoney(it.lineTotal))}</td>
                      <td class="px-3 py-2 text-right tabular-nums font-semibold text-emerald-700">${POS.esc(
                        POS.formatMoney(it.lineProfit)
                      )}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-stone-50 border border-stone-200">
            <div><span class="text-slate-500 block">Subtotal</span><strong class="tabular-nums">${POS.esc(
              POS.formatMoney(sale.subtotal)
            )}</strong></div>
            <div><span class="text-slate-500 block">Discount</span><strong class="tabular-nums text-rose-600">− ${POS.esc(
              POS.formatMoney(sale.discountAmount)
            )}</strong></div>
            <div><span class="text-slate-500 block">Final Total</span><strong class="tabular-nums text-slate-900">${POS.esc(
              POS.formatMoney(sale.totalAmount)
            )}</strong></div>
            <div><span class="text-slate-500 block">Total Profit</span><strong class="tabular-nums text-emerald-700">${POS.esc(
              POS.formatMoney(sale.totalProfit)
            )}</strong></div>
          </div>
        </div>

        <div class="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2">
          <div>
            ${
              !isVoid
                ? `<button id="ins-void-btn" type="button" class="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold">Void / Cancel Bill</button>`
                : ''
            }
          </div>
          <div class="flex gap-2">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Close</button>
            <button id="ins-print-btn" type="button" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold">🖨️ View / Print Receipt</button>
          </div>
        </div>
      `);

      document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
      document.getElementById('ins-print-btn').addEventListener('click', () => openReceiptModal(sale, items));
      const voidBtn = document.getElementById('ins-void-btn');
      if (voidBtn) voidBtn.addEventListener('click', () => openVoidSaleModal(sale.id));
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openVoidSaleModal(saleId) {
    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-rose-800">⚠️ Void / Cancel Bill</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="void-sale-form" class="p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
        <p class="text-slate-600">Voiding this bill will mark it as <strong>VOIDED</strong> in audit history and automatically restore all sold item quantities back to inventory stock.</p>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Reason for Void / Return *</label>
          <input name="reason" type="text" required placeholder="e.g. Customer returned item / wrong entry"
            class="w-full px-3 py-2 rounded-xl border border-stone-300 focus:border-rose-500 outline-none" />
        </div>
        <div class="pt-3 border-t border-stone-200 flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Confirm Void &amp; Restore Stock</button>
        </div>
      </form>
    `,
      'max-w-md'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('void-sale-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await POS.reports.voidSale(saleId, fd.get('reason'));
        closeModal();
        showToast('Bill voided and stock restored accurately.', 'success');
        syncHeaderAndNav();
        renderActiveView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // ---------- RECEIPT PREVIEW & PRINT ----------
  function buildReceiptHtml(sale, items, paperFormat = 'thermal') {
    const s = POS.state.settings;
    const isVoid = sale.status === 'VOIDED';

    return `
      <div class="receipt-paper ${paperFormat} border border-stone-200 rounded-lg shadow-sm">
        <div class="text-center space-y-0.5 mb-3">
          <div class="font-bold ${paperFormat === 'a4' ? 'text-xl' : 'text-base'} uppercase tracking-wide">${POS.esc(
      s.shopName
    )}</div>
          ${s.shopTagline ? `<div class="text-[11px] text-slate-600">${POS.esc(s.shopTagline)}</div>` : ''}
          ${s.shopAddress ? `<div class="text-[11px] text-slate-600">${POS.esc(s.shopAddress)}</div>` : ''}
          ${s.shopPhone ? `<div class="text-[11px] text-slate-600">Tel: ${POS.esc(s.shopPhone)}</div>` : ''}
        </div>

        ${
          isVoid
            ? `<div class="text-center font-bold text-rose-700 border border-rose-400 py-1 my-2 text-xs">*** VOIDED / CANCELLED BILL ***</div>`
            : ''
        }

        <div class="receipt-dashed py-2 text-[11px] space-y-0.5">
          <div class="flex justify-between"><span>Bill #:</span><strong>${POS.esc(sale.billNumber)}</strong></div>
          <div class="flex justify-between"><span>Date:</span><span>${POS.esc(POS.formatDateTime(sale.createdAt))}</span></div>
          <div class="flex justify-between"><span>Payment:</span><span>${POS.esc(sale.paymentMethod)}</span></div>
          ${sale.customerNote ? `<div><span>Note: </span><span>${POS.esc(sale.customerNote)}</span></div>` : ''}
        </div>

        <div class="receipt-dashed py-2">
          <table class="w-full text-left border-collapse ${paperFormat === 'a4' ? 'text-xs' : 'text-[11px]'}">
            <thead>
              <tr class="border-b border-stone-300">
                <th class="pb-1">Item</th>
                <th class="pb-1 text-right">Qty</th>
                <th class="pb-1 text-right">Price</th>
                <th class="pb-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              ${items
                .map(
                  (it) => `
                  <tr>
                    <td class="py-1 pr-1">${POS.esc(it.productName)}</td>
                    <td class="py-1 text-right tabular-nums">${POS.formatQty(it.quantity, true)}</td>
                    <td class="py-1 text-right tabular-nums">${Number(it.sellingPriceAtSale).toFixed(2)}</td>
                    <td class="py-1 text-right tabular-nums font-semibold">${Number(it.lineTotal).toFixed(2)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="receipt-dashed py-2 space-y-1 ${paperFormat === 'a4' ? 'text-xs' : 'text-[11px]'}">
          <div class="flex justify-between"><span>Subtotal</span><span class="tabular-nums">${POS.esc(
            POS.formatMoney(sale.subtotal)
          )}</span></div>
          ${
            sale.discountAmount > 0
              ? `<div class="flex justify-between"><span>Discount</span><span class="tabular-nums">− ${POS.esc(
                  POS.formatMoney(sale.discountAmount)
                )}</span></div>`
              : ''
          }
          <div class="flex justify-between font-bold ${paperFormat === 'a4' ? 'text-base' : 'text-sm'} pt-1 border-t border-stone-300">
            <span>TOTAL</span>
            <span class="tabular-nums">${POS.esc(POS.formatMoney(sale.totalAmount))}</span>
          </div>
          <div class="flex justify-between"><span>Paid (${POS.esc(sale.paymentMethod)})</span><span class="tabular-nums">${POS.esc(
      POS.formatMoney(sale.cashReceived)
    )}</span></div>
          <div class="flex justify-between font-semibold"><span>Change / Balance</span><span class="tabular-nums">${POS.esc(
            POS.formatMoney(sale.changeAmount)
          )}</span></div>
        </div>

        <div class="receipt-dashed pt-2.5 text-center text-[11px] text-slate-600">
          <div>${POS.esc(s.receiptFooter)}</div>
        </div>
      </div>
    `;
  }

  function openReceiptModal(sale, items) {
    let format = 'thermal';

    openModal(
      `
      <div class="p-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <h3 class="font-bold text-base text-slate-900">🧾 Receipt Preview</h3>
          <div class="flex bg-stone-100 rounded-lg p-0.5 text-xs font-semibold border border-stone-200">
            <button id="rcp-fmt-thermal" type="button" class="px-2.5 py-1 rounded-md bg-white shadow-sm text-brand-700">80mm Thermal</button>
            <button id="rcp-fmt-a4" type="button" class="px-2.5 py-1 rounded-md text-slate-600">A4 Invoice</button>
          </div>
        </div>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <div id="rcp-preview-wrap" class="p-4 sm:p-6 bg-stone-100 overflow-y-auto custom-scroll flex-1"></div>
      <div class="p-4 bg-white border-t border-stone-200 flex justify-end gap-2">
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Close</button>
        <button id="rcp-print-now" type="button" class="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm">🖨️ Print Receipt</button>
      </div>
    `,
      'max-w-2xl'
    );

    const wrap = document.getElementById('rcp-preview-wrap');
    const btnThermal = document.getElementById('rcp-fmt-thermal');
    const btnA4 = document.getElementById('rcp-fmt-a4');

    const refreshPreview = () => {
      wrap.innerHTML = buildReceiptHtml(sale, items, format);
      btnThermal.className = `px-2.5 py-1 rounded-md ${
        format === 'thermal' ? 'bg-white shadow-sm text-brand-700' : 'text-slate-600'
      }`;
      btnA4.className = `px-2.5 py-1 rounded-md ${
        format === 'a4' ? 'bg-white shadow-sm text-brand-700' : 'text-slate-600'
      }`;
    };

    refreshPreview();
    btnThermal.addEventListener('click', () => { format = 'thermal'; refreshPreview(); });
    btnA4.addEventListener('click', () => { format = 'a4'; refreshPreview(); });
    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));

    document.getElementById('rcp-print-now').addEventListener('click', () => {
      const printArea = document.getElementById('print-area');
      printArea.innerHTML = buildReceiptHtml(sale, items, format);
      global.print();
    });
  }

  function openRestoreConfirmModal(parsedBackup, filename) {
    const c = parsedBackup.counts || {};
    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-amber-800">⚠️ Confirm Backup Restore</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <div class="p-4 sm:p-5 space-y-3 text-xs sm:text-sm text-slate-700">
        <p>You are about to restore from <strong>${POS.esc(filename)}</strong> (exported: ${POS.esc(
        POS.formatDateTime(parsedBackup.exportedAt)
      )}).</p>
        <div class="p-3 rounded-xl bg-stone-50 border border-stone-200 grid grid-cols-2 gap-2 text-xs">
          <div>Products: <strong>${c.products ?? 0}</strong></div>
          <div>Categories: <strong>${c.categories ?? 0}</strong></div>
          <div>Vendors: <strong>${c.vendors ?? 0}</strong></div>
          <div>Sales Bills: <strong>${c.sales ?? 0}</strong></div>
        </div>
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          Warning: Restoring will overwrite ALL current local POS data in this browser!
        </div>
      </div>
      <div class="p-4 bg-stone-50 border-t border-stone-200 flex justify-end gap-2">
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
        <button id="confirm-restore-btn" type="button" class="px-5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold">Yes, Restore Backup</button>
      </div>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('confirm-restore-btn').addEventListener('click', async () => {
      try {
        await POS.backup.restoreBackupData(parsedBackup);
        closeModal();
        syncHeaderAndNav();
        renderActiveView();
        showToast('Backup restored successfully!', 'success');
      } catch (err) {
        showToast('Restore failed: ' + err.message, 'error');
      }
    });
  }

  function openDoubleConfirmResetModal(mode) {
    const isDemo = mode === 'DEMO';
    const keyword = isDemo ? 'DEMO' : 'CLEAR';
    const title = isDemo ? 'Restore Sample Demo Data' : 'Clear All Shop Data (Fresh Start)';
    const desc = isDemo
      ? 'This will replace all current products, vendors, and bills with the built-in Sri Lankan craft/flower/honey demo catalog.'
      : 'This will permanently delete ALL products, vendors, restocks, and sales bills so you can start with a clean shop.';

    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-rose-800">⚠️ ${POS.esc(title)}</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <form id="double-confirm-form" class="p-4 sm:p-5 space-y-3 text-xs sm:text-sm text-slate-700">
        <p>${POS.esc(desc)}</p>
        <p class="text-xs font-bold text-rose-700">Double Confirmation: Type <code>${keyword}</code> below to proceed.</p>
        <input id="dc-keyword-input" type="text" required autocomplete="off" placeholder="Type ${keyword}"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 focus:border-rose-500 outline-none font-mono" />
        <div class="pt-3 border-t border-stone-200 flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-slate-700">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Confirm Action</button>
        </div>
      </form>
    `,
      'max-w-md'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    document.getElementById('double-confirm-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = document.getElementById('dc-keyword-input').value.trim().toUpperCase();
      if (val !== keyword) {
        showToast(`Please type "${keyword}" exactly to confirm.`, 'error');
        return;
      }
      if (isDemo) {
        await POS.backup.resetToDemoData();
        showToast('Sample demo data restored!', 'success');
      } else {
        await POS.backup.wipeAllData();
        showToast('All data cleared. Ready for your shop setup!', 'info');
      }
      closeModal();
      syncHeaderAndNav();
      renderActiveView();
    });
  }

  function openInstallHelpModal() {
    const isFile = window.location.protocol === 'file:';
    openModal(
      `
      <div class="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between">
        <h3 class="font-bold text-base text-slate-900">🖥️ Download &amp; Install Serendib POS Software</h3>
        <button type="button" data-close-modal class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
      </div>
      <div class="p-4 sm:p-5 space-y-4 text-xs sm:text-sm text-slate-700 overflow-y-auto custom-scroll">
        ${
          isFile
            ? `<div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1.5">
                <div class="font-bold">You opened index.html directly (file:// mode)</div>
                <p class="text-xs">To launch as standalone Windows software and enable full offline caching + browser installation:</p>
              </div>`
            : ''
        }

        <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
          <div class="font-bold text-emerald-900">1. Windows 1-Click Software Launcher (No Node.js Needed)</div>
          <ul class="list-disc pl-5 space-y-1 text-xs text-slate-700">
            <li>Double-click <code>Launch-POS-App.bat</code> in your POS folder to open Serendib POS in its own standalone software window (no browser tabs or URL bar).</li>
            <li>Double-click <code>Install-Desktop-Shortcut.bat</code> once to create a <strong>Serendib POS</strong> icon directly on your Desktop &amp; Start Menu.</li>
          </ul>
        </div>

        <div class="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
          <div class="font-bold text-sky-900">2. Chrome / Edge / Mobile PWA Install</div>
          <ul class="list-disc pl-5 space-y-1 text-xs text-slate-700">
            <li><strong>Windows Chrome / Edge:</strong> When running via <code>Launch-POS-App.bat</code> (<code>http://127.0.0.1:8765</code>) or hosted on HTTPS (GitHub Pages / Netlify), click the <strong>Install icon (⊕ / ⬇)</strong> in the browser address bar or Menu → <em>Apps → Install this site as an app</em>.</li>
            <li><strong>Android Chrome:</strong> Tap Menu (⋮) → <em>Install app</em> or <em>Add to Home screen</em>.</li>
            <li><strong>iPhone / iPad Safari:</strong> Tap Share (□↑) → <em>Add to Home Screen</em>.</li>
          </ul>
        </div>
      </div>
      <div class="p-4 bg-stone-50 border-t border-stone-200 flex justify-end">
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold">Got It</button>
      </div>
    `,
      'max-w-lg'
    );

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  POS.ui = {
    showToast,
    openModal,
    closeModal,
    syncHeaderAndNav,
    switchTab,
    renderActiveView,
    handleQuickBackup,
    openProductModal,
    openCraftBatchModal,
    openVendorRestockModal,
    openReceiptModal,
    openInstallHelpModal
  };
})(window);
