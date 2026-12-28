// node make.js <applicant code> [folder]   writes that applicant's own material and key.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { RULES, deskSource, runTest } = require('./rules');

const FAULTS = 5;
// How many of them already show up in ordinary orders. The same for everybody, so that no one gets an easier page.
const EASY = 2;

// A small random generator that gives the same numbers for the same applicant code.
function numbers(code) {
  let block = crypto.createHash('sha256').update('junior-tester-task ' + code).digest(), at = 0;
  return n => {
    if (at + 4 > block.length) { block = crypto.createHash('sha256').update(block).digest(); at = 0; }
    const value = block.readUInt32LE(at); at += 4;
    return value % n;
  };
}
const pick = (next, list) => list[next(list.length)];
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

function settingsFor(next) {
  const price = pick(next, [47, 53, 59, 61, 67, 73, 79, 83]);
  const bulkFrom = pick(next, [10, 12, 15, 20]);
  const bulkPercent = pick(next, [8, 10, 12, 15]);
  return {
    shop: pick(next, ['Kesari Notebooks', 'Mahanadi Lunch Boxes', 'Tara Desk Lamps', 'Puri Tea Tins', 'Nilgiri Soap Bars', 'Banyan Water Bottles']),
    price, bulkFrom, bulkPercent,
    max: bulkFrom * 5,
    fee: pick(next, [40, 49, 60, 75]),
    // Between the discounted and the full price of a bulk order, so that rule 3 can be tested.
    freeFrom: Math.round(price * (bulkFrom + 2) * (200 - bulkPercent) / 200),
    coupon: pick(next, ['MONSOON', 'DIWALI', 'WELCOME', 'HARVEST']) + pick(next, [5, 7, 25, 50]),
    couponOff: pick(next, [30, 40, 50]),
    couponFrom: price * 5,
    gst: pick(next, [5, 12, 18]),
    lead: pick(next, [2, 3, 4]),
    noteMax: pick(next, [60, 80]),
    today: addDays('2027-01-04', next(7)),
  };
}

// Tests that a careful person would think of. Used to make sure that every fault can be found.
function carefulTests(s) {
  const good = { quantity: 2, phone: '9876543210', note: 'Leave at the gate', coupon: '', date: '', presses: 1, newQuantity: null, cancel: false };
  const days = [];
  for (let n = s.lead - 1; n < s.lead + 8; n++) days.push(addDays(s.today, n));
  good.date = days.find((d, i) => i >= 2 && new Date(d).getUTCDay() !== 0);
  const list = [good];
  for (const quantity of [1, s.max, s.max + 1, s.bulkFrom, s.bulkFrom + 1, s.bulkFrom + 2, 3, 4, 5, 6, 7, 8, 9]) list.push({ ...good, quantity });
  for (const phone of ['98765 43210', '987654321', '5876543210']) list.push({ ...good, phone });
  for (const note of ['Salt & pepper', 'Flat 2+3', 'x'.repeat(s.noteMax)]) list.push({ ...good, note });
  for (const coupon of [s.coupon.toLowerCase(), s.coupon + ' ']) list.push({ ...good, quantity: 8, coupon });
  for (const date of days) list.push({ ...good, date });
  list.push({ ...good, coupon: s.coupon }, { ...good, presses: 2 }, { ...good, cancel: true });
  for (const newQuantity of [3, 7, s.bulkFrom + 3]) list.push({ ...good, newQuantity });
  return list;
}

// Orders like the ones that come in every day, without looking for an edge.
function ordinaryTests(s) {
  const good = carefulTests(s)[0];
  return [good, { ...good, quantity: 5, note: 'Call before you come' }, { ...good, quantity: 8, coupon: s.coupon },
    { ...good, newQuantity: 3 }, { ...good, cancel: true }];
}

// A test proves a fault if that fault alone changes what the rule tells you to look at,
// and if the applicant's own page, with all its faults, shows something wrong there too.
function proves(settings, faults, rule, test) {
  const right = runTest(settings, {}, test)[rule.look];
  const alone = runTest(settings, { [rule.id]: faults[rule.id] }, test)[rule.look];
  const onPage = runTest(settings, faults, test)[rule.look];
  return right !== undefined && onPage !== undefined && alone !== right && onPage !== right;
}

function caseFor(code) {
  const next = numbers(code);
  for (;;) {
    const settings = settingsFor(next);
    const ids = RULES.map(r => r.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = next(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const faults = {};
    for (const id of ids.slice(0, FAULTS).sort((a, b) => a - b)) faults[id] = pick(next, Object.keys(RULES[id - 1].faults));
    const loud = Object.keys(faults).filter(id => !RULES[id - 1].faults[faults[id]].quiet).length;
    const tests = carefulTests(settings);
    const easy = Object.keys(faults).filter(id => ordinaryTests(settings).some(t => proves(settings, faults, RULES[id - 1], t))).length;
    const findable = Object.keys(faults).every(id => tests.some(t => proves(settings, faults, RULES[id - 1], t)));
    // One or two faults that the user sees, the rest quiet: otherwise "what to fix first" has no answer.
    if (loud >= 1 && loud <= 2 && easy === EASY && findable) return { code, settings, faults };
  }
}

function write(code, folder) {
  const c = caseFor(code);
  const fill = (file, values) => Object.entries(values).reduce(
    (text, [name, value]) => text.split(`{{${name}}}`).join(value), fs.readFileSync(path.join(__dirname, 'pages', file), 'utf8'));
  const rules = RULES.map(r => `<li><b>${r.name}.</b> ${r.text(c.settings)}</li>`).join('\n');
  const names = JSON.stringify(RULES.map(r => ({ id: r.id, name: r.name, look: r.look })));
  fs.mkdirSync(path.join(folder, 'applicant'), { recursive: true });
  const values = { CODE: code, SHOP: c.settings.shop, PRICE: c.settings.price, TODAY: c.settings.today, RULES: rules, NAMES: names, DESK: deskSource(c.settings, c.faults) };
  for (const file of ['1-start-here.html', '2-order-desk.html', '3-hand-in.html']) fs.writeFileSync(path.join(folder, 'applicant', file), fill(file, values));
  fs.writeFileSync(path.join(folder, 'KEY-do-not-send.json'), JSON.stringify(c, null, 2));
  return c;
}

module.exports = { caseFor, carefulTests, ordinaryTests, proves, write };
if (require.main === module) {
  const code = process.argv[2];
  if (!code || !/^[A-Za-z0-9-]+$/.test(code)) { console.error('Usage: node make.js <applicant code: letters, digits, -> [folder]'); process.exit(1); }
  const folder = process.argv[3] || path.join('out', code);
  write(code, folder);
  console.log(`Send ${path.join(folder, 'applicant')} to the applicant. Keep the key.`);
}
