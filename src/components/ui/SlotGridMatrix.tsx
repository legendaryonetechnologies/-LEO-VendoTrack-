import React from 'react';
import { Package } from 'lucide-react';
import type { MachineSlot, Product } from '../../domain/types';
import { isSlotLowStock } from '../../domain/rules';
import { formatCurrency } from '../../domain/formatters';
import { cn } from '../../lib/utils';

interface SlotGridMatrixProps {
  cols: number;
  slots: MachineSlot[];
  products: Product[];
  currencySymbol?: string;
  lowStockThresholdPct?: number;
  selectedSlotId?: string | null;
  onSelectSlot?: (slot: MachineSlot) => void;
  compact?: boolean;
}

export const SlotGridMatrix: React.FC<SlotGridMatrixProps> = ({
  cols,
  slots,
  products,
  currencySymbol = '₹',
  lowStockThresholdPct = 30,
  selectedSlotId,
  onSelectSlot,
  compact = false,
}) => {
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const sorted = [...slots].sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

  return (
    <div className="overflow-x-auto pb-1">
      <div
        className="grid gap-2 min-w-[320px]"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(${compact ? '68px' : '118px'}, 1fr))` }}
      >
        {sorted.map((slot) => {
          const prod = slot.productId ? prodMap.get(slot.productId) : null;
          const pct = slot.capacity > 0 ? Math.round((slot.filledCount / slot.capacity) * 100) : 0;
          const empty = slot.active && slot.productId && slot.filledCount === 0;
          const low = isSlotLowStock(slot, lowStockThresholdPct);
          const isSelected = selectedSlotId === slot.id;

          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => onSelectSlot?.(slot)}
              className={cn(
                'group relative flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all cursor-pointer',
                isSelected
                  ? 'border-[#0B4345] bg-[#ECFCCB]/60 ring-2 ring-[#A3E635] dark:border-[#A3E635] dark:bg-[#A3E635]/10'
                  : empty
                    ? 'border-rose-300 bg-rose-50/70 hover:border-rose-500 dark:border-rose-500/40 dark:bg-rose-500/10'
                    : low
                      ? 'border-amber-300 bg-amber-50/70 hover:border-amber-500 dark:border-amber-500/40 dark:bg-amber-500/10'
                      : !slot.productId
                        ? 'border-dashed border-[#C2D2D2] bg-[#F7FAFA] dark:border-[#235458] dark:bg-[#091F21]'
                        : 'border-[#DBE5E5] bg-white hover:border-[#167377] dark:border-[#183E41] dark:bg-[#0E2D30]',
                compact && 'p-1.5',
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center rounded bg-[#0B4345] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#A3E635]">
                  {slot.slotCode}
                </span>
                {!compact && slot.productId && (
                  <span className="text-[11px] font-semibold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
                    {formatCurrency(slot.price, currencySymbol)}
                  </span>
                )}
              </div>

              <div className={cn('my-1.5 min-w-0', compact && 'my-1')}>
                {prod ? (
                  <>
                    <div
                      className={cn(
                        'truncate font-semibold text-[#0B2425] dark:text-[#EEF7F7]',
                        compact ? 'text-[10px]' : 'text-xs',
                      )}
                      title={prod.name}
                    >
                      {compact ? prod.sku.replace('VT-', '') : prod.name}
                    </div>
                    {!compact && (
                      <div className="truncate text-[10px] text-[#657E7F] dark:text-[#7FA0A1]">
                        {prod.sku} • WH: {prod.warehouseAvailable}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-1 text-[11px] text-[#657E7F]">
                    <Package className="h-3 w-3" />
                    Unassigned
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums mb-1">
                  <span
                    className={cn(
                      empty
                        ? 'text-rose-600 dark:text-rose-300'
                        : low
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[#415C5D] dark:text-[#B4CCCC]',
                    )}
                  >
                    {slot.filledCount}/{slot.capacity}
                  </span>
                  {!compact && <span className="text-[#657E7F]">{pct}%</span>}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DBE5E5] dark:bg-[#183E41]">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      empty
                        ? 'bg-rose-500'
                        : low
                          ? 'bg-amber-500'
                          : pct >= 70
                            ? 'bg-[#65A30D] dark:bg-[#A3E635]'
                            : 'bg-[#167377]',
                    )}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
