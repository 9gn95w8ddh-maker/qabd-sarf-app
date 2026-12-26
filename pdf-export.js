/**
 * القبض والصرف — محرك التفقيط العربي وتوليد ملفات PDF ومشاركة WhatsApp
 * Pure client-side Arabic Tafqeet + high-DPI Canvas-to-PDF 1.4 builder
 * so Arabic ligatures, RTL direction, stamps, and borders render flawlessly
 * on iPhone Safari, offline PWAs, and desktop browsers with zero dependencies.
 */

(function (global) {
  'use strict';

  /* =========================================================
   * 1. Arabic Tafqeet (تحويل الأرقام إلى حروف عربية)
   * ========================================================= */
  const ONES = [
    '', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة',
    'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
    'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر',
    'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'
  ];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUNDREDS = [
    '', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة',
    'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'
  ];

  function convertBelow1000(n) {
    n = Math.floor(n);
    if (n === 0) return '';
    const parts = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;

    if (h > 0) parts.push(HUNDREDS[h]);

    if (rem > 0) {
      if (rem < 20) {
        parts.push(ONES[rem]);
      } else {
        const t = Math.floor(rem / 10);
        const o = rem % 10;
        if (o > 0) {
          parts.push(ONES[o] + ' و' + TENS[t]);
        } else {
          parts.push(TENS[t]);
        }
      }
    }
    return parts.join(' و');
  }

  function convertScale(n, singular, dual, plural, accusative) {
    if (n === 0) return '';
    if (n === 1) return singular;
    if (n === 2) return dual;
    if (n >= 3 && n <= 10) return convertBelow1000(n) + ' ' + plural;
    return convertBelow1000(n) + ' ' + accusative;
  }

  function numberToArabicInt(num) {
    num = Math.floor(Math.abs(num));
    if (num === 0) return 'صفر';
    if (num >= 1e12) return num.toLocaleString('en-US');

    const billions = Math.floor(num / 1e9);
    const millions = Math.floor((num % 1e9) / 1e6);
    const thousands = Math.floor((num % 1e6) / 1e3);
    const rest = num % 1e3;

    const parts = [];
    if (billions > 0) {
      parts.push(convertScale(billions, 'مليار', 'ملياران', 'مليارات', 'ملياراً'));
    }
    if (millions > 0) {
      parts.push(convertScale(millions, 'مليون', 'مليونان', 'ملايين', 'مليوناً'));
    }
    if (thousands > 0) {
      parts.push(convertScale(thousands, 'ألف', 'ألفان', 'آلاف', 'ألفاً'));
    }
    if (rest > 0) {
      parts.push(convertBelow1000(rest));
    }
    return parts.join(' و');
  }

  function currencyLabel(intVal, forms) {
    if (intVal === 0) return forms.plural;
    if (intVal === 1) return forms.singular;
    if (intVal === 2) return forms.dual;
    const mod100 = intVal % 100;
    if (mod100 >= 3 && mod100 <= 10) return forms.plural;
    if (mod100 === 0 || mod100 === 1 || mod100 === 2) return forms.genitive;
    return forms.accusative;
  }

  const CURRENCY_FORMS = {
    LYD: {
      major: {
        singular: 'دينار ليبي',
        dual: 'ديناران ليبيان',
        plural: 'دنانير ليبية',
        accusative: 'ديناراً ليبياً',
        genitive: 'دينار ليبي'
      },
      minor: {
        singular: 'درهم',
        dual: 'درهمان',
        plural: 'دراهم',
        accusative: 'درهماً',
        genitive: 'درهم'
      },
      decimals: 3,
      symbol: 'د.ل',
      name: 'دينار ليبي'
    },
    USD: {
      major: {
        singular: 'دولار أمريكي',
        dual: 'دولاران أمريكيان',
        plural: 'دولارات أمريكية',
        accusative: 'دولاراً أمريكياً',
        genitive: 'دولار أمريكي'
      },
      minor: {
        singular: 'سنت',
        dual: 'سنتان',
        plural: 'سنتات',
        accusative: 'سنتاً',
        genitive: 'سنت'
      },
      decimals: 2,
      symbol: '$',
      name: 'دولار أمريكي'
    }
  };

  function amountToArabicWords(amount, currency) {
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) return 'صفر';
    const meta = CURRENCY_FORMS[currency] || CURRENCY_FORMS.LYD;
    const factor = Math.pow(10, meta.decimals);
    const totalMinor = Math.round(val * factor);
    const major = Math.floor(totalMinor / factor);
    const minor = totalMinor % factor;

    const segments = [];
    if (major > 0) {
      if (major === 1) {
        segments.push(meta.major.singular + ' واحد');
      } else if (major === 2) {
        segments.push(meta.major.dual);
      } else {
        segments.push(numberToArabicInt(major) + ' ' + currencyLabel(major, meta.major));
      }
    }
    if (minor > 0) {
      if (minor === 1) {
        segments.push(meta.minor.singular + ' واحد');
      } else if (minor === 2) {
        segments.push(meta.minor.dual);
      } else {
        segments.push(numberToArabicInt(minor) + ' ' + currencyLabel(minor, meta.minor));
      }
    }
    return segments.join(' و') + ' فقط لا غير';
  }

  /* =========================================================
   * 2. Formatting & Libyan WhatsApp phone normalization
   * ========================================================= */
  function formatMoney(amount, currency) {
    const meta = CURRENCY_FORMS[currency] || CURRENCY_FORMS.LYD;
    const num = Number(amount) || 0;
    const formatted = num.toLocaleString('en-US', {
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals
    });
    return currency === 'USD' ? `$${formatted}` : `${formatted} د.ل`;
  }

  function formatMoneyRaw(amount, currency) {
    const meta = CURRENCY_FORMS[currency] || CURRENCY_FORMS.LYD;
    return (Number(amount) || 0).toLocaleString('en-US', {
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals
    });
  }

  function normalizePhoneForWhatsApp(rawPhone, defaultCountryCode) {
    if (!rawPhone) return '';
    const cc = String(defaultCountryCode || '218').replace(/\D/g, '') || '218';
    // Convert Arabic-Indic digits to Western digits
    const western = String(rawPhone)
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
    let digits = western.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith(cc)) return digits;
    if (digits.startsWith('0')) return cc + digits.slice(1);
    if (digits.length >= 8 && digits.length <= 10) return cc + digits;
    return digits;
  }

  const PAYMENT_METHOD_LABELS = {
    cash: 'نقداً (كاش)',
    transfer: 'تحويل مصرفي',
    check: 'صك مصدّق',
    card: 'بطاقة مصرفية'
  };

  function buildWhatsAppMessage(voucher, settings) {
    const isReceipt = voucher.type === 'receipt';
    const title = isReceipt ? 'إيصال قبض مالي' : 'إيصال صرف مالي';
    const partyLabel = isReceipt ? 'استلمنا من السيد/ة' : 'صُرف إلى السيد/ة';
    const currName = voucher.currency === 'USD' ? 'دولار أمريكي (USD)' : 'دينار ليبي (LYD)';
    const company = (settings && settings.businessName) ? settings.businessName : 'مكتب القبض والصرف للمحاسبة';
    const methodLabel = PAYMENT_METHOD_LABELS[voucher.paymentMethod] || voucher.paymentMethod;
    const words = amountToArabicWords(voucher.amount, voucher.currency);

    const lines = [
      `*${title}*`,
      `${company}`,
      '━━━━━━━━━━━━━━',
      `رقم الإيصال: *${voucher.number}*`,
      `التاريخ: ${voucher.date}`,
      `${partyLabel}: *${voucher.party}*`,
      `المبلغ: *${formatMoney(voucher.amount, voucher.currency)}* (${currName})`,
      `كتابةً: ${words}`,
      `طريقة الدفع: ${methodLabel}`
    ];

    if (voucher.reference) {
      lines.push(`رقم المرجع / الصك: ${voucher.reference}`);
    }
    if (voucher.description) {
      lines.push(`وذلك عن: ${voucher.description}`);
    }
    if (voucher.notes) {
      lines.push(`ملاحظات: ${voucher.notes}`);
    }
    lines.push('━━━━━━━━━━━━━━');
    if (settings && settings.businessPhone) {
      lines.push(`للتواصل: ${settings.businessPhone}`);
    }
    lines.push('اعتمد من خزينة عادل الأسطى مصراتة');
    lines.push('تم الإصدار عبر تطبيق القبض والصرف');
    return lines.join('\n');
  }

  /* =========================================================
   * 3. Canvas High-DPI Voucher Renderer (A5 Landscape 1754x1240)
   * ========================================================= */
  function wrapArabicText(ctx, text, maxWidth) {
    if (!text) return [''];
    const words = String(text).split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderVoucherCanvas(voucher, settings) {
    const W = 1754;
    const H = 1240;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const isReceipt = voucher.type === 'receipt';
    const accent = isReceipt ? '#065f46' : '#991b1b';
    const accentLight = isReceipt ? '#ecfdf5' : '#fef2f2';
    const accentBorder = isReceipt ? '#10b981' : '#ef4444';
    const gold = '#b48a3e';
    const ink = '#0f172a';
    const muted = '#475569';
    const FONT = '"IBM Plex Sans Arabic", "SF Arabic", "Geeza Pro", -apple-system, Tahoma, Arial, sans-serif';

    const company = (settings && settings.businessName) || 'مكتب القبض والصرف للمحاسبة';
    const subtitle = (settings && settings.businessSubtitle) || 'نظام إدارة الإيصالات والمعاملات المالية';
    const address = (settings && settings.businessAddress) || '';
    const phone = (settings && settings.businessPhone) || '';
    const accountant = (settings && settings.accountantName) || '';

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Subtle paper grain / soft tinted band
    ctx.fillStyle = '#fafbfc';
    ctx.fillRect(40, 40, W - 80, H - 80);

    // Outer double decorative border
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 24);
    ctx.stroke();

    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 18);
    ctx.stroke();

    // Header Band
    ctx.save();
    drawRoundedRect(ctx, 72, 72, W - 144, 185, 16);
    ctx.fillStyle = accent;
    ctx.fill();

    // Subtle diagonal accent stripe in header
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(0, 72);
    ctx.lineTo(480, 72);
    ctx.lineTo(280, 260);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Header Right: LAGUNA logo badge + Company info (RTL)
    let textRightX = W - 118;
    if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
      const badgeW = 248;
      const badgeH = 132;
      const badgeX = W - 108 - badgeW;
      const badgeY = 98;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
      ctx.fill();
      ctx.restore();

      const innerPadX = 16;
      const innerPadY = 12;
      const maxLW = badgeW - innerPadX * 2;
      const maxLH = badgeH - innerPadY * 2;
      const ratio = Math.min(maxLW / cachedLogoImg.naturalWidth, maxLH / cachedLogoImg.naturalHeight);
      const drawW = cachedLogoImg.naturalWidth * ratio;
      const drawH = cachedLogoImg.naturalHeight * ratio;
      ctx.drawImage(
        cachedLogoImg,
        badgeX + (badgeW - drawW) / 2,
        badgeY + (badgeH - drawH) / 2,
        drawW,
        drawH
      );
      textRightX = badgeX - 28;
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 38px ${FONT}`;
    ctx.fillText(company, textRightX, 146, 820);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `400 21px ${FONT}`;
    const contactParts = [subtitle];
    if (address) contactParts.push(address);
    if (phone) contactParts.push(phone);
    ctx.fillText(contactParts.join('  •  '), textRightX, 196, 820);

    // Header Left: Voucher Title Badge
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(isReceipt ? 'RECEIPT VOUCHER' : 'PAYMENT VOUCHER', 118, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(isReceipt ? 'إيصال قبض مالي' : 'إيصال صرف مالي', 118, 192);

    // Meta Strip: Number | Date | Amount Box
    const stripY = 290;

    // Right card: Number & Date
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, W - 640, stripY, 568, 128, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = muted;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('رقم الإيصال', W - 104, stripY + 42);
    ctx.fillText('التاريخ', W - 380, stripY + 42);

    ctx.fillStyle = accent;
    ctx.font = `700 32px ${FONT}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.fillText(voucher.number || '-', W - 104, stripY + 92);

    ctx.fillStyle = ink;
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(voucher.date || '-', W - 380, stripY + 92);
    ctx.direction = 'rtl';

    // Divider inside meta card
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(W - 348, stripY + 22);
    ctx.lineTo(W - 348, stripY + 106);
    ctx.stroke();

    // Left card: Highlighted Amount Box
    ctx.fillStyle = accentLight;
    ctx.strokeStyle = accentBorder;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 72, stripY, 1000, 128, 14);
    ctx.fill();
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(
      voucher.currency === 'USD' ? 'المبلغ (دولار أمريكي - USD)' : 'المبلغ (دينار ليبي - LYD)',
      1040,
      stripY + 42
    );

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText(formatMoney(voucher.amount, voucher.currency), 108, stripY + 90);

    // Body rows
    let y = 448;
    const labelX = W - 110;
    const valRightX = W - 360;
    const rowW = W - 144;
    const textMaxW = valRightX - 110;

    function drawRow(label, value, opts = {}) {
      const h = opts.height || 78;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 72, y, rowW, h, 10);
      ctx.fill();
      ctx.stroke();

      // Label pill tint on right
      ctx.fillStyle = '#f1f5f9';
      drawRoundedRect(ctx, W - 340, y + 6, 262, h - 12, 8);
      ctx.fill();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = `700 24px ${FONT}`;
      ctx.fillText(label, labelX, y + h / 2 + 8);

      ctx.fillStyle = opts.color || ink;
      ctx.font = opts.font || `600 28px ${FONT}`;

      if (opts.ltr) {
        ctx.direction = 'ltr';
        ctx.textAlign = 'right';
        ctx.fillText(value || '—', valRightX, y + h / 2 + 9);
        ctx.direction = 'rtl';
      } else {
        const lines = wrapArabicText(ctx, value || '—', textMaxW);
        if (lines.length === 1) {
          ctx.fillText(lines[0], valRightX, y + h / 2 + 9);
        } else {
          const lineH = 34;
          const startY = y + (h - (lines.length - 1) * lineH) / 2 + 8;
          lines.slice(0, 3).forEach((ln, idx) => {
            ctx.fillText(ln, valRightX, startY + idx * lineH);
          });
        }
      }
      y += h + 12;
    }

    drawRow(
      isReceipt ? 'استلمنا من السيد/ة' : 'اصرفوا إلى السيد/ة',
      voucher.party,
      { font: `700 30px ${FONT}`, height: 80 }
    );

    const words = amountToArabicWords(voucher.amount, voucher.currency);
    drawRow('مبلغ وقدره (كتابةً)', words, {
      color: accent,
      font: `700 25px ${FONT}`,
      height: 84
    });

    const methodText = PAYMENT_METHOD_LABELS[voucher.paymentMethod] || voucher.paymentMethod;
    const methodFull = voucher.reference
      ? `${methodText}  —  مرجع رقم: ${voucher.reference}`
      : methodText;
    drawRow('طريقة الدفع', methodFull, { height: 76 });

    drawRow('وذلك عن (البيان)', voucher.description || '—', { height: 96 });

    // Optional contact row (party phone + notes)
    const extraParts = [];
    if (voucher.phone) extraParts.push(`هاتف: ${voucher.phone}`);
    if (voucher.notes) extraParts.push(`ملاحظات: ${voucher.notes}`);
    if (extraParts.length > 0) {
      drawRow('بيانات إضافية', extraParts.join('   |   '), {
        color: muted,
        font: `500 22px ${FONT}`,
        height: 66
      });
    }

    // Signatures & Thermal Treasury Stamp section
    const sigY = 985;
    const colPositions = [W - 320, W / 2, 320];

    // Right: Accountant / Cashier
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('توقيع المحاسب / أمين الصندوق', colPositions[0], sigY);
    if (accountant) {
      ctx.fillStyle = muted;
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText(accountant, colPositions[0], sigY + 34);
    }
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(colPositions[0] - 180, sigY + 95);
    ctx.lineTo(colPositions[0] + 180, sigY + 95);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center: Thermal Treasury Stamp (ختم حراري)
    ctx.save();
    ctx.translate(colPositions[1], 1030);
    ctx.rotate(-0.11);
    const stampColor = '#1e3a8a';

    // Subtle soft ink halo for realistic thermal stamp look
    ctx.fillStyle = 'rgba(30, 58, 138, 0.04)';
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = stampColor;
    ctx.globalAlpha = 0.88;
    // Outer ring
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 99, 0, Math.PI * 2);
    ctx.stroke();
    // Middle subtle ring
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 90, 0, Math.PI * 2);
    ctx.stroke();
    // Inner dashed ring
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Horizontal divider rules inside seal
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-78, -26);
    ctx.lineTo(78, -26);
    ctx.moveTo(-78, 22);
    ctx.lineTo(78, 22);
    ctx.stroke();

    // Small stars on left & right of center band
    ctx.fillStyle = stampColor;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('★', -70, 2);
    ctx.fillText('★', 70, 2);

    // Exact stamp Arabic text
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = stampColor;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('اعتمد من خزينة', 0, -40);

    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('عادل الأسطى', 0, 7);

    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('مصراتة', 0, 50);

    if (voucher.date) {
      ctx.direction = 'ltr';
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(voucher.date, 0, 72);
    }
    ctx.restore();

    // Left: Recipient / Payer signature
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(isReceipt ? 'توقيع الدافع / المودع' : 'توقيع المستلم', colPositions[2], sigY);
    ctx.fillStyle = muted;
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(voucher.party || '', colPositions[2], sigY + 34);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(colPositions[2] - 180, sigY + 95);
    ctx.lineTo(colPositions[2] + 180, sigY + 95);
    ctx.stroke();
    ctx.setLineDash([]);

    // Footer line
    ctx.fillStyle = muted;
    ctx.font = `400 18px ${FONT}`;
    ctx.textAlign = 'center';
    const stampTime = new Date().toLocaleString('ar-LY');
    ctx.fillText(`صادر بتاريخ: ${stampTime}  •  اعتمد من خزينة عادل الأسطى مصراتة  •  تطبيق القبض والصرف`, W / 2, H - 78);

    return canvas;
  }

  /* =========================================================
   * 4. Pure-JS JPEG-to-PDF 1.4 Binary Builder (A5 Landscape)
   * ========================================================= */
  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function buildPdfFromJpeg(jpegBytes, imgWidth, imgHeight) {
    // A5 Landscape in PDF points (1 inch = 72 pt): 210mm x 148mm => 595.28 x 419.53 pt
    const pageW = 595.28;
    const pageH = 419.53;
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let byteLen = 0;

    function pushBytes(arr) {
      chunks.push(arr);
      byteLen += arr.length;
    }

    function pushStr(str) {
      pushBytes(encoder.encode(str));
    }

    // Header (binary comment marks binary PDF)
    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // 1: Catalog
    offsets.push(byteLen);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // 2: Pages
    offsets.push(byteLen);
    pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    // 3: Page
    offsets.push(byteLen);
    pushStr(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im0 4 0 R >> >> ` +
      `/MediaBox [0 0 ${pageW} ${pageH}] /Contents 5 0 R >>\nendobj\n`
    );

    // 4: Image XObject (DCTDecode = raw JPEG)
    offsets.push(byteLen);
    pushStr(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // 5: Content stream placing image full-bleed on A5 page
    const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(byteLen);
    pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

    // XRef table
    const xrefStart = byteLen;
    pushStr(`xref\n0 ${offsets.length}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      const off = String(offsets[i]).padStart(10, '0');
      pushStr(`${off} 00000 n \n`);
    }

    // Trailer
    pushStr(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
    );

    return new Blob(chunks, { type: 'application/pdf' });
  }

  function generateVoucherPdfBlob(voucher, settings) {
    const canvas = renderVoucherCanvas(voucher, settings);
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const jpegBytes = dataUrlToUint8Array(jpegDataUrl);
    return buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
  }

  function getVoucherFileName(voucher) {
    const kind = voucher.type === 'receipt' ? 'قبض' : 'صرف';
    const num = String(voucher.number || 'voucher').replace(/[^\w\-]/g, '_');
    return `إيصال_${kind}_${num}.pdf`;
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /* =========================================================
   * 5. Logo Preloader (LAGUNA emblem)
   * ========================================================= */
  const LOGO_URL = './icons/laguna-logo.png';
  let cachedLogoImg = null;
  let logoLoadPromise = null;

  function ensureLogoLoaded() {
    if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
      return Promise.resolve(cachedLogoImg);
    }
    if (typeof Image === 'undefined') return Promise.resolve(null);
    if (logoLoadPromise) return logoLoadPromise;
    logoLoadPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        cachedLogoImg = img;
        resolve(img);
      };
      img.onerror = () => {
        logoLoadPromise = null;
        resolve(null);
      };
      img.src = LOGO_URL;
    });
    return logoLoadPromise;
  }

  // Start preloading immediately in browser environments
  if (typeof Image !== 'undefined') {
    ensureLogoLoaded();
  }

  async function downloadVoucherPdf(voucher, settings) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    await ensureLogoLoaded();
    const blob = generateVoucherPdfBlob(voucher, settings);
    const filename = getVoucherFileName(voucher);
    triggerBlobDownload(blob, filename);
    return { blob, filename };
  }

  async function shareVoucherPdfViaWhatsApp(voucher, settings) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    await ensureLogoLoaded();
    const blob = generateVoucherPdfBlob(voucher, settings);
    const filename = getVoucherFileName(voucher);
    const message = buildWhatsAppMessage(voucher, settings);

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        const file = new File([blob], filename, { type: 'application/pdf' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: filename.replace('.pdf', ''),
            text: message
          });
          return { shared: true, method: 'native-file', filename };
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { shared: false, cancelled: true, filename };
        }
      }
    }

    // Fallback: download PDF and open WhatsApp chat with formatted text
    triggerBlobDownload(blob, filename);
    const normalized = normalizePhoneForWhatsApp(voucher.phone, settings && settings.countryCode);
    const waUrl = normalized
      ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    return { shared: true, method: 'download-and-wa', filename, waUrl };
  }

  global.QabdSarfCore = {
    CURRENCY_FORMS,
    PAYMENT_METHOD_LABELS,
    amountToArabicWords,
    formatMoney,
    formatMoneyRaw,
    normalizePhoneForWhatsApp,
    buildWhatsAppMessage,
    ensureLogoLoaded,
    renderVoucherCanvas,
    generateVoucherPdfBlob,
    getVoucherFileName,
    downloadVoucherPdf,
    shareVoucherPdfViaWhatsApp
  };
})(window);
