// Shared scoring contract: station rate aliases are mm/hour; forecast amounts
// are inches/hour. A measured zero takes precedence over forecast amounts.
const finite = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

export function comfortPrecipAmount(source = {}) {
  const rate = finite(source.rainRate ?? source.precipRate ?? source.precip_rate ?? source.rain_rate);
  if (rate != null) return Math.max(0, rate) / 25.4;
  return Math.max(0, finite(source.precipAmount ?? source.precipitation ?? source.rain) ?? 0);
}
