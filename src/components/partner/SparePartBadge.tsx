import React from 'react';
import { Bike, Car, Wrench } from 'lucide-react';
import { SparePartVehicleType } from '../../types/domain';
import { parseSparePartMeta } from '../../utils/accountHelpers';

interface SparePartBadgeProps {
  product?: {
    vehicleType?: SparePartVehicleType;
    partGroup?: string;
    compatibleModels?: string;
    description?: string;
  } | null;
  compact?: boolean;
  showModels?: boolean;
}

export function getVehicleBadgeStyle(vehicleType?: SparePartVehicleType): {
  label: string;
  shortLabel: string;
  classes: string;
  Icon: typeof Bike;
} {
  if (vehicleType === '4-Wheeler (Car - Compact)') {
    return {
      label: '4-Wheeler (Compact)',
      shortLabel: '4-Wheeler',
      classes:
        'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300',
      Icon: Car,
    };
  }
  if (vehicleType === 'Universal (Bike & Car)') {
    return {
      label: 'Universal',
      shortLabel: 'Universal',
      classes:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300',
      Icon: Wrench,
    };
  }
  return {
    label: '2-Wheeler',
    shortLabel: '2-Wheeler',
    classes:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300',
    Icon: Bike,
  };
}

export const SparePartBadge: React.FC<SparePartBadgeProps> = ({
  product,
  compact = false,
  showModels = true,
}) => {
  const meta = parseSparePartMeta(product || undefined);
  if (!meta.vehicleType && !meta.partGroup && !meta.compatibleModels) {
    return null;
  }
  const style = getVehicleBadgeStyle(meta.vehicleType);
  const Icon = style.Icon;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {meta.vehicleType && (
        <span
          className={`inline-flex items-center gap-1 rounded-md border font-bold ${style.classes} ${
            compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
          }`}
        >
          <Icon className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
          <span>{compact ? style.shortLabel : style.label}</span>
        </span>
      )}
      {meta.partGroup && !compact && (
        <span className="inline-flex items-center rounded-md border border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700 dark:text-zinc-300">
          {meta.partGroup}
        </span>
      )}
      {showModels && meta.compatibleModels && (
        <span
          className={`truncate font-medium text-neutral-500 dark:text-zinc-400 ${
            compact ? 'max-w-[140px] text-[9px]' : 'max-w-[220px] text-[10px]'
          }`}
          title={`Fits: ${meta.compatibleModels}`}
        >
          Fits: {meta.compatibleModels}
        </span>
      )}
    </div>
  );
};
