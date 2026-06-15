import { TrendingUp, Percent, Award } from 'lucide-react';

interface TickerMetric {
  ticker: string;
  name: string;
  type: 'Stock' | 'ETF';
  price: number | null;
  marketCapOrAum: number | null;
  expenseRatio: number | null;
  return3m: number;
  return6m: number;
  return1y: number;
}

interface SummaryCardsProps {
  metrics: TickerMetric[];
  period: '3m' | '6m' | '1y';
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ metrics, period }) => {
  if (metrics.length === 0) return null;

  // 1. 최고 수익률 종목 계산
  const getReturn = (m: TickerMetric) => {
    if (period === '3m') return m.return3m;
    if (period === '6m') return m.return6m;
    return m.return1y;
  };

  const bestPerformer = [...metrics].reduce((prev, current) => {
    return getReturn(prev) > getReturn(current) ? prev : current;
  });

  const bestReturn = getReturn(bestPerformer);

  // 2. 최저 수수료 ETF 계산 (ETF가 존재할 때만)
  const etfs = metrics.filter((m) => m.type === 'ETF' && m.expenseRatio !== null);
  const lowestFeeEtf =
    etfs.length > 0
      ? etfs.reduce((prev, current) => {
          return (prev.expenseRatio ?? 0) < (current.expenseRatio ?? 0) ? prev : current;
        })
      : null;

  // 3. 최고 자산규모(시총/AUM) 종목 계산
  const largestAsset = [...metrics].reduce((prev, current) => {
    return (prev.marketCapOrAum ?? 0) > (current.marketCapOrAum ?? 0) ? prev : current;
  });

  const formatCurrency = (val: number | null) => {
    if (val === null) return 'N/A';
    if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
    if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
    if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
    return `$${val.toLocaleString()}`;
  };

  const formatPercent = (val: number) => {
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(2)}%`;
  };

  return (
    <div className="summary-cards-grid">
      {/* 최고 수익률 카드 */}
      <div className="glass-card summary-card pulse-border">
        <div className="card-icon-container success">
          <TrendingUp size={20} />
        </div>
        <div className="card-content">
          <span className="card-label">최고 수익률 종목 ({period.toUpperCase()})</span>
          <h3 className="card-value">{bestPerformer.ticker}</h3>
          <span className="card-subtext">
            {bestPerformer.name} (
            <span className={bestReturn >= 0 ? 'text-success' : 'text-danger'}>
              {formatPercent(bestReturn)}
            </span>
            )
          </span>
        </div>
      </div>

      {/* 최저 운용보수 카드 (ETF가 있을 때만 렌더링) */}
      {lowestFeeEtf && (
        <div className="glass-card summary-card">
          <div className="card-icon-container info">
            <Percent size={20} />
          </div>
          <div className="card-content">
            <span className="card-label">가장 저렴한 ETF 보수</span>
            <h3 className="card-value">{lowestFeeEtf.ticker}</h3>
            <span className="card-subtext">
              {lowestFeeEtf.name} (
              <span className="text-success-bright">
                {((lowestFeeEtf.expenseRatio ?? 0) * 100).toFixed(2)}%
              </span>
              )
            </span>
          </div>
        </div>
      )}

      {/* 시총/AUM 최대 규모 카드 */}
      <div className="glass-card summary-card">
        <div className="card-icon-container warning">
          <Award size={20} />
        </div>
        <div className="card-content">
          <span className="card-label">최대 규모 자산 (시총/AUM)</span>
          <h3 className="card-value">{largestAsset.ticker}</h3>
          <span className="card-subtext">
            {largestAsset.name} ({formatCurrency(largestAsset.marketCapOrAum)})
          </span>
        </div>
      </div>
    </div>
  );
};
