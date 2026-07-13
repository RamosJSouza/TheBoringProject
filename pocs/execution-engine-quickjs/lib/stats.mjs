export function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

export function roundMs(n) {
  return Math.round(n);
}

export function rssMb() {
  return Math.round(process.memoryUsage().rss / 1024 / 1024);
}

export function printResult(name, go, detail) {
  const tag = go ? 'GO' : 'NO-GO';
  console.log(`[${tag}] ${name}: ${detail}`);
}
