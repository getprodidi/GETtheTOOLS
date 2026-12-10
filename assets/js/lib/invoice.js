// Pure-JS invoice engine: calculations, multi-currency/locale formatting,
// amount-in-words (EN & ID), payment QR payloads, CSV/backup serialization,
// HTML paper templates (Classic, Modern, Minimal), and pdf-lib vector PDF export.

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const PAYMENT_TERMS = [
  { id: 'custom', label: 'Custom date', days: null },
  { id: 'receipt', label: 'Due on receipt', days: 0 },
  { id: 'net-7', label: 'Net 7', days: 7 },
  { id: 'net-14', label: 'Net 14', days: 14 },
  { id: 'net-15', label: 'Net 15', days: 15 },
  { id: 'net-30', label: 'Net 30', days: 30 },
  { id: 'net-45', label: 'Net 45', days: 45 },
  { id: 'net-60', label: 'Net 60', days: 60 },
  { id: 'net-90', label: 'Net 90', days: 90 },
];

export const STATUS_STAMPS = [
  { id: 'none', label: 'None', text: '', color: '' },
  { id: 'paid', label: 'Paid', text: 'PAID', color: '#15803d' },
  { id: 'unpaid', label: 'Unpaid', text: 'UNPAID', color: '#475569' },
  { id: 'partial', label: 'Partially paid', text: 'PARTIALLY PAID', color: '#b45309' },
  { id: 'overdue', label: 'Overdue', text: 'OVERDUE', color: '#b91c1c' },
];

export const TAX_PRESETS = [
  { id: '', label: 'Apply a preset...', taxes: null },
  { id: 'none', label: 'No tax', taxes: [] },
  { id: 'ppn-11', label: 'PPN 11% (Indonesia)', taxes: [{ name: 'PPN', rate: 11 }] },
  { id: 'ppn-12', label: 'PPN 12% (Indonesia)', taxes: [{ name: 'PPN', rate: 12 }] },
  { id: 'gst-18', label: 'GST 18% (CGST + SGST)', taxes: [{ name: 'CGST', rate: 9 }, { name: 'SGST', rate: 9 }] },
  { id: 'igst-18', label: 'IGST 18%', taxes: [{ name: 'IGST', rate: 18 }] },
  { id: 'vat-20', label: 'VAT 20%', taxes: [{ name: 'VAT', rate: 20 }] },
  { id: 'sst-8', label: 'SST 8%', taxes: [{ name: 'SST', rate: 8 }] },
  { id: 'sales-85', label: 'Sales tax 8.5%', taxes: [{ name: 'Tax', rate: 8.5 }] },
];

export const NUMBER_LOCALES = [
  { id: 'en-US', label: '1,234.56 · Dec 10, 2026 (US)' },
  { id: 'id-ID', label: '1.234,56 · 10 Des 2026 (Indonesia)' },
  { id: 'en-GB', label: '1,234.56 · 10 Dec 2026 (UK)' },
  { id: 'en-IN', label: '1,23,456.78 · 10 Dec 2026 (India)' },
  { id: 'de-DE', label: '1.234,56 · 10.12.2026 (Germany)' },
  { id: 'fr-FR', label: '1 234,56 · 10 dec. 2026 (France)' },
  { id: 'es-ES', label: '1234,56 · 10 dic 2026 (Spain)' },
  { id: 'pt-BR', label: '1.234,56 · 10 de dez. de 2026 (Brazil)' },
  { id: 'it-IT', label: '1.234,56 · 10 dic 2026 (Italy)' },
  { id: 'nl-NL', label: '1.234,56 · 10 dec 2026 (Netherlands)' },
  { id: 'de-CH', label: "1'234.56 · 10.12.2026 (Switzerland)" },
  { id: 'ja-JP', label: '1,234.56 · 2026/12/10 (Japan)' },
  { id: 'zh-CN', label: '1,234.56 · 2026/12/10 (China)' },
  { id: 'ar-AE', label: '1,234.56 · 10/12/2026 (UAE)' },
];

export const POPULAR_CURRENCIES = [
  ['USD', 'US Dollar', '$', 'US dollar', 'US dollars', 2],
  ['IDR', 'Indonesian Rupiah', 'Rp', 'rupiah', 'rupiah', 0],
  ['EUR', 'Euro', '€', 'euro', 'euros', 2],
  ['GBP', 'British Pound', '£', 'pound sterling', 'pounds sterling', 2],
  ['SGD', 'Singapore Dollar', 'S$', 'Singapore dollar', 'Singapore dollars', 2],
  ['MYR', 'Malaysian Ringgit', 'RM', 'ringgit', 'ringgit', 2],
  ['INR', 'Indian Rupee', '₹', 'Indian rupee', 'Indian rupees', 2],
  ['JPY', 'Japanese Yen', '¥', 'yen', 'yen', 0],
  ['CNY', 'Chinese Yuan', '¥', 'yuan', 'yuan', 2],
  ['CAD', 'Canadian Dollar', 'CA$', 'Canadian dollar', 'Canadian dollars', 2],
  ['AUD', 'Australian Dollar', 'A$', 'Australian dollar', 'Australian dollars', 2],
  ['CHF', 'Swiss Franc', 'CHF', 'Swiss franc', 'Swiss francs', 2],
  ['AED', 'UAE Dirham', 'AED', 'dirham', 'dirhams', 2],
  ['SAR', 'Saudi Riyal', 'SAR', 'riyal', 'riyals', 2],
  ['BRL', 'Brazilian Real', 'R$', 'real', 'reais', 2],
  ['MXN', 'Mexican Peso', 'MX$', 'Mexican peso', 'Mexican pesos', 2],
  ['ZAR', 'South African Rand', 'R', 'rand', 'rand', 2],
  ['NGN', 'Nigerian Naira', '₦', 'naira', 'naira', 2],
  ['KRW', 'South Korean Won', '₩', 'won', 'won', 0],
  ['PHP', 'Philippine Peso', '₱', 'Philippine peso', 'Philippine pesos', 2],
  ['THB', 'Thai Baht', '฿', 'baht', 'baht', 2],
  ['VND', 'Vietnamese Dong', '₫', 'dong', 'dong', 0],
  ['PKR', 'Pakistani Rupee', 'Rs', 'rupee', 'rupees', 2],
  ['BDT', 'Bangladeshi Taka', '৳', 'taka', 'taka', 2],
  ['TRY', 'Turkish Lira', '₺', 'lira', 'lira', 2],
  ['SEK', 'Swedish Krona', 'kr', 'krona', 'kronor', 2],
  ['NZD', 'New Zealand Dollar', 'NZ$', 'New Zealand dollar', 'New Zealand dollars', 2],
  ['HKD', 'Hong Kong Dollar', 'HK$', 'Hong Kong dollar', 'Hong Kong dollars', 2],
];

