// ─────────────────────────────────────────────────────────────────────────────
// Weight Utilities — calculate total weight from equipment configuration
// ─────────────────────────────────────────────────────────────────────────────

import { UnitSystem } from '../../../utils/units';
import { formatWeight, formatWeightValue, weightUnit, kgToLbs } from '../../../utils/units';
import {
  EquipmentConfiguration,
  WeightCalculationResult,
  PlateQuantityMap,
} from './types';

// ─── Core calculation ─────────────────────────────────────────────────────────

export function calculateEquipmentWeight(
  config: EquipmentConfiguration,
  unitSystem: UnitSystem,
): WeightCalculationResult {
  const unit = weightUnit(unitSystem);

  switch (config.type) {
    case 'barbell':
    case 'ez_barbell':
    case 'olympic_barbell':
    case 'trap_bar':
    case 'smith_machine': {
      const platesTotal = calcPlatesTotal(config.plateQuantities);
      const total = config.totalWeightKg ?? Math.round((config.barWeightKg + platesTotal) * 1e8) / 1e8;
      const perSide = Math.max(0, (total - config.barWeightKg) / 2);

      const displayTotal = formatWeightValue(total, unitSystem);
      const barDisplay = formatWeightValue(config.barWeightKg, unitSystem);
      const sideDisplay = formatWeightValue(perSide, unitSystem);

      return {
        totalWeightKg: total,
        displayWeight: `${displayTotal} ${unit}`,
        perSideKg: perSide,
        details: config.type === 'smith_machine'
          ? `${barDisplay}${unit} smith bar · ${sideDisplay}${unit}/side`
          : `${barDisplay}${unit} bar · ${sideDisplay}${unit}/side`,
      };
    }

    case 'plate_loaded_machine': {
      const platesTotal = calcPlatesTotal(config.plateQuantities);
      const base = config.startingResistanceKg || 0;
      const total = config.totalWeightKg ?? Math.round((base + platesTotal) * 1e8) / 1e8;
      const perSide = Math.round((platesTotal / 2) * 100) / 100;
      const displayTotal = formatWeightValue(total, unitSystem);
      const sideDisplay = formatWeightValue(perSide, unitSystem);

      return {
        totalWeightKg: total,
        displayWeight: `${displayTotal} ${unit}`,
        perSideKg: perSide,
        details: base > 0
          ? `${formatWeightValue(base, unitSystem)}${unit} sled · ${sideDisplay}${unit}/peg`
          : `plate-loaded · ${sideDisplay}${unit}/peg`,
      };
    }

    case 'dumbbell': {
      const perDb = Math.round(config.weightPerDumbbell * 100) / 100;
      const total = Math.round(perDb * 2 * 100) / 100;
      const displayPer = formatWeightValue(perDb, unitSystem);
      const displayTotal = formatWeightValue(total, unitSystem);

      return {
        totalWeightKg: total,
        displayWeight: `${displayPer} ${unit}`,
        perDumbbellKg: perDb,
        details: `each · ${displayTotal}${unit} total`,
      };
    }

    case 'kettlebell': {
      const w = config.selectedWeightKg;
      return {
        totalWeightKg: w,
        displayWeight: `${formatWeightValue(w, unitSystem)} ${unit}`,
        details: 'kettlebell',
      };
    }

    case 'cable': {
      const w = config.selectedWeightKg;
      return {
        totalWeightKg: w,
        displayWeight: `${formatWeightValue(w, unitSystem)} ${unit}`,
        details: 'cable stack',
      };
    }

    case 'machine': {
      const w = config.selectedWeightKg;
      return {
        totalWeightKg: w,
        displayWeight: `${formatWeightValue(w, unitSystem)} ${unit}`,
        details: 'weight stack',
      };
    }

    case 'band': {
      const labels = ['Light', 'Medium', 'Heavy', 'X-Heavy'];
      return {
        totalWeightKg: 0,
        displayWeight: labels[config.level] ?? 'Medium',
        details: 'resistance band',
      };
    }

    case 'body_weight':
    case 'cardio':
      return {
        totalWeightKg: 0,
        displayWeight: 'Bodyweight',
        details: '',
      };

    default: {
      const w = (config as any).selectedWeightKg ?? 0;
      return {
        totalWeightKg: w,
        displayWeight: `${formatWeightValue(w, unitSystem)} ${unit}`,
        details: '',
      };
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function calcPlatesTotal(quantities?: PlateQuantityMap | null): number {
  if (!quantities || typeof quantities !== 'object') return 0;
  const sum = Object.entries(quantities).reduce(
    (acc, [w, count]) => acc + (parseFloat(w) || 0) * (Number(count) || 0) * 2,
    0,
  );
  return Math.round(sum * 1000) / 1000;
}

/**
 * Snap a value to the nearest option in an array.
 */
export function snapToNearest(value: number, options: number[]): number {
  if (options.length === 0) return value;
  return options.reduce((prev, curr) =>
    Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
  );
}

/** Adjust in the displayed unit before converting back; retain sub-kg precision. */
export function adjustEquipmentWeight(weightKg: number, displayDelta: number, imperial: boolean, factor = 1, minimumKg = 0): number {
  const conversion = imperial ? 0.45359237 : 1;
  const next = weightKg + displayDelta * conversion * factor;
  return Math.max(minimumKg, Math.round(next * 1e8) / 1e8);
}

/** Quantities are per side. Preserve custom residual weight and the chosen plate mix. */
export function changePlatePair(weightKg: number, baseKg: number, quantities: PlateQuantityMap, plateKg: number, delta: 1 | -1): { weightKg: number; quantities: PlateQuantityMap } {
  const count = quantities[plateKg] || 0;
  if (!Number.isFinite(plateKg) || plateKg <= 0 || (delta < 0 && count <= 0)) return { weightKg, quantities };
  const next = { ...quantities, [plateKg]: count + delta };
  if (!next[plateKg]) delete next[plateKg];
  return { weightKg: Math.max(baseKg, Math.round((Math.max(baseKg, weightKg) + plateKg * 2 * delta) * 1e8) / 1e8), quantities: next };
}
