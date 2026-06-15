import { useState, useEffect } from 'react';
import { Search, Plus, X, RefreshCw, AlertCircle, Info } from 'lucide-react';
import { ChartSection } from './components/ChartSection';
import { ComparisonTable } from './components/ComparisonTable';
import { SummaryCards } from './components/SummaryCards';
import { CorrelationMatrix } from './components/CorrelationMatrix';
import { AiInsightReport } from './components/AiInsightReport';

interface TickerMetric {
  ticker: string;
  name: string;
  type: 'Stock' | 'ETF';
  price: number | null;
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

interface ApiResponse {
  metrics: TickerMetric[];
  chartData: any[];
  exchangeRate: number;
  correlationMatrix: Record<string, Record<string, number>> | null;
  aiInsight: string | null;
  errors: string[] | null;
}

const DEFAULT_TICKERS: string[] = [];
const BACKEND_URL = 'http://localhost:5001';

export default function App() {
  const [tickers, setTickers] = useState<string[]>(DEFAULT_TICKERS);
  const [period, setPeriod] = useState<'3m' | '6m' | '1y'>('1y');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backendErrors, setBackendErrors] = useState<string[] | null>(null);

  // 자동완성 제안을 위한 상태 추가
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // 1. 디바운싱 기반 자동완성 API 연동
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const result = await res.json();
          setSuggestions(result);
          setShowSuggestions(true);
        }
      } catch (err) {
        console.error('검색 제안 로딩 오류:', err);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // 2. 바깥 영역 클릭 시 자동완성 닫기
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.search-form')) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  // 데이터 조회 함수
  const fetchCompareData = async (activeTickers: string[], activePeriod: string) => {
    if (activeTickers.length === 0) {
      setData(null);
      return;
    }

    setLoading(true);
    setError(null);
    setBackendErrors(null);

    try {
      const tickersParam = activeTickers.join(',');
      const res = await fetch(`${BACKEND_URL}/api/compare?tickers=${tickersParam}&period=${activePeriod}`);
      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || '데이터를 가져오는데 실패했습니다.');
      }

      setData(result);
      if (result.errors && result.errors.length > 0) {
        setBackendErrors(result.errors);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || '백엔드 서버와 통신할 수 없습니다.');
    } finally {
      setLoading(false);
    }
  };

  // tickers나 period가 바뀔 때 자동 호출
  useEffect(() => {
    fetchCompareData(tickers, period);
  }, [tickers, period]);

  // 종목 추가 핸들러 (수동 입력 및 자동완성 제안 클릭 공동 처리)
  const addTickerBySymbol = (symbol: string) => {
    const formattedQuery = symbol.trim().toUpperCase();
    if (!formattedQuery) return;

    if (tickers.includes(formattedQuery)) {
      setError(`"${formattedQuery}"는 이미 비교 리스트에 포함되어 있습니다.`);
      setSearchQuery('');
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (tickers.length >= 8) {
      setError('비교할 종목은 최대 8개까지만 등록 가능합니다.');
      return;
    }

    setTickers([...tickers, formattedQuery]);
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    addTickerBySymbol(searchQuery);
  };

  // 종목 제거 핸들러
  const handleRemoveTicker = (tickerToRemove: string) => {
    const updatedTickers = tickers.filter((t) => t !== tickerToRemove);
    setTickers(updatedTickers);
    if (updatedTickers.length === 0) {
      setData(null);
    }
  };

  // 새로고침 핸들러
  const handleRefresh = () => {
    fetchCompareData(tickers, period);
  };

  return (
    <div className="app-container">
      {/* HEADER */}
      <header className="app-header">
        <div className="header-logo-section">
          <div className="logo-badge-wrapper">
            <svg className="logo-svg-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M3 19L9 13L13 17L21 8M21 8H16M21 8V13" stroke="url(#logo-grad)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="21" cy="8" r="2" fill="#22d3ee" />
              <defs>
                <linearGradient id="logo-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div>
            <h1 className="app-title">Ticker Compare</h1>
            <p className="app-subtitle">주식 및 ETF 수익률 · 자산규모 · 운용보수 실시간 비교</p>
          </div>
        </div>
        <button 
          onClick={handleRefresh} 
          className="btn btn-secondary refresh-btn"
          disabled={loading}
          title="데이터 새로고침"
        >
          <RefreshCw size={16} className={loading ? 'spin-anim' : ''} />
          새로고침
        </button>
      </header>

      {/* SEARCH & CONTROLS */}
      <section className="glass-card controls-section">
        <div className="controls-grid">
          {/* 검색 영역 */}
          <form onSubmit={handleAddTicker} className="search-form" style={{ position: 'relative' }}>
            <div className="search-input-wrapper">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="티커 또는 회사명 입력 (예: 삼성전자, Apple)"
                className="search-input"
                disabled={loading}
                onFocus={() => {
                  if (suggestions.length > 0) setShowSuggestions(true);
                }}
              />
            </div>
            <button type="submit" className="btn btn-primary add-btn" disabled={loading}>
              <Plus size={16} />
              추가
            </button>

            {/* 자동완성 제안 드롭다운 */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="search-suggestions-dropdown glass-card">
                {suggestions.map((item) => (
                  <div
                    key={item.ticker}
                    className="suggestion-item"
                    onClick={() => addTickerBySymbol(item.ticker)}
                  >
                    <div className="suggestion-meta">
                      <span className="suggestion-name">{item.name}</span>
                      <span className="suggestion-exchange">{item.exchange}</span>
                    </div>
                    <div className="suggestion-badge-row">
                      <span className={`badge ${item.type === 'ETF' ? 'badge-etf' : 'badge-stock'}`}>
                        {item.type}
                      </span>
                      <span className="suggestion-ticker">{item.ticker}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* 기간 토글 */}
          <div className="control-group">
            <span className="control-label">기간 설정</span>
            <div className="toggle-buttons">
              {(['3m', '6m', '1y'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`toggle-btn ${period === p ? 'active' : ''}`}
                >
                  {p.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* 추천 프리셋 */}
          <div className="control-group">
            <span className="control-label">추천 프리셋</span>
            <div className="preset-select-wrapper">
              <select
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'tech') setTickers(['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'NVDA', 'AVGO']);
                  else if (val === 'semi') setTickers(['NVDA', 'AMD', 'TSM', 'ASML', '005930.KS', '000660.KS']);
                  else if (val === 'index') setTickers(['SPY', 'QQQ', 'DIA', 'IWM']);
                  else if (val === 'dividend') setTickers(['SCHD', 'JEPI', 'O', 'KO']);
                  e.target.value = ''; // reset selection value immediately
                }}
                className="preset-select"
                disabled={loading}
              >
                <option value="">-- 프리셋 선택 --</option>
                <option value="tech">🚀 빅테크 대결</option>
                <option value="semi">⚡ 반도체 대결</option>
                <option value="index">📈 미국 지수 비교</option>
                <option value="dividend">🛡️ 고배당/가치주</option>
              </select>
            </div>
          </div>
        </div>

        {/* 현재 비교 중인 종목 태그 */}
        <div className="active-tags-area">
          <span className="tags-label">비교 종목:</span>
          <div className="tags-container">
            {tickers.map((t) => {
              const displayName = data?.metrics?.find(m => m.ticker === t)?.name || t;
              return (
                <span key={t} className="ticker-tag pulse-border" title={`${displayName} (${t})`}>
                  <span style={{ 
                    maxWidth: '120px', 
                    overflow: 'hidden', 
                    textOverflow: 'ellipsis', 
                    whiteSpace: 'nowrap',
                    display: 'inline-block' 
                  }}>
                    {displayName}
                  </span>
                  <span style={{ fontSize: '0.75rem', opacity: 0.6, marginLeft: '4px' }}>({t})</span>
                  <button
                    onClick={() => handleRemoveTicker(t)}
                    className="remove-tag-btn"
                    title={`${t} 삭제`}
                  >
                    <X size={12} />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      </section>

      {/* ERROR DISPLAY */}
      {error && (
        <div className="glass-card error-alert">
          <AlertCircle size={20} className="error-icon" />
          <div className="error-content">
            <h4 className="error-title">오류 발생</h4>
            <p className="error-message">{error}</p>
          </div>
        </div>
      )}

      {/* PARTIAL BACKEND ERRORS (e.g. one ticker failed but others succeeded) */}
      {backendErrors && backendErrors.length > 0 && (
        <div className="glass-card warning-alert">
          <Info size={20} className="warning-icon" />
          <div className="warning-content">
            <h4 className="warning-title">일부 종목 조회 실패</h4>
            <ul className="warning-list">
              {backendErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* LOADER */}
      {loading && !data && (
        <div className="main-loader-container">
          <RefreshCw size={40} className="spin-anim loader-spinner" />
          <p className="loader-text">실시간 주가 데이터를 불러오는 중...</p>
        </div>
      )}

      {/* COMPARISON CONTENT */}
      {data && (
        <main className={`main-content ${loading ? 'opacity-muted' : ''}`}>
          {/* Summary Cards */}
          <SummaryCards metrics={data.metrics} period={period} />

          {/* Chart Section */}
          <ChartSection
            chartData={data.chartData}
            metrics={data.metrics}
          />

          {/* Correlation Matrix */}
          <CorrelationMatrix
            metrics={data.metrics}
            correlationMatrix={data.correlationMatrix}
          />

          {/* Local Rule-based Insight Report */}
          <AiInsightReport
            insight={data.aiInsight}
            loading={loading}
          />

          {/* Comparison Table */}
          <ComparisonTable 
            metrics={data.metrics} 
            exchangeRate={data.exchangeRate} 
            onRemoveTicker={handleRemoveTicker} 
          />
        </main>
      )}

      {/* WELCOME / EMPTY STATE */}
      {!loading && tickers.length === 0 && (
        <div className="glass-card welcome-card">
          <div className="welcome-glow-sphere"></div>
          <div className="welcome-icon-wrapper">
            <svg className="welcome-svg" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M10 80H90" stroke="url(#svg-gradient-accent)" strokeWidth="3" strokeLinecap="round"/>
              <path d="M15 70L38 45L58 58L85 22" stroke="url(#svg-gradient-primary)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="85" cy="22" r="5" fill="#06b6d4" className="welcome-pulse-dot"/>
              <defs>
                <linearGradient id="svg-gradient-primary" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#8b5cf6" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
                <linearGradient id="svg-gradient-accent" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.05)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.2)" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <h3 className="welcome-title">비교할 종목을 추가해 주세요</h3>
          <p className="welcome-desc">
            상단 검색창에 분석을 원하시는 주식(예: <span className="highlight-tag">AAPL</span>, <span className="highlight-tag">TSLA</span>) 또는 ETF(예: <span className="highlight-tag">SPY</span>, <span className="highlight-tag">QQQ</span>) 티커명을 입력하고 [추가]를 눌러 실시간 비교를 시작하세요.
          </p>
        </div>
      )}

      <footer className="app-footer">
        <p>© 2026 Ticker Compare. All rights reserved.</p>
        <p className="footer-notes">데이터 제공: Yahoo Finance (1일 지연 가격). 개인적인 연구 목적으로만 활용하십시오.</p>
      </footer>

      <style>{`
        .app-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 2rem;
          padding-bottom: 1rem;
          border-bottom: 1px solid var(--border-color);
        }
        .header-logo-section {
          display: flex;
          align-items: center;
          gap: 1rem;
        }
        .logo-emoji {
          font-size: 2.2rem;
        }
        .app-title {
          font-size: 1.8rem;
          font-weight: 800;
          background: linear-gradient(135deg, #fff 30%, #a78bfa 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .app-subtitle {
          font-size: 0.85rem;
          color: var(--text-secondary);
        }
        .refresh-btn {
          height: 40px;
        }

        /* Controls Section */
        .controls-section {
          padding: 1.5rem;
          margin-bottom: 2rem;
          position: relative;
          z-index: 10;
        }
        .controls-grid {
          display: grid;
          grid-template-columns: 2fr 1fr 1fr;
          gap: 1.5rem;
          align-items: flex-end;
          margin-bottom: 1.25rem;
        }
        @media (max-width: 900px) {
          .controls-grid {
            grid-template-columns: 1fr;
            gap: 1rem;
          }
        }
        .search-form {
          display: flex;
          gap: 0.75rem;
          position: relative;
          z-index: 20;
        }
        .search-input-wrapper {
          position: relative;
          flex-grow: 1;
        }
        .search-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
        }
        .search-input {
          width: 100%;
          height: 44px;
          padding: 0 1rem 0 2.75rem;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          color: var(--text-primary);
          font-size: 0.95rem;
          font-family: var(--font-sans);
          transition: all var(--transition-fast);
        }
        .search-input:focus {
          outline: none;
          background: rgba(255, 255, 255, 0.08);
          border-color: var(--border-focus);
          box-shadow: 0 0 12px var(--color-accent-glow);
        }
        .add-btn {
          height: 44px;
          min-width: 80px;
        }

        .control-group {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .control-label {
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .toggle-buttons {
          display: flex;
          background: rgba(255, 255, 255, 0.04);
          padding: 3px;
          border-radius: 8px;
          border: 1px solid var(--border-color);
          height: 44px;
        }
        .toggle-btn {
          flex: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.4rem;
          background: transparent;
          border: none;
          color: var(--text-secondary);
          font-size: 0.85rem;
          font-weight: 600;
          cursor: pointer;
          border-radius: 6px;
          transition: all var(--transition-fast);
          padding: 0 0.75rem;
          white-space: nowrap;
        }
        .toggle-btn:hover {
          color: var(--text-primary);
          background: rgba(255, 255, 255, 0.03);
        }
        .toggle-btn.active {
          background: var(--color-accent);
          color: #fff;
          box-shadow: var(--shadow-sm);
        }

        /* Active tags */
        .active-tags-area {
          display: flex;
          align-items: center;
          gap: 1rem;
          padding-top: 1rem;
          border-top: 1px solid rgba(255, 255, 255, 0.05);
        }
        .tags-label {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--text-secondary);
        }
        .tags-container {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .ticker-tag {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.35rem 0.75rem;
          background: rgba(139, 92, 246, 0.08);
          color: #a78bfa;
          border: 1px solid rgba(139, 92, 246, 0.2);
          border-radius: 20px;
          font-weight: 700;
          font-family: var(--font-display);
          font-size: 0.85rem;
        }
        .remove-tag-btn {
          background: transparent;
          border: none;
          color: #a78bfa;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          opacity: 0.7;
          transition: opacity var(--transition-fast);
        }
        .remove-tag-btn:hover {
          opacity: 1;
        }

        /* Error and Warning displays */
        .error-alert {
          background: rgba(244, 63, 94, 0.05);
          border-color: rgba(244, 63, 94, 0.25);
          display: flex;
          gap: 1rem;
          padding: 1.25rem;
          margin-bottom: 2rem;
          box-shadow: 0 4px 12px rgba(244, 63, 94, 0.15);
        }
        .error-icon {
          color: var(--color-danger);
          flex-shrink: 0;
        }
        .error-title {
          font-size: 0.95rem;
          color: #fff;
          margin-bottom: 0.15rem;
        }
        .error-message {
          font-size: 0.85rem;
          color: #fca5a5;
        }

        .warning-alert {
          background: rgba(245, 158, 11, 0.04);
          border-color: rgba(245, 158, 11, 0.2);
          display: flex;
          gap: 1rem;
          padding: 1rem 1.25rem;
          margin-bottom: 2rem;
        }
        .warning-icon {
          color: var(--color-warning);
          flex-shrink: 0;
        }
        .warning-title {
          font-size: 0.9rem;
          color: #fff;
          margin-bottom: 0.25rem;
        }
        .warning-list {
          font-size: 0.8rem;
          color: #fcd34d;
          padding-left: 1.2rem;
          margin: 0;
        }

        /* Loading */
        .main-loader-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 300px;
          gap: 1rem;
        }
        .loader-spinner {
          color: var(--color-accent);
        }
        .loader-text {
          font-size: 0.9rem;
          color: var(--text-secondary);
        }

        .opacity-muted {
          opacity: 0.55;
          pointer-events: none;
          transition: opacity var(--transition-normal);
        }

        /* Animations */
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        .spin-anim {
          animation: spin 1s linear infinite;
        }

        /* Footer */
        .app-footer {
          margin-top: 4rem;
          padding-top: 2rem;
          border-top: 1px solid var(--border-color);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.5rem;
          color: var(--text-muted);
          font-size: 0.75rem;
          text-align: center;
        }
        .footer-notes {
          opacity: 0.7;
        }
      `}</style>
    </div>
  );
}
