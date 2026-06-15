import { TrendingUp, Percent, Award, Heart } from 'lucide-react';

interface TickerMetric {
  ticker: string;
  name: string;
  type: 'Stock' | 'ETF';
  price: number | null;
  marketCapOrAum: number | null;
  expenseRatio: number | null;
  dividendYield: number | null;
  beta: number | null;
  peRatio: number | null;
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

  // 4. 최고 배당 수익률 종목 계산
  const dividendTickers = metrics.filter(m => m.dividendYield !== null && m.dividendYield > 0);
  const highestDividend = dividendTickers.length > 0
    ? dividendTickers.reduce((prev, current) => {
        return (prev.dividendYield ?? 0) > (current.dividendYield ?? 0) ? prev : current;
      })
    : null;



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

  const isKorean = (ticker: string) => ticker.endsWith('.KS') || ticker.endsWith('.KQ');

  return (
    <div className="summary-cards-grid">
      {/* 최고 수익률 카드 */}
      <div className="glass-card summary-card pulse-border">
        <div className="card-icon-container success">
          <TrendingUp size={20} />
        </div>
        <div className="card-content">
          <span className="card-label">최고 수익률 종목 ({period.toUpperCase()})</span>
          <h3 className="card-value">{isKorean(bestPerformer.ticker) ? bestPerformer.name : bestPerformer.ticker}</h3>
          <span className="card-subtext">
            {isKorean(bestPerformer.ticker) ? bestPerformer.ticker : bestPerformer.name} (
            <span className={bestReturn >= 0 ? 'text-success' : 'text-danger'}>
              {formatPercent(bestReturn)}
            </span>
            )
          </span>
        </div>
      </div>

      {/* 최고 배당 수익률 카드 (배당 종목이 존재할 때만) */}
      {highestDividend && (
        <div className="glass-card summary-card">
          <div className="card-icon-container info">
            <Heart size={20} style={{ fill: 'rgba(6, 182, 212, 0.2)', stroke: 'var(--color-info)' }} />
          </div>
          <div className="card-content">
            <span className="card-label">최고 배당수익률</span>
            <h3 className="card-value">{isKorean(highestDividend.ticker) ? highestDividend.name : highestDividend.ticker}</h3>
            <span className="card-subtext">
              {isKorean(highestDividend.ticker) ? highestDividend.ticker : highestDividend.name} (
              <span className="text-success-bright">
                {((highestDividend.dividendYield ?? 0) * 100).toFixed(2)}%
              </span>
              )
            </span>
          </div>
        </div>
      )}



      {/* 최저 운용보수 카드 (ETF가 있을 때만 렌더링) */}
      {lowestFeeEtf && (
        <div className="glass-card summary-card">
          <div className="card-icon-container info">
            <Percent size={20} />
          </div>
          <div className="card-content">
            <span className="card-label">가장 저렴한 ETF 보수</span>
            <h3 className="card-value">{isKorean(lowestFeeEtf.ticker) ? lowestFeeEtf.name : lowestFeeEtf.ticker}</h3>
            <span className="card-subtext">
              {isKorean(lowestFeeEtf.ticker) ? lowestFeeEtf.ticker : lowestFeeEtf.name} (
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
          <h3 className="card-value">{isKorean(largestAsset.ticker) ? largestAsset.name : largestAsset.ticker}</h3>
          <span className="card-subtext">
            {isKorean(largestAsset.ticker) ? largestAsset.ticker : largestAsset.name} ({formatCurrency(largestAsset.marketCapOrAum)})
          </span>
        </div>
      </div>
    </div>
  );
};
