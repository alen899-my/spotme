import React, { useMemo, useRef, useCallback } from 'react';
import { useUnits } from '../../../contexts/UnitContext';
import {
  normalizeEquipment,
  getDefaultConfig,
  resolveVisualConfigFromWeight,
  getPlateOptions,
  isExactReconstruction,
} from './equipmentUtils';
import { EquipmentType, EquipmentConfiguration } from './types';

import BarbellBuilder from './equipment/BarbellBuilder';
import DumbbellBuilder from './equipment/DumbbellBuilder';
import KettlebellBuilder from './equipment/KettlebellBuilder';
import CableBuilder from './equipment/CableBuilder';
import MachineBuilder from './equipment/MachineBuilder';
import BandBuilder from './equipment/BandBuilder';
import GenericEquipmentBuilder from './equipment/GenericEquipmentBuilder';
import PlateLoadedMachineBuilder from './equipment/PlateLoadedMachineBuilder';

// ─────────────────────────────────────────────────────────────────────────────
// EquipmentRenderer
// Dispatches to the correct builder based on normalized equipment type.
// ─────────────────────────────────────────────────────────────────────────────

interface EquipmentRendererProps {
  /** Raw equipment string from activeExercise.equipment */
  rawEquipment: string | null | undefined;
  /** Stored weight (kg) — used in edit mode to reconstruct visual */
  storedWeightKg?: number;
  /** If true, we're editing an existing set */
  isEditing?: boolean;
  /** Called whenever the visual configuration produces a new numeric weight (kg) */
  onWeightChange: (weightKg: number) => void;
}

const EquipmentRenderer = React.memo(({
  rawEquipment,
  storedWeightKg = 0,
  isEditing = false,
  onWeightChange,
}: EquipmentRendererProps) => {
  const { unitSystem } = useUnits();
  const isImperial = unitSystem === 'imperial';

  const equipmentType: EquipmentType = useMemo(
    () => normalizeEquipment(rawEquipment),
    [rawEquipment],
  );

  const emitted = useRef<number | null>(null);
  const cached = useRef<{ type: EquipmentType; imperial: boolean; weight: number; config: EquipmentConfiguration } | null>(null);
  if (!cached.current || cached.current.type !== equipmentType || cached.current.imperial !== isImperial || (cached.current.weight !== storedWeightKg && emitted.current !== storedWeightKg)) {
    cached.current = { type: equipmentType, imperial: isImperial, weight: storedWeightKg, config: resolveVisualConfigFromWeight(storedWeightKg, equipmentType, isImperial) };
  }
  cached.current.weight = storedWeightKg;
  if (emitted.current === storedWeightKg) emitted.current = null;
  const initialConfig = cached.current.config;
  const handleWeightChange = useCallback((kg: number) => {
    emitted.current = kg;
    onWeightChange(kg);
  }, [onWeightChange]);

  // Check if edit-mode reconstruction is approximate (barbell only)
  const isApproximate = useMemo(() => {
    if (!isEditing || equipmentType === 'body_weight' || equipmentType === 'cardio') return false;
    if (
      equipmentType === 'barbell' ||
      equipmentType === 'ez_barbell' ||
      equipmentType === 'olympic_barbell' ||
      equipmentType === 'trap_bar' ||
      equipmentType === 'smith_machine'
    ) {
      const cfg = initialConfig as any;
      return !isExactReconstruction(
        cfg.plateQuantities ?? {},
        cfg.barWeightKg ?? (equipmentType === 'smith_machine' ? 15 : 20),
        storedWeightKg,
      );
    }
    return false;
  }, [isEditing, equipmentType, initialConfig, storedWeightKg]);

  // ─── Dispatch ───────────────────────────────────────────────────────────────
  switch (equipmentType) {
    case 'barbell':
    case 'ez_barbell':
    case 'olympic_barbell':
    case 'trap_bar':
    case 'smith_machine':
      return (
        <BarbellBuilder
          equipmentType={equipmentType}
          initialConfig={initialConfig as any}
          isApproximate={isApproximate}
          onWeightChange={handleWeightChange}
        />
      );

    case 'plate_loaded_machine':
      return (
        <PlateLoadedMachineBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    case 'dumbbell':
      return (
        <DumbbellBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    case 'kettlebell':
      return (
        <KettlebellBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    case 'cable':
      return (
        <CableBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    case 'machine':
      return (
        <MachineBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    case 'band':
      return (
        <BandBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );

    // Bodyweight & cardio: no weight UI
    case 'body_weight':
    case 'cardio':
      return null;

    default:
      return (
        <GenericEquipmentBuilder
          initialConfig={initialConfig as any}
          onWeightChange={handleWeightChange}
        />
      );
  }
});

export default EquipmentRenderer;
