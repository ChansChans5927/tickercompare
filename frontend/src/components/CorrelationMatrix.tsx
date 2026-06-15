import React from 'react';
import { Info } from 'lucide-react';

interface TickerMetric {
  ticker: string;
  name: string;
  type: 'Stock' | 'ETF';
}

interface CorrelationMatrixProps {
  metrics: TickerMetric[];
  correlationMatrix: Record<string, Record<string, number>> | null;
}

export const CorrelationMatrix: React.FC<CorrelationMatrixProps> = ({ metrics, correlationMatrix }) => {
  if (!correlationMatrix || metrics.length < 2) {
    return (
      <div className="glass-card correlation-empty-state">
        <h3 className="section-title">종목 간 상관관계 분석</h3>
        <p className="section-subtitle">2개 이상의 종목을 추가하시면 상관관계분석 히트맵이 활성화됩니다.</p>
      </div>
    );
  }

  // 상관계수에 따른 셀 배경색 결정 (글래스모피즘 어울리는 HSL/RGBA 활용)
  const getCellBgColor = (val: number, isSelf: boolean) => {
    if (isSelf) return 'rgba(255, 255, 255, 0.06)';
    
    if (val >= 0) {
      // 양의 상관관계: 보라색/장미색 계열 (최대 0.5 불투명도)
      return `rgba(139, 92, 246, ${val * 0.5})`;
    } else {
      // 음의 상관관계: 청록색/시안색 계열 (최대 0.5 불투명도)
      return `rgba(6, 182, 212, ${Math.abs(val) * 0.5})`;
    }
  };

  // 상관계수 해설 텍스트
  const getCorrelationLabel = (val: number, isSelf: boolean) => {
    if (isSelf) return '동일 종목';
    if (val >= 0.8) return '강한 양의 상관 (유사하게 움직임, 분산효과 낮음)';
    if (val >= 0.4) return '적당한 양의 상관 (비슷한 흐름)';
    if (val >= -0.2 && val < 0.4) return '상관관계 거의 없음 (우수한 분산효과)';
    return '음의 상관 (반대로 움직임, 매우 우수한 헤지효과)';
  };

  return (
    <div className="glass-card correlation-section">
      <div className="table-header-area">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h3 className="section-title">종목 간 상관관계 분석 (Correlation Matrix)</h3>
          <span className="info-tooltip-container">
            <Info size={14} className="info-icon-small" />
            <span className="info-tooltip-text" style={{ width: '280px' }}>
              각 종목의 일별 수익률이 서로 얼마나 비슷하게 연동하는지 측정합니다. 
              1.0에 가까우면 똑같이 움직이고, 0.0 근처는 무관하며, 음수이면 반대로 움직입니다.
            </span>
          </span>
        </div>
        <span className="section-subtitle">수익률의 동조화 강도를 나타내는 실시간 상관계수 표</span>
      </div>

      <div className="table-responsive-wrapper">
        <table className="correlation-matrix-table">
          <thead>
            <tr>
              <th className="diagonal-header">
                <div className="diagonal-text-row">티커</div>
              </th>
              {metrics.map(m => {
                const isKorean = m.ticker.endsWith('.KS') || m.ticker.endsWith('.KQ');
                return (
                  <th key={m.ticker} className="matrix-header-col" title={`${m.name} (${m.ticker})`}>
                    {isKorean ? m.name : m.ticker}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {metrics.map(row => {
              const isKorean = row.ticker.endsWith('.KS') || row.ticker.endsWith('.KQ');
              return (
                <tr key={row.ticker}>
                  <td className="matrix-header-row" title={row.name}>
                    <div className="matrix-row-title-container">
                      <span className="row-ticker">{isKorean ? row.name : row.ticker}</span>
                      <span className="row-name">{isKorean ? row.ticker : row.name}</span>
                    </div>
                  </td>
                  {metrics.map(col => {
                    const val = correlationMatrix[row.ticker]?.[col.ticker] ?? 0;
                    const isSelf = row.ticker === col.ticker;
                    const bgColor = getCellBgColor(val, isSelf);
                    const label = getCorrelationLabel(val, isSelf);
                    
                    return (
                      <td 
                        key={col.ticker} 
                        className="matrix-cell"
                        style={{ backgroundColor: bgColor }}
                        title={`${row.ticker} vs ${col.ticker}: ${val.toFixed(3)}\n(${label})`}
                      >
                        <span className="cell-value">
                          {isSelf ? '1.00' : val.toFixed(2)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      
      {/* 범례 표시 */}
      <div className="correlation-legend">
        <div className="legend-item">
          <span className="legend-color-box" style={{ backgroundColor: 'rgba(139, 92, 246, 0.5)' }}></span>
          <span className="legend-label">강한 동조화 (1.0)</span>
        </div>
        <div className="legend-item">
          <span className="legend-color-box" style={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}></span>
          <span className="legend-label">무상관 (0.0)</span>
        </div>
        <div className="legend-item">
          <span className="legend-color-box" style={{ backgroundColor: 'rgba(6, 182, 212, 0.5)' }}></span>
          <span className="legend-label">강한 역동조화 (-1.0)</span>
        </div>
      </div>
    </div>
  );
};