export const OTHER_CURRENCIES = [
  ['AFN', 'Afghan Afghani'], ['ALL', 'Albanian Lek'], ['AMD', 'Armenian Dram'], ['ANG', 'Netherlands Antillean Guilder'],
  ['AOA', 'Angolan Kwanza'], ['ARS', 'Argentine Peso'], ['AWG', 'Aruban Florin'], ['AZN', 'Azerbaijani Manat'],
  ['BAM', 'Bosnia-Herzegovina Mark'], ['BBD', 'Barbadian Dollar'], ['BGN', 'Bulgarian Lev'], ['BHD', 'Bahraini Dinar'],
  ['BIF', 'Burundian Franc'], ['BMD', 'Bermudan Dollar'], ['BND', 'Brunei Dollar'], ['BOB', 'Bolivian Boliviano'],
  ['BSD', 'Bahamian Dollar'], ['BTN', 'Bhutanese Ngultrum'], ['BWP', 'Botswanan Pula'], ['BYN', 'Belarusian Ruble'],
  ['BZD', 'Belize Dollar'], ['CDF', 'Congolese Franc'], ['CLP', 'Chilean Peso'], ['COP', 'Colombian Peso'],
  ['CRC', 'Costa Rican Colon'], ['CUP', 'Cuban Peso'], ['CVE', 'Cape Verdean Escudo'], ['CZK', 'Czech Koruna'],
  ['DJF', 'Djiboutian Franc'], ['DKK', 'Danish Krone'], ['DOP', 'Dominican Peso'], ['DZD', 'Algerian Dinar'],
  ['EGP', 'Egyptian Pound'], ['ERN', 'Eritrean Nakfa'], ['ETB', 'Ethiopian Birr'], ['FJD', 'Fijian Dollar'],
  ['FKP', 'Falkland Islands Pound'], ['GEL', 'Georgian Lari'], ['GHS', 'Ghanaian Cedi'], ['GIP', 'Gibraltar Pound'],
  ['GMD', 'Gambian Dalasi'], ['GNF', 'Guinean Franc'], ['GTQ', 'Guatemalan Quetzal'], ['GYD', 'Guyanaese Dollar'],
  ['HNL', 'Honduran Lempira'], ['HTG', 'Haitian Gourde'], ['HUF', 'Hungarian Forint'], ['ILS', 'Israeli New Shekel'],
  ['IQD', 'Iraqi Dinar'], ['IRR', 'Iranian Rial'], ['ISK', 'Icelandic Krona'], ['JMD', 'Jamaican Dollar'],
  ['JOD', 'Jordanian Dinar'], ['KES', 'Kenyan Shilling'], ['KGS', 'Kyrgystani Som'], ['KHR', 'Cambodian Riel'],
  ['KMF', 'Comorian Franc'], ['KWD', 'Kuwaiti Dinar'], ['KYD', 'Cayman Islands Dollar'], ['KZT', 'Kazakhstani Tenge'],
  ['LAK', 'Laotian Kip'], ['LBP', 'Lebanese Pound'], ['LKR', 'Sri Lankan Rupee'], ['LRD', 'Liberian Dollar'],
  ['LSL', 'Lesotho Loti'], ['LYD', 'Libyan Dinar'], ['MAD', 'Moroccan Dirham'], ['MDL', 'Moldovan Leu'],
  ['MGA', 'Malagasy Ariary'], ['MKD', 'Macedonian Denar'], ['MMK', 'Myanmar Kyat'], ['MNT', 'Mongolian Tugrik'],
  ['MOP', 'Macanese Pataca'], ['MRU', 'Mauritanian Ouguiya'], ['MUR', 'Mauritian Rupee'], ['MVR', 'Maldivian Rufiyaa'],
  ['MWK', 'Malawian Kwacha'], ['MZN', 'Mozambican Metical'], ['NAD', 'Namibian Dollar'], ['NIO', 'Nicaraguan Cordoba'],
  ['NOK', 'Norwegian Krone'], ['NPR', 'Nepalese Rupee'], ['OMR', 'Omani Rial'], ['PAB', 'Panamanian Balboa'],
  ['PEN', 'Peruvian Sol'], ['PGK', 'Papua New Guinean Kina'], ['PLN', 'Polish Zloty'], ['PYG', 'Paraguayan Guarani'],
  ['QAR', 'Qatari Rial'], ['RON', 'Romanian Leu'], ['RSD', 'Serbian Dinar'], ['RUB', 'Russian Ruble'],
  ['RWF', 'Rwandan Franc'], ['SBD', 'Solomon Islands Dollar'], ['SCR', 'Seychellois Rupee'], ['SDG', 'Sudanese Pound'],
  ['SHP', 'Saint Helena Pound'], ['SLE', 'Sierra Leonean Leone'], ['SOS', 'Somali Shilling'], ['SRD', 'Surinamese Dollar'],
  ['SSP', 'South Sudanese Pound'], ['STN', 'Sao Tome Dobra'], ['SYP', 'Syrian Pound'], ['SZL', 'Swazi Lilangeni'],
  ['TJS', 'Tajikistani Somoni'], ['TMT', 'Turkmenistani Manat'], ['TND', 'Tunisian Dinar'], ['TOP', 'Tongan Paanga'],
  ['TTD', 'Trinidad and Tobago Dollar'], ['TWD', 'New Taiwan Dollar'], ['TZS', 'Tanzanian Shilling'],
  ['UAH', 'Ukrainian Hryvnia'], ['UGX', 'Ugandan Shilling'], ['UYU', 'Uruguayan Peso'], ['UZS', 'Uzbekistan Som'],
  ['VES', 'Venezuelan Bolivar'], ['VUV', 'Vanuatu Vatu'], ['WST', 'Samoan Tala'], ['XAF', 'Central African CFA Franc'],
  ['XCD', 'East Caribbean Dollar'], ['XOF', 'West African CFA Franc'], ['XPF', 'CFP Franc'], ['YER', 'Yemeni Rial'],
  ['ZMW', 'Zambian Kwacha'], ['ZWL', 'Zimbabwean Dollar'],
];

const CURRENCY_META = new Map(
  POPULAR_CURRENCIES.map(([code, name, symbol, singular, plural, decimals]) => [
    code,
    { code, name, symbol, singular, plural, decimals },
  ]),
);
for (const [code, name] of OTHER_CURRENCIES) {
  if (!CURRENCY_META.has(code)) {
    const zeroDec = ['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'KMF', 'PYG', 'RWF', 'UGX', 'VUV', 'XAF', 'XOF', 'XPF'].includes(code);
    CURRENCY_META.set(code, { code, name, symbol: code, singular: name.toLowerCase(), plural: name.toLowerCase(), decimals: zeroDec ? 0 : 2 });
  }
}

export function currencyInfo(code) {
  const key = String(code || 'USD').trim().toUpperCase();
  return CURRENCY_META.get(key) || { code: key || 'USD', name: key || 'USD', symbol: key || '$', singular: key, plural: key, decimals: 2 };
}

export function isoDateFrom(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate, days) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(days) || 0)));
  return dt.toISOString().slice(0, 10);
}

export function computeDueDate(issueDate, termId) {
  const term = PAYMENT_TERMS.find((t) => t.id === termId);
  if (!term || term.days === null) return '';
  return addDaysIso(issueDate, term.days);
}

export function incrementInvoiceNumber(current) {
  const raw = String(current || 'INV-2026-001').trim();
  const match = raw.match(/^(.*?)(\d+)(\D*)$/);
  if (!match) return `${raw}-2`;
  const next = String(Number(match[2]) + 1).padStart(match[2].length, '0');
  return `${match[1]}${next}${match[3]}`;
}

