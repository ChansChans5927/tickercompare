import { ArrowUpRight, ArrowDownRight, Info } from 'lucide-react';

interface TickerMetric {
  ticker: string;
  name: string;
  type: 'Stock' | 'ETF';
  price: number | null;
  currency?: string;
  marketCapOrAum: number | null;
  expenseRatio: number | null;
  description: string | null;
  dividendYield: number | null;
  beta: number | null;
  peRatio: number | null;
  return3m: number;
  return6m: number;
  return1y: number;
}

interface ComparisonTableProps {
  metrics: TickerMetric[];
  exchangeRate: number;
  onRemoveTicker: (ticker: string) => void;
}

export const ComparisonTable: React.FC<ComparisonTableProps> = ({ metrics, exchangeRate, onRemoveTicker }) => {
  if (metrics.length === 0) return null;

  const formatCurrency = (val: number | null, currency?: string) => {
    if (val === null) return '-';
    if (currency === 'KRW') {
      if (val >= 1e12) return `₩${(val / 1e12).toFixed(2)}조`;
      if (val >= 1e8) return `₩${(val / 1e8).toFixed(0)}억`;
      return `₩${val.toLocaleString()}`;
    }
    if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
    if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
    if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatPrice = (val: number | null, currency?: string) => {
    if (val === null) return '-';
    if (currency === 'KRW') {
      return '₩' + Math.round(val).toLocaleString();
    }
    const usd = '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const krwVal = Math.round(val * exchangeRate);
    const krw = '₩' + krwVal.toLocaleString();
    return usd + ' (' + krw + ')';
  };

  const formatPercent = (val: number) => {
    const isPositive = val >= 0;
    const sign = isPositive ? '+' : '';
    return (
      <span className={`return-value ${isPositive ? 'text-success' : 'text-danger'}`}>
        {isPositive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
        {sign}{val.toFixed(2)}%
      </span>
    );
  };

  const formatDividendYield = (val: number | null) => {
    if (val === null || val === 0) return <span className="text-muted">-</span>;
    return `${(val * 100).toFixed(2)}%`;
  };

  const formatBeta = (val: number | null) => {
    if (val === null) return <span className="text-muted">-</span>;
    let colorClass = '';
    if (val > 1.2) colorClass = 'beta-high';
    else if (val < 0.8) colorClass = 'beta-low';
    return <span className={colorClass}>{val.toFixed(2)}</span>;
  };

  const formatPeRatio = (val: number | null) => {
    if (val === null) return <span className="text-muted">-</span>;
    return `${val.toFixed(1)}배`;
  };

  // 운용보수 렌더링 함수
  const renderExpenseRatio = (item: TickerMetric) => {
    if (item.type === 'Stock') {
      return <span className="text-muted">N/A (주식)</span>;
    }
    if (item.expenseRatio === null) {
      return <span className="text-muted">N/A (보수 정보 없음)</span>;
    }

    const ratioPercent = item.expenseRatio * 100;
    let badgeClass = 'ratio-medium';
    let label = '';

    if (ratioPercent < 0.15) {
      badgeClass = 'ratio-low';
      label = '낮음';
    } else if (ratioPercent >= 0.50) {
      badgeClass = 'ratio-high';
      label = '높음';
    }

    return (
      <div className={`ratio-badge ${badgeClass}`}>
        <span className="ratio-number">{ratioPercent.toFixed(2)}%</span>
        {label && <span className="ratio-label">{label}</span>}
      </div>
    );
  };

  return (
    <div className="glass-card table-section">
      <div className="table-header-area">
        <h3 className="section-title">종목 상세 비교</h3>
        <span className="section-subtitle">시가총액, 운용보수, 배당수익률 및 위험 지표 상세 비교</span>
      </div>
      
      <div className="table-responsive-wrapper">
        <table className="comparison-table">
          <thead>
            <tr>
              <th>종목명 (티커)</th>
              <th>구분</th>
              <th className="text-right">현재가</th>
              <th className="text-right">시가총액 / AUM</th>
              <th className="text-center">운용보수 (ETF)</th>
              <th className="text-right">배당수익률</th>
              <th className="text-center">베타 (변동성)</th>
              <th className="text-center">PER</th>
              <th className="text-right">3개월 수익률</th>
              <th className="text-right">6개월 수익률</th>
              <th className="text-right">1년 수익률</th>
              <th className="text-center">작업</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((item) => {
              const isKorean = item.ticker.endsWith('.KS') || item.ticker.endsWith('.KQ');
              return (
                <tr key={item.ticker}>
                  <td>
                    <div className="ticker-info">
                      <div className="ticker-header-row">
                        <span className="ticker-code">{isKorean ? item.name : item.ticker}</span>
                        <span className="info-tooltip-container">
                          <Info size={13} className="info-icon-small" />
                          <span className="info-tooltip-text">{item.description || '상세 설명 정보가 없습니다.'}</span>
                        </span>
                      </div>
                      <span className="ticker-name" title={isKorean ? item.ticker : item.name}>
                        {isKorean ? item.ticker : item.name}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${item.type === 'ETF' ? 'badge-etf' : 'badge-stock'}`}>
                      {item.type}
                    </span>
                  </td>
                  <td className="text-right price-cell">{formatPrice(item.price, item.currency)}</td>
                  <td className="text-right font-medium">{formatCurrency(item.marketCapOrAum, item.currency)}</td>
                  <td className="text-center">{renderExpenseRatio(item)}</td>
                  <td className="text-right font-medium">{formatDividendYield(item.dividendYield)}</td>
                  <td className="text-center font-medium">{formatBeta(item.beta)}</td>
                  <td className="text-center font-medium">{formatPeRatio(item.peRatio)}</td>
                  <td className="text-right font-medium">{formatPercent(item.return3m)}</td>
                  <td className="text-right font-medium">{formatPercent(item.return6m)}</td>
                  <td className="text-right font-medium">{formatPercent(item.return1y)}</td>
                  <td className="text-center">
                    <button 
                      onClick={() => onRemoveTicker(item.ticker)}
                      className="delete-btn"
                      title="비교에서 제거"
                    >
                      제거
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
