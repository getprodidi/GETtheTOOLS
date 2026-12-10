import { el } from '../lib/dom.js';
import { debounce } from '../lib/format.js';
import { loadImage } from '../lib/imaging.js';
import {
  NUMBER_LOCALES, OTHER_CURRENCIES, PAYMENT_TERMS, POPULAR_CURRENCIES,
  STATUS_STAMPS, TAX_PRESETS, buildInvoicePdfBytes, buildPaymentQrPayload,
  calculateInvoice, computeDueDate, createDefaultInvoice, formatMoney,
  incrementInvoiceNumber, invoicesToCsv, normalizeInvoice, parseBackupPayload,
  renderInvoiceDocumentHtml,
} from '../lib/invoice.js';
import { getPdfLib } from '../lib/pdf.js';
import { loadScript } from '../lib/vendor.js';
import {
  busy, button, checkbox, download, downloadText, field, icon, numberInput,
  pickFiles, segmented, select, textInput, textarea, toast,
} from '../ui.js';

const KEY_CURRENT = 'getthetools:invoice:current:v2';
const KEY_LIBRARY = 'getthetools:invoice:library:v2';
const KEY_CLIENTS = 'getthetools:invoice:clients:v2';
const KEY_CATALOG = 'getthetools:invoice:catalog:v2';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}

