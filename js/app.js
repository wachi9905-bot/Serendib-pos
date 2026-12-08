(function (global) {
  'use strict';

  const POS = (global.POS = global.POS || {});

  let deferredInstallPrompt = null;

  function isRunningStandalone() {
    return (
      (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) ||
      global.navigator.standalone === true
    );
  }

  function updateInstallUiState() {
    const btn = document.getElementById('btn-install-app');
    const lbl = document.getElementById('install-app-label');
    if (!btn) return;
    if (isRunningStandalone()) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    if (lbl) {
      lbl.textContent = deferredInstallPrompt ? 'Install Software' : 'Get App';
    }
  }

  async function triggerInstallApp() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        POS.ui.showToast('Serendib POS is being installed as an app!', 'success');
      }
      deferredInstallPrompt = null;
      updateInstallUiState();
      return;
    }

    if (POS.ui && POS.ui.openInstallHelpModal) {
      POS.ui.openInstallHelpModal();
    }
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (global.location.protocol !== 'http:' && global.location.protocol !== 'https:') return;
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch (err) {
      console.warn('ServiceWorker registration skipped:', err);
    }
  }

  POS.install = {
    isRunningStandalone,
    hasNativePrompt: () => Boolean(deferredInstallPrompt),
    triggerInstallApp
  };

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallUiState();
    if (POS.state.activeTab === 'settings' && POS.ui.renderActiveView) {
      POS.ui.renderActiveView();
    }
  });

  global.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallUiState();
    if (POS.ui && POS.ui.showToast) {
      POS.ui.showToast('Serendib POS installed successfully!', 'success');
    }
  });

  async function bootstrap() {
    try {
      registerServiceWorker();
      await POS.db.open();
      await POS.seedInitialData(false);
      await POS.refreshCaches();

      const installBtn = document.getElementById('btn-install-app');
      if (installBtn) {
        installBtn.addEventListener('click', triggerInstallApp);
      }
      updateInstallUiState();

      // Bind global navigation tabs
      document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-tab');
          if (tab) POS.ui.switchTab(tab);
        });
      });

      // Bind language toggle buttons
      document.querySelectorAll('.lang-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const lang = btn.getAttribute('data-lang');
          if (!lang) return;
          POS.state.lang = lang;
          await POS.saveSettings({ languageMode: lang });
          await POS.refreshCaches();
          POS.ui.renderActiveView();
        });
      });

      // Bind quick backup button in header
      const quickBackupBtn = document.getElementById('btn-quick-backup');
      if (quickBackupBtn) {
        quickBackupBtn.addEventListener('click', POS.ui.handleQuickBackup);
      }

      // Close modal on backdrop click or Escape key
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot) {
        modalRoot.addEventListener('click', (e) => {
          if (e.target === modalRoot) POS.ui.closeModal();
        });
      }
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const mr = document.getElementById('modal-root');
          if (mr && !mr.classList.contains('hidden')) {
            POS.ui.closeModal();
          }
        }
      });

      // Render initial view
      await POS.ui.switchTab('pos');
    } catch (err) {
      console.error('Failed to initialize Serendib POS:', err);
      const main = document.getElementById('main-content');
      if (main) {
        main.innerHTML = `
          <div class="max-w-lg mx-auto mt-10 bg-white border border-rose-200 rounded-2xl p-6 shadow-sm text-center space-y-3">
            <div class="text-3xl">⚠️</div>
            <h2 class="font-bold text-lg text-rose-800">Database Initialization Error</h2>
            <p class="text-sm text-slate-600">${POS.esc(err.message || 'Unknown error occurred while starting IndexedDB.')}</p>
          </div>
        `;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
