import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import YahooFinance from 'yahoo-finance2';

dotenv.config();

const yahooFinance = new YahooFinance();

// 인메모리 캐시 구조 정의
interface CacheEntry {
  data: any;
  timestamp: number;
}
const tickerCache: Record<string, CacheEntry> = {};
const TICKER_CACHE_TTL = 10 * 60 * 1000; // 10분

const searchCache: Record<string, CacheEntry> = {};
const SEARCH_CACHE_TTL = 30 * 60 * 1000; // 30분

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

// 헬스체크
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// 티커 정보 및 역사적 데이터 조회 API
app.get('/api/compare', async (req, res): Promise<any> => {
  const tickersParam = req.query.tickers as string;
  const period = (req.query.period as string) || '1y'; // '3m', '6m', '1y'

  if (!tickersParam) {
    return res.status(400).json({ error: 'tickers 파라미터가 필요합니다. 예: tickers=AAPL,MSFT' });
  }

  // 쉼표로 구분하여 대문자로 정리
  const tickers = tickersParam
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t.length > 0);

  if (tickers.length === 0) {
    return res.status(400).json({ error: '유효한 티커명이 존재하지 않습니다.' });
  }

  try {
    // 날짜 범위 계산
    const endDate = new Date();
    const startDate = new Date();

    if (period === '3m') {
      startDate.setMonth(endDate.getMonth() - 3);
    } else if (period === '6m') {
      startDate.setMonth(endDate.getMonth() - 6);
    } else {
      // 1y (기본값)
      startDate.setFullYear(endDate.getFullYear() - 1);
    }

    // 모든 티커의 데이터를 병렬로 가져옴
    const results = await Promise.allSettled(
      tickers.map(async (ticker) => {
        // 캐시 확인
        const cacheKey = `${ticker}_${period}`;
        const cached = tickerCache[cacheKey];
        const now = Date.now();
        if (cached && (now - cached.timestamp < TICKER_CACHE_TTL)) {
          return cached.data;
        }

        // 1. 프로필 정보 조회
        const summary = await yahooFinance.quoteSummary(ticker, {
          modules: ['price', 'summaryDetail', 'fundProfile', 'defaultKeyStatistics', 'assetProfile'],
        });

        // 2. 역사적 가격 데이터 조회
        const historyResult = await yahooFinance.historical(ticker, {
          period1: startDate,
          period2: endDate,
          interval: '1d',
        });

        if (!historyResult || historyResult.length === 0) {
          throw new Error('역사적 주가 데이터를 찾을 수 없습니다.');
        }

        // 지표 정리
        const priceModule = summary.price;
        const summaryDetailModule = summary.summaryDetail;
        const fundProfileModule = summary.fundProfile;

        const name = priceModule?.longName || priceModule?.shortName || ticker;
        const type = priceModule?.quoteType === 'ETF' ? 'ETF' : 'Stock';
        const price = priceModule?.regularMarketPrice || null;
        const currency = priceModule?.currency || 'USD';
        const description = summary.assetProfile?.longBusinessSummary || null;

        // 시가총액 (주식) 또는 운용자산 (ETF AUM)
        // ETF의 경우 totalAssets을 AUM으로 활용하고, 주식은 marketCap 활용
        const marketCapOrAum =
          priceModule?.quoteType === 'ETF'
            ? (summaryDetailModule as any)?.totalAssets || (fundProfileModule as any)?.totalAssets || priceModule?.marketCap || null
            : priceModule?.marketCap || summaryDetailModule?.marketCap || null;

        // ETF 운용보수 (Expense Ratio)
        // yahoo-finance2에서는 fundProfile.feesExpenses.annualReportExpenseRatio 또는 summaryDetail.annualReportExpenseRatio에 탑재됨
        let expenseRatio: number | null = null;
        if (priceModule?.quoteType === 'ETF') {
          expenseRatio =
            (fundProfileModule as any)?.feesExpensesInvestment?.annualReportExpenseRatio ||
            (fundProfileModule as any)?.feesExpenses?.annualReportExpenseRatio ||
            (summaryDetailModule as any)?.annualReportExpenseRatio ||
            null;
        }

        // 차트 데이터 정리
        const chart = historyResult
          .map((day: any) => ({
            date: new Date(day.date).toISOString().split('T')[0],
            close: day.close,
          }))
          .filter((day: any) => day.close != null && !isNaN(day.close));

        const result = {
          ticker,
          name,
          type,
          price,
          currency,
          marketCapOrAum,
          expenseRatio,
          description,
          chart,
        };

        // 캐시 적재
        tickerCache[cacheKey] = {
          data: result,
          timestamp: Date.now()
        };

        return result;
      })
    );

    const successfulData: any[] = [];
    const errors: string[] = [];

    results.forEach((res, index) => {
      if (res.status === 'fulfilled') {
        successfulData.push(res.value);
      } else {
        errors.push(`${tickers[index]}: ${res.reason?.message || '데이터를 가져오는데 실패했습니다.'}`);
      }
    });

    if (successfulData.length === 0) {
      // 모든 티커 조회 실패 시 에러 반환
      return res.status(404).json({
        error: '입력된 모든 티커에 대해 데이터를 불러올 수 없습니다.',
        details: errors,
      });
    }

    // 역사적 데이터를 일자 기준으로 정렬하여 통합 및 수익률 계산
    // 1. 사용 가능한 모든 날짜 목록 추출 및 정렬
    const allDates = Array.from(
      new Set(successfulData.flatMap((item) => item.chart.map((c: any) => c.date)))
    ).sort();

    // 2. 일자별 티커 가격 매핑 데이터 구성
    const chartData = allDates.map((date) => {
      const dataPoint: any = { date };
      successfulData.forEach((item) => {
        const dayData = item.chart.find((c: any) => c.date === date);
        if (dayData) {
          dataPoint[item.ticker] = dayData.close;
        } else {
          // 데이터가 빠진 날은 이전 거래일 값이나 다음 거래일 값으로 보간(Interpolation) 또는 빈 값 처리
          // 여기서는 심플하게 null 처리하고, 프론트엔드에서 Recharts가 이를 처리하거나 이전값을 보게 함
          dataPoint[item.ticker] = null;
        }
      });
      return dataPoint;
    });

    // 보간 처리: null이 있는 경우 이전 유효 가격으로 메워줌 (차트 연결성을 위함)
    for (let i = 0; i < chartData.length; i++) {
      successfulData.forEach((item) => {
        const ticker = item.ticker;
        if (chartData[i][ticker] === null && i > 0) {
          chartData[i][ticker] = chartData[i - 1][ticker];
        }
      });
    }

    // 3. 종목별 3M, 6M, 1Y 수익률 계산
    // 각 기간별 시작 가격과 마지막 가격을 찾아서 수익률 계산
    const tickerMetrics = await Promise.all(
      successfulData.map(async (item) => {
        const ticker = item.ticker;
        const prices = item.chart;

        // 실시간 최신 수익률을 위해 각 기간의 첫 종가 대비 현재 종가의 퍼센트 변화 구함
        const latestPrice = prices[prices.length - 1].close;

        const getPeriodReturn = (months: number) => {
          const targetDate = new Date();
          targetDate.setMonth(targetDate.getMonth() - months);
          const targetDateStr = targetDate.toISOString().split('T')[0];

          // 타겟 일자 또는 그와 가장 가까운 이후의 첫 번째 가격 찾기
          const firstAvailable = prices.find((p: any) => p.date >= targetDateStr) || prices[0];
          if (!firstAvailable || !firstAvailable.close) return 0;
          return ((latestPrice - firstAvailable.close) / firstAvailable.close) * 100;
        };

        const return3m = getPeriodReturn(3);
        const return6m = getPeriodReturn(6);
        const return1y = getPeriodReturn(12);

        return {
          ticker: item.ticker,
          name: item.name,
          type: item.type,
          price: item.price,
          currency: item.currency,
          marketCapOrAum: item.marketCapOrAum,
          expenseRatio: item.expenseRatio,
          description: item.description,
          return3m,
          return6m,
          return1y,
        };
      })
    );

    // USD/KRW 환율 정보 추가 조회
    let exchangeRate = 1380; // 기본 폴백값
    try {
      const exchangeResult = await yahooFinance.quote('USDKRW=X');
      if (exchangeResult && exchangeResult.regularMarketPrice) {
        exchangeRate = exchangeResult.regularMarketPrice;
      }
    } catch (err) {
      console.warn('USD/KRW 환율 조회를 실패하여 기본값(1380)을 사용합니다:', err);
    }

    res.json({
      metrics: tickerMetrics,
      chartData,
      exchangeRate,
      errors: errors.length > 0 ? errors : null,
    });
  } catch (error: any) {
    console.error('API Error:', error);
    res.status(500).json({ error: '서버 에러가 발생했습니다.', details: error.message });
  }
});

