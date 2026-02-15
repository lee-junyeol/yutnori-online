import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../shadcn/ui/button';

interface MoveOptionsPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  optionLabels: string[];
  onSelect: (index: number) => void;
}

export const MoveOptionsPopover: React.FC<MoveOptionsPopoverProps> = ({
  open,
  anchorEl,
  optionLabels,
  onSelect,
}) => {
  const [position, setPosition] = React.useState<{ left: number; top: number } | null>(null);

  const updatePosition = React.useCallback(() => {
    if (!open || !anchorEl) {
      setPosition(null);
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    setPosition({
      left: rect.left + (rect.width / 2),
      top: rect.bottom + 10,
    });
  }, [anchorEl, open]);

  React.useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, optionLabels.length]);

  React.useEffect(() => {
    if (!open || !anchorEl) {
      return;
    }
    const handleUpdate = () => updatePosition();
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [anchorEl, open, updatePosition]);

  if (!open || !anchorEl || !position || optionLabels.length === 0) {
    return null;
  }

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[9999]">
      <div
        className="pointer-events-auto absolute left-0 top-0 flex -translate-x-1/2 flex-row items-center gap-1 rounded-lg border border-slate-300 bg-white/95 p-1.5 shadow-xl dark:border-slate-600 dark:bg-slate-900/95"
        style={{ left: position.left, top: position.top }}
      >
        {optionLabels.map((label, index) => (
          <Button
            key={`global-move-option-${index}`}
            size="sm"
            variant="secondary"
            onClick={() => onSelect(index)}
            className="h-7 px-2 text-xs whitespace-nowrap"
          >
            {label}
          </Button>
        ))}
      </div>
    </div>,
    document.body,
  );
};
