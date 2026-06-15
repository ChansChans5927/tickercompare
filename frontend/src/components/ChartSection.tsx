import React, { useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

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

interface ChartSectionProps {
  chartData: any[];
  metrics: TickerMetric[];
}

const TICKER_COLORS = [
  '#a78bfa',
  '#22d3ee',
  '#facc15',
  '#fb7185',
  '#34d399',
  '#fb923c',
  '#e879f9',
  '#38bdf8',
];

export const ChartSection: React.FC<ChartSectionProps> = ({
  chartData,
  metrics,
}) => {
  const processedData = useMemo(() => {
    if (!chartData || chartData.length === 0) return [];

    const basePrices: Record<string, number> = {};
    metrics.forEach((m) => {
      const firstValidPoint = chartData.find(
        (d) => d[m.ticker] !== null && d[m.ticker] !== undefined && d[m.ticker] > 0
      );
      basePrices[m.ticker] = firstValidPoint ? firstValidPoint[m.ticker] : 0;
    });

    return chartData.map((d) => {
      const point: any = { date: d.date };
      metrics.forEach((m) => {
        const val = d[m.ticker];
        const base = basePrices[m.ticker];
        point[m.ticker] =
          base > 0 && val !== null && val !== undefined
            ? ((val - base) / base) * 100
            : 0;
      });
      return point;
    });
  }, [chartData, metrics]);

  const formatYAxis = (value: number) => {
    const prefix = value > 0 ? '+' : '';
    return prefix + value.toFixed(0) + '%';
  };

  const formatTooltipValue = (value: any) => {
    if (value === null || value === undefined) return '-';
    const valNum = Number(value);
    const prefix = valNum >= 0 ? '+' : '';
    return prefix + valNum.toFixed(2) + '%';
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dateParts = label.split('-');
      const formattedDate =
        dateParts.length === 3
          ? dateParts[0] + '년 ' + dateParts[1] + '월 ' + dateParts[2] + '일'
          : label;

      return (
        <div className="custom-chart-tooltip">
          <p className="tooltip-date">{formattedDate}</p>
          <div className="tooltip-items">
            {payload.map((entry: any, idx: number) => {
              const valClass =
                entry.value >= 0
                  ? 'tooltip-val val-up'
                  : 'tooltip-val val-down';

              return (
                <div
                  key={idx}
                  className="tooltip-item"
                  style={{ borderLeftColor: entry.color }}
                >
                  <span className="tooltip-ticker">{entry.name}:</span>
                  <span className={valClass}>
                    {formatTooltipValue(entry.value)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  if (processedData.length === 0) {
    return (
      <div className="glass-card chart-empty-state">
        <p>비교할 주가 데이터를 불러오는 중입니다...</p>
      </div>
    );
  }

  return (
    <div className="glass-card chart-container-card">
      <div className="chart-header">
        <h3 className="chart-title">주가 추이 비교 차트</h3>
        <span className="chart-subtitle">
          첫 영업일 기준 누적 수익률(%) 추이
        </span>
      </div>

      <div className="recharts-wrapper">
        <ResponsiveContainer width="100%" height={380}>
          <LineChart
            data={processedData}
            margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
          >
            <CartesianGrid stroke="rgba(255, 255, 255, 0.04)" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              dy={10}
              tickFormatter={(tick) => {
                const parts = tick.split('-');
                return parts.length === 3 ? parts[1] + '-' + parts[2] : tick;
              }}
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              dx={-5}
              tickFormatter={formatYAxis}
              domain={['auto', 'auto']}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              verticalAlign="top"
              height={36}
              iconType="circle"
              iconSize={8}
              wrapperStyle={{
                fontSize: '13px',
                fontFamily: 'var(--font-display)',
                fontWeight: 600,
                paddingBottom: '10px',
              }}
            />
            {metrics.map((item, index) => {
              const color = TICKER_COLORS[index % TICKER_COLORS.length];
              return (
                <Line
                  key={item.ticker}
                  type="monotone"
                  dataKey={item.ticker}
                  name={item.name}
                  stroke={color}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 6, strokeWidth: 0 }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
