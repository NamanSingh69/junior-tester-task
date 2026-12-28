// The twelve rules of the order desk. Each rule has one right piece of code and
// one or more faulty ones. An applicant's page is put together from these pieces,
// and the marker runs the very same pieces, so the page and the key cannot differ.
'use strict';

// "look" is the one thing on the page that shows whether the rule holds.
// "quiet" faults put something wrong in a saved order without a word.
// The others refuse something they should accept, so the user notices.
const RULES = [
  { id: 1, look: 'accepted', name: 'Quantity',
    text: s => `An order has 1 to ${s.max} pieces, whole numbers only. Both 1 and ${s.max} are fine.`,
    right: `function quantityOk(q) { return Number.isInteger(q) && q >= 1 && q <= S.max; }`,
    faults: {
      'refuses the largest allowed quantity': { quiet: false, code: `function quantityOk(q) { return Number.isInteger(q) && q >= 1 && q < S.max; }` },
      'accepts one piece too many': { quiet: true, code: `function quantityOk(q) { return Number.isInteger(q) && q >= 1 && q <= S.max + 1; }` } } },
  { id: 2, look: 'total', name: 'Bulk discount',
    text: s => `From ${s.bulkFrom} pieces on, the goods cost ${s.bulkPercent} % less. ${s.bulkFrom} pieces already count.`,
    right: `function discountPercent(q) { return q >= S.bulkFrom ? S.bulkPercent : 0; }`,
    faults: {
      'discount starts one piece too late': { quiet: true, code: `function discountPercent(q) { return q > S.bulkFrom ? S.bulkPercent : 0; }` } } },
  { id: 3, look: 'total', name: 'Delivery',
    text: s => `Delivery costs Rs ${s.fee}. It is free when the goods, after the bulk discount and before any coupon, come to Rs ${s.freeFrom} or more.`,
    right: `function deliveryFee(goods, goodsAfterDiscount) { return goodsAfterDiscount >= S.freeFrom ? 0 : S.fee; }`,
    faults: {
      'free delivery looks at the price before the discount': { quiet: true, code: `function deliveryFee(goods, goodsAfterDiscount) { return goods >= S.freeFrom ? 0 : S.fee; }` } } },
  { id: 4, look: 'accepted', name: 'Phone',
    text: () => `A phone number has 10 digits and starts with 6, 7, 8 or 9. Spaces between the digits are fine. Anything else is refused.`,
    right: `function phoneOk(p) { return /^[6-9][0-9]{9}$/.test(p.replace(/ /g, '')); }`,
    faults: {
      'refuses a number with spaces': { quiet: false, code: `function phoneOk(p) { return /^[6-9][0-9]{9}$/.test(p); }` },
      'accepts a number with a digit missing': { quiet: true, code: `function phoneOk(p) { return /^[6-9][0-9]{8,9}$/.test(p.replace(/ /g, '')); }` },
      'accepts any first digit': { quiet: true, code: `function phoneOk(p) { return /^[0-9]{10}$/.test(p.replace(/ /g, '')); }` } } },
  { id: 5, look: 'note', name: 'Note',
    text: s => `The note is saved exactly as typed, every sign, up to ${s.noteMax} characters.`,
    right: `function noteToSave(n) { return n; }`,
    faults: {
      'the note ends at an & sign': { quiet: true, code: `function noteToSave(n) { return n.split('&')[0]; }` },
      'a plus sign becomes a space': { quiet: true, code: `function noteToSave(n) { return n.split('+').join(' '); }` },
      'a long note is cut': { quiet: true, code: `function noteToSave(n) { return n.slice(0, S.noteMax - 20); }` } } },
  { id: 6, look: 'total', name: 'Coupon spelling',
    text: s => `The coupon is ${s.coupon}. Small letters, and spaces before or after it, make no difference.`,
    right: `function couponKnown(c) { return c.trim().toUpperCase() === S.coupon; }`,
    faults: {
      'small letters are not recognised': { quiet: true, code: `function couponKnown(c) { return c.trim() === S.coupon; }` },
      'a space after the coupon is not ignored': { quiet: true, code: `function couponKnown(c) { return c.toUpperCase() === S.coupon; }` } } },
  { id: 7, look: 'total', name: 'Coupon value',
    text: s => `The coupon takes Rs ${s.couponOff} off the goods, but only when they come to Rs ${s.couponFrom} or more after the bulk discount.`,
    right: `function couponAllowed(goodsAfterDiscount) { return goodsAfterDiscount >= S.couponFrom; }`,
    faults: {
      'the coupon works for small orders too': { quiet: true, code: `function couponAllowed(goodsAfterDiscount) { return goodsAfterDiscount >= S.couponOff; }` } } },
  { id: 8, look: 'accepted', name: 'Delivery day',
    text: s => `Orders are delivered ${s.lead} days after today at the earliest, and never on a Sunday. Exactly ${s.lead} days after today is fine.`,
    right: `function dayOk(days, weekday) { return days >= S.lead && weekday !== 0; }`,
    faults: {
      'accepts a Sunday': { quiet: true, code: `function dayOk(days, weekday) { return days >= S.lead; }` },
      'accepts a day too early': { quiet: true, code: `function dayOk(days, weekday) { return days >= S.lead - 1 && weekday !== 0; }` },
      'refuses the first possible day': { quiet: false, code: `function dayOk(days, weekday) { return days > S.lead && weekday !== 0; }` } } },
  { id: 9, look: 'orders', name: 'Saving twice',
    text: () => `Pressing Save again without changing anything does not make a second order.`,
    right: `function isRepeat(before, now) { return before === now; }`,
    faults: {
      'a second press makes a second order': { quiet: true, code: `function isRepeat(before, now) { return false; }` } } },
  { id: 10, look: 'newTotal', name: 'Changing an order',
    text: () => `When the quantity of a saved order is changed, its total is worked out again from the start, by all the rules above.`,
    right: `function totalAfterChange(order, q) { return price(q, order.coupon).total; }`,
    faults: {
      'the old total stays': { quiet: true, code: `function totalAfterChange(order, q) { return order.total; }` },
      'the old total is only scaled up or down': { quiet: true, code: `function totalAfterChange(order, q) { return Math.round(order.total / order.quantity * q); }` } } },
  { id: 11, look: 'total', name: 'Rounding',
    text: s => `${s.gst} % GST is added to the goods after discount and coupon, not to the delivery. The total is then rounded to the nearest whole rupee; 50 paise go up.`,
    right: `function toRupees(parts) { return Math.floor((parts + 5000) / 10000); }`,
    faults: {
      'the total is always rounded down': { quiet: true, code: `function toRupees(parts) { return Math.floor(parts / 10000); }` },
      'the total is always rounded up': { quiet: true, code: `function toRupees(parts) { return Math.ceil(parts / 10000); }` } } },
  { id: 12, look: 'dayTotal', name: 'Cancelled orders',
    text: () => `A cancelled order stays in the list but no longer counts in "All orders together".`,
    right: `function countsInDayTotal(order) { return !order.cancelled; }`,
    faults: {
      'cancelled orders still count': { quiet: true, code: `function countsInDayTotal(order) { return true; }` } } },
];

