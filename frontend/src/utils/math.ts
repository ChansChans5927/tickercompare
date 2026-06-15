export function calculateCorrelation(X: number[], Y: number[]): number {
  const n = X.length;
  if (n === 0) return 0;
  const meanX = X.reduce((sum, val) => sum + val, 0) / n;
  const meanY = Y.reduce((sum, val) => sum + val, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const diffX = X[i] - meanX;
    const diffY = Y[i] - meanY;
    num += diffX * diffY;
    denX += diffX * diffX;
    denY += diffY * diffY;
  }
  if (denX === 0 || denY === 0) return 0;
  return num / Math.sqrt(denX * denY);
}
