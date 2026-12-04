import { useId } from 'react';
import { strings } from '../strings';

const dialogButton =
  'h-11 flex-[1_1_120px] cursor-pointer rounded-[10px] font-semibold';

/** "Reset progress?" confirmation. Cancel has focus first, so Enter is safe. */
export function ResetDialog({
  title,
  onCancel,
  onConfirm,
}: {
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const headingId = useId();
  const detailId = useId();
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-scrim p-6">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={detailId}
        className="flex w-full max-w-[400px] flex-col gap-3 rounded-2xl border border-line bg-surface p-6 shadow-[0_12px_40px_var(--color-shadow)]"
      >
        <h2 id={headingId} className="font-display text-xl font-semibold">
          {strings.resetTitle(title)}
        </h2>
        <p id={detailId} className="text-muted">
          {strings.resetDetail(title)}
        </p>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            autoFocus
            className={`${dialogButton} border border-line text-ink`}
          >
            {strings.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`${dialogButton} bg-danger text-on-danger`}
          >
            {strings.resetProgress}
          </button>
        </div>
      </div>
    </div>
  );
}