// 티커 및 이름 자동완성 검색 API (야후 파이낸스 Search API 사용)
app.get('/api/search', async (req, res): Promise<any> => {
  const query = req.query.q as string;
  if (!query || query.trim().length < 2) {
    return res.json([]);
  }

  const cacheKey = query.trim().toLowerCase();
  const cached = searchCache[cacheKey];
  const now = Date.now();
  if (cached && (now - cached.timestamp < SEARCH_CACHE_TTL)) {
    return res.json(cached.data);
  }

  try {
    const searchResult = await yahooFinance.search(query, {
      newsCount: 0,
      quotesCount: 6
    });

    const suggestions = (searchResult.quotes || [])
      .filter((q: any) => q.symbol && (q.quoteType === 'EQUITY' || q.quoteType === 'ETF'))
      .map((q: any) => ({
        ticker: q.symbol,
        name: q.longname || q.shortname || q.symbol,
        type: q.quoteType === 'ETF' ? 'ETF' : 'Stock',
        exchange: q.exchange
      }));

    // 캐시 저장
    searchCache[cacheKey] = {
      data: suggestions,
      timestamp: Date.now()
    };

    res.json(suggestions);
  } catch (err: any) {
    console.error('Autocomplete search error:', err);
    res.status(500).json({ error: '제안 검색 중 오류가 발생했습니다.' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
