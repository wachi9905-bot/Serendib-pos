(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});

  const todayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  POS.state = {
    activeTab: 'pos',
    lang: 'bilingual',
    settings: Object.assign({}, POS.DEFAULT_SETTINGS),
    categories: [],
    vendors: [],
    products: [],
    pos: {
      search: '',
      categoryId: 'ALL',
      quickOnly: false,
      cart: [], // { productId, sku, name, categoryName, sourcingType, allowDecimal, availableStock, costPrice, originalPrice, unitPrice, quantity, overrideStock }
      discountType: 'FIXED', // 'FIXED' | 'PERCENT'
      discountValue: 0,
      paymentMethod: 'Cash',
      cashReceived: '',
      customerNote: ''
    },
    inventory: {
      search: '',
      categoryId: 'ALL',
      sourcingType: 'ALL', // 'ALL' | 'HANDMADE' | 'VENDOR_RESALE'
      stockFilter: 'ACTIVE' // 'ACTIVE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ARCHIVED'
    },
    vendorsView: {
      search: '',
      selectedVendorId: null
    },
    reports: {
      preset: 'TODAY', // 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM'
      dateFrom: todayISO(),
      dateTo: todayISO(),
      search: '',
      statusFilter: 'ALL' // 'ALL' | 'COMPLETED' | 'VOIDED'
    }
  };

  // Dictionary for UI labels (EN / SI / Bilingual)
  const DICT = {
    posTab: { en: 'POS Billing', si: 'බිල්පත්' },
    inventoryTab: { en: 'Inventory', si: 'තොග' },
    vendorsTab: { en: 'Vendors', si: 'සැපයුම්කරුවන්' },
    reportsTab: { en: 'Sales & Reports', si: 'විකුණුම් වාර්තා' },
    settingsTab: { en: 'Backup & Settings', si: 'උපස්ථ සහ සැකසුම්' },
    backupShort: { en: 'Backup', si: 'උපස්ථ' },
    handmade: { en: 'Handmade', si: 'අත්කම්' },
    vendorResale: { en: 'Vendor Resale', si: 'වෙළඳ භාණ්ඩ' },
    currentBill: { en: 'Current Bill', si: 'වත්මන් බිල්පත' },
    completeSale: { en: 'Complete Sale', si: 'බිල සම්පූර්ණ කරන්න' },
    completePrint: { en: 'Complete & Print', si: 'බිල මුද්‍රණය කරන්න' },
    subtotal: { en: 'Subtotal', si: 'උප එකතුව' },
    discount: { en: 'Discount', si: 'වට්ටම' },
    finalTotal: { en: 'Final Total', si: 'මුළු මුදල' },
    cashReceived: { en: 'Cash Received', si: 'ලැබුණු මුදල' },
    changeBalance: { en: 'Change / Balance', si: 'ඉතිරි මුදල' },
    addProduct: { en: '+ Add Product', si: '+ භාණ්ඩයක් එක් කරන්න' },
    craftBatch: { en: '+ Craft Batch', si: '+ අත්කම් තොග' },
    restock: { en: '+ Vendor Restock', si: '+ තොග ගැනීම' },
    addVendor: { en: '+ Add Vendor', si: '+ සැපයුම්කරුවෙක්' }
  };

  POS.t = function (key) {
    const entry = DICT[key];
    if (!entry) return key;
    const mode = POS.state.lang || 'bilingual';
    if (mode === 'en') return entry.en;
    if (mode === 'si') return entry.si;
    return `${entry.en} / ${entry.si}`;
  };

  POS.label = function (en, si) {
    const mode = POS.state.lang || 'bilingual';
    if (mode === 'en') return en;
    if (mode === 'si') return si;
    return `${en} / ${si}`;
  };

  POS.categoryDisplay = function (cat) {
    if (!cat) return 'Uncategorized';
    const mode = POS.state.lang || 'bilingual';
    if (mode === 'en' || !cat.sinhalaName) return cat.name;
    if (mode === 'si') return cat.sinhalaName;
    return `${cat.name} / ${cat.sinhalaName}`;
  };

  POS.esc = function (str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  POS.round2 = function (num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  };

  POS.roundQty = function (num, allowDecimal) {
    const val = Number(num) || 0;
    return allowDecimal ? Math.round((val + Number.EPSILON) * 1000) / 1000 : Math.round(val);
  };

  POS.formatMoney = function (amount) {
    const sym = (POS.state.settings && POS.state.settings.currencySymbol) || 'Rs.';
    const n = Number(amount) || 0;
    const absFormatted = Math.abs(n).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return n < 0 ? `-${sym} ${absFormatted}` : `${sym} ${absFormatted}`;
  };

  POS.formatQty = function (qty, allowDecimal) {
    const n = Number(qty) || 0;
    if (!allowDecimal && Number.isInteger(n)) return String(n);
    return Number(n.toFixed(3)).toString();
  };

  POS.calcMargin = function (costPrice, sellingPrice) {
    const cost = Number(costPrice) || 0;
    const sell = Number(sellingPrice) || 0;
    const profit = POS.round2(sell - cost);
    const marginPct = sell > 0 ? POS.round2((profit / sell) * 100) : 0;
    return { profit, marginPct };
  };

  POS.formatDateTime = function (isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  POS.formatDate = function (isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit'
    });
  };

  POS.todayISO = todayISO;

  POS.refreshCaches = async function () {
    const [settings, categories, vendors, products] = await Promise.all([
      POS.getSettings(),
      POS.db.categories.orderBy('sortOrder').toArray(),
      POS.db.vendors.orderBy('name').toArray(),
      POS.db.products.orderBy('name').toArray()
    ]);
    POS.state.settings = settings;
    POS.state.lang = settings.languageMode || 'bilingual';
    POS.state.categories = categories;
    POS.state.vendors = vendors;
    POS.state.products = products;

    if (!settings.paymentMethods.includes(POS.state.pos.paymentMethod)) {
      POS.state.pos.paymentMethod = settings.paymentMethods[0] || 'Cash';
    }
  };
})(window);