export function createDefaultInvoice(now = new Date()) {
  const issueDate = isoDateFrom(now);
  const year = now.getFullYear();
  return {
    id: `inv_${Date.now().toString(36)}`,
    invoiceNumber: `INV-${year}-001`,
    issueDate,
    paymentTerms: 'net-14',
    dueDate: addDaysIso(issueDate, 14),
    poNumber: '',
    currency: 'USD',
    locale: 'en-US',
    status: 'none',
    paper: 'letter',
    template: 'classic',
    accentColor: '#FFD84D',
    logoDataUrl: '',
    fromName: 'Your Studio LLC',
    fromDetails: '123 Market Street\nSan Francisco, CA 94103\nhello@yourstudio.com',
    fromTaxId: '',
    toName: 'Client Company Inc.',
    toDetails: '500 Oak Avenue\nAustin, TX 78701',
    toTaxId: '',
    qtyLabel: 'Qty',
    perLineMode: false,
    showWords: false,
    pricesIncludeTax: false,
    taxes: [{ id: 't1', name: 'Tax', rate: 8.5 }],
    discount: 0,
    discountType: 'percent',
    shipping: 0,
    amountPaid: 0,
    paymentDetails: 'Bank transfer: Example Bank\nIBAN XX00 0000 0000 0000 · SWIFT EXAMXX00',
    qrMode: 'none',
    upiId: '',
    payLink: '',
    qrisPayload: '',
    customFields: [],
    signerName: '',
    signatureDataUrl: '',
    notes: 'Thank you for your business!',
    terms: 'Payment due within 14 days of the invoice date.',
    items: [
      { id: 'i1', description: 'Website design', quantity: 1, unit: 'pcs', price: 2400, discount: 0, taxRate: '' },
      { id: 'i2', description: 'Logo & brand assets', quantity: 1, unit: 'pcs', price: 900, discount: 0, taxRate: '' },
      { id: 'i3', description: 'Hosting (12 months)', quantity: 12, unit: 'mo', price: 15, discount: 0, taxRate: '' },
    ],
  };
}

export function normalizeInvoice(raw = {}) {
  const base = createDefaultInvoice();
  // Map legacy v1 draft fields seamlessly (taxRate, discount, currency symbol)
  const legacyCurrencyMap = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', 'Rp ': 'IDR', 'Rp': 'IDR', 'CHF ': 'CHF' };
  const currency = legacyCurrencyMap[raw.currency] || raw.currency || base.currency;
  let taxes = Array.isArray(raw.taxes) ? raw.taxes : null;
  if (!taxes) {
    if (typeof raw.taxRate === 'number' && raw.taxRate > 0) taxes = [{ id: 't1', name: 'Tax', rate: raw.taxRate }];
    else if (typeof raw.taxRate === 'number' && raw.taxRate === 0) taxes = [];
    else taxes = base.taxes;
  }
  const items = Array.isArray(raw.items) && raw.items.length
    ? raw.items.map((it, idx) => ({
      id: it.id || `i_${idx + 1}`,
      description: String(it.description ?? ''),
      quantity: Math.max(0, Number(it.quantity) || 0),
      unit: String(it.unit ?? 'pcs'),
      price: Math.max(0, Number(it.price) || 0),
      discount: Math.max(0, Math.min(100, Number(it.discount) || 0)),
      taxRate: it.taxRate === '' || it.taxRate === null || it.taxRate === undefined ? '' : Math.max(0, Number(it.taxRate) || 0),
    }))
    : base.items;

  return {
    ...base,
    ...raw,
    currency: String(currency).toUpperCase(),
    taxes: taxes.map((t, idx) => ({
      id: t.id || `t_${idx + 1}`,
      name: String(t.name || 'Tax'),
      rate: Math.max(0, Number(t.rate) || 0),
    })),
    customFields: Array.isArray(raw.customFields)
      ? raw.customFields.map((f, idx) => ({ id: f.id || `f_${idx + 1}`, label: String(f.label || ''), value: String(f.value || '') }))
      : [],
    items,
  };
}

export function calculateInvoice(doc) {
  const items = Array.isArray(doc.items) ? doc.items : [];
  const perLine = Boolean(doc.perLineMode);
  const inclusive = Boolean(doc.pricesIncludeTax);
  const docTaxes = (Array.isArray(doc.taxes) ? doc.taxes : []).filter((t) => (Number(t.rate) || 0) > 0);
  const totalDocTaxRate = docTaxes.reduce((s, t) => s + (Number(t.rate) || 0), 0);

  let subtotal = 0;
  const lineResults = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.price) || 0);
    const gross = qty * price;
    const discPct = perLine ? Math.max(0, Math.min(100, Number(item.discount) || 0)) : 0;
    const lineDisc = gross * (discPct / 100);
    const amount = round2(gross - lineDisc);
    subtotal += amount;
    const hasCustomTax = perLine && item.taxRate !== '' && item.taxRate !== null && item.taxRate !== undefined;
    const customTaxRate = hasCustomTax ? Math.max(0, Number(item.taxRate) || 0) : null;
    return { amount, discPct, customTaxRate, hasCustomTax };
  });
  subtotal = round2(subtotal);

  const rawDiscount = Math.max(0, Number(doc.discount) || 0);
  const discountAmount = doc.discountType === 'amount'
    ? round2(Math.min(subtotal, rawDiscount))
    : round2(subtotal * (Math.min(100, rawDiscount) / 100));

  const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - discountAmount) / subtotal) : 1;

  // Separate lines that inherit document taxes vs lines with explicit per-line tax overrides
  let docTaxableSum = 0;
  let overrideTaxTotal = 0;
  for (const lr of lineResults) {
    const netAfterDocDisc = lr.amount * discountRatio;
    if (lr.hasCustomTax) {
      const rate = lr.customTaxRate;
      if (rate > 0) {
        overrideTaxTotal += inclusive
          ? netAfterDocDisc - netAfterDocDisc / (1 + rate / 100)
          : netAfterDocDisc * (rate / 100);
      }
    } else {
      docTaxableSum += netAfterDocDisc;
    }
  }

  const taxBreakdown = [];
  let docTaxTotal = 0;
  for (const t of docTaxes) {
    const rate = Number(t.rate) || 0;
    const amount = inclusive && totalDocTaxRate > 0
      ? round2((docTaxableSum - docTaxableSum / (1 + totalDocTaxRate / 100)) * (rate / totalDocTaxRate))
      : round2(docTaxableSum * (rate / 100));
    docTaxTotal += amount;
    taxBreakdown.push({ name: t.name || 'Tax', rate, amount });
  }
  overrideTaxTotal = round2(overrideTaxTotal);
  if (overrideTaxTotal > 0) {
    taxBreakdown.push({ name: 'Line tax', rate: null, amount: overrideTaxTotal });
  }

  const taxTotal = round2(docTaxTotal + overrideTaxTotal);
  const shipping = round2(Math.max(0, Number(doc.shipping) || 0));
  const afterDiscount = round2(Math.max(0, subtotal - discountAmount));
  const total = inclusive ? round2(afterDiscount + shipping) : round2(afterDiscount + taxTotal + shipping);
  const amountPaid = round2(Math.max(0, Number(doc.amountPaid) || 0));
  const balanceDue = round2(total - amountPaid);

  return {
    lines: lineResults,
    subtotal,
    discountAmount,
    taxBreakdown,
    taxTotal,
    shipping,
    total,
    amountPaid,
    balanceDue,
    inclusive,
  };
}

export function formatMoney(amount, currencyCode = 'USD', locale = 'en-US') {
  const info = currencyInfo(currencyCode);
  const val = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  try {
    return new Intl.NumberFormat(locale || 'en-US', {
      style: 'currency',
      currency: info.code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: info.decimals,
      maximumFractionDigits: info.decimals,
    }).format(val);
  } catch {
    const formatted = Math.abs(val).toLocaleString(locale || 'en-US', {
      minimumFractionDigits: info.decimals,
      maximumFractionDigits: info.decimals,
    });
    return `${val < 0 ? '-' : ''}${info.symbol}${info.symbol.length > 1 ? ' ' : ''}${formatted}`;
  }
}

