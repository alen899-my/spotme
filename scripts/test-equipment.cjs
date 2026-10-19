// Run with: node scripts/test-equipment.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { adjustEquipmentWeight, changePlatePair, calcPlatesTotal, calculateEquipmentWeight } = require('../components/workout/setLogger/weightUtils.ts');
const { getDefaultPresets, getBarWeightKg, getPlateOptions, plateConfigFromSideWeight, resolveVisualConfigFromWeight, LB_TO_KG } = require('../components/workout/setLogger/equipmentUtils.ts');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
let result = { weightKg: 20, quantities: {} };
for (let i = 0; i < 3; i++) result = changePlatePair(result.weightKg, 20, result.quantities, 5, 1);
assert.equal(result.weightKg, 50);
assert.equal(result.quantities[5], 3); // Do not replace selected 5kg plates with larger plates.
result = changePlatePair(result.weightKg, 20, result.quantities, 5, -1);
assert.equal(result.weightKg, 40);
assert.equal(changePlatePair(40, 20, result.quantities, 25, -1).weightKg, 40);
assert.equal(changePlatePair(20.5, 20, {}, 5, 1).weightKg, 30.5); // Custom residual survives.
assert.equal(adjustEquipmentWeight(20, 0.5, false), 20.5); // Previously rounded away by reconstruction.
assert.equal(adjustEquipmentWeight(20, -0.5, false, 1, 20), 20);
let pounds = 0;
for (let i = 0; i < 100; i++) pounds = adjustEquipmentWeight(pounds, 0.5, true);
close(pounds, 50 * LB_TO_KG);
for (let i = 0; i < 100; i++) pounds = adjustEquipmentWeight(pounds, -0.5, true);
close(pounds, 0);
close(adjustEquipmentWeight(20, 0.5, true, 2), 20 + LB_TO_KG);
for (const type of ['barbell', 'ez_barbell', 'trap_bar', 'smith_machine', 'olympic_barbell', 'plate_loaded_machine']) {
  const base = type === 'plate_loaded_machine' ? 0 : getBarWeightKg(type);
  for (const imperial of [false, true]) {
    for (const preset of getDefaultPresets(type, base, imperial)) close(preset.totalWeightKg, base + Object.entries(preset.plates).reduce((sum, [kg, count]) => sum + Number(kg) * count * 2, 0));
    const plate = getPlateOptions(imperial)[0];
    const map = plateConfigFromSideWeight(plate.weightKg * 3, getPlateOptions(imperial));
    close(Object.entries(map).reduce((sum, [kg, count]) => sum + Number(kg) * count, 0), plate.weightKg * 3);
  }
}
for (const type of ['dumbbell', 'kettlebell', 'cable', 'machine', 'generic']) {
  for (const weight of [0, 17.5, 40]) {
    const config = resolveVisualConfigFromWeight(weight, type, false);
    close(calculateEquipmentWeight(config, 'metric').totalWeightKg, weight);
  }
}
assert.deepEqual(plateConfigFromSideWeight(Infinity, getPlateOptions(false)), {});
assert.equal(calcPlatesTotal({ 20: 2, 5: 1 }), 90);
console.log('Equipment regressions passed: paired plates, custom totals, fractional pounds, presets, and edit round trips.');

for (const type of ['barbell', 'smith_machine', 'plate_loaded_machine']) {
  for (const weight of [0, 20.5, 31.12345]) {
    close(calculateEquipmentWeight(resolveVisualConfigFromWeight(weight, type, true), 'imperial').totalWeightKg, weight);
  }
}
