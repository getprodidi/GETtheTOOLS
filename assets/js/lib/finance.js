// Money calculations for the business tools. Pure functions, usable in Node.

export const round2 = (value) => Math.round(value * 100) / 100;

export const percentOf = (percent, value) => (percent / 100) * value;

export const whatPercent = (part, whole) => (whole === 0 ? NaN : (part / whole) * 100);

export const percentChange = (from, to) => (from === 0 ? NaN : ((to - from) / Math.abs(from)) * 100);

export function discount({ price, percent, tax = 0 }) {
  const saved = round2((price * percent) / 100);
  const finalPrice = price - saved;
  return { saved, finalPrice, taxAmount: round2((finalPrice * tax) / 100), withTax: round2(finalPrice * (1 + tax / 100)) };
}

/** mode "add": the amount is the net price. mode "remove": the amount already includes the tax. */
export function tax({ amount, rate, mode = 'add' }) {
  if (mode === 'remove') {
    const net = amount / (1 + rate / 100);
    return { net: round2(net), tax: round2(amount - net), gross: round2(amount) };
  }
  return { net: round2(amount), tax: round2((amount * rate) / 100), gross: round2(amount * (1 + rate / 100)) };
}

export function tip({ bill, tip: percent = 15, people = 1, roundUp = false }) {
  let tipAmount = (bill * percent) / 100;
  let total = bill + tipAmount;
  if (roundUp) {
    total = Math.ceil(total);
    tipAmount = total - bill;
  }
  return {
    tipAmount: round2(tipAmount), total: round2(total), people,
    perPerson: round2(total / people), tipPerPerson: round2(tipAmount / people), billPerPerson: round2(bill / people),
  };
}

/** Monthly payment and a per-year summary of an amortized loan with a fixed rate. */
export function loan({ amount, apr = 0, years = 0, months = 0 }) {
  const count = Math.round(years * 12 + months);
  if (!(count > 0)) return null;
  const rate = apr / 100 / 12;
  const payment = rate ? (amount * rate) / (1 - (1 + rate) ** -count) : amount / count;
  let balance = amount;
  let prevMonth = 0;
  let principalPaid = 0;
  let interestPaid = 0;
  const schedule = [];
  for (let month = 1; month <= count; month += 1) {
    const interest = balance * rate;
    const principal = Math.min(balance, payment - interest);
    balance -= principal;
    principalPaid += principal;
    interestPaid += interest;
    if (month % 12 === 0 || month === count) {
      schedule.push({ year: Math.ceil(month / 12), months: month - prevMonth, principal: round2(principalPaid), interest: round2(interestPaid), balance: round2(balance) });
      prevMonth = month;
      principalPaid = 0;
      interestPaid = 0;
    }
  }
  return {
    months: count,
    payment: round2(payment),
    totalPaid: round2(payment * count),
    interest: round2(payment * count - amount),
    schedule,
  };
}

/** Balance after the term, with optional regular deposits at the end of each period. */
export function compound({ principal = 0, rate = 0, years = 0, deposits = 0, perYear = 12, compoundPerYear = 12 }) {
  const periods = compoundPerYear;
  const totalPeriods = Math.round(years * periods);
  const periodicRate = rate / 100 / periods;
  const depositPerCompound = (deposits * perYear) / periods;
  let balance = principal;
  const growth = [{ year: 0, balance: round2(balance), deposits: 0 }];
  for (let period = 1; period <= totalPeriods; period += 1) {
    balance = balance * (1 + periodicRate) + depositPerCompound;
    if (period % periods === 0 || period === totalPeriods) growth.push({ year: round2(period / periods), balance: round2(balance), deposits: round2(principal + depositPerCompound * period) });
  }
  return { balance: round2(balance), contributed: round2(principal + depositPerCompound * totalPeriods), interest: round2(balance - principal - depositPerCompound * totalPeriods), growth };
}

export function invoiceTotals(items, { taxRate = 0, discount = 0, shipping = 0 } = {}) {
  const subtotal = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0);
  const discountAmount = (subtotal * discount) / 100;
  const taxable = subtotal - discountAmount + shipping;
  const tax = (taxable * taxRate) / 100;
  return { subtotal: round2(subtotal), discount: round2(discountAmount), shipping: round2(shipping), tax: round2(tax), total: round2(taxable + tax) };
}

/** Split a bill fairly, in whole units of currency, so the shares add up exactly to the total. */
export function splitEvenly(total, parts) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / parts);
  const remainder = cents - base * parts;
  return Array.from({ length: parts }, (_, index) => (base + (index < remainder ? 1 : 0)) / 100);
}

export function grossMargin({ revenue, cost }) {
  const profit = revenue - cost;
  return { profit: round2(profit), margin: revenue === 0 ? NaN : (profit / revenue) * 100, markup: cost === 0 ? NaN : (profit / cost) * 100 };
}

export function hourlyRate({ salary = 0, hourly = 0, hours = 40, weeks = 52 }) {
  const yearly = salary || hourly * hours * weeks;
  const perHour = yearly / (hours * weeks);
  return { yearly: round2(yearly), hourly: round2(perHour), monthly: round2(yearly / 12), weekly: round2(yearly / weeks), daily: round2(perHour * 8) };
}
