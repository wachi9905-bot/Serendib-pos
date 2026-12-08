(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});
  const db = POS.db;

  const TABLE_NAMES = [
    'categories',
    'vendors',
    'products',
    'vendorPurchases',
    'stockAdjustments',
    'sales',
    'saleItems',
    'settings'
  ];

  async function createBackupPayload() {
    const tables = {};
    const counts = {};
    for (const name of TABLE_NAMES) {
      const rows = await db[name].toArray();
      tables[name] = rows;
      counts[name] = rows.length;
    }

    return {
      app: 'SerendibPOS',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      counts,
      tables
    };
  }

  async function downloadBackupJson() {
    const payload = await createBackupPayload();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });

    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
    const filename = `serendib-pos-backup-${stamp}.json`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { filename, counts: payload.counts };
  }

  function parseAndValidateBackup(jsonText) {
    let data;
    try {
      data = JSON.parse(jsonText);
    } catch (e) {
      throw new Error('Invalid JSON file. Could not parse backup contents.');
    }

    if (!data || typeof data !== 'object' || data.app !== 'SerendibPOS' || !data.tables) {
      throw new Error('This file is not a valid SerendibPOS backup file.');
    }

    for (const name of TABLE_NAMES) {
      if (!Array.isArray(data.tables[name])) {
        throw new Error(`Backup file is missing or corrupt table: "${name}".`);
      }
    }

    return data;
  }

  async function restoreBackupData(parsedBackup) {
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
        for (const name of TABLE_NAMES) {
          await db[name].clear();
          const rows = parsedBackup.tables[name];
          if (rows && rows.length > 0) {
            await db[name].bulkPut(rows);
          }
        }
      }
    );

    POS.pos.clearCart();
    await POS.refreshCaches();
  }

  async function resetToDemoData() {
    await POS.seedInitialData(true);
    POS.pos.clearCart();
    await POS.refreshCaches();
  }

  async function wipeAllData() {
    await POS.clearAllDataKeepSettings();
    POS.pos.clearCart();
    await POS.refreshCaches();
  }

  POS.backup = {
    createBackupPayload,
    downloadBackupJson,
    parseAndValidateBackup,
    restoreBackupData,
    resetToDemoData,
    wipeAllData
  };
})(window);
