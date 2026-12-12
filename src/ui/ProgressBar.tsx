import type { JSX } from 'preact';

interface ProgressBarProps {
  /** Valeur entre 0 et 1. */
  readonly ratio: number;
  readonly done?: boolean;
  readonly label?: string;
}

export function ProgressBar({ ratio, done = false, label }: ProgressBarProps): JSX.Element {
  const percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      class="meter"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label ?? 'Progression'}
      data-done={done ? 'true' : 'false'}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}
