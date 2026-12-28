// Invented testers of different care. They show what a score means. They are not people.
// node testers.js [number of applicants]
'use strict';
const { RULES, runTest } = require('./rules');
const { caseFor, carefulTests, ordinaryTests } = require('./make');
const { mark } = require('./mark');

// Tries the tests, compares the page with the rules, and reports a rule when it differs there.
// "isolate": only blames a rule if no simpler explanation is left, as a careful person does.
function tester(c, tests, isolate) {
  const findings = [];
  for (const rule of RULES) {
    const hit = tests.find(t => {
      const page = runTest(c.settings, c.faults, t)[rule.look], right = runTest(c.settings, {}, t)[rule.look];
      if (page === undefined || right === undefined || page === right) return false;
      return !isolate || (c.faults[rule.id] && runTest(c.settings, { [rule.id]: c.faults[rule.id] }, t)[rule.look] !== right);
    });
    findings.push(hit ? { rule: rule.id, verdict: 'broken', test: hit, saw: String(runTest(c.settings, c.faults, hit)[rule.look]), should: String(runTest(c.settings, {}, hit)[rule.look]) }
      : { rule: rule.id, verdict: 'works' });
  }
  const broken = findings.filter(f => f.verdict === 'broken');
  const quiet = broken.find(f => c.faults[f.rule] && RULES[f.rule - 1].faults[c.faults[f.rule]].quiet);
  return { code: c.code, findings, fixFirst: (quiet || broken[0] || {}).rule || null };
}

const TESTERS = {
  'Tries every edge, finds the cause': c => tester(c, carefulTests(c.settings), true),
  'Tries every edge, blames every rule that looks wrong': c => tester(c, carefulTests(c.settings), false),
  'Tries only ordinary orders': c => tester(c, ordinaryTests(c.settings), true),
  'Calls everything broken, tests nothing': c => ({ code: c.code, fixFirst: 5, findings: RULES.map(r => ({ rule: r.id, verdict: 'broken', test: {}, saw: '', should: '' })) }),
  'Says that everything works': c => ({ code: c.code, fixFirst: null, findings: RULES.map(r => ({ rule: r.id, verdict: 'works' })) }),
};

module.exports = { TESTERS };
if (require.main === module) {
  const n = Number(process.argv[2]) || 300;
  console.log(`${n} applicants, each with different material\n`);
  for (const [name, hand] of Object.entries(TESTERS)) {
    const scores = [];
    for (let i = 0; i < n; i++) { const c = caseFor('A' + i); scores.push(mark(c, hand(c)).score); }
    scores.sort((a, b) => a - b);
    console.log(`${name.padEnd(54)} lowest ${scores[0]}, middle ${scores[n >> 1]}, highest ${scores[n - 1]}`);
  }
}
