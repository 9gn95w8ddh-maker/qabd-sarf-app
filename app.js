/**
 * القبض والصرف — منطق التطبيق الرئيسي (localStorage + UI + PDF + WhatsApp)
 */
(function () {
  'use strict';

  const STORAGE_KEYS = {
    vouchers: 'qabd_sarf_vouchers_v2',
    settings: 'qabd_sarf_settings_v1'
  };

  const DEFAULT_SETTINGS = {
    businessName: 'القبض والصرف للمحاسبة',
    businessSubtitle: 'إيصالات قبض وصرف مالية',
    businessPhone: '',
    businessAddress: '',
    accountantName: 'أمين الصندوق',
    countryCode: '218',
    usdToLydRate: 4.85
  };

  const todayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const core = window.QabdSarfCore;

  // App State
  let settings = loadSettings();
  let vouchers = loadVouchers();
  let currentTab = 'home';
  let formType = 'receipt';
  let formCurrency = 'LYD';
  let editingId = null;
  let activeVoucherId = null;
  let filterType = 'all';
  let filterCurrency = 'all';
  let toastTimer = null;

  /* ---------------- Storage ---------------- */
  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (_) {}
    return { ...DEFAULT_SETTINGS };
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch (_) {}
  }

  function loadVouchers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.vouchers);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    saveVouchersData([]);
    return [];
  }

  function saveVouchersData(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.vouchers, JSON.stringify(list));
    } catch (_) {}
  }

  function persistVouchers() {
    saveVouchersData(vouchers);
  }

  /* ---------------- Helpers ---------------- */
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2700);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getNextVoucherNumber(type) {
    const prefix = type === 'receipt' ? 'RC' : 'PV';
    let maxNum = 0;
    vouchers.forEach((v) => {
      if (v.type === type && typeof v.number === 'string') {
        const match = v.number.match(/(\d+)$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    });
    return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
  }

  function calcTotals(list) {
    const totals = {
      LYD: { in: 0, out: 0, net: 0 },
      USD: { in: 0, out: 0, net: 0 }
    };
    list.forEach((v) => {
      const c = v.currency === 'USD' ? 'USD' : 'LYD';
      const amt = Number(v.amount) || 0;
      if (v.type === 'receipt') totals[c].in += amt;
      else totals[c].out += amt;
    });
    totals.LYD.net = totals.LYD.in - totals.LYD.out;
    totals.USD.net = totals.USD.in - totals.USD.out;
    return totals;
  }

  /* ---------------- Navigation ---------------- */
  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    const panel = document.getElementById(`tab-${tab}`);
    const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (tab === 'home') renderHome();
    if (tab === 'history') renderHistory();
    if (tab === 'settings') populateSettingsForm();
  }

  /* ---------------- Header & Home ---------------- */
  function renderHeader() {
    document.getElementById('headerCompanyName').textContent = settings.businessName || 'القبض والصرف';
    document.getElementById('headerSubtitle').textContent = settings.businessSubtitle || 'محاسبة بالدينار الليبي والدولار';
  }

  function createTxItemHtml(v) {
    const isReceipt = v.type === 'receipt';
    const cls = isReceipt ? 'receipt' : 'payment';
    const sign = isReceipt ? '+' : '-';
    const arrowSvg = isReceipt
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
    const waBadge = v.phone ? ' · WhatsApp' : '';
    return `
      <button type="button" class="tx-item" data-id="${escapeHtml(v.id)}">
        <div class="tx-icon ${cls}">${arrowSvg}</div>
        <div class="tx-meta">
          <div class="tx-party">${escapeHtml(v.party)}</div>
          <div class="tx-sub">${escapeHtml(v.number)} · ${escapeHtml(v.date)}${waBadge}</div>
        </div>
        <div class="tx-amount-col">
          <div class="tx-amount ${cls}">${sign}${escapeHtml(core.formatMoney(v.amount, v.currency))}</div>
          <div class="tx-badge">${isReceipt ? 'قبض' : 'صرف'}</div>
        </div>
      </button>
    `;
  }

  function bindTxItemClicks(container) {
    container.querySelectorAll('.tx-item').forEach((btn) => {
      btn.addEventListener('click', () => openVoucherModal(btn.dataset.id));
    });
  }

  function renderHome() {
    renderHeader();
    const totals = calcTotals(vouchers);
    document.getElementById('lydNet').textContent = core.formatMoney(totals.LYD.net, 'LYD');
    document.getElementById('lydIn').textContent = core.formatMoneyRaw(totals.LYD.in, 'LYD');
    document.getElementById('lydOut').textContent = core.formatMoneyRaw(totals.LYD.out, 'LYD');

    document.getElementById('usdNet').textContent = core.formatMoney(totals.USD.net, 'USD');
    document.getElementById('usdIn').textContent = core.formatMoney(totals.USD.in, 'USD');
    document.getElementById('usdOut').textContent = core.formatMoney(totals.USD.out, 'USD');

    const rate = Number(settings.usdToLydRate) || 4.85;
    document.getElementById('rateLabel').textContent = rate.toFixed(3);
    const equiv = totals.LYD.net + totals.USD.net * rate;
    document.getElementById('totalEquivLyd').textContent = core.formatMoney(equiv, 'LYD');

    const recent = [...vouchers].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    const recentEl = document.getElementById('recentList');
    if (recent.length === 0) {
      recentEl.innerHTML = `
        <div class="empty-state">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          <p>لا توجد إيصالات بعد. ابدأ بإنشاء أول إيصال قبض أو صرف.</p>
        </div>`;
    } else {
      recentEl.innerHTML = recent.map(createTxItemHtml).join('');
      bindTxItemClicks(recentEl);
    }
  }

  /* ---------------- Form ---------------- */
  function setFormType(type, updateNum = true) {
    formType = type;
    const isReceipt = type === 'receipt';
    document.getElementById('typeReceiptBtn').classList.toggle('active', isReceipt);
    document.getElementById('typeReceiptBtn').classList.toggle('receipt-mode', isReceipt);
    document.getElementById('typePaymentBtn').classList.toggle('active', !isReceipt);
    document.getElementById('typePaymentBtn').classList.toggle('payment-mode', !isReceipt);

    document.getElementById('partyFieldLabel').textContent = isReceipt
      ? 'استلمنا من السيد / السادة'
      : 'اصرفوا إلى السيد / السادة';

    const saveBtn = document.getElementById('btnSaveVoucher');
    saveBtn.classList.toggle('payment-mode', !isReceipt);
    document.getElementById('saveBtnText').textContent = editingId
      ? 'حفظ التعديلات على الإيصال'
      : (isReceipt ? 'حفظ وإصدار إيصال القبض' : 'حفظ وإصدار إيصال الصرف');

    document.getElementById('amountUnitBadge').classList.toggle('payment', !isReceipt);
    document.getElementById('tafqeetPreview').classList.toggle('payment', !isReceipt);

    if (updateNum && !editingId) {
      document.getElementById('vNumber').value = getNextVoucherNumber(type);
    }
  }

  function setFormCurrency(curr) {
    formCurrency = curr;
    document.getElementById('currLydBtn').classList.toggle('active', curr === 'LYD');
    document.getElementById('currUsdBtn').classList.toggle('active', curr === 'USD');
    document.getElementById('amountUnitBadge').textContent = curr === 'USD' ? '$' : 'د.ل';
    const amtInput = document.getElementById('vAmount');
    amtInput.step = curr === 'USD' ? '0.01' : '0.001';
    amtInput.placeholder = curr === 'USD' ? '0.00' : '0.000';
    updateTafqeetLive();
  }

  function updateTafqeetLive() {
    const val = parseFloat(document.getElementById('vAmount').value);
    const preview = document.getElementById('tafqeetPreview');
    if (Number.isFinite(val) && val > 0) {
      preview.textContent = core.amountToArabicWords(val, formCurrency);
    } else {
      preview.textContent = 'أدخل المبلغ لعرض التفقيط العربي تلقائياً';
    }
  }

  function updateRefVisibility() {
    const method = document.getElementById('vMethod').value;
    document.getElementById('refFieldWrap').style.opacity = method === 'cash' ? '0.55' : '1';
  }

  function resetForm(presetType) {
    editingId = null;
    document.getElementById('editingBanner').classList.add('hidden');
    document.getElementById('voucherForm').reset();
    document.getElementById('vDate').value = todayISO();
    setFormType(presetType || 'receipt', true);
    setFormCurrency('LYD');
    updateRefVisibility();
  }

  function startEditVoucher(voucher) {
    editingId = voucher.id;
    closeVoucherModal();
    switchTab('new');
    document.getElementById('editingBanner').classList.remove('hidden');
    document.getElementById('editingNumber').textContent = voucher.number;

    setFormType(voucher.type, false);
    setFormCurrency(voucher.currency);
    document.getElementById('vNumber').value = voucher.number;
    document.getElementById('vDate').value = voucher.date;
    document.getElementById('vAmount').value = voucher.amount;
    document.getElementById('vParty').value = voucher.party;
    document.getElementById('vPhone').value = voucher.phone || '';
    document.getElementById('vMethod').value = voucher.paymentMethod || 'cash';
    document.getElementById('vRef').value = voucher.reference || '';
    document.getElementById('vDesc').value = voucher.description || '';
    document.getElementById('vNotes').value = voucher.notes || '';
    updateTafqeetLive();
    updateRefVisibility();
  }

  function handleSaveVoucher(e) {
    e.preventDefault();
    const number = document.getElementById('vNumber').value.trim();
    const date = document.getElementById('vDate').value || todayISO();
    const amount = parseFloat(document.getElementById('vAmount').value);
    const party = document.getElementById('vParty').value.trim();
    const phone = document.getElementById('vPhone').value.trim();
    const paymentMethod = document.getElementById('vMethod').value;
    const reference = document.getElementById('vRef').value.trim();
    const description = document.getElementById('vDesc').value.trim();
    const notes = document.getElementById('vNotes').value.trim();

    if (!number) {
      showToast('يرجى إدخال رقم الإيصال');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من صفر');
      document.getElementById('vAmount').focus();
      return;
    }
    if (!party) {
      showToast('يرجى إدخال اسم الجهة أو الشخص');
      document.getElementById('vParty').focus();
      return;
    }

    let saved;
    if (editingId) {
      const idx = vouchers.findIndex((v) => v.id === editingId);
      if (idx !== -1) {
        vouchers[idx] = {
          ...vouchers[idx],
          type: formType,
          currency: formCurrency,
          number,
          date,
          amount: Number(amount.toFixed(formCurrency === 'USD' ? 2 : 3)),
          party,
          phone,
          paymentMethod,
          reference,
          description,
          notes
        };
        saved = vouchers[idx];
      }
      showToast('تم تحديث الإيصال بنجاح');
    } else {
      saved = {
        id: 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: formType,
        currency: formCurrency,
        number,
        date,
        amount: Number(amount.toFixed(formCurrency === 'USD' ? 2 : 3)),
        party,
        phone,
        paymentMethod,
        reference,
        description,
        notes,
        createdAt: Date.now()
      };
      vouchers.unshift(saved);
      showToast('تم حفظ الإيصال بنجاح ✓');
    }

    persistVouchers();
    resetForm(formType);
    renderHome();
    if (saved) openVoucherModal(saved.id);
  }

  /* ---------------- History ---------------- */
  function getFilteredVouchers() {
    const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();
    return vouchers
      .filter((v) => {
        if (filterType !== 'all' && v.type !== filterType) return false;
        if (filterCurrency !== 'all' && v.currency !== filterCurrency) return false;
        if (q) {
          const hay = `${v.number} ${v.party} ${v.description} ${v.phone} ${v.reference} ${v.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function renderHistory() {
    const list = getFilteredVouchers();
    const totals = calcTotals(list);
    document.getElementById('histSumLyd').textContent = core.formatMoney(totals.LYD.net, 'LYD');
    document.getElementById('histSumUsd').textContent = core.formatMoney(totals.USD.net, 'USD');
    document.getElementById('historyCount').textContent = `${list.length} إيصال`;

    const el = document.getElementById('historyList');
    if (list.length === 0) {
      el.innerHTML = `
        <div class="empty-state">
          <p>لا توجد معاملات مطابقة للبحث أو التصفية الحالية.</p>
        </div>`;
    } else {
      el.innerHTML = list.map(createTxItemHtml).join('');
      bindTxItemClicks(el);
    }
  }

  /* ---------------- Voucher Preview Modal ---------------- */
  function openVoucherModal(id) {
    const v = vouchers.find((x) => x.id === id);
    if (!v) return;
    activeVoucherId = id;
    const isReceipt = v.type === 'receipt';
    const title = isReceipt ? 'إيصال قبض مالي' : 'إيصال صرف مالي';
    const partyLabel = isReceipt ? 'استلمنا من' : 'اصرفوا إلى';
    const methodLabel = core.PAYMENT_METHOD_LABELS[v.paymentMethod] || v.paymentMethod;
    const words = core.amountToArabicWords(v.amount, v.currency);

    document.getElementById('modalTitle').textContent = `${title} · ${v.number}`;
    document.getElementById('voucherPreviewContainer').innerHTML = `
      <div class="voucher-paper ${isReceipt ? '' : 'payment'}">
        <div class="vp-header">
          <div class="vp-brand">
            <div class="vp-logo-pill">
              <img src="./icons/laguna-logo.png" alt="شعار LAGUNA" class="vp-logo-img" />
            </div>
            <div style="min-width:0;">
              <div class="vp-company">${escapeHtml(settings.businessName || 'القبض والصرف')}</div>
              <div class="vp-sub">${escapeHtml(settings.businessAddress || '')} ${settings.businessPhone ? '• ' + escapeHtml(settings.businessPhone) : ''}</div>
            </div>
          </div>
          <div class="vp-type">
            <span>${isReceipt ? 'RECEIPT' : 'PAYMENT'}</span>
            <strong>${title}</strong>
          </div>
        </div>
        <div class="vp-body">
          <div class="vp-meta">
            <div>رقم الإيصال: <strong>${escapeHtml(v.number)}</strong></div>
            <div>التاريخ: <strong>${escapeHtml(v.date)}</strong></div>
          </div>
          <div class="vp-amount-box">
            <div class="num">${escapeHtml(core.formatMoney(v.amount, v.currency))}</div>
            <div class="words">${escapeHtml(words)}</div>
          </div>
          <div class="vp-rows">
            <div class="vp-row"><span class="k">${partyLabel}</span><span class="v">${escapeHtml(v.party)}</span></div>
            <div class="vp-row"><span class="k">طريقة الدفع</span><span class="v">${escapeHtml(methodLabel)}${v.reference ? ' — ' + escapeHtml(v.reference) : ''}</span></div>
            <div class="vp-row"><span class="k">وذلك عن</span><span class="v">${escapeHtml(v.description || '—')}</span></div>
            ${v.phone ? `<div class="vp-row"><span class="k">WhatsApp</span><span class="v" style="direction:ltr;">${escapeHtml(v.phone)}</span></div>` : ''}
            ${v.notes ? `<div class="vp-row"><span class="k">ملاحظات</span><span class="v">${escapeHtml(v.notes)}</span></div>` : ''}
          </div>
          <div class="vp-signatures">
            <div>
              <div class="vp-sig-line">المحاسب / أمين الصندوق</div>
            </div>
            <div class="vp-stamp-wrap">
              <div class="thermal-stamp" aria-label="اعتمد من خزينة عادل الأسطى مصراتة">
                <div class="ts-top">اعتمد من خزينة</div>
                <div class="ts-mid">عادل الأسطى</div>
                <div class="ts-bot">مصراتة</div>
                <div class="ts-date">${escapeHtml(v.date)}</div>
              </div>
            </div>
            <div>
              <div class="vp-sig-line">${isReceipt ? 'توقيع الدافع' : 'توقيع المستلم'}</div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('voucherModal').classList.remove('hidden');
  }

  function closeVoucherModal() {
    document.getElementById('voucherModal').classList.add('hidden');
    activeVoucherId = null;
  }

  function getActiveVoucher() {
    return vouchers.find((x) => x.id === activeVoucherId) || null;
  }

  /* ---------------- Settings & Backup ---------------- */
  function populateSettingsForm() {
    document.getElementById('sName').value = settings.businessName || '';
    document.getElementById('sSubtitle').value = settings.businessSubtitle || '';
    document.getElementById('sPhone').value = settings.businessPhone || '';
    document.getElementById('sCountry').value = settings.countryCode || '218';
    document.getElementById('sAddress').value = settings.businessAddress || '';
    document.getElementById('sAccountant').value = settings.accountantName || '';
    document.getElementById('sRate').value = settings.usdToLydRate || 4.85;
  }

  function exportCsv() {
    if (vouchers.length === 0) {
      showToast('لا توجد بيانات لتصديرها');
      return;
    }
    const headers = ['رقم الإيصال', 'النوع', 'التاريخ', 'العملة', 'المبلغ', 'الطرف', 'الهاتف', 'طريقة الدفع', 'المرجع', 'البيان', 'ملاحظات'];
    const csvCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = vouchers.map((v) => [
      v.number,
      v.type === 'receipt' ? 'قبض' : 'صرف',
      v.date,
      v.currency,
      core.formatMoneyRaw(v.amount, v.currency),
      v.party,
      v.phone,
      core.PAYMENT_METHOD_LABELS[v.paymentMethod] || v.paymentMethod,
      v.reference,
      v.description,
      v.notes
    ].map(csvCell).join(','));
    const csvContent = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `سجل_القبض_والصرف_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 800);
    showToast('تم تصدير ملف Excel (CSV) بنجاح');
  }

  function exportJsonBackup() {
    const payload = { version: 1, exportedAt: new Date().toISOString(), settings, vouchers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `نسخة_القبض_والصرف_${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 800);
    showToast('تم تحميل النسخة الاحتياطية');
  }

  /* ---------------- Event Wiring ---------------- */
  function init() {
    // Bottom tab navigation
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        if (tab === 'new' && !editingId) {
          document.getElementById('vDate').value = document.getElementById('vDate').value || todayISO();
          document.getElementById('vNumber').value = document.getElementById('vNumber').value || getNextVoucherNumber(formType);
        }
        switchTab(tab);
      });
    });

    // Quick buttons
    document.getElementById('quickReceiptBtn').addEventListener('click', () => {
      resetForm('receipt');
      switchTab('new');
    });
    document.getElementById('quickPaymentBtn').addEventListener('click', () => {
      resetForm('payment');
      switchTab('new');
    });
    document.getElementById('btnViewAll').addEventListener('click', () => switchTab('history'));

    // Install tip modal
    document.getElementById('btnInstallTip').addEventListener('click', () => {
      document.getElementById('installModal').classList.remove('hidden');
    });
    document.getElementById('btnCloseInstallModal').addEventListener('click', () => {
      document.getElementById('installModal').classList.add('hidden');
    });
    document.getElementById('installModal').addEventListener('click', (e) => {
      if (e.target.id === 'installModal') document.getElementById('installModal').classList.add('hidden');
    });

    // Form controls
    document.getElementById('typeReceiptBtn').addEventListener('click', () => setFormType('receipt', true));
    document.getElementById('typePaymentBtn').addEventListener('click', () => setFormType('payment', true));
    document.getElementById('currLydBtn').addEventListener('click', () => setFormCurrency('LYD'));
    document.getElementById('currUsdBtn').addEventListener('click', () => setFormCurrency('USD'));
    document.getElementById('vAmount').addEventListener('input', updateTafqeetLive);
    document.getElementById('vMethod').addEventListener('change', updateRefVisibility);
    document.getElementById('voucherForm').addEventListener('submit', handleSaveVoucher);
    document.getElementById('btnCancelEdit').addEventListener('click', () => {
      resetForm('receipt');
      showToast('تم إلغاء التعديل');
    });

    // Search & filter
    document.getElementById('searchInput').addEventListener('input', renderHistory);
    document.querySelectorAll('#typeFilters .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.dataset.filterType) {
          filterType = chip.dataset.filterType;
          document.querySelectorAll('#typeFilters .chip[data-filter-type]').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
        }
        if (chip.dataset.filterCurr) {
          filterCurrency = chip.dataset.filterCurr;
          document.querySelectorAll('#typeFilters .chip[data-filter-curr]').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
        }
        renderHistory();
      });
    });

    // CSV export
    document.getElementById('btnExportCsv').addEventListener('click', exportCsv);
    document.getElementById('btnExportCsvSettings').addEventListener('click', exportCsv);

    // Settings
    document.getElementById('settingsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      settings = {
        businessName: document.getElementById('sName').value.trim() || DEFAULT_SETTINGS.businessName,
        businessSubtitle: document.getElementById('sSubtitle').value.trim(),
        businessPhone: document.getElementById('sPhone').value.trim(),
        countryCode: document.getElementById('sCountry').value.trim().replace(/\D/g, '') || '218',
        businessAddress: document.getElementById('sAddress').value.trim(),
        accountantName: document.getElementById('sAccountant').value.trim(),
        usdToLydRate: parseFloat(document.getElementById('sRate').value) || 4.85
      };
      saveSettings();
      renderHeader();
      renderHome();
      showToast('تم حفظ الإعدادات بنجاح ✓');
    });

    document.getElementById('btnBackupJson').addEventListener('click', exportJsonBackup);
    document.getElementById('btnRestoreJson').addEventListener('click', () => {
      document.getElementById('restoreFileInput').click();
    });
    document.getElementById('restoreFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (Array.isArray(data.vouchers)) {
            vouchers = data.vouchers;
            persistVouchers();
          }
          if (data.settings && typeof data.settings === 'object') {
            settings = { ...DEFAULT_SETTINGS, ...data.settings };
            saveSettings();
          }
          renderHome();
          populateSettingsForm();
          showToast('تمت استعادة النسخة الاحتياطية بنجاح ✓');
        } catch (_) {
          showToast('ملف النسخة الاحتياطية غير صالح');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btnClearData').addEventListener('click', () => {
      if (confirm('هل أنت متأكد من مسح جميع الإيصالات المحفوظة؟ لا يمكن التراجع عن هذا الإجراء.')) {
        vouchers = [];
        persistVouchers();
        renderHome();
        if (currentTab === 'history') renderHistory();
        showToast('تم مسح جميع الإيصالات');
      }
    });

    // Modal actions
    document.getElementById('btnCloseModal').addEventListener('click', closeVoucherModal);
    document.getElementById('voucherModal').addEventListener('click', (e) => {
      if (e.target.id === 'voucherModal') closeVoucherModal();
    });

    document.getElementById('btnDownloadPdf').addEventListener('click', async () => {
      const v = getActiveVoucher();
      if (!v) return;
      try {
        const res = await core.downloadVoucherPdf(v, settings);
        showToast(`تم حفظ ملف ${res.filename}`);
      } catch (err) {
        showToast('حدث خطأ أثناء إنشاء ملف PDF');
      }
    });

    document.getElementById('btnShareWaPdf').addEventListener('click', async () => {
      const v = getActiveVoucher();
      if (!v) return;
      try {
        const res = await core.shareVoucherPdfViaWhatsApp(v, settings);
        if (res.cancelled) return;
        if (res.method === 'download-and-wa') {
          showToast('تم تنزيل PDF وفتح WhatsApp لإرفاقه');
        } else {
          showToast('تم فتح المشاركة لإرسال PDF عبر WhatsApp');
        }
      } catch (err) {
        showToast('تعذرت المشاركة، يرجى المحاولة عبر حفظ PDF');
      }
    });

    document.getElementById('btnOpenWaText').addEventListener('click', () => {
      const v = getActiveVoucher();
      if (!v) return;
      const msg = core.buildWhatsAppMessage(v, settings);
      const phone = core.normalizePhoneForWhatsApp(v.phone, settings.countryCode);
      const url = phone
        ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });

    document.getElementById('btnCopyWaText').addEventListener('click', async () => {
      const v = getActiveVoucher();
      if (!v) return;
      const msg = core.buildWhatsAppMessage(v, settings);
      try {
        await navigator.clipboard.writeText(msg);
        showToast('تم نسخ نص المعاملة بنجاح');
      } catch (_) {
        showToast('تعذر النسخ التلقائي');
      }
    });

    document.getElementById('btnPrintVoucher').addEventListener('click', async () => {
      const v = getActiveVoucher();
      if (!v) return;
      if (core.ensureLogoLoaded) {
        try { await core.ensureLogoLoaded(); } catch (_) {}
      }
      const canvas = core.renderVoucherCanvas(v, settings);
      const imgUrl = canvas.toDataURL('image/png');
      const printArea = document.getElementById('printOnlyArea');
      printArea.innerHTML = `<img src="${imgUrl}" alt="إيصال للطباعة" />`;
      setTimeout(() => window.print(), 120);
    });

    document.getElementById('btnEditVoucher').addEventListener('click', () => {
      const v = getActiveVoucher();
      if (v) startEditVoucher(v);
    });

    document.getElementById('btnDeleteVoucher').addEventListener('click', () => {
      const v = getActiveVoucher();
      if (!v) return;
      if (confirm(`هل تريد حذف الإيصال ${v.number} نهائياً؟`)) {
        vouchers = vouchers.filter((x) => x.id !== v.id);
        persistVouchers();
        closeVoucherModal();
        renderHome();
        if (currentTab === 'history') renderHistory();
        showToast('تم حذف الإيصال');
      }
    });

    // Initial render
    resetForm('receipt');
    renderHome();

    // Register Service Worker for offline iPhone PWA support
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
