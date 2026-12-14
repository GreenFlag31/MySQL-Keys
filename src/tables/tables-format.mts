const MILLISECONDS_FORMAT = new Intl.NumberFormat(undefined, {
  style: 'unit', unit: 'millisecond', unitDisplay: 'short', maximumFractionDigits: 1,
});
const SECONDS_FORMAT = new Intl.NumberFormat(undefined, {
  style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 2,
});

export function formatQueryDuration(durationMs: number): string {
  return durationMs < 1_000
    ? MILLISECONDS_FORMAT.format(durationMs)
    : SECONDS_FORMAT.format(durationMs / 1_000);
}