// The part that is the same for everybody.
const DESK = `
function price(q, coupon) {
  const goods = S.price * q;
  const after = goods * (100 - discountPercent(q)) / 100;
  const off = couponKnown(coupon) && couponAllowed(after) ? S.couponOff : 0;
  const delivery = deliveryFee(goods, after);
  // Counted in ten-thousandths of a rupee, so that nothing is lost before rounding.
  const parts = Math.round((after - off) * 100) * (100 + S.gst) + delivery * 10000;
  return { goods, after, off, delivery, total: toRupees(parts) };
}
function dayNumber(text) {
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : NaN;
}
function problem(form) {
  if (!quantityOk(form.quantity)) return 'Please check the quantity.';
  if (!phoneOk(form.phone)) return 'Please check the phone number.';
  if (form.note.length > S.noteMax) return 'The note is too long.';
  const day = dayNumber(form.date);
  if (Number.isNaN(day)) return 'Please choose a delivery day.';
  if (!dayOk(day - dayNumber(S.today), (day + 4) % 7)) return 'We cannot deliver on that day.';
  return '';
}
function newDesk() { return { orders: [], last: null }; }
function save(desk, form) {
  const text = JSON.stringify(form);
  const wrong = problem(form);
  if (wrong) return wrong;
  if (isRepeat(desk.last, text)) return 'This order is already saved.';
  desk.last = text;
  desk.orders.push({ quantity: form.quantity, phone: form.phone, coupon: form.coupon, date: form.date,
    note: noteToSave(form.note), total: price(form.quantity, form.coupon).total, cancelled: false });
  return 'Saved.';
}
function change(order, q) {
  if (!quantityOk(q)) return 'Please check the quantity.';
  order.total = totalAfterChange(order, q);
  order.quantity = q;
  return 'Changed.';
}
function dayTotal(desk) {
  return desk.orders.filter(countsInDayTotal).reduce((sum, o) => sum + o.total, 0);
}`;

// faults: { ruleId: 'name of the fault' }. No faults gives the right desk.
function deskSource(settings, faults) {
  const pieces = RULES.map(r => faults[r.id] ? r.faults[faults[r.id]].code : r.right);
  return `const S = ${JSON.stringify(settings)};\n${pieces.join('\n')}\n${DESK}`;
}

const cache = new Map();
// Runs one test the way a person does it on the page and says what the page shows.
function runTest(settings, faults, test) {
  const key = JSON.stringify([settings, faults]);
  if (!cache.has(key)) {
    cache.set(key, new Function(`${deskSource(settings, faults)}\nreturn { newDesk, save, change, dayTotal };`)());
  }
  const d = cache.get(key);
  const desk = d.newDesk();
  const form = { quantity: test.quantity, phone: test.phone, note: test.note, coupon: test.coupon, date: test.date };
  const first = d.save(desk, form);
  for (let i = 1; i < test.presses; i++) d.save(desk, form);
  const order = desk.orders[0];
  const seen = { accepted: first === 'Saved.' ? 'accepted' : 'refused', orders: desk.orders.length };
  if (order) {
    seen.total = order.total;
    seen.note = order.note;
    if (test.newQuantity !== null && d.change(order, test.newQuantity) === 'Changed.') seen.newTotal = order.total;
    if (test.cancel) order.cancelled = true;
    seen.dayTotal = d.dayTotal(desk);
  }
  return seen;
}

module.exports = { RULES, deskSource, runTest };
