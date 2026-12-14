const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({});
const source = fs.readFileSync(path.join(__dirname, '..', 'model-data.js'), 'utf8');
vm.runInContext(source, context, { filename: 'model-data.js' });
const scoreModel = vm.runInContext('scoreModel', context);
const modelFromRecords = vm.runInContext('modelFromRecords', context);

function calculate(rows) {
  const indicators = new Map(rows.map(([baseline], index) => [index, { baseline }]));
  const rules = rows.flatMap(([, deltas], indicator) => deltas.map(delta => ({
    indicator,
    delta,
    conditions: [{ variable: 'policy', option: 'selected' }]
  })));
  const { results, scale } = scoreModel(indicators, rules, new Map([['policy', 'selected']]));
  return {
    scale,
    raw: [...results.values()].map(result => result.total),
    scores: [...results.values()].map(result => result.score)
  };
}

test('upper violations scale all adjustments from their own baselines', () => {
  const result = calculate([[50, [10]], [50, []], [50, [80]]]);
  assert.equal(result.scale, 0.625);
  assert.deepEqual(result.raw, [60, 50, 130]);
  assert.deepEqual(result.scores, [56.25, 50, 100]);
});

test('lower violations scale all adjustments and preserve unchanged baselines', () => {
  const result = calculate([[50, [-80]], [50, [20]], [25, []]]);
  assert.equal(result.scale, 0.625);
  assert.deepEqual(result.scores, [0, 62.5, 25]);
});

test('the lower bound supplies the smaller factor when both bounds are exceeded', () => {
  const result = calculate([[50, [80]], [50, [-100]], [50, [10]]]);
  assert.equal(result.scale, 0.5);
  assert.deepEqual(result.scores, [90, 0, 55]);
});

test('the upper bound supplies the smaller factor with mixed baselines', () => {
  const result = calculate([[80, [40]], [50, [-70]], [20, [40]], [75, []]]);
  assert.equal(result.scale, 0.5);
  assert.deepEqual(result.scores, [100, 15, 40, 75]);
});

test('exact boundaries and in-range scores require no scaling', () => {
  const result = calculate([[50, [50]], [30, [-30]], [25, []], [40, [30, -5]]]);
  assert.equal(result.scale, 1);
  assert.deepEqual(result.scores, [100, 0, 25, 65]);
});

test('upper-bound decimal drift at baseline 100 does not erase other adjustments', () => {
  const result = calculate([[100, [-0.1, -0.1, -0.1, 0.3]], [50, [10]], [0, []]]);
  assert.ok(result.raw[0] > 100, 'fixture must reproduce upper-bound drift');
  assert.equal(result.scale, 1);
  assert.deepEqual(result.scores, [100, 60, 0]);
});

test('lower-bound decimal drift at baseline 0 does not erase other adjustments', () => {
  const result = calculate([[0, [-100, 0.1, 0.1, 0.1, -0.3, 100]], [50, [10]], [100, []]]);
  assert.ok(result.raw[0] < 0, 'fixture must reproduce lower-bound drift');
  assert.equal(result.scale, 1);
  assert.deepEqual(result.scores, [0, 60, 100]);
});

test('small genuine boundary violations at baselines 0 and 100 still trigger scaling', () => {
  const upper = calculate([[100, [1e-10]], [50, [10]]]);
  const lower = calculate([[0, [-1e-10]], [50, [10]]]);
  assert.equal(upper.scale, 0);
  assert.equal(lower.scale, 0);
  assert.deepEqual(upper.scores, [100, 50]);
  assert.deepEqual(lower.scores, [0, 50]);
});

test('fractional raw totals and final scores retain precision', () => {
  const result = calculate([[50, [100]], [20, [1.23456]], [70, []]]);
  assert.equal(result.raw[1], 20 + 1.23456);
  assert.equal(result.scale, 0.5);
  assert.equal(result.scores[1], 20.61728);
  assert.equal(result.scores[2], 70);
});

test('the record parser preserves each valid baseline, including 0 and 100', () => {
  const model = modelFromRecords([
    { id: 'policy', kind: 'variables', data: { options: [{ id: 'selected', label: 'Selected' }] } },
    { id: 'first', kind: 'indicators', data: { baseline: '80' } },
    { id: 'second', kind: 'indicators', data: { baseline: 0 } },
    { id: 'third', kind: 'indicators', data: { baseline: 100 } }
  ]);
  assert.deepEqual([...model.indicators.values()].map(indicator => indicator.baseline), [80, 0, 100]);
});

test('separate interaction records apply only when both choices match', () => {
  const options = [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }];
  const rule = { variable: 'appeals', option: 'on', indicator: 'accountability', delta: -5 };
  const interaction = { ...rule, variable2: 'collection', option2: 'on', delta: -15 };
  const { indicators, rules } = modelFromRecords([
    { id: 'appeals', kind: 'variables', data: { options } },
    { id: 'collection', kind: 'variables', data: { options } },
    { id: 'accountability', kind: 'indicators', data: { baseline: 50 } },
    { id: 'rule', kind: 'rules', data: rule },
    { id: 'interaction', kind: 'interactions', data: interaction },
    { id: 'invalid', kind: 'interactions', data: { ...interaction, option2: undefined } }
  ]);

  function score(appeals, collection) {
    const selections = new Map([['appeals', appeals], ['collection', collection]]);
    return scoreModel(indicators, rules, selections).results.get('accountability').score;
  }

  assert.equal(rules.length, 2);
  assert.equal(score('on', 'on'), 30);
  assert.equal(score('on', 'off'), 45);
  assert.equal(score('off', 'on'), 50);
  assert.equal(score('off', 'off'), 50);
});

test('interaction adjustments count toward upper and lower global scaling', () => {
  const options = [{ id: 'on', label: 'On' }];
  const records = [
    { id: 'a', kind: 'variables', data: { options } },
    { id: 'b', kind: 'variables', data: { options } },
    { id: 'target', kind: 'indicators', data: { baseline: 50 } },
    { id: 'other', kind: 'indicators', data: { baseline: 50 } },
    { kind: 'rules', data: { variable: 'a', option: 'on', indicator: 'other', delta: 10 } }
  ];
  const selections = new Map([['a', 'on'], ['b', 'on']]);

  for (const delta of [80, -80]) {
    const { indicators, rules } = modelFromRecords([...records, {
      kind: 'interactions',
      data: { variable: 'a', option: 'on', variable2: 'b', option2: 'on', indicator: 'target', delta }
    }]);
    const { results, scale } = scoreModel(indicators, rules, selections);
    assert.equal(scale, 0.625);
    assert.equal(results.get('target').score, delta > 0 ? 100 : 0);
    assert.equal(results.get('other').score, 56.25);
  }
});
