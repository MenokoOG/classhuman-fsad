interface WeightsBarProps {
  /** How much of the track to fill, a whole number from 0 to 100. The validator checks the range. */
  readonly bar: number;
}

/**
 * One bar of a weights block. The width is svg geometry, so no inline style is needed.
 * The value is written as text beside the bar, so the bar itself is decoration.
 */
export function WeightsBar({ bar }: WeightsBarProps) {
  return (
    <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="bar" aria-hidden="true">
      <rect width={bar} height="8" />
    </svg>
  );
}
