'use strict';
const test = require('node:test'), assert = require('node:assert');
const { RULES, runTest } = require('../rules');
const { caseFor, carefulTests, proves } = require('../make');
const { mark } = require('../mark');
const { TESTERS } = require('../testers');
const [perfect, , ordinary, guesses, silent] = Object.values(TESTERS);
const many = Array.from({ length: 60 }, (_, i) => caseFor('T' + i));

test('the same code gives the same material, another code gives other material', () => {
  assert.deepStrictEqual(caseFor('A1'), caseFor('A1'));
  assert.ok(new Set(many.map(c => JSON.stringify([c.settings, c.faults]))).size === many.length);
});
test('every kind of fault is used and can be found', () => {
  const used = new Set();
  for (const c of many) for (const [id, name] of Object.entries(c.faults)) {
    used.add(id + name);
    assert.ok(carefulTests(c.settings).some(t => proves(c.settings, c.faults, RULES[id - 1], t)), c.code + ' ' + name);
  }
  assert.strictEqual(used.size, RULES.reduce((n, r) => n + Object.keys(r.faults).length, 0));
});
test('careful work gets 100, guessing and silence do not pay', () => {
  for (const c of many) {
    assert.strictEqual(mark(c, perfect(c)).score, 100, c.code);
    assert.ok(mark(c, guesses(c)).score <= 30);
    assert.strictEqual(mark(c, silent(c)).score, 0);
    assert.ok(mark(c, ordinary(c)).score < 50);
  }
});
test('a false alarm costs 5, and a wrong value costs less than a test that shows nothing', () => {
  const c = many[0], full = perfect(c), copy = () => JSON.parse(JSON.stringify(full));
  const alarm = copy(); alarm.findings.find(f => f.verdict === 'works').verdict = 'broken';
  assert.strictEqual(mark(c, alarm).score, 95);
  const value = copy(); value.findings.find(f => f.verdict === 'broken').should = 'something else';
  const nothing = copy(); nothing.findings.find(f => f.verdict === 'broken').test = {};
  assert.ok(mark(c, value).score > mark(c, nothing).score && mark(c, value).score < 100);
});
test('the right desk, worked out by hand', () => {
  const s = { price: 50, bulkFrom: 10, bulkPercent: 10, max: 50, fee: 40, freeFrom: 480, coupon: 'WELCOME5', couponOff: 30, couponFrom: 250, gst: 5, lead: 2, noteMax: 60, today: '2027-01-04' };
  const run = more => runTest(s, {}, { quantity: 1, phone: '98765 43210', note: 'A & B + C', coupon: '', date: '2027-01-06', presses: 1, newQuantity: null, cancel: false, ...more });
  assert.strictEqual(run({}).total, 93);                                      // 50 + 5 % = 52.50, + 40 = 92.50
  assert.strictEqual(run({ quantity: 10 }).total, 513);                       // 450 + 5 % = 472.50, + 40 = 512.50
  assert.strictEqual(run({ quantity: 11 }).total, 520);                       // 495 is over 480: 519.75, no delivery fee
  assert.strictEqual(run({ quantity: 5, coupon: ' welcome5' }).total, 271);   // 220 + 5 % = 231, + 40
  assert.strictEqual(run({ quantity: 4, coupon: 'WELCOME5' }).total, 250);    // too small for the coupon: 210 + 40
  assert.strictEqual(run({}).note, 'A & B + C');
  assert.strictEqual(run({ date: '2027-01-10' }).accepted, 'refused');        // a Sunday
  assert.strictEqual(run({ presses: 3 }).orders, 1);
  assert.strictEqual(run({ newQuantity: 11 }).newTotal, 520);
  assert.strictEqual(run({ cancel: true }).dayTotal, 0);
});
test('odd hand-ins are marked, not crashed on', () => {
  for (const h of [{}, { findings: 'x' }, { findings: [null, 7, { rule: 99 }, { rule: 1, verdict: 'broken', test: 'x' }, { rule: 2, verdict: 'broken', saw: {}, test: { quantity: 1e99, note: 5, presses: 1e9 } }], fixFirst: '__proto__' }])
    assert.ok(Number.isFinite(mark(many[0], h).score));
});