export function formatMoneyPdfSafe(amount, currencyCode = 'USD', locale = 'en-US') {
  const rendered = formatMoney(amount, currencyCode, locale);
  // Standard PDF WinAnsi fonts reliably encode ASCII + basic Latin-1 (£, ¥, € via WinAnsi 0x80)
  // Replace non-WinAnsi currency symbols (e.g., ₹, ₩, ₫, ₦, ฿, ₱, ₺, ৳) with ISO code.
  if (/[^\x20-\x7E\u00A0-\u00FF\u20AC]/.test(rendered)) {
    const info = currencyInfo(currencyCode);
    const val = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    const absStr = Math.abs(val).toLocaleString(locale || 'en-US', {
      minimumFractionDigits: info.decimals,
      maximumFractionDigits: info.decimals,
    }).replace(/[\u00A0\u202F]/g, ' ');
    return `${val < 0 ? '-' : ''}${info.code} ${absStr}`;
  }
  return rendered.replace(/[\u00A0\u202F]/g, ' ').replace(/\u2212/g, '-');
}

export function formatDisplayDate(isoDate, locale = 'en-US') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
    }).format(dt);
  } catch {
    return isoDate;
  }
}

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

function intToEnglish(n) {
  if (n === 0) return 'zero';
  const chunk = (num) => {
    const parts = [];
    const h = Math.floor(num / 100);
    const rem = num % 100;
    if (h) parts.push(`${EN_ONES[h]} hundred`);
    if (rem >= 20) {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(o ? `${EN_TENS[t]}-${EN_ONES[o]}` : EN_TENS[t]);
    } else if (rem > 0) {
      parts.push(EN_ONES[rem]);
    }
    return parts.join(' ');
  };
  const out = [];
  let scale = 0;
  let v = n;
  while (v > 0 && scale < EN_SCALES.length) {
    const c = v % 1000;
    if (c) out.unshift(EN_SCALES[scale] ? `${chunk(c)} ${EN_SCALES[scale]}` : chunk(c));
    v = Math.floor(v / 1000);
    scale += 1;
  }
  return out.join(' ');
}

const ID_WORDS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function intToIndonesian(n) {
  if (n === 0) return 'nol';
  if (n < 12) return ID_WORDS[n];
  if (n < 20) return `${ID_WORDS[n - 10]} belas`;
  if (n < 100) return `${ID_WORDS[Math.floor(n / 10)]} puluh${n % 10 ? ` ${intToIndonesian(n % 10)}` : ''}`;
  if (n < 200) return `seratus${n % 100 ? ` ${intToIndonesian(n % 100)}` : ''}`;
  if (n < 1000) return `${ID_WORDS[Math.floor(n / 100)]} ratus${n % 100 ? ` ${intToIndonesian(n % 100)}` : ''}`;
  if (n < 2000) return `seribu${n % 1000 ? ` ${intToIndonesian(n % 1000)}` : ''}`;
  if (n < 1e6) return `${intToIndonesian(Math.floor(n / 1000))} ribu${n % 1000 ? ` ${intToIndonesian(n % 1000)}` : ''}`;
  if (n < 1e9) return `${intToIndonesian(Math.floor(n / 1e6))} juta${n % 1e6 ? ` ${intToIndonesian(n % 1e6)}` : ''}`;
  if (n < 1e12) return `${intToIndonesian(Math.floor(n / 1e9))} miliar${n % 1e9 ? ` ${intToIndonesian(n % 1e9)}` : ''}`;
  return `${intToIndonesian(Math.floor(n / 1e12))} triliun${n % 1e12 ? ` ${intToIndonesian(n % 1e12)}` : ''}`;
}

export function amountToWords(amount, currencyCode = 'USD', locale = 'en-US') {
  const info = currencyInfo(currencyCode);
  const abs = Math.abs(round2(amount));
  const whole = Math.floor(abs);
  const cents = Math.round((abs - whole) * 100);
  const sign = amount < 0 ? 'Minus ' : '';

  if (String(locale).startsWith('id')) {
    const base = intToIndonesian(whole);
    const cap = base.charAt(0).toUpperCase() + base.slice(1);
    const unit = info.code === 'IDR' ? 'rupiah' : info.plural;
    return cents > 0 && info.decimals > 0
      ? `${sign}${cap} ${unit} ${cents}/100`
      : `${sign}${cap} ${unit}`;
  }
  const base = intToEnglish(whole);
  const cap = base.charAt(0).toUpperCase() + base.slice(1);
  const unit = whole === 1 ? info.singular : info.plural;
  if (info.decimals > 0) {
    return `${sign}${cap} ${unit} and ${String(cents).padStart(2, '0')}/100 only`;
  }
  return `${sign}${cap} ${unit} only`;
}

export function buildPaymentQrPayload(doc, totals) {
  const mode = doc.qrMode || 'none';
  if (mode === 'upi' && doc.upiId?.trim()) {
    const params = new URLSearchParams({
      pa: doc.upiId.trim(),
      pn: (doc.fromName || 'Merchant').trim(),
      am: String(Math.max(0, totals.balanceDue).toFixed(2)),
      cu: 'INR',
      tn: (doc.invoiceNumber || 'Invoice').trim(),
    });
    return `upi://pay?${params.toString()}`;
  }
  if (mode === 'paylink' && doc.payLink?.trim()) {
    return doc.payLink.trim();
  }
  if (mode === 'qris' && doc.qrisPayload?.trim()) {
    return doc.qrisPayload.trim();
  }
  return '';
}

export function contrastInkForHex(hex) {
  const clean = String(hex || '#FFD84D').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#111115';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.34 ? '#111115' : '#ffffff';
}