async function fileToNormalizedPngDataUrl(file, maxW = 720, maxH = 260) {
  const img = await loadImage(file);
  const scale = Math.min(maxW / img.width, maxH / img.height, 1);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

function setSegmentedValue(wrapper, val) {
  wrapper.querySelectorAll('input[type="radio"]').forEach((r) => {
    r.checked = r.value === val;
  });
}

function setCheckboxValue(wrapper, val) {
  const box = wrapper.querySelector('input[type="checkbox"]');
  if (box) box.checked = Boolean(val);
}

const segField = (labelText, segEl) => el('div', { class: 'field' }, el('span', { class: 'field__label' }, labelText), segEl);

export default {
  mount(root, ctx = {}) {
    const savedDoc = readJson(KEY_CURRENT, null);
    let doc = savedDoc ? normalizeInvoice(savedDoc) : createDefaultInvoice();
    let library = readJson(KEY_LIBRARY, []).map(normalizeInvoice);
    let clients = readJson(KEY_CLIENTS, []);
    let catalog = readJson(KEY_CATALOG, []);
    let qrLibReady = Boolean(globalThis.qrcode);
    let mobileSheetOpen = false;
    let lastSheetTrigger = null;

    loadScript('assets/vendor/qrcode.js')
      .then(() => { qrLibReady = true; schedulePreview(); })
      .catch(() => {});

    const docBadge = el('span', { class: 'inv-doc-badge' }, doc.invoiceNumber);
    const previewMeta = el('span', { class: 'inv-preview-meta' });
    const statusLeft = el('span', { class: 'inv-status__text' });
    const itemsHost = el('div', { class: 'inv-items-list' });
    const savedItemSelectWrap = el('div', { class: 'inv-saved-item-wrap' });
    const summaryHost = el('div', { class: 'inv-summary' });
    const previewFrame = el('iframe', {
      class: 'inv-preview-frame',
      title: 'Invoice preview',
      width: '816',
      height: '1056',
      sandbox: 'allow-same-origin allow-modals',
    });

    function buildQrArtifacts(totals) {
      const payload = buildPaymentQrPayload(doc, totals);
      if (!payload || !qrLibReady || !globalThis.qrcode) return { qrSvg: '', qrMatrix: null };
      try {
        globalThis.qrcode.stringToBytes = globalThis.qrcode.stringToBytesFuncs['UTF-8'];
        const qr = globalThis.qrcode(0, 'M');
        qr.addData(payload, 'Byte');
        qr.make();
        const count = qr.getModuleCount();
        const matrix = [];
        const rects = [];
        for (let r = 0; r < count; r += 1) {
          const row = [];
          for (let c = 0; c < count; c += 1) {
            const dark = qr.isDark(r, c);
            row.push(dark);
            if (dark) rects.push(`<rect x="${c}" y="${r}" width="1.03" height="1.03"/>`);
          }
          matrix.push(row);
        }
        const qrSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" shape-rendering="crispEdges" role="img" aria-label="Payment QR code"><rect width="${count}" height="${count}" fill="#ffffff"/><g fill="#111115">${rects.join('')}</g></svg>`;
        return { qrSvg, qrMatrix: matrix };
      } catch {
        return { qrSvg: '', qrMatrix: null };
      }
    }

    function persistCurrent() {
      writeJson(KEY_CURRENT, doc);
    }

    const updateIframe = debounce(() => {
      const totals = calculateInvoice(doc);
      const { qrSvg } = buildQrArtifacts(totals);
      previewFrame.srcdoc = renderInvoiceDocumentHtml(doc, totals, { qrSvg });
    }, 75);

    function schedulePreview() {
      persistCurrent();
      paintSummaryAndStatus();
      updateIframe();
    }

    function paintSummaryAndStatus() {
      const totals = calculateInvoice(doc);
      const fmt = (n) => formatMoney(n, doc.currency, doc.locale);

      docBadge.textContent = doc.invoiceNumber || 'Draft';
      const tplLabel = doc.template.charAt(0).toUpperCase() + doc.template.slice(1);
      previewMeta.textContent = `${doc.paper === 'a4' ? 'A4' : 'Letter'} · ${tplLabel}`;

      const rows = [
        el('div', { class: 'inv-sum-row' }, el('span', null, 'Subtotal'), el('span', { class: 'num' }, fmt(totals.subtotal))),
      ];
      if (totals.discountAmount > 0) {
        const dLbl = doc.discountType === 'amount' ? 'Discount' : `Discount (${doc.discount}%)`;
        rows.push(el('div', { class: 'inv-sum-row' }, el('span', null, dLbl), el('span', { class: 'num' }, `-${fmt(totals.discountAmount)}`)));
      }
      for (const tb of totals.taxBreakdown) {
        const lbl = tb.rate !== null
          ? `${tb.name} (${tb.rate}%${totals.inclusive ? ' incl.' : ''})`
          : `${tb.name}${totals.inclusive ? ' (incl.)' : ''}`;
        rows.push(el('div', { class: 'inv-sum-row' }, el('span', null, lbl), el('span', { class: 'num' }, fmt(tb.amount))));
      }
      if (totals.shipping > 0) {
        rows.push(el('div', { class: 'inv-sum-row' }, el('span', null, 'Shipping'), el('span', { class: 'num' }, fmt(totals.shipping))));
      }
      rows.push(el('div', { class: 'inv-sum-row inv-sum-row--total' }, el('span', null, 'TOTAL'), el('span', { class: 'num' }, fmt(totals.total))));
      if (totals.amountPaid > 0) {
        rows.push(
          el('div', { class: 'inv-sum-row inv-sum-row--muted' }, el('span', null, 'Amount paid'), el('span', { class: 'num' }, `-${fmt(totals.amountPaid)}`)),
          el('div', { class: 'inv-sum-row inv-sum-row--balance' }, el('span', null, 'BALANCE DUE'), el('span', { class: 'num' }, fmt(totals.balanceDue))),
        );
      }
      summaryHost.replaceChildren(...rows);

      const n = doc.items.length;
      const itemLabel = `${n} ${n === 1 ? 'item' : 'items'}`;
      const balPart = totals.amountPaid > 0 ? ` · balance ${fmt(totals.balanceDue)}` : '';
      statusLeft.textContent = `${itemLabel} · total ${fmt(totals.total)}${balPart} · saved in this browser`;
    }

    // ---- Line Items Editor ----
    const qtyColInput = textInput(doc.qtyLabel, {
      'aria-label': 'Quantity column label',
      class: 'input inv-qty-label-in',
      placeholder: 'Qty',
      onInput: () => { doc.qtyLabel = qtyColInput.value || 'Qty'; paintItems(); schedulePreview(); },
    });

    function paintSavedItemsPicker() {
      if (!catalog.length) {
        savedItemSelectWrap.replaceChildren();
        return;
      }
      const opts = [['', `+ Saved item (${catalog.length})...`], ...catalog.map((c, idx) => [String(idx), `${c.description.split('\n')[0].slice(0, 32)} · ${formatMoney(c.price, doc.currency, doc.locale)}`])];
      const picker = select(opts, '', (val) => {
        const picked = catalog[Number(val)];
        if (!picked) return;
        doc.items.push({
          id: `i_${Date.now().toString(36)}`,
          description: picked.description,
          quantity: picked.quantity || 1,
          unit: picked.unit || 'pcs',
          price: picked.price || 0,
          discount: picked.discount || 0,
          taxRate: picked.taxRate ?? '',
        });
        paintItems();
        schedulePreview();
        toast('Added saved item');
      }, { 'aria-label': 'Insert saved line item' });
      savedItemSelectWrap.replaceChildren(picker);
    }

    function paintItems() {
      const totals = calculateInvoice(doc);
      const qtyLbl = doc.qtyLabel || 'Qty';
      itemsHost.replaceChildren(...doc.items.map((item, idx) => {
        const lineAmtEl = el('div', { class: 'inv-line-amt num' }, formatMoney(totals.lines[idx]?.amount || 0, doc.currency, doc.locale));

        const descIn = textarea({
          value: item.description,
          rows: 2,
          placeholder: 'Description (Enter for a new line)',
          'aria-label': `Item ${idx + 1} description`,
          onInput: () => { item.description = descIn.value; schedulePreview(); },
        });
        descIn.classList.add('inv-item-desc');

        const recalcLine = () => {
          const t = calculateInvoice(doc);
          lineAmtEl.textContent = formatMoney(t.lines[idx]?.amount || 0, doc.currency, doc.locale);
          schedulePreview();
        };

        const qtyIn = numberInput(item.quantity, {
          min: 0, step: 'any', 'aria-label': `Item ${idx + 1} ${qtyLbl}`,
          onInput: () => { item.quantity = Math.max(0, Number(qtyIn.value) || 0); recalcLine(); },
        });
        const priceIn = numberInput(item.price, {
          min: 0, step: 'any', 'aria-label': `Item ${idx + 1} price`,
          onInput: () => { item.price = Math.max(0, Number(priceIn.value) || 0); recalcLine(); },
        });

        const fieldsRow = [
          el('label', { class: 'inv-mini-field' }, el('span', null, qtyLbl), qtyIn),
        ];
        if (doc.perLineMode) {
          const unitIn = textInput(item.unit || 'pcs', {
            placeholder: 'pcs', 'aria-label': `Item ${idx + 1} unit`,
            onInput: () => { item.unit = unitIn.value; schedulePreview(); },
          });
          fieldsRow.push(el('label', { class: 'inv-mini-field' }, el('span', null, 'Unit'), unitIn));
        }
        fieldsRow.push(el('label', { class: 'inv-mini-field inv-mini-field--price' }, el('span', null, 'Price'), priceIn));

        if (doc.perLineMode) {
          const discIn = numberInput(item.discount || 0, {
            min: 0, max: 100, step: 'any', 'aria-label': `Item ${idx + 1} discount percent`,
            onInput: () => { item.discount = Math.max(0, Math.min(100, Number(discIn.value) || 0)); recalcLine(); },
          });
          const taxIn = numberInput(item.taxRate === '' ? '' : item.taxRate, {
            min: 0, max: 100, step: 'any', placeholder: 'Doc', 'aria-label': `Item ${idx + 1} tax percent`,
            onInput: () => {
              item.taxRate = taxIn.value.trim() === '' ? '' : Math.max(0, Number(taxIn.value) || 0);
              recalcLine();
            },
          });
          fieldsRow.push(
            el('label', { class: 'inv-mini-field' }, el('span', null, 'Disc %'), discIn),
            el('label', { class: 'inv-mini-field' }, el('span', null, 'Tax %'), taxIn),
          );
        }
        fieldsRow.push(lineAmtEl);

        const acts = el('div', { class: 'inv-item-acts' },
          button('', () => {
            if (idx === 0) return;
            [doc.items[idx - 1], doc.items[idx]] = [doc.items[idx], doc.items[idx - 1]];
            paintItems(); schedulePreview();
          }, { size: 'sm', icon: 'arrowUp', title: 'Move up', 'aria-label': `Move item ${idx + 1} up`, disabled: idx === 0 }),
          button('', () => {
            if (idx >= doc.items.length - 1) return;
            [doc.items[idx + 1], doc.items[idx]] = [doc.items[idx], doc.items[idx + 1]];
            paintItems(); schedulePreview();
          }, { size: 'sm', icon: 'arrowDown', title: 'Move down', 'aria-label': `Move item ${idx + 1} down`, disabled: idx >= doc.items.length - 1 }),
          button('', () => {
            doc.items.splice(idx + 1, 0, { ...item, id: `i_${Date.now().toString(36)}` });
            paintItems(); schedulePreview();
          }, { size: 'sm', icon: 'copy', title: 'Duplicate item', 'aria-label': `Duplicate item ${idx + 1}` }),
          button('', () => {
            if (!item.description.trim()) {
              toast('Add a description before saving this item.', 'error');
              return;
            }
            const existingIdx = catalog.findIndex((c) => c.description.toLowerCase() === item.description.trim().toLowerCase());
            const entry = { description: item.description.trim(), quantity: item.quantity, unit: item.unit, price: item.price, discount: item.discount, taxRate: item.taxRate };
            if (existingIdx >= 0) catalog[existingIdx] = entry;
            else catalog.unshift(entry);
            writeJson(KEY_CATALOG, catalog);
            paintSavedItemsPicker();
            toast('Saved item for reuse');
          }, { size: 'sm', icon: 'bookmark', title: 'Save item for reuse', 'aria-label': `Save item ${idx + 1} for reuse` }),
          button('', () => {
            if (doc.items.length <= 1) return;
            doc.items.splice(idx, 1);
            paintItems(); schedulePreview();
          }, { size: 'sm', icon: 'trash', title: 'Remove item', 'aria-label': `Remove item ${idx + 1}`, disabled: doc.items.length <= 1 }),
        );

        return el('div', { class: 'inv-item-card' },
          el('div', { class: 'inv-item-top' }, descIn, acts),
          el('div', { class: `inv-item-nums${doc.perLineMode ? ' is-extended' : ''}` }, ...fieldsRow),
        );
      }));
    }

    // ---- Inspector Controls ----
    const invNumIn = textInput(doc.invoiceNumber, {
      'aria-label': 'Invoice number',
      onInput: () => { doc.invoiceNumber = invNumIn.value; schedulePreview(); },
    });
    const issueDateIn = el('input', {
      class: 'input', type: 'date', value: doc.issueDate, 'aria-label': 'Invoice date',
      onInput: () => {
        doc.issueDate = issueDateIn.value;
        if (doc.paymentTerms !== 'custom') {
          const nextDue = computeDueDate(doc.issueDate, doc.paymentTerms);
          if (nextDue) { doc.dueDate = nextDue; dueDateIn.value = nextDue; }
        }
        schedulePreview();
      },
    });
    const dueDateIn = el('input', {
      class: 'input', type: 'date', value: doc.dueDate, 'aria-label': 'Due date',
      onInput: () => {
        doc.dueDate = dueDateIn.value;
        doc.paymentTerms = 'custom';
        termsSelect.value = 'custom';
        schedulePreview();
      },
    });
    const termsSelect = select(
      PAYMENT_TERMS.map((t) => [t.id, t.label]),
      doc.paymentTerms,
      (v) => {
        doc.paymentTerms = v;
        if (v !== 'custom') {
          const nextDue = computeDueDate(doc.issueDate, v);
          if (nextDue) { doc.dueDate = nextDue; dueDateIn.value = nextDue; }
        }
        schedulePreview();
      },
      { 'aria-label': 'Payment terms' },
    );
    const poIn = textInput(doc.poNumber, {
      placeholder: 'Optional', 'aria-label': 'Reference or PO number',
      onInput: () => { doc.poNumber = poIn.value; schedulePreview(); },
    });

    const currencySelect = el('select', {
      class: 'select', 'aria-label': 'Currency',
      onChange: () => {
        doc.currency = currencySelect.value;
        paintItems();
        paintSavedItemsPicker();
        schedulePreview();
      },
    },
      el('optgroup', { label: 'Popular' },
        POPULAR_CURRENCIES.map(([code, name]) => el('option', { value: code, selected: code === doc.currency }, `${code} · ${name}`))),
      el('optgroup', { label: 'All currencies' },
        OTHER_CURRENCIES.map(([code, name]) => el('option', { value: code, selected: code === doc.currency }, `${code} · ${name}`))),
    );

    const localeSelect = select(
      NUMBER_LOCALES.map((l) => [l.id, l.label]),
      doc.locale,
      (v) => { doc.locale = v; paintItems(); paintSavedItemsPicker(); schedulePreview(); },
      { 'aria-label': 'Number and date format' },
    );

    const statusSelect = select(
      STATUS_STAMPS.map((s) => [s.id, s.label]),
      doc.status,
      (v) => { doc.status = v; schedulePreview(); },
      { 'aria-label': 'Status stamp' },
    );

    const paperSeg = segField('Paper', segmented('inv-paper', [['letter', 'Letter'], ['a4', 'A4']], doc.paper, (v) => {
      doc.paper = v;
      schedulePreview();
    }));

    const templateSeg = segField('Template', segmented('inv-template', [['classic', 'Classic'], ['modern', 'Modern'], ['minimal', 'Minimal']], doc.template, (v) => {
      doc.template = v;
      schedulePreview();
    }));

    const accentPicker = el('input', {
      type: 'color', class: 'inv-color-swatch', value: doc.accentColor, 'aria-label': 'Accent color picker',
      onInput: () => {
        doc.accentColor = accentPicker.value.toUpperCase();
        accentHexIn.value = doc.accentColor;
        schedulePreview();
      },
    });
    const accentHexIn = textInput(doc.accentColor, {
      'aria-label': 'Accent color hex',
      onInput: () => {
        const clean = accentHexIn.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
          doc.accentColor = clean.toUpperCase();
          accentPicker.value = doc.accentColor;
          schedulePreview();
        }
      },
    });

    const logoPreviewHost = el('div', { class: 'inv-thumb-row' });
    function paintLogoPreview() {
      if (!doc.logoDataUrl) {
        logoPreviewHost.replaceChildren();
        return;
      }
      logoPreviewHost.replaceChildren(
        el('img', { src: doc.logoDataUrl, alt: 'Uploaded company logo preview', class: 'inv-thumb-img', width: '96', height: '38' }),
        button('Remove', () => { doc.logoDataUrl = ''; paintLogoPreview(); schedulePreview(); }, { size: 'sm', icon: 'trash' }),
      );
    }

    // From & Bill To
    const fromNameIn = textInput(doc.fromName, { 'aria-label': 'Sender name', onInput: () => { doc.fromName = fromNameIn.value; schedulePreview(); } });
    const fromDetailsIn = textarea({ value: doc.fromDetails, rows: 3, 'aria-label': 'Sender address and contact', onInput: () => { doc.fromDetails = fromDetailsIn.value; schedulePreview(); } });
    const fromTaxIdIn = textInput(doc.fromTaxId, { placeholder: 'NPWP, GSTIN, VAT, EIN...', 'aria-label': 'Sender Tax ID', onInput: () => { doc.fromTaxId = fromTaxIdIn.value; schedulePreview(); } });

    const savedClientHost = el('div');
    const toNameIn = textInput(doc.toName, { 'aria-label': 'Client name', onInput: () => { doc.toName = toNameIn.value; schedulePreview(); } });
    const toDetailsIn = textarea({ value: doc.toDetails, rows: 3, 'aria-label': 'Client address and contact', onInput: () => { doc.toDetails = toDetailsIn.value; schedulePreview(); } });
    const toTaxIdIn = textInput(doc.toTaxId, { placeholder: 'NPWP, GSTIN, VAT, EIN...', 'aria-label': 'Client Tax ID', onInput: () => { doc.toTaxId = toTaxIdIn.value; schedulePreview(); } });

    function paintSavedClients() {
      if (!clients.length) {
        savedClientHost.replaceChildren();
        return;
      }
      const opts = [['', `Choose a saved client (${clients.length})...`], ...clients.map((c, i) => [String(i), c.name])];
      const sel = select(opts, '', (val) => {
        const picked = clients[Number(val)];
        if (!picked) return;
        doc.toName = picked.name || '';
        doc.toDetails = picked.details || '';
        doc.toTaxId = picked.taxId || '';
        toNameIn.value = doc.toName;
        toDetailsIn.value = doc.toDetails;
        toTaxIdIn.value = doc.toTaxId;
        schedulePreview();
        toast(`Loaded client ${picked.name}`);
      }, { 'aria-label': 'Saved clients' });
      savedClientHost.replaceChildren(field('Saved clients', sel));
    }

    // Tax & Discount
    const taxesHost = el('div', { class: 'stack', style: 'gap:8px;' });
    function paintTaxes() {
      taxesHost.replaceChildren(...doc.taxes.map((t, idx) => {
        const nameIn = textInput(t.name, {
          placeholder: `Tax ${idx + 1}`, 'aria-label': `Tax ${idx + 1} name`,
          onInput: () => { t.name = nameIn.value; schedulePreview(); },
        });
        const rateIn = numberInput(t.rate, {
          min: 0, max: 100, step: 'any', 'aria-label': `Tax ${idx + 1} rate percent`,
          onInput: () => { t.rate = Math.max(0, Number(rateIn.value) || 0); schedulePreview(); },
        });
        return el('div', { class: 'inv-tax-row' },
          el('label', { class: 'inv-mini-field' }, el('span', null, `Tax ${idx + 1} name`), nameIn),
          el('label', { class: 'inv-mini-field inv-mini-field--rate' }, el('span', null, 'Rate %'), rateIn),
          button('', () => {
            doc.taxes.splice(idx, 1);
            paintTaxes();
            schedulePreview();
          }, { size: 'sm', icon: 'trash', title: `Remove tax ${idx + 1}`, 'aria-label': `Remove tax ${idx + 1}` }),
        );
      }));
    }

    const taxPresetSelect = select(
      TAX_PRESETS.map((p) => [p.id, p.label]),
      '',
      (id) => {
        const hit = TAX_PRESETS.find((p) => p.id === id);
        if (!hit || hit.taxes === null) return;
        doc.taxes = hit.taxes.map((t, i) => ({ id: `tp_${i}_${Date.now().toString(36)}`, name: t.name, rate: t.rate }));
        taxPresetSelect.value = '';
        paintTaxes();
        schedulePreview();
      },
      { 'aria-label': 'Tax preset' },
    );

    const inclusiveChk = checkbox('Prices include tax', doc.pricesIncludeTax, (v) => {
      doc.pricesIncludeTax = v;
      schedulePreview();
    });

    const discountIn = numberInput(doc.discount, {
      min: 0, step: 'any', 'aria-label': 'Discount value',
      onInput: () => { doc.discount = Math.max(0, Number(discountIn.value) || 0); schedulePreview(); },
    });
    const discountTypeSeg = segField('Discount type', segmented('inv-disc-type', [['percent', '%'], ['amount', 'Amount']], doc.discountType, (v) => {
      doc.discountType = v;
      schedulePreview();
    }));
    const shippingIn = numberInput(doc.shipping, {
      min: 0, step: 'any', 'aria-label': 'Shipping cost',
      onInput: () => { doc.shipping = Math.max(0, Number(shippingIn.value) || 0); schedulePreview(); },
    });
    const paidIn = numberInput(doc.amountPaid, {
      min: 0, step: 'any', 'aria-label': 'Amount paid',
      onInput: () => { doc.amountPaid = Math.max(0, Number(paidIn.value) || 0); schedulePreview(); },
    });

    // Payment & QR
    const paymentDetailsIn = textarea({
      value: doc.paymentDetails, rows: 3, placeholder: 'Bank transfer, VA, IBAN, SWIFT...',
      'aria-label': 'Payment details',
      onInput: () => { doc.paymentDetails = paymentDetailsIn.value; schedulePreview(); },
    });
    const qrInputHost = el('div');
    function paintQrInput() {
      if (doc.qrMode === 'upi') {
        const upiIn = textInput(doc.upiId, {
          placeholder: 'name@bank', 'aria-label': 'UPI ID',
          onInput: () => { doc.upiId = upiIn.value; schedulePreview(); },
        });
        qrInputHost.replaceChildren(field('UPI ID (INR deep link)', upiIn));
      } else if (doc.qrMode === 'paylink') {
        const linkIn = textInput(doc.payLink, {
          placeholder: 'https://paypal.me/you', 'aria-label': 'Payment link URL',
          onInput: () => { doc.payLink = linkIn.value; schedulePreview(); },
        });
        qrInputHost.replaceChildren(field('Payment link (https://...)', linkIn));
      } else if (doc.qrMode === 'qris') {
        const qrisIn = textarea({
          value: doc.qrisPayload, rows: 2, placeholder: 'Paste EMVCo QRIS string or custom QR payload...',
          'aria-label': 'QRIS payload string',
          onInput: () => { doc.qrisPayload = qrisIn.value; schedulePreview(); },
        });
        qrInputHost.replaceChildren(field('QRIS / custom QR payload', qrisIn));
      } else {
        qrInputHost.replaceChildren();
      }
    }
    const qrModeSeg = segField('Payment QR code', segmented('inv-qr-mode', [
      ['none', 'None'], ['paylink', 'Pay link'], ['upi', 'UPI'], ['qris', 'QRIS'],
    ], doc.qrMode, (v) => {
      doc.qrMode = v;
      paintQrInput();
      schedulePreview();
    }));

    // More fields (custom metadata, per-line toggle, words toggle)
    const customFieldsHost = el('div', { class: 'stack', style: 'gap:8px;' });
    function paintCustomFields() {
      customFieldsHost.replaceChildren(...doc.customFields.map((cf, idx) => {
        const lblIn = textInput(cf.label, {
          placeholder: `Field ${idx + 1}`, 'aria-label': `Custom field ${idx + 1} label`,
          onInput: () => { cf.label = lblIn.value; schedulePreview(); },
        });
        const valIn = textInput(cf.value, {
          placeholder: 'Value', 'aria-label': `Custom field ${idx + 1} value`,
          onInput: () => { cf.value = valIn.value; schedulePreview(); },
        });
        return el('div', { class: 'inv-cf-row' },
          lblIn,
          valIn,
          button('', () => {
            doc.customFields.splice(idx, 1);
            paintCustomFields();
            schedulePreview();
          }, { size: 'sm', icon: 'trash', title: `Remove field ${idx + 1}`, 'aria-label': `Remove field ${idx + 1}` }),
        );
      }));
    }

    const perLineChk = checkbox('Per-line unit, discount and tax', doc.perLineMode, (v) => {
      doc.perLineMode = v;
      paintItems();
      schedulePreview();
    });
    const showWordsChk = checkbox('Show total in words', doc.showWords, (v) => {
      doc.showWords = v;
      schedulePreview();
    });

    // Signature controls + accessible <dialog>
    const signerIn = textInput(doc.signerName, {
      placeholder: 'Shown under the signature', 'aria-label': 'Signer name',
      onInput: () => { doc.signerName = signerIn.value; schedulePreview(); },
    });
    const sigPreviewHost = el('div', { class: 'inv-thumb-row' });
    function paintSigPreview() {
      if (!doc.signatureDataUrl) {
        sigPreviewHost.replaceChildren();
        return;
      }
      sigPreviewHost.replaceChildren(
        el('img', { src: doc.signatureDataUrl, alt: 'Placed signature preview', class: 'inv-thumb-img', width: '110', height: '38' }),
        button('Remove', () => { doc.signatureDataUrl = ''; paintSigPreview(); schedulePreview(); }, { size: 'sm', icon: 'trash' }),
      );
    }

    // Build Signature Modal Dialog
    let sigMode = 'draw';
    let sigInk = '#1A2B6D';
    let sigDrawing = false;
    let sigHasInk = false;
    const sigCanvas = el('canvas', { class: 'inv-sig-canvas', width: '520', height: '170', 'aria-label': 'Signature drawing canvas' });
    const sigCtx = sigCanvas.getContext('2d');
    const sigInkPicker = el('input', {
      type: 'color', class: 'inv-color-swatch', value: sigInk, 'aria-label': 'Signature ink color',
      onInput: () => {
        sigInk = sigInkPicker.value.toUpperCase();
        sigInkHex.value = sigInk;
        if (sigMode === 'type') renderTypedSig();
      },
    });
    const sigInkHex = textInput(sigInk, {
      'aria-label': 'Signature ink hex',
      onInput: () => {
        if (/^#[0-9a-fA-F]{6}$/.test(sigInkHex.value.trim())) {
          sigInk = sigInkHex.value.trim().toUpperCase();
          sigInkPicker.value = sigInk;
          if (sigMode === 'type') renderTypedSig();
        }
      },
    });
    const sigTypeIn = textInput('', {
      placeholder: 'Type your signature name...', 'aria-label': 'Typed signature text',
      onInput: () => renderTypedSig(),
    });
    const sigTypeWrap = el('div', { hidden: true }, field('Type your name', sigTypeIn));

    function clearSigCanvas() {
      sigCtx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
      sigHasInk = false;
    }

    function renderTypedSig() {
      clearSigCanvas();
      const txt = sigTypeIn.value.trim();
      if (!txt) return;
      sigCtx.fillStyle = sigInk;
      sigCtx.font = 'italic 56px "Brush Script MT", "Segoe Script", Georgia, serif';
      sigCtx.textAlign = 'center';
      sigCtx.textBaseline = 'middle';
      sigCtx.fillText(txt, sigCanvas.width / 2, sigCanvas.height / 2 + 4, sigCanvas.width - 36);
      sigHasInk = true;
    }

    const sigPoint = (e) => {
      const r = sigCanvas.getBoundingClientRect();
      return [
        ((e.clientX - r.left) / r.width) * sigCanvas.width,
        ((e.clientY - r.top) / r.height) * sigCanvas.height,
      ];
    };
    sigCanvas.addEventListener('pointerdown', (e) => {
      if (sigMode !== 'draw') return;
      sigDrawing = true;
      sigHasInk = true;
      sigCanvas.setPointerCapture(e.pointerId);
      const [x, y] = sigPoint(e);
      sigCtx.strokeStyle = sigInk;
      sigCtx.lineWidth = 3.2;
      sigCtx.lineCap = 'round';
      sigCtx.lineJoin = 'round';
      sigCtx.beginPath();
      sigCtx.moveTo(x, y);
    });
    sigCanvas.addEventListener('pointermove', (e) => {
      if (!sigDrawing || sigMode !== 'draw') return;
      const [x, y] = sigPoint(e);
      sigCtx.lineTo(x, y);
      sigCtx.stroke();
    });
    sigCanvas.addEventListener('pointerup', () => { sigDrawing = false; });
    sigCanvas.addEventListener('pointercancel', () => { sigDrawing = false; });

    const sigModeSeg = segmented('inv-sig-mode', [['draw', 'Draw'], ['type', 'Type']], 'draw', (v) => {
      sigMode = v;
      sigTypeWrap.hidden = v !== 'type';
      clearSigCanvas();
      if (v === 'type') {
        if (!sigTypeIn.value && doc.signerName) sigTypeIn.value = doc.signerName;
        renderTypedSig();
      }
    });

    const sigDialog = el('dialog', { class: 'inv-sig-dialog', 'aria-labelledby': 'inv-sig-title' },
      el('div', { class: 'inv-sig-head' },
        el('h3', { id: 'inv-sig-title' }, 'Add signature'),
        button('', () => sigDialog.close(), { size: 'sm', icon: 'close', 'aria-label': 'Close signature dialog' }),
      ),
      el('div', { class: 'inv-sig-controls' },
        sigModeSeg,
        el('div', { class: 'inv-color-row' }, sigInkPicker, sigInkHex),
      ),
      sigTypeWrap,
      el('div', { class: 'inv-sig-stage' }, sigCanvas),
      el('p', { class: 'muted', style: 'font-size:12px;margin:0;' }, 'Places an image of your signature on the invoice. This is not a cryptographic digital signature.'),
      el('div', { class: 'inv-sig-foot' },
        button('Clear', () => { clearSigCanvas(); if (sigMode === 'type') sigTypeIn.value = ''; }, { size: 'sm', icon: 'eraser' }),
        el('div', { class: 'row', style: 'gap:8px;' },
          button('Cancel', () => sigDialog.close(), { size: 'sm' }),
          button('Place signature', () => {
            if (!sigHasInk) {
              toast('Draw or type a signature first.', 'error');
              return;
            }
            doc.signatureDataUrl = sigCanvas.toDataURL('image/png');
            if (sigMode === 'type' && sigTypeIn.value.trim() && !doc.signerName) {
              doc.signerName = sigTypeIn.value.trim();
              signerIn.value = doc.signerName;
            }
            paintSigPreview();
            schedulePreview();
            sigDialog.close();
            toast('Signature placed');
          }, { variant: 'primary', size: 'sm' }),
        ),
      ),
    );

    // Notes & Terms
    const notesIn = textarea({ value: doc.notes, rows: 2, 'aria-label': 'Notes', onInput: () => { doc.notes = notesIn.value; schedulePreview(); } });
    const termsIn = textarea({ value: doc.terms, rows: 2, 'aria-label': 'Terms', onInput: () => { doc.terms = termsIn.value; schedulePreview(); } });

    // Saved Invoices Library
    const savedCountBadge = el('span', null, `Saved invoices (${library.length})`);
    const libraryHost = el('div', { class: 'inv-lib-list' });

    function saveCurrentInvoice() {
      const copy = normalizeInvoice(JSON.parse(JSON.stringify(doc)));
      const idx = library.findIndex((x) => x.id === copy.id || (copy.invoiceNumber && x.invoiceNumber === copy.invoiceNumber));
      if (idx >= 0) library[idx] = copy;
      else library.unshift(copy);
      writeJson(KEY_LIBRARY, library);
      paintLibrary();
      toast(`Saved ${copy.invoiceNumber}`);
    }

    function paintLibrary() {
      savedCountBadge.textContent = `Saved invoices (${library.length})`;
      if (!library.length) {
        libraryHost.replaceChildren(
          el('p', { class: 'inv-empty' }, 'No saved invoices yet. Click Save to keep a copy in this browser.'),
        );
        return;
      }
      libraryHost.replaceChildren(...library.map((inv, idx) => {
        const calc = calculateInvoice(inv);
        return el('div', { class: 'inv-lib-row' },
          el('div', { class: 'inv-lib-info' },
            el('strong', null, inv.invoiceNumber || 'Untitled'),
            el('span', { class: 'muted' }, `${inv.toName || 'No client'} · ${formatMoney(calc.total, inv.currency, inv.locale)}`),
          ),
          el('div', { class: 'inv-lib-acts' },
            button('', () => {
              applyDoc(inv);
              closeMobileSheet();
              toast(`Opened ${inv.invoiceNumber}`);
            }, { size: 'sm', icon: 'folder', title: 'Open invoice', 'aria-label': `Open ${inv.invoiceNumber}` }),
            button('', () => {
              const dup = normalizeInvoice(JSON.parse(JSON.stringify(inv)));
              dup.id = `inv_${Date.now().toString(36)}`;
              dup.invoiceNumber = incrementInvoiceNumber(inv.invoiceNumber);
              applyDoc(dup);
              closeMobileSheet();
              toast(`Duplicated as ${dup.invoiceNumber}`);
            }, { size: 'sm', icon: 'copy', title: 'Duplicate invoice', 'aria-label': `Duplicate ${inv.invoiceNumber}` }),
            button('', () => {
              library.splice(idx, 1);
              writeJson(KEY_LIBRARY, library);
              paintLibrary();
              toast('Deleted saved invoice');
            }, { size: 'sm', icon: 'trash', title: 'Delete invoice', 'aria-label': `Delete ${inv.invoiceNumber}` }),
          ),
        );
      }));
    }

    function applyDoc(nextRaw) {
      doc = normalizeInvoice(JSON.parse(JSON.stringify(nextRaw)));
      invNumIn.value = doc.invoiceNumber;
      issueDateIn.value = doc.issueDate;
      dueDateIn.value = doc.dueDate;
      termsSelect.value = doc.paymentTerms;
      poIn.value = doc.poNumber;
      currencySelect.value = doc.currency;
      localeSelect.value = doc.locale;
      statusSelect.value = doc.status;
      setSegmentedValue(paperSeg, doc.paper);
      setSegmentedValue(templateSeg, doc.template);
      accentPicker.value = doc.accentColor;
      accentHexIn.value = doc.accentColor;
      fromNameIn.value = doc.fromName;
      fromDetailsIn.value = doc.fromDetails;
      fromTaxIdIn.value = doc.fromTaxId;
      toNameIn.value = doc.toName;
      toDetailsIn.value = doc.toDetails;
      toTaxIdIn.value = doc.toTaxId;
      qtyColInput.value = doc.qtyLabel;
      setCheckboxValue(inclusiveChk, doc.pricesIncludeTax);
      discountIn.value = String(doc.discount);
      setSegmentedValue(discountTypeSeg, doc.discountType);
      shippingIn.value = String(doc.shipping);
      paidIn.value = String(doc.amountPaid);
      paymentDetailsIn.value = doc.paymentDetails;
      setSegmentedValue(qrModeSeg, doc.qrMode);
      setCheckboxValue(perLineChk, doc.perLineMode);
      setCheckboxValue(showWordsChk, doc.showWords);
      signerIn.value = doc.signerName;
      notesIn.value = doc.notes;
      termsIn.value = doc.terms;

      paintLogoPreview();
      paintSigPreview();
      paintTaxes();
      paintQrInput();
      paintCustomFields();
      paintSavedClients();
      paintSavedItemsPicker();
      paintItems();
      schedulePreview();
    }

    async function handleRestoreFile(file) {
      try {
        const res = parseBackupPayload(await file.text());
        if (res.kind === 'bundle') {
          if (res.library.length) { library = res.library; writeJson(KEY_LIBRARY, library); }
          if (res.clients.length) { clients = res.clients; writeJson(KEY_CLIENTS, clients); }
          if (res.catalog.length) { catalog = res.catalog; writeJson(KEY_CATALOG, catalog); }
          paintLibrary();
          paintSavedClients();
          paintSavedItemsPicker();
          if (res.library[0]) applyDoc(res.library[0]);
          toast(`Restored ${res.library.length} invoice(s) and ${res.clients.length} client(s)`);
        } else {
          applyDoc(res.invoice);
          toast(`Loaded draft ${res.invoice.invoiceNumber}`);
        }
      } catch (err) {
        toast(err.message || 'Could not parse that JSON file.', 'error');
      }
    }

    async function exportPdf(btn) {
      await busy(btn, async () => {
        try {
          const pdfLib = await getPdfLib();
          const totals = calculateInvoice(doc);
          const { qrMatrix } = buildQrArtifacts(totals);
          const bytes = await buildInvoicePdfBytes(doc, totals, { pdfLib, qrMatrix });
          const blob = new Blob([bytes], { type: 'application/pdf' });
          const fname = `${(doc.invoiceNumber || 'invoice').replace(/[^\w.-]+/g, '_')}.pdf`;
          download(blob, fname);
          toast(`Downloaded ${fname}`);
        } catch (err) {
          toast(`PDF export failed: ${err.message}`, 'error');
        }
      });
    }

    function printDocument() {
      const totals = calculateInvoice(doc);
      const { qrSvg } = buildQrArtifacts(totals);
      previewFrame.srcdoc = renderInvoiceDocumentHtml(doc, totals, { qrSvg });
      previewFrame.addEventListener('load', () => {
        try {
          previewFrame.contentWindow?.focus();
          previewFrame.contentWindow?.print();
        } catch {
          window.print();
        }
      }, { once: true });
    }

    function startNewInvoice() {
      const fresh = createDefaultInvoice();
      // Preserve branding, sender info, template, accent, currency, locale & increment invoice number
      fresh.invoiceNumber = incrementInvoiceNumber(doc.invoiceNumber);
      fresh.currency = doc.currency;
      fresh.locale = doc.locale;
      fresh.paper = doc.paper;
      fresh.template = doc.template;
      fresh.accentColor = doc.accentColor;
      fresh.logoDataUrl = doc.logoDataUrl;
      fresh.fromName = doc.fromName;
      fresh.fromDetails = doc.fromDetails;
      fresh.fromTaxId = doc.fromTaxId;
      fresh.paymentDetails = doc.paymentDetails;
      fresh.signerName = doc.signerName;
      fresh.signatureDataUrl = doc.signatureDataUrl;
      fresh.taxes = doc.taxes.map((t) => ({ ...t }));
      applyDoc(fresh);
      toast(`Started ${fresh.invoiceNumber}`);
    }

    // ---- Top Studio Toolbar ----
    const pdfBtn = button('PDF', () => exportPdf(pdfBtn), { variant: 'primary', size: 'sm', icon: 'download' });
    const topBar = el('div', { class: 'studio__bar inv-topbar' },
      docBadge,
      el('div', { class: 'inv-topbar__acts' },
        button('New', startNewInvoice, { size: 'sm', icon: 'plus' }),
        button('Save', saveCurrentInvoice, { size: 'sm', icon: 'bookmark' }),
        button('Print', printDocument, { size: 'sm', icon: 'printer' }),
        pdfBtn,
      ),
    );

    // ---- Left Column: Line Items + Live Preview ----
    const lineItemsCard = el('section', { class: 'inv-card' },
      el('div', { class: 'inv-card-head' },
        el('h2', { class: 'inv-card-title' }, 'Line items'),
        el('label', { class: 'inv-qty-col-wrap' }, el('span', null, 'Quantity column'), qtyColInput),
      ),
      itemsHost,
      el('div', { class: 'inv-items-foot' },
        button('Add item', () => {
          doc.items.push({ id: `i_${Date.now().toString(36)}`, description: '', quantity: 1, unit: 'pcs', price: 0, discount: 0, taxRate: '' });
          paintItems();
          schedulePreview();
        }, { size: 'sm', icon: 'plus' }),
        savedItemSelectWrap,
      ),
      summaryHost,
      el('p', { class: 'inv-disclaimer' }, 'Please check every amount, tax rate, and detail before sending. All calculations run locally in this browser.'),
    );

    const previewCard = el('section', { class: 'inv-card inv-preview-card' },
      el('div', { class: 'inv-card-head' },
        el('div', { class: 'row', style: 'gap:8px;' },
          el('h2', { class: 'inv-card-title' }, 'Preview'),
          previewMeta,
        ),
        button('Print preview', printDocument, { size: 'sm', icon: 'printer' }),
      ),
      el('div', { class: 'inv-paper-stage' }, previewFrame),
    );

    const mainCol = el('div', { class: 'inv-main' }, lineItemsCard, previewCard);

    // ---- Right Column: Inspector Sidebar / Mobile Sheet ----
    const closeSheetBtn = button('', () => closeMobileSheet(true), { size: 'sm', icon: 'close', 'aria-label': 'Close invoice settings' });
    const inspectorBackdrop = el('div', { class: 'inv-sheet-backdrop', hidden: true, onClick: () => closeMobileSheet(true) });

    const inspector = el('aside', { class: 'inv-inspector', 'aria-label': 'Invoice settings' },
      el('div', { class: 'inv-sheet-head' },
        el('span', { class: 'inv-sheet-handle', 'aria-hidden': 'true' }),
        el('div', { class: 'inv-sheet-head-row' },
          el('h2', { class: 'inv-sheet-title' }, 'Invoice settings'),
          closeSheetBtn,
        ),
      ),
      el('div', { class: 'inv-inspector-body' },
        // Document
        el('section', { class: 'inv-sec' },
          el('h3', { class: 'inv-sec-h' }, 'Document'),
          field('Invoice no.', invNumIn),
          el('div', { class: 'inv-two-col' }, field('Date', issueDateIn), field('Due date', dueDateIn)),
          field('Payment terms', termsSelect),
          field('Reference / PO no.', poIn),
          field('Currency', currencySelect),
          field('Number & date format', localeSelect),
          field('Status stamp', statusSelect),
          paperSeg,
        ),

        // Look
        el('details', { class: 'inv-acc', open: true },
          el('summary', { class: 'inv-acc-sum' }, el('span', null, 'Look'), icon('chevronDown', 16)),
          el('div', { class: 'inv-acc-body' },
            templateSeg,
            field('Accent color', el('div', { class: 'inv-color-row' }, accentPicker, accentHexIn)),
            el('div', { class: 'stack', style: 'gap:8px;' },
              button('Add logo', async () => {
                const [file] = await pickFiles({ accept: 'image/*' });
                if (!file) return;
                try {
                  doc.logoDataUrl = await fileToNormalizedPngDataUrl(file, 720, 240);
                  paintLogoPreview();
                  schedulePreview();
                  toast('Logo added');
                } catch {
                  toast('Could not load that image file.', 'error');
                }
              }, { size: 'sm', icon: 'image' }),
              logoPreviewHost,
            ),
          ),
        ),

        // From
        el('section', { class: 'inv-sec' },
          el('h3', { class: 'inv-sec-h' }, 'From'),
          field('Name', fromNameIn),
          field('Address & contact', fromDetailsIn),
          field('Tax ID (NPWP, GSTIN, VAT, EIN...)', fromTaxIdIn),
        ),

        // Bill to
        el('section', { class: 'inv-sec' },
          el('h3', { class: 'inv-sec-h' }, 'Bill to'),
          savedClientHost,
          field('Name', toNameIn),
          field('Address & contact', toDetailsIn),
          field('Tax ID (NPWP, GSTIN, VAT, EIN...)', toTaxIdIn),
          button('Save client', () => {
            const name = doc.toName.trim();
            if (!name) { toast('Enter a client name first.', 'error'); return; }
            const idx = clients.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
            const entry = { name, details: doc.toDetails, taxId: doc.toTaxId };
            if (idx >= 0) clients[idx] = entry;
            else clients.unshift(entry);
            writeJson(KEY_CLIENTS, clients);
            paintSavedClients();
            toast(`Saved client ${name}`);
          }, { size: 'sm', icon: 'bookmark' }),
        ),

        // Tax & discount
        el('section', { class: 'inv-sec' },
          el('h3', { class: 'inv-sec-h' }, 'Tax & discount'),
          field('Tax preset', taxPresetSelect),
          taxesHost,
          button('Add tax', () => {
            doc.taxes.push({ id: `t_${Date.now().toString(36)}`, name: `Tax ${doc.taxes.length + 1}`, rate: 0 });
            paintTaxes();
            schedulePreview();
          }, { size: 'sm', icon: 'plus' }),
          inclusiveChk,
          el('div', { class: 'inv-two-col' }, field('Discount', discountIn), discountTypeSeg),
          el('div', { class: 'inv-two-col' }, field('Shipping', shippingIn), field('Amount paid', paidIn)),
        ),

        // Payment
        el('details', { class: 'inv-acc', open: true },
          el('summary', { class: 'inv-acc-sum' }, el('span', null, 'Payment'), icon('chevronDown', 16)),
          el('div', { class: 'inv-acc-body' },
            field('Payment details (bank, VA, IBAN, SWIFT...)', paymentDetailsIn),
            qrModeSeg,
            qrInputHost,
          ),
        ),

        // More fields
        el('details', { class: 'inv-acc' },
          el('summary', { class: 'inv-acc-sum' }, el('span', null, 'More fields'), icon('chevronDown', 16)),
          el('div', { class: 'inv-acc-body' },
            customFieldsHost,
            button('Add field', () => {
              doc.customFields.push({ id: `f_${Date.now().toString(36)}`, label: '', value: '' });
              paintCustomFields();
            }, { size: 'sm', icon: 'plus' }),
            perLineChk,
            showWordsChk,
          ),
        ),

        // Signature
        el('details', { class: 'inv-acc' },
          el('summary', { class: 'inv-acc-sum' }, el('span', null, 'Signature'), icon('chevronDown', 16)),
          el('div', { class: 'inv-acc-body' },
            field('Signer name', signerIn, 'With only a name, it renders in cursive script.'),
            el('div', { class: 'row', style: 'gap:8px;' },
              button('Draw', () => {
                clearSigCanvas();
                sigMode = 'draw';
                setSegmentedValue(sigModeSeg, 'draw');
                sigTypeWrap.hidden = true;
                sigDialog.showModal();
              }, { size: 'sm', icon: 'pen' }),
              button('Upload', async () => {
                const [file] = await pickFiles({ accept: 'image/*' });
                if (!file) return;
                try {
                  doc.signatureDataUrl = await fileToNormalizedPngDataUrl(file, 520, 170);
                  paintSigPreview();
                  schedulePreview();
                  toast('Signature image uploaded');
                } catch {
                  toast('Could not load signature image.', 'error');
                }
              }, { size: 'sm', icon: 'upload' }),
            ),
            sigPreviewHost,
          ),
        ),

        // Notes
        el('section', { class: 'inv-sec' },
          el('h3', { class: 'inv-sec-h' }, 'Notes'),
          field('Notes', notesIn),
          field('Terms', termsIn),
        ),

        // Saved invoices
        el('details', { class: 'inv-acc' },
          el('summary', { class: 'inv-acc-sum' }, savedCountBadge, icon('chevronDown', 16)),
          el('div', { class: 'inv-acc-body' },
            el('div', { class: 'inv-lib-toolbar' },
              button('Save this one', saveCurrentInvoice, { size: 'sm', icon: 'bookmark' }),
              button('CSV', () => {
                const list = library.length ? library : [doc];
                downloadText(invoicesToCsv(list), 'getthetools-invoices.csv', 'text/csv;charset=utf-8');
                toast('Exported CSV');
              }, { size: 'sm', icon: 'fileText' }),
              button('Backup', () => {
                const payload = {
                  app: 'getthetools-invoices',
                  version: 2,
                  exportedAt: new Date().toISOString(),
                  library: library.length ? library : [doc],
                  clients,
                  catalog,
                };
                downloadText(JSON.stringify(payload, null, 2), 'getthetools-invoice-backup.json', 'application/json');
                toast('Downloaded JSON backup');
              }, { size: 'sm', icon: 'download' }),
              button('Restore', async () => {
                const [file] = await pickFiles({ accept: '.json,application/json' });
                if (file) await handleRestoreFile(file);
              }, { size: 'sm', icon: 'upload' }),
            ),
            libraryHost,
            el('p', { class: 'muted', style: 'font-size:11.5px;margin:0;' }, 'Saved in this browser only. Use Backup to keep a copy or move to another device.'),
          ),
        ),
      ),
    );

    // Mobile sheet behavior
    const openSheetBtn = button('Invoice settings', () => openMobileSheet(openSheetBtn), { size: 'sm', icon: 'sliders' });
    const mobilePdfBtn = button('PDF', () => exportPdf(mobilePdfBtn), { variant: 'primary', size: 'sm', icon: 'download' });
    const mobileBar = el('div', { class: 'inv-mobile-bar' }, openSheetBtn, mobilePdfBtn);

    function openMobileSheet(trigger) {
      mobileSheetOpen = true;
      lastSheetTrigger = trigger || null;
      inspector.classList.add('is-sheet-open');
      inspector.setAttribute('aria-modal', 'true');
      inspectorBackdrop.hidden = false;
      closeSheetBtn.focus();
    }

    function closeMobileSheet(restoreFocus = false) {
      if (!mobileSheetOpen) return;
      mobileSheetOpen = false;
      inspector.classList.remove('is-sheet-open');
      inspector.removeAttribute('aria-modal');
      inspectorBackdrop.hidden = true;
      if (restoreFocus && lastSheetTrigger) lastSheetTrigger.focus();
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && mobileSheetOpen && !sigDialog.open) {
        e.preventDefault();
        closeMobileSheet(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const statusBar = el('div', { class: 'inv-statusbar', role: 'status', 'aria-live': 'polite' },
      el('div', { class: 'inv-status__left' }, el('span', { class: 'local-dot', 'aria-hidden': 'true' }), statusLeft),
      el('span', { class: 'inv-status__right' }, 'Runs in this browser · nothing uploaded'),
    );

    const workspace = el('div', { class: 'inv-workspace' }, mainCol, inspectorBackdrop, inspector);
    const shell = el('div', { class: 'studio inv-studio' }, topBar, workspace, statusBar);
    root.replaceChildren(shell, mobileBar, sigDialog);

    // Initial paint
    paintLogoPreview();
    paintSigPreview();
    paintTaxes();
    paintQrInput();
    paintCustomFields();
    paintSavedClients();
    paintSavedItemsPicker();
    paintLibrary();
    paintItems();
    paintSummaryAndStatus();
    previewFrame.srcdoc = renderInvoiceDocumentHtml(doc, calculateInvoice(doc), buildQrArtifacts(calculateInvoice(doc)));

    if (ctx.files?.[0]) handleRestoreFile(ctx.files[0]);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (sigDialog.open) sigDialog.close();
    };
  },
};
