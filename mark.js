// node mark.js <key.json> <findings.json>   marks one hand-in. Fixed rules only, no AI.
'use strict';
const fs = require('fs');
const { RULES, runTest } = require('./rules');
const { proves } = require('./make');

const same = (a, b) => String(a).trim() === String(b).trim();
const text = v => typeof v === 'string' ? v : '';

// Hand-ins come from strangers: anything odd in them becomes a test that proves nothing.
function cleanTest(t) {
  t = t && typeof t === 'object' ? t : {};
  const whole = v => Number.isInteger(v) && Math.abs(v) < 1e6 ? v : null;
  return { quantity: whole(t.quantity), phone: text(t.phone).slice(0, 100), note: text(t.note).slice(0, 500), coupon: text(t.coupon).slice(0, 100),
    date: text(t.date).slice(0, 20), presses: Math.min(Math.max(whole(t.presses) || 1, 1), 5), newQuantity: whole(t.newQuantity), cancel: t.cancel === true };
}

function mark(key, handIn) {
  const { settings, faults } = key;
  const rows = {};
  for (const f of Array.isArray(handIn.findings) ? handIn.findings : []) if (f && RULES.some(r => r.id === f.rule)) rows[f.rule] = f;
  const broken = Object.keys(faults).length;
  let found = 0, alarms = 0, wrongWorks = 0, proof = 0, tested = 0;
  const reasons = [], questions = [];
  for (const rule of RULES) {
    const row = rows[rule.id] || { verdict: 'not tested' };
    const label = `Rule ${rule.id}, ${rule.name}`;
    const fault = faults[rule.id];
    if (row.verdict === 'broken' || row.verdict === 'works') tested++;
    if (row.verdict === 'broken' && fault) {
      // Calling a rule broken without a test that shows it could be a guess: half the points.
      found += 0.5;
      const test = cleanTest(row.test);
      const right = runTest(settings, {}, test)[rule.look];
      const onPage = runTest(settings, faults, test)[rule.look];
      if (!proves(settings, faults, rule, test)) {
        reasons.push(`${label}: found, but the test handed in does not show it. The fault: ${fault}.`);
        questions.push(`${label}: "Show me on the page how you saw this." Their test does not bring the fault up. A good answer finds a better test on the spot.`);
      } else {
        const values = same(row.saw, onPage) + same(row.should, right);
        found += 0.5;
        proof += 1 + values / 2;
        reasons.push(`${label}: found and shown (${fault}).` + (values < 2 ? ` One of the two values is wrong: the page shows "${onPage}", right is "${right}".` : ''));
        if (values < 2) questions.push(`${label}: "How did you work out what the page should have shown?" Right was "${right}", they wrote "${text(row.should)}".`);
      }
    } else if (row.verdict === 'broken') {
      alarms++;
      reasons.push(`${label}: reported as broken, but it works.`);
      questions.push(`${label}: "What made you call this broken?" It works. Listen for whether another fault misled them and whether they can tell the two apart.`);
    } else if (fault) {
      if (row.verdict === 'works') wrongWorks++;
      reasons.push(`${label}: missed${row.verdict === 'works' ? ', they say it works' : ', not tested'} (${fault}).`);
      questions.push(`${label}: "Which values did you try here, and why those?" They missed that it ${row.verdict === 'works' ? 'is broken' : 'was left out'}. A good answer names the edge they did not try.`);
    }
  }
  const first = RULES.some(r => r.id === handIn.fixFirst) ? handIn.fixFirst : null;
  const firstRight = Boolean(faults[first]) && RULES[first - 1].faults[faults[first]].quiet && (rows[first] || {}).verdict === 'broken';
  reasons.push(firstRight ? `Fix first: rule ${first}. Right, it puts something wrong in saved orders without a word.`
    : `Fix first: ${first ? 'rule ' + first : 'nothing chosen'}. Not a fault that goes wrong quietly in a saved order.`);
  // "Not tested" costs nothing here: an honest gap is better than a wrong "works".
  // Without a finding there is nothing to rely on, so no points for the absence of mistakes.
  const reliable = found ? Math.max(0, 20 - 5 * alarms - 4 * wrongWorks) : 0;
  const parts = { 'Finds the faults': 40 * found / broken, 'Shows each one': 30 * proof / (2 * broken), 'Can be relied on': reliable, 'What to fix first': firstRight ? 10 : 0 };
  const score = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
  return { code: key.code, score, parts, tested, reasons, questions: questions.slice(0, 5) };
}

module.exports = { mark };
if (require.main === module) {
  const [keyFile, handInFile] = process.argv.slice(2);
  if (!handInFile) { console.error('Usage: node mark.js <key.json> <findings.json>'); process.exit(1); }
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8')), handIn = JSON.parse(fs.readFileSync(handInFile, 'utf8'));
  if (handIn.code !== key.code) { console.error(`This hand-in is for "${handIn.code}", the key is for "${key.code}".`); process.exit(1); }
  const r = mark(key, handIn);
  console.log(`${r.code}: ${r.score} of 100, ${r.tested} of 12 rules tested\n`);
  for (const [name, points] of Object.entries(r.parts)) console.log(`  ${name.padEnd(18)} ${+points.toFixed(1)}`);
  console.log('\nWhy\n' + r.reasons.map(x => '  ' + x).join('\n'));
  if (r.questions.length) console.log('\nAsk them\n' + r.questions.map(x => '  ' + x).join('\n'));
}