export function hexToRgb01(hex) {
  const clean = String(hex || '#FFD84D').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [1, 0.847, 0.302];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function invoicesToCsv(library) {
  const header = ['Number', 'Type', 'Date', 'Due', 'Client', 'Currency', 'Total', 'Paid', 'Balance', 'Status'];
  const rows = [header.join(',')];
  for (const inv of library || []) {
    const doc = normalizeInvoice(inv);
    const calc = calculateInvoice(doc);
    rows.push([
      doc.invoiceNumber,
      'invoice',
      doc.issueDate,
      doc.dueDate,
      doc.toName,
      doc.currency,
      calc.total.toFixed(2),
      calc.amountPaid.toFixed(2),
      calc.balanceDue.toFixed(2),
      doc.status === 'none' ? 'open' : doc.status,
    ].map(csvCell).join(','));
  }
  return rows.join('\n');
}

export function parseBackupPayload(text) {
  const parsed = JSON.parse(String(text || ''));
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON payload.');
  // Full backup bundle (GETtheTOOLS or Jellykit compatible)
  if (Array.isArray(parsed.library) || Array.isArray(parsed.clients) || Array.isArray(parsed.catalog)) {
    return {
      kind: 'bundle',
      library: Array.isArray(parsed.library) ? parsed.library.map(normalizeInvoice) : [],
      clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      catalog: Array.isArray(parsed.catalog) ? parsed.catalog : [],
    };
  }
  // Single invoice draft JSON (legacy or direct export)
  if (parsed.invoiceNumber || Array.isArray(parsed.items)) {
    return { kind: 'single', invoice: normalizeInvoice(parsed) };
  }
  throw new Error('JSON file is not a valid invoice draft or backup bundle.');
}

const escHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function renderInvoiceDocumentHtml(doc, totals, { qrSvg = '' } = {}) {
  const tpl = ['classic', 'modern', 'minimal'].includes(doc.template) ? doc.template : 'classic';
  const accent = /^#[0-9a-fA-F]{6}$/.test(doc.accentColor || '') ? doc.accentColor : '#FFD84D';
  const accentInk = contrastInkForHex(accent);
  const stamp = STATUS_STAMPS.find((s) => s.id === doc.status && s.id !== 'none');
  const fmt = (n) => formatMoney(n, doc.currency, doc.locale);
  const fmtDate = (iso) => formatDisplayDate(iso, doc.locale);
  const showDetailCol = Boolean(doc.perLineMode);

  const metaRows = [
    ['INVOICE NO.', doc.invoiceNumber || ''],
    ['DATE', fmtDate(doc.issueDate)],
    doc.dueDate ? ['DUE DATE', fmtDate(doc.dueDate)] : null,
    doc.poNumber ? ['PO / REF', doc.poNumber] : null,
    ...(doc.customFields || []).filter((f) => f.label || f.value).map((f) => [(f.label || 'FIELD').toUpperCase(), f.value || '']),
  ].filter(Boolean);

  const itemRowsHtml = (doc.items || []).map((item, idx) => {
    const lr = totals.lines[idx] || { amount: 0, discPct: 0, customTaxRate: null, hasCustomTax: false };
    const qtyCell = showDetailCol && item.unit ? `${item.quantity} ${escHtml(item.unit)}` : String(item.quantity);
    const discTaxParts = [];
    if (lr.discPct > 0) discTaxParts.push(`-${lr.discPct}%`);
    if (lr.hasCustomTax) discTaxParts.push(`${lr.customTaxRate}% tax`);
    const discTaxCell = discTaxParts.length ? discTaxParts.join(' · ') : '-';

    return `<tr>
      <td class="desc">${escHtml(item.description || 'Item').replace(/\n/g, '<br>')}</td>
      <td class="num">${qtyCell}</td>
      ${showDetailCol ? `<td class="num muted">${escHtml(discTaxCell)}</td>` : ''}
      <td class="num">${escHtml(fmt(item.price))}</td>
      <td class="num strong">${escHtml(fmt(lr.amount))}</td>
    </tr>`;
  }).join('');

  const summaryRows = [
    `<div class="sum-row"><span>Subtotal</span><span>${escHtml(fmt(totals.subtotal))}</span></div>`,
  ];
  if (totals.discountAmount > 0) {
    const dLabel = doc.discountType === 'amount' ? 'Discount' : `Discount (${doc.discount}%)`;
    summaryRows.push(`<div class="sum-row"><span>${escHtml(dLabel)}</span><span>-${escHtml(fmt(totals.discountAmount))}</span></div>`);
  }
  for (const tb of totals.taxBreakdown) {
    const label = tb.rate !== null ? `${tb.name} (${tb.rate}%${totals.inclusive ? ' incl.' : ''})` : `${tb.name}${totals.inclusive ? ' (incl.)' : ''}`;
    summaryRows.push(`<div class="sum-row"><span>${escHtml(label)}</span><span>${escHtml(fmt(tb.amount))}</span></div>`);
  }
  if (totals.shipping > 0) {
    summaryRows.push(`<div class="sum-row"><span>Shipping</span><span>${escHtml(fmt(totals.shipping))}</span></div>`);
  }

  const totalBoxHtml = `<div class="total-box"><span>Total</span><span>${escHtml(fmt(totals.total))}</span></div>`;
  const paidHtml = totals.amountPaid > 0
    ? `<div class="sum-row sum-paid"><span>Amount paid</span><span>-${escHtml(fmt(totals.amountPaid))}</span></div>
       <div class="balance-box"><span>Balance due</span><span>${escHtml(fmt(totals.balanceDue))}</span></div>`
    : '';

  const wordsTarget = totals.amountPaid > 0 ? totals.balanceDue : totals.total;
  const wordsLabel = totals.amountPaid > 0 ? 'Balance due in words' : 'Total in words';
  const wordsHtml = doc.showWords
    ? `<p class="words-line">${escHtml(wordsLabel)}: ${escHtml(amountToWords(wordsTarget, doc.currency, doc.locale))}</p>`
    : '';

  const signatureHtml = (doc.signatureDataUrl || doc.signerName?.trim())
    ? `<div class="sig-block">
        ${doc.signatureDataUrl
          ? `<img class="sig-img" src="${escHtml(doc.signatureDataUrl)}" alt="Signature">`
          : `<div class="sig-script">${escHtml(doc.signerName.trim())}</div>`}
        <div class="sig-line"></div>
        <div class="sig-caption">${escHtml(doc.signerName?.trim() || 'Authorized signature')}</div>
      </div>`
    : '';

  const pageCssSize = doc.paper === 'a4' ? '210mm 297mm' : '8.5in 11in';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escHtml(doc.invoiceNumber || 'Invoice')}</title>
<style>
  @page { size: ${pageCssSize}; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #ffffff;
    color: #111115;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 13px;
    line-height: 1.48;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .doc {
    position: relative;
    min-height: 100vh;
    padding: ${tpl === 'modern' ? '0 38px 36px' : '38px 38px 36px'};
    overflow: hidden;
  }
  .top-strip {
    height: 12px;
    background: ${accent};
    margin: 0 -38px 28px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    padding-bottom: 18px;
    border-bottom: ${tpl === 'classic' ? '2px solid #111115' : tpl === 'modern' ? `2px solid ${accent}` : '1px solid #d4d4d8'};
  }
  .brand-col { display: flex; flex-direction: column; gap: 10px; max-width: 52%; }
  .logo { max-height: 54px; max-width: 190px; object-fit: contain; display: block; }
  .doc-title {
    margin: 0;
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #111115;
    line-height: 1;
  }
  .from-col { text-align: right; max-width: 48%; }
  .from-name { font-weight: 700; font-size: 15px; color: #111115; }
  .muted-lines { color: #52525b; white-space: pre-line; font-size: 12.5px; margin-top: 3px; }
  .tax-id { color: #3f3f46; font-size: 11.5px; margin-top: 4px; font-weight: 600; }

  .mid {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    margin: 22px 0 24px;
    position: relative;
  }
  .bill-col { max-width: 52%; }
  .eyebrow { font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; color: #71717a; text-transform: uppercase; margin-bottom: 5px; }
  .client-name { font-weight: 700; font-size: 14.5px; color: #111115; }

  .meta-table { border-collapse: collapse; margin-left: auto; }
  .meta-table td { padding: 2px 0; font-size: 12.5px; vertical-align: top; }
  .meta-table td.k { color: #71717a; font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; padding-right: 12px; text-align: right; padding-top: 4px; }
  .meta-table td.v { color: #111115; font-weight: 600; text-align: right; }

  .stamp {
    position: absolute;
    right: 26%;
    top: 2px;
    transform: rotate(-13deg);
    border: 3px solid ${stamp?.color || '#15803d'};
    color: ${stamp?.color || '#15803d'};
    padding: 5px 14px;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 0.14em;
    border-radius: 5px;
    opacity: 0.42;
    pointer-events: none;
    text-transform: uppercase;
  }

  table.items { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.items thead th {
    padding: 9px 10px;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    text-align: left;
    ${tpl === 'classic'
      ? 'background: #111115; color: #ffffff;'
      : tpl === 'modern'
        ? `background: ${accent}; color: ${accentInk};`
        : 'background: transparent; color: #111115; border-top: 1.5px solid #111115; border-bottom: 1.5px solid #111115;'}
  }
  table.items thead th.num, table.items tbody td.num { text-align: right; white-space: nowrap; }
  table.items tbody td {
    padding: 10px;
    border-bottom: 1px solid #e4e4e7;
    vertical-align: top;
    font-size: 13px;
  }
  table.items tbody td.desc { color: #111115; }
  table.items tbody td.muted { color: #71717a; font-size: 12px; }
  table.items tbody td.strong { font-weight: 700; color: #111115; }

  .totals-wrap {
    margin-top: 18px;
    margin-left: auto;
    width: min(320px, 100%);
  }
  .sum-row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 5px 8px;
    font-size: 13px;
    color: #27272a;
  }
  .total-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin-top: 6px;
    padding: 9px 12px;
    font-size: 15.5px;
    font-weight: 800;
    ${tpl === 'minimal'
      ? 'border: 1.5px solid #111115; background: #ffffff; color: #111115;'
      : `background: ${accent}; color: ${accentInk}; border: 2px solid #111115;`}
  }
  .sum-paid { margin-top: 6px; color: #52525b; }
  .balance-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin-top: 4px;
    padding: 8px 12px;
    font-size: 14.5px;
    font-weight: 800;
    border: 1.5px solid #111115;
    background: #ffffff;
    color: #111115;
  }
  .words-line {
    margin: 12px 0 0;
    text-align: right;
    font-size: 11.5px;
    font-style: italic;
    color: #52525b;
  }

  .bottom-grid {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 24px;
    margin-top: 28px;
    padding-top: 16px;
    border-top: 1px solid #e4e4e7;
  }
  .pay-col { flex: 1; min-width: 0; }
  .qr-col { text-align: center; flex-shrink: 0; }
  .qr-col svg { width: 92px; height: 92px; display: block; margin: 0 auto; }
  .qr-cap { font-size: 10.5px; color: #52525b; margin-top: 4px; font-weight: 600; }

  .notes-sig {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 24px;
    margin-top: 22px;
  }
  .notes-col { flex: 1; min-width: 0; }
  .note-block { margin-bottom: 10px; }
  .sig-block { width: 190px; text-align: center; flex-shrink: 0; margin-left: auto; }
  .sig-img { max-height: 54px; max-width: 175px; object-fit: contain; display: block; margin: 0 auto 4px; }
  .sig-script { font-family: "Brush Script MT", "Segoe Script", Georgia, serif; font-style: italic; font-size: 26px; color: #1a2b6d; line-height: 1.2; margin-bottom: 4px; }
  .sig-line { border-top: 1px solid #52525b; margin-top: 4px; }
  .sig-caption { font-size: 11px; color: #52525b; margin-top: 4px; }
</style>
</head>
<body>
<div class="doc">
  ${tpl === 'modern' ? '<div class="top-strip"></div>' : ''}
  <div class="head">
    <div class="brand-col">
      ${doc.logoDataUrl ? `<img class="logo" src="${escHtml(doc.logoDataUrl)}" alt="Company logo">` : ''}
      <h1 class="doc-title">INVOICE</h1>
    </div>
    <div class="from-col">
      <div class="from-name">${escHtml(doc.fromName || '')}</div>
      ${doc.fromDetails ? `<div class="muted-lines">${escHtml(doc.fromDetails)}</div>` : ''}
      ${doc.fromTaxId ? `<div class="tax-id">Tax ID: ${escHtml(doc.fromTaxId)}</div>` : ''}
    </div>
  </div>

  <div class="mid">
    <div class="bill-col">
      <div class="eyebrow">Bill To</div>
      <div class="client-name">${escHtml(doc.toName || '')}</div>
      ${doc.toDetails ? `<div class="muted-lines">${escHtml(doc.toDetails)}</div>` : ''}
      ${doc.toTaxId ? `<div class="tax-id">Tax ID: ${escHtml(doc.toTaxId)}</div>` : ''}
    </div>
    ${stamp ? `<div class="stamp">${escHtml(stamp.text)}</div>` : ''}
    <table class="meta-table">
      ${metaRows.map(([k, v]) => `<tr><td class="k">${escHtml(k)}</td><td class="v">${escHtml(v)}</td></tr>`).join('')}
    </table>
  </div>

  <table class="items">
    <thead>
      <tr>
        <th>Description</th>
        <th class="num">${escHtml(doc.qtyLabel || 'Qty')}</th>
        ${showDetailCol ? '<th class="num">Disc · Tax</th>' : ''}
        <th class="num">Price</th>
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml || '<tr><td colspan="5" class="muted">No line items</td></tr>'}
    </tbody>
  </table>

  <div class="totals-wrap">
    ${summaryRows.join('')}
    ${totalBoxHtml}
    ${paidHtml}
  </div>
  ${wordsHtml}

  ${(doc.paymentDetails?.trim() || qrSvg) ? `<div class="bottom-grid">
    <div class="pay-col">
      ${doc.paymentDetails?.trim() ? `<div class="eyebrow">Payment Details</div><div class="muted-lines">${escHtml(doc.paymentDetails)}</div>` : ''}
    </div>
    ${qrSvg ? `<div class="qr-col">${qrSvg}<div class="qr-cap">Scan to pay</div></div>` : ''}
  </div>` : ''}

  ${(doc.notes?.trim() || doc.terms?.trim() || signatureHtml) ? `<div class="notes-sig">
    <div class="notes-col">
      ${doc.notes?.trim() ? `<div class="note-block"><div class="eyebrow">Notes</div><div class="muted-lines">${escHtml(doc.notes)}</div></div>` : ''}
      ${doc.terms?.trim() ? `<div class="note-block"><div class="eyebrow">Terms</div><div class="muted-lines">${escHtml(doc.terms)}</div></div>` : ''}
    </div>
    ${signatureHtml}
  </div>` : ''}
</div>
</body>
</html>`;
}

function pdfSafeText(str) {
  return String(str ?? '')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2212/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' - ')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u20AC]/g, '');
}

function wrapTextLines(text, font, size, maxWidth) {
  const paragraphs = pdfSafeText(text).split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

async function embedDataUrlImage(pdfDoc, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return null;
  const mime = dataUrl.slice(5, dataUrl.indexOf(';')).toLowerCase();
  const b64 = dataUrl.slice(comma + 1);
  const bin = typeof Buffer !== 'undefined'
    ? Uint8Array.from(Buffer.from(b64, 'base64'))
    : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  if (mime.includes('png')) return pdfDoc.embedPng(bin);
  if (mime.includes('jpeg') || mime.includes('jpg')) return pdfDoc.embedJpg(bin);
  return null;
}

export async function buildInvoicePdfBytes(doc, totals, { pdfLib, qrMatrix = null } = {}) {
  const { PDFDocument, StandardFonts, rgb, degrees } = pdfLib;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Invoice ${pdfSafeText(doc.invoiceNumber || '')}`);
  pdfDoc.setCreator('GETtheTOOLS Invoice Generator');

  const pageSize = doc.paper === 'a4' ? [595.28, 841.89] : [612, 792];
  const [PW, PH] = pageSize;
  const M = 42;
  const CW = PW - M * 2;

  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItal = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const fontScript = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const tpl = ['classic', 'modern', 'minimal'].includes(doc.template) ? doc.template : 'classic';
  const [ar, ag, ab] = hexToRgb01(doc.accentColor || '#FFD84D');
  const accentRgb = rgb(ar, ag, ab);
  const accentInkRgb = contrastInkForHex(doc.accentColor) === '#ffffff' ? rgb(1, 1, 1) : rgb(0.07, 0.07, 0.09);
  const black = rgb(0.07, 0.07, 0.09);
  const muted = rgb(0.35, 0.36, 0.4);
  const lineCol = rgb(0.86, 0.87, 0.89);

  let page = pdfDoc.addPage(pageSize);
  let y = PH - M;

  const drawRight = (txt, xRight, yPos, font, size, color = black) => {
    const safe = pdfSafeText(txt);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: xRight - w, y: yPos, size, font, color });
  };

  if (tpl === 'modern') {
    page.drawRectangle({ x: 0, y: PH - 14, width: PW, height: 14, color: accentRgb });
    y = PH - 46;
  }

  // Logo + Title (left) & Sender (right)
  let leftBottom = y;
  if (doc.logoDataUrl) {
    try {
      const logoImg = await embedDataUrlImage(pdfDoc, doc.logoDataUrl);
      if (logoImg) {
        const scale = Math.min(140 / logoImg.width, 46 / logoImg.height, 1);
        const lw = logoImg.width * scale;
        const lh = logoImg.height * scale;
        page.drawImage(logoImg, { x: M, y: y - lh + 6, width: lw, height: lh });
        leftBottom = y - lh - 6;
      }
    } catch {}
  }
  page.drawText('INVOICE', { x: M, y: leftBottom - 22, size: 24, font: fontBold, color: black });
  leftBottom -= 30;

  let rightY = y - 2;
  if (doc.fromName) {
    drawRight(doc.fromName, PW - M, rightY, fontBold, 11.5, black);
    rightY -= 14;
  }
  for (const line of wrapTextLines(doc.fromDetails || '', fontReg, 9.5, CW * 0.46)) {
    if (!line) continue;
    drawRight(line, PW - M, rightY, fontReg, 9.5, muted);
    rightY -= 12.5;
  }
  if (doc.fromTaxId) {
    drawRight(`Tax ID: ${doc.fromTaxId}`, PW - M, rightY, fontBold, 8.8, muted);
    rightY -= 12;
  }

  y = Math.min(leftBottom, rightY) - 10;
  page.drawLine({
    start: { x: M, y },
    end: { x: PW - M, y },
    thickness: tpl === 'minimal' ? 0.8 : 1.8,
    color: tpl === 'modern' ? accentRgb : tpl === 'classic' ? black : lineCol,
  });
  y -= 20;

  // Bill To (left) & Meta (right)
  let billY = y;
  page.drawText('BILL TO', { x: M, y: billY, size: 8, font: fontBold, color: muted });
  billY -= 14;
  if (doc.toName) {
    page.drawText(pdfSafeText(doc.toName), { x: M, y: billY, size: 11, font: fontBold, color: black });
    billY -= 14;
  }
  for (const line of wrapTextLines(doc.toDetails || '', fontReg, 9.5, CW * 0.48)) {
    if (!line) continue;
    page.drawText(line, { x: M, y: billY, size: 9.5, font: fontReg, color: muted });
    billY -= 12.5;
  }
  if (doc.toTaxId) {
    page.drawText(pdfSafeText(`Tax ID: ${doc.toTaxId}`), { x: M, y: billY, size: 8.8, font: fontBold, color: muted });
    billY -= 12;
  }

  const fmtDate = (iso) => formatDisplayDate(iso, doc.locale);
  const metaRows = [
    ['INVOICE NO.', doc.invoiceNumber || ''],
    ['DATE', fmtDate(doc.issueDate)],
    doc.dueDate ? ['DUE DATE', fmtDate(doc.dueDate)] : null,
    doc.poNumber ? ['PO / REF', doc.poNumber] : null,
    ...(doc.customFields || []).filter((f) => f.label || f.value).map((f) => [(f.label || 'FIELD').toUpperCase(), f.value || '']),
  ].filter(Boolean);

  let metaY = y;
  for (const [k, v] of metaRows) {
    const valStr = pdfSafeText(v);
    const valW = fontBold.widthOfTextAtSize(valStr, 9.5);
    drawRight(valStr, PW - M, metaY, fontBold, 9.5, black);
    drawRight(k, PW - M - valW - 10, metaY + 0.5, fontBold, 7.8, muted);
    metaY -= 13.5;
  }

  // Optional status stamp
  const stamp = STATUS_STAMPS.find((s) => s.id === doc.status && s.id !== 'none');
  if (stamp) {
    const [sr, sg, sb] = hexToRgb01(stamp.color);
    const sc = rgb(sr, sg, sb);
    const sw = fontBold.widthOfTextAtSize(stamp.text, 15) + 18;
    page.drawRectangle({
      x: PW * 0.47,
      y: y - 34,
      width: sw,
      height: 24,
      borderColor: sc,
      borderWidth: 2,
      opacity: 0.4,
      borderOpacity: 0.55,
      rotate: degrees(12),
    });
    page.drawText(stamp.text, {
      x: PW * 0.47 + 9,
      y: y - 27,
      size: 14,
      font: fontBold,
      color: sc,
      opacity: 0.55,
      rotate: degrees(12),
    });
  }

  y = Math.min(billY, metaY) - 18;

  // Table header helper
  const showDetailCol = Boolean(doc.perLineMode);
  const colAmtR = PW - M - 6;
  const colPriceR = colAmtR - 82;
  const colDiscR = showDetailCol ? colPriceR - 72 : colPriceR;
  const colQtyR = showDetailCol ? colDiscR - 58 : colPriceR - 66;
  const descMaxW = colQtyR - M - 40;

  const drawTableHeader = () => {
    const hdrH = 22;
    if (tpl === 'classic') {
      page.drawRectangle({ x: M, y: y - hdrH + 6, width: CW, height: hdrH, color: black });
    } else if (tpl === 'modern') {
      page.drawRectangle({ x: M, y: y - hdrH + 6, width: CW, height: hdrH, color: accentRgb });
    } else {
      page.drawLine({ start: { x: M, y: y + 6 }, end: { x: PW - M, y: y + 6 }, thickness: 1.2, color: black });
      page.drawLine({ start: { x: M, y: y - hdrH + 6 }, end: { x: PW - M, y: y - hdrH + 6 }, thickness: 1.2, color: black });
    }
    const hdrInk = tpl === 'classic' ? rgb(1, 1, 1) : tpl === 'modern' ? accentInkRgb : black;
    const ty = y - 9;
    page.drawText('DESCRIPTION', { x: M + 6, y: ty, size: 8, font: fontBold, color: hdrInk });
    drawRight((doc.qtyLabel || 'QTY').toUpperCase(), colQtyR, ty, fontBold, 8, hdrInk);
    if (showDetailCol) drawRight('DISC / TAX', colDiscR, ty, fontBold, 8, hdrInk);
    drawRight('PRICE', colPriceR, ty, fontBold, 8, hdrInk);
    drawRight('AMOUNT', colAmtR, ty, fontBold, 8, hdrInk);
    y -= hdrH + 6;
  };

  const ensureSpace = (needed) => {
    if (y - needed < M + 20) {
      page = pdfDoc.addPage(pageSize);
      y = PH - M;
      return true;
    }
    return false;
  };

  drawTableHeader();
  const fmt = (n) => formatMoneyPdfSafe(n, doc.currency, doc.locale);

  (doc.items || []).forEach((item, idx) => {
    const lr = totals.lines[idx] || { amount: 0, discPct: 0, customTaxRate: null, hasCustomTax: false };
    const descLines = wrapTextLines(item.description || 'Item', fontReg, 9.5, Math.max(120, descMaxW));
    const rowH = Math.max(22, descLines.length * 12.5 + 10);
    if (ensureSpace(rowH + 10)) drawTableHeader();

    let dy = y - 8;
    for (const dl of descLines) {
      page.drawText(dl, { x: M + 6, y: dy, size: 9.5, font: fontReg, color: black });
      dy -= 12.5;
    }
    const qtyText = showDetailCol && item.unit ? `${item.quantity} ${item.unit}` : String(item.quantity);
    drawRight(qtyText, colQtyR, y - 8, fontReg, 9.5, black);
    if (showDetailCol) {
      const parts = [];
      if (lr.discPct > 0) parts.push(`-${lr.discPct}%`);
      if (lr.hasCustomTax) parts.push(`${lr.customTaxRate}%`);
      drawRight(parts.length ? parts.join(' / ') : '-', colDiscR, y - 8, fontReg, 8.5, muted);
    }
    drawRight(fmt(item.price), colPriceR, y - 8, fontReg, 9.5, black);
    drawRight(fmt(lr.amount), colAmtR, y - 8, fontBold, 9.5, black);

    y -= rowH;
    page.drawLine({ start: { x: M, y: y + 4 }, end: { x: PW - M, y: y + 4 }, thickness: 0.6, color: lineCol });
  });

  // Totals block
  const summaryLines = [['Subtotal', fmt(totals.subtotal)]];
  if (totals.discountAmount > 0) {
    summaryLines.push([doc.discountType === 'amount' ? 'Discount' : `Discount (${doc.discount}%)`, `-${fmt(totals.discountAmount)}`]);
  }
  for (const tb of totals.taxBreakdown) {
    const lbl = tb.rate !== null ? `${tb.name} (${tb.rate}%${totals.inclusive ? ' incl.' : ''})` : `${tb.name}${totals.inclusive ? ' (incl.)' : ''}`;
    summaryLines.push([lbl, fmt(tb.amount)]);
  }
  if (totals.shipping > 0) summaryLines.push(['Shipping', fmt(totals.shipping)]);

  const totBlockH = summaryLines.length * 16 + (totals.amountPaid > 0 ? 78 : 40) + (doc.showWords ? 20 : 0);
  ensureSpace(totBlockH);
  y -= 10;

  const boxW = 225;
  const boxX = PW - M - boxW;
  for (const [k, v] of summaryLines) {
    page.drawText(pdfSafeText(k), { x: boxX + 8, y, size: 9.5, font: fontReg, color: muted });
    drawRight(v, PW - M - 8, y, fontReg, 9.5, black);
    y -= 16;
  }

  // Total bar
  const barH = 26;
  if (tpl === 'minimal') {
    page.drawRectangle({ x: boxX, y: y - 8, width: boxW, height: barH, borderColor: black, borderWidth: 1.2, color: rgb(1, 1, 1) });
  } else {
    page.drawRectangle({ x: boxX, y: y - 8, width: boxW, height: barH, color: accentRgb, borderColor: black, borderWidth: 1.5 });
  }
  const barInk = tpl === 'minimal' ? black : accentInkRgb;
  page.drawText('Total', { x: boxX + 10, y: y + 1, size: 11.5, font: fontBold, color: barInk });
  drawRight(fmt(totals.total), PW - M - 10, y + 1, fontBold, 11.5, barInk);
  y -= 28;

  if (totals.amountPaid > 0) {
    page.drawText('Amount paid', { x: boxX + 8, y, size: 9.5, font: fontReg, color: muted });
    drawRight(`-${fmt(totals.amountPaid)}`, PW - M - 8, y, fontReg, 9.5, muted);
    y -= 18;
    page.drawRectangle({ x: boxX, y: y - 8, width: boxW, height: 24, borderColor: black, borderWidth: 1.2, color: rgb(1, 1, 1) });
    page.drawText('Balance due', { x: boxX + 10, y: y, size: 10.5, font: fontBold, color: black });
    drawRight(fmt(totals.balanceDue), PW - M - 10, y, fontBold, 10.5, black);
    y -= 24;
  }

  if (doc.showWords) {
    const wt = totals.amountPaid > 0 ? totals.balanceDue : totals.total;
    const wl = totals.amountPaid > 0 ? 'Balance due in words' : 'Total in words';
    const wLines = wrapTextLines(`${wl}: ${amountToWords(wt, doc.currency, doc.locale)}`, fontItal, 8.8, CW);
    for (const l of wLines) {
      drawRight(l, PW - M, y, fontItal, 8.8, muted);
      y -= 12;
    }
  }

  // Payment details & vector QR code
  const hasPay = Boolean(doc.paymentDetails?.trim() || qrMatrix);
  if (hasPay) {
    ensureSpace(105);
    y -= 14;
    page.drawLine({ start: { x: M, y }, end: { x: PW - M, y }, thickness: 0.7, color: lineCol });
    y -= 16;
    const payTopY = y;
    let payBottomY = y;
    if (doc.paymentDetails?.trim()) {
      page.drawText('PAYMENT DETAILS', { x: M, y: payBottomY, size: 8, font: fontBold, color: muted });
      payBottomY -= 13;
      for (const l of wrapTextLines(doc.paymentDetails, fontReg, 9, qrMatrix ? CW - 110 : CW)) {
        page.drawText(l, { x: M, y: payBottomY, size: 9, font: fontReg, color: muted });
        payBottomY -= 12;
      }
    }
    if (qrMatrix && qrMatrix.length) {
      const qrSize = 76;
      const cell = qrSize / qrMatrix.length;
      const qx = PW - M - qrSize;
      const qy = payTopY - qrSize + 8;
      for (let r = 0; r < qrMatrix.length; r += 1) {
        for (let c = 0; c < qrMatrix[r].length; c += 1) {
          if (qrMatrix[r][c]) {
            page.drawRectangle({
              x: qx + c * cell,
              y: qy + (qrMatrix.length - 1 - r) * cell,
              width: cell + 0.15,
              height: cell + 0.15,
              color: black,
            });
          }
        }
      }
      drawRight('Scan to pay', PW - M - 12, qy - 11, fontBold, 7.8, muted);
      payBottomY = Math.min(payBottomY, qy - 18);
    }
    y = payBottomY - 10;
  }

  // Notes, Terms, and Signature
  const hasFooter = Boolean(doc.notes?.trim() || doc.terms?.trim() || doc.signatureDataUrl || doc.signerName?.trim());
  if (hasFooter) {
    ensureSpace(95);
    const footTop = y;
    let notesY = footTop;
    const maxNotesW = (doc.signatureDataUrl || doc.signerName?.trim()) ? CW - 190 : CW;
    if (doc.notes?.trim()) {
      page.drawText('NOTES', { x: M, y: notesY, size: 8, font: fontBold, color: muted });
      notesY -= 12.5;
      for (const l of wrapTextLines(doc.notes, fontReg, 9, maxNotesW)) {
        page.drawText(l, { x: M, y: notesY, size: 9, font: fontReg, color: muted });
        notesY -= 12;
      }
      notesY -= 6;
    }
    if (doc.terms?.trim()) {
      page.drawText('TERMS', { x: M, y: notesY, size: 8, font: fontBold, color: muted });
      notesY -= 12.5;
      for (const l of wrapTextLines(doc.terms, fontReg, 9, maxNotesW)) {
        page.drawText(l, { x: M, y: notesY, size: 9, font: fontReg, color: muted });
        notesY -= 12;
      }
    }

    if (doc.signatureDataUrl || doc.signerName?.trim()) {
      const sigX = PW - M - 165;
      let sigLineY = footTop - 44;
      if (doc.signatureDataUrl) {
        try {
          const sigImg = await embedDataUrlImage(pdfDoc, doc.signatureDataUrl);
          if (sigImg) {
            const scale = Math.min(145 / sigImg.width, 42 / sigImg.height, 1);
            const sw = sigImg.width * scale;
            const sh = sigImg.height * scale;
            page.drawImage(sigImg, { x: sigX + (165 - sw) / 2, y: sigLineY + 5, width: sw, height: sh });
          }
        } catch {}
      } else if (doc.signerName?.trim()) {
        const sName = pdfSafeText(doc.signerName.trim());
        const tw = fontScript.widthOfTextAtSize(sName, 20);
        page.drawText(sName, {
          x: sigX + Math.max(0, (165 - tw) / 2),
          y: sigLineY + 10,
          size: 20,
          font: fontScript,
          color: rgb(0.1, 0.17, 0.43),
        });
      }
      page.drawLine({ start: { x: sigX, y: sigLineY }, end: { x: sigX + 165, y: sigLineY }, thickness: 0.8, color: muted });
      const cap = pdfSafeText(doc.signerName?.trim() || 'Authorized signature');
      const capW = fontReg.widthOfTextAtSize(cap, 8.5);
      page.drawText(cap, { x: sigX + Math.max(0, (165 - capW) / 2), y: sigLineY - 12, size: 8.5, font: fontReg, color: muted });
    }
  }

  return pdfDoc.save();
}
