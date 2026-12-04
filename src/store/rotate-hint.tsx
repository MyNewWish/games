import { strings } from '../strings';
import { RotateIcon } from './icons';

/** Covers the game area when the phone is held the wrong way for this game. */
export function RotateHint({
  title,
  orientation,
  onDismiss,
}: {
  title: string;
  orientation: 'portrait' | 'landscape';
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg p-8 text-center"
    >
      <RotateIcon />
      <p className="font-display text-[22px] font-semibold">
        {strings.rotateTitle}
      </p>
      <p className="max-w-[280px] text-muted">
        {strings.rotateDetail(title, orientation)}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-2 h-11 cursor-pointer rounded-[10px] border border-line px-5 font-semibold text-ink"
      >
        {strings.playAnyway}
      </button>
    </div>
  );
}
