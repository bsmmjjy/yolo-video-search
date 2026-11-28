/** 时间码、时长格式化与数值工具 */

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalCentis = Math.round(safe * 100);
  const centis = totalCentis % 100;
  const totalSecs = Math.floor(totalCentis / 100);
  const secs = totalSecs % 60;
  const totalMins = Math.floor(totalSecs / 60);
  const mins = totalMins % 60;
  const hours = Math.floor(totalMins / 60);

  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}.${pad(centis)}`;
  }
  return `${pad(mins)}:${pad(secs)}.${pad(centis)}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 10) return `${safe.toFixed(2)}s`;
  if (safe < 60) return `${safe.toFixed(1)}s`;
  let mins = Math.floor(safe / 60);
  let rem = Math.round(safe % 60);
  if (rem === 60) {
    mins += 1;
    rem = 0;
  }
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}
