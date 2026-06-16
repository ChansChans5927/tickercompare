import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import YahooFinance from 'yahoo-finance2';

dotenv.config();

const yahooFinance = new YahooFinance();
// 한국 주식명을 실시간으로 네이버 금융 API에서 조회 (하드코딩 제거)
async function fetchKoreanStockName(ticker: string): Promise<string | null> {
  const match = ticker.match(/^(\d{6})\.(KS|KQ)$/i);
  if (!match) return null;
  const code = match[1];
  try {
    const res = await fetch(`https://m.stock.naver.com/api/stock/${code}/integration`);
    if (res.ok) {
      const json = await res.json() as any;
      if (json && json.stockName) {
        return json.stockName;
      }
    }
  } catch (err) {
    console.error(`Failed to fetch Korean stock name for ${ticker}:`, err);
  }
  return null;
}

async function getFriendlyName(ticker: string, originalName: string): Promise<string> {
  const cleanTicker = ticker.trim().toUpperCase();
  
  if (cleanTicker.endsWith('.KS') || cleanTicker.endsWith('.KQ')) {
    const krName = await fetchKoreanStockName(cleanTicker);
    if (krName) return krName;

    // Fallback: 영어식 회사 이름 정돈
    let cleanName = originalName
      .replace(/Co\.,?\s*Ltd\.?/gi, '')
      .replace(/Inc\.?/gi, '')
      .replace(/Corp\.?/gi, '')
      .replace(/Corporation/gi, '')
      .trim();
    return cleanName || ticker;
  }
  
  return originalName;
}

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

// Pearson 상관계수 계산 함수
function calculateCorrelation(X: number[], Y: number[]): number {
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

// 로컬 룰 기반 투자 보고서 생성 함수
function generateInsightReport(
  metrics: any[],
  correlationMatrix: Record<string, Record<string, number>>,
  period: string
): string {
  if (metrics.length === 0) return '';

  const isKorean = (ticker: string) => ticker.endsWith('.KS') || ticker.endsWith('.KQ');
  const getDisplayName = (m: any) => isKorean(m.ticker) ? m.name : m.ticker;

  const periodText = period === '3m' ? '최근 3개월' : period === '6m' ? '최근 6개월' : '최근 1년';
  let report = `## 📊 ${metrics.map(getDisplayName).join(' vs ')} 포트폴리오 분석 리포트\n\n`;
  report += `본 리포트는 **${periodText}**의 주가 흐름, 상관관계 및 핵심 재무 지표를 바탕으로 자체 알고리즘을 통해 생성된 투자 분석 결과입니다.\n\n`;

  // 1. 핵심 요약 (Dynamic Metrics Summary)
  report += `### 1. 💡 핵심 요약 (Executive Summary)\n`;
  const etfs = metrics.filter(m => m.type === 'ETF');
  const stocks = metrics.filter(m => m.type === 'Stock');
  
  let compositionDesc = '';
  if (etfs.length > 0 && stocks.length > 0) {
    compositionDesc = `본 포트폴리오는 시장 전체나 특정 섹터를 추종하는 **ETF ${etfs.length}개**와 개별 기업의 성장성을 겨냥한 **개별 주식 ${stocks.length}개**가 융합된 하이브리드 조합입니다.`;
  } else if (etfs.length > 0) {
    compositionDesc = `본 비교 대상은 **ETF ${etfs.length}개**로만 구성되어 있어, 개별 기업 위험을 배제하고 시장 평균 및 특정 테마에 분산 투자하는 보수적이고 안정적인 포트폴리오 성격을 띱니다.`;
  } else {
    compositionDesc = `본 비교 대상은 **개별 주식 ${stocks.length}개**로만 구성되어 있어, 기업 자체의 성장 잠재력과 리스크에 온전히 노출되는 공격적이고 집중적인 투자 성향을 보입니다.`;
  }
  report += `- ${compositionDesc}\n`;
  
  const getReturn = (m: any) => period === '3m' ? m.return3m : period === '6m' ? m.return6m : m.return1y;
  const sortedByReturn = [...metrics].sort((a, b) => getReturn(b) - getReturn(a));
  const best = sortedByReturn[0];
  const worst = sortedByReturn[sortedByReturn.length - 1];
  
  const returnGap = getReturn(best) - getReturn(worst);
  let performanceInsight = `가장 높은 성과를 낸 종목은 **${best.name} (${best.ticker}, ${getReturn(best).toFixed(2)}%)**이며, 가장 아쉬운 성과를 낸 종목은 **${worst.name} (${worst.ticker}, ${getReturn(worst).toFixed(2)}%)**으로 나타났습니다. `;
  
  if (returnGap > 40) {
    performanceInsight += `자산 간의 성과 격차가 **${returnGap.toFixed(1)}%p**로 극도로 벌어져 있습니다. 이는 초성장주(QQQ 등)의 급등과 고배당 인컴형(JEPI 등)의 횡보가 복합적으로 나타난 결과일 수 있으며, 정기적인 비중 조절(리밸런싱)을 고민해야 하는 수준입니다.`;
  } else if (returnGap > 20) {
    performanceInsight += `자산 간의 성과 격차가 **${returnGap.toFixed(1)}%p**로 꽤 큰 편입니다. 각 자산이 추종하는 벤치마크나 투자 전략(성장형 vs 인컴형)의 차이가 성과 편차로 고스란히 반영되었습니다.`;
  } else if (returnGap < 10) {
    performanceInsight += `자산 간 성과 편차가 **${returnGap.toFixed(1)}%p** 이내로 상당히 고른 편입니다. 시장 국면에 따른 자산들의 움직임이 비슷하게 조율되고 있음을 뜻합니다.`;
  } else {
    performanceInsight += `수익률 편차는 **${returnGap.toFixed(1)}%p** 수준으로 비교적 완만하고 자연스러운 범위의 성과 차이를 보이고 있습니다.`;
  }
  report += `- ${performanceInsight}\n`;
  
  const etfsWithFee = etfs.filter(e => e.expenseRatio !== null);
  if (etfsWithFee.length > 1) {
    const sortedByFee = [...etfsWithFee].sort((a, b) => (a.expenseRatio || 0) - (b.expenseRatio || 0));
    const lowestFee = sortedByFee[0];
    const highestFee = sortedByFee[sortedByFee.length - 1];
    const feeDiff = ((highestFee.expenseRatio || 0) - (lowestFee.expenseRatio || 0)) * 100;
    
    let feeInsight = `비교 대상 ETF 중 보수가 가장 낮은 상품은 **${getDisplayName(lowestFee)} (${(lowestFee.expenseRatio * 100).toFixed(2)}%)**이며, 가장 높은 상품은 **${getDisplayName(highestFee)} (${(highestFee.expenseRatio * 100).toFixed(2)}%)**입니다. `;
    if (feeDiff > 0.4) {
      feeInsight += `보수 격차가 **${feeDiff.toFixed(2)}%p**로 꽤 벌어져 있어, 장기 투자 시 복리 효과로 누적 수수료 부담 차이가 커질 수 있으므로 투자 비용 효율성을 면밀히 따져봐야 합니다.`;
    } else {
      feeInsight += `보수 차이가 **${feeDiff.toFixed(2)}%p** 이내로 미미하여, 수수료 비용보다는 추종 지수의 품질이나 괴리율을 기준으로 판단하는 것이 좋습니다.`;
    }
    report += `- ${feeInsight}\n`;
  }
  report += `\n`;

  // 2. 위험 및 밸류에이션 비교
  report += `### 2. 🛡️ 변동성 및 위험 관리 (Beta & P/E)\n`;
  metrics.forEach(m => {
    let betaClass = '중위험';
    let betaLabel = '시장 평균 수준의 흐름';
    if (m.beta === null) {
      betaClass = '정보 없음';
      betaLabel = '위험도 정보 부족';
    } else if (m.beta > 1.3) {
      betaClass = '초고위험';
      betaLabel = '시장 대비 등락폭이 매우 큰 공격적인 특성';
    } else if (m.beta > 1.0) {
      betaClass = '고위험';
      betaLabel = '시장 평균을 상회하는 활발한 변동성';
    } else if (m.beta < 0.6) {
      betaClass = '저위험·방어형';
      betaLabel = '시장 흔들림에도 주가가 굳건히 버티는 방어적 특성';
    } else if (m.beta < 1.0) {
      betaClass = '중저위험';
      betaLabel = '시장 평균보다 다소 낮은 변동성';
    }

    let peClass = 'N/A';
    let peLabel = '적정 수준';
    if (m.peRatio === null) {
      peClass = '평가 보류';
      peLabel = '지표 없음';
    } else if (m.peRatio > 40) {
      peClass = '고평가(성장주)';
      peLabel = '미래 성장성에 대한 낙관이 대거 선반영된 상태';
    } else if (m.peRatio > 25) {
      peClass = '다소 높은 밸류에이션';
      peLabel = '성장 프리미엄이 다소 붙어 있는 상태';
    } else if (m.peRatio < 12) {
      peClass = '저평가(가치주)';
      peLabel = '자산 가치나 이익 대비 현재 주가가 매우 저렴한 상태';
    } else if (m.peRatio < 20) {
      peClass = '합리적 가격';
      peLabel = '실적 대비 무난하고 안정적인 주가대 형성';
    }

    let divClass = '배당 매력 약함';
    if (m.dividendYield === null || m.dividendYield === 0) {
      divClass = '무배당 또는 배당 이력 없음';
    } else if (m.dividendYield > 0.08) {
      divClass = `연 ${(m.dividendYield * 100).toFixed(2)}% 수준의 **초고배당(인컴형)** 자산`;
    } else if (m.dividendYield > 0.03) {
      divClass = `연 ${(m.dividendYield * 100).toFixed(2)}% 수준의 **고배당 안정형** 자산`;
    } else if (m.dividendYield > 0.01) {
      divClass = `연 ${(m.dividendYield * 100).toFixed(2)}% 수준의 **일반 배당/성장형** 배당`;
    } else {
      divClass = `연 ${(m.dividendYield * 100).toFixed(2)}% 수준의 **소액 배당** 자산`;
    }

    let diagnostic = '';
    if (m.dividendYield !== null && m.dividendYield > 0.05) {
      diagnostic = `인컴 수입(배당/분배금) 극대화에 초점을 맞춘 **고배당/인컴형** 자산입니다. 주가 상승의 탄력은 다소 제한될 수 있으나, 약세장에서 안정적인 현금 흐름을 확보하는 데 매우 유리합니다.`;
    } else if (m.beta !== null && m.beta < 0.8 && m.dividendYield !== null && m.dividendYield > 0.02) {
      diagnostic = `낮은 변동성과 탄탄한 배당 성향을 겸비한 **배당 가치형** 자산입니다. 시장 하락 국면에서 뛰어난 방어력을 자랑하며 전체 포트폴리오의 안정성을 지탱해 줍니다.`;
    } else if (m.beta !== null && m.peRatio !== null) {
      if (m.beta > 1.2 && m.peRatio > 30) {
        diagnostic = `성장성과 모멘텀이 극대화된 **고성장·고위험** 자산으로, 강세장에서는 압도적 수익률을 보이나 하락장에서는 큰 낙폭을 보일 수 있습니다. 분산 투자가 필수적입니다.`;
      } else if (m.beta < 0.8 && m.peRatio < 20) {
        diagnostic = `밸류에이션이 안정적이고 시장 변동성도 낮은 **가치·방어형** 자산입니다. 하락장에서 훌륭한 안전판 역할을 수행하지만, 급등장에서는 시장 흐름보다 소외될 수 있습니다.`;
      } else if (m.beta > 1.2 && m.peRatio < 15) {
        diagnostic = `시장 변동성은 높으나 이익 대비 저렴한 **저평가 고변동** 자산입니다. 턴어라운드 국면에서 강한 반등을 노려볼 만합니다.`;
      } else {
        diagnostic = `시장 평균 위험 수준에 적정 밸류에이션을 갖춘 **균형 잡힌 자산**입니다. 장기 적립식 투자에 가장 적합한 속성을 지닙니다.`;
      }
    } else {
      if (m.type === 'ETF') {
        if (m.beta !== null && m.beta < 0.8) {
          diagnostic = `변동성을 억제하여 하방 안정성을 강화한 **로우볼/자산배분형 ETF** 자산입니다.`;
        } else if (m.beta !== null && m.beta > 1.2) {
          diagnostic = `상대적으로 높은 가격 탄력성을 가져가며 시장을 넘어서는 초과 수익을 추구하는 **성장형/테마형 ETF** 자산입니다.`;
        } else {
          diagnostic = `S&P 500 등 대표 지수를 추종하여 자산 배분의 핵심 코어 역할을 정직하게 수행하는 **시장 대표형 ETF** 자산입니다.`;
        }
      } else {
        diagnostic = `${m.type} 자산 고유의 시장 지위를 지니고 있으며, 자산의 속성 및 추종 구조에 맞춰 비중을 조절할 필요가 있습니다.`;
      }
    }

    const displayNameRow = isKorean(m.ticker) ? `**${m.name} (${m.ticker})**` : `**${m.ticker} (${m.name})**`;
    report += `- ${displayNameRow}:\n`;
    report += `  - **리스크 진단**: ${betaLabel} [${betaClass}]\n`;
    if (m.type === 'Stock' && m.peRatio !== null) {
      report += `  - **밸류에이션**: ${peLabel} [${peClass}]\n`;
    }
    report += `  - **배당 및 분배**: ${divClass}\n`;
    report += `  - **종합 성격**: ${diagnostic}\n`;
  });
  report += `\n`;

  // 3. 상관관계 분석
  report += `### 3. 🧩 포트폴리오 분산 효과 (Correlation Analysis)\n`;
  let highCorrAlerts: string[] = [];
  let lowCorrAlerts: string[] = [];
  const tickers = metrics.map(m => m.ticker);

  let totalCorr = 0;
  let countCorr = 0;

  for (let i = 0; i < tickers.length; i++) {
    for (let j = i + 1; j < tickers.length; j++) {
      const t1 = tickers[i];
      const t2 = tickers[j];
      const corr = correlationMatrix[t1]?.[t2] ?? 0;
      const m1 = metrics.find(m => m.ticker === t1);
      const m2 = metrics.find(m => m.ticker === t2);
      const name1 = m1 ? getDisplayName(m1) : t1;
      const name2 = m2 ? getDisplayName(m2) : t2;

      totalCorr += corr;
      countCorr++;

      if (corr > 0.80) {
        highCorrAlerts.push(`**${name1} - ${name2}** (${corr.toFixed(2)}): 자산 연동성이 극히 높아 동시 보유 시 분산 효과가 매우 낮습니다.`);
      } else if (corr < 0.40) {
        lowCorrAlerts.push(`**${name1} - ${name2}** (${corr.toFixed(2)}): 움직임이 상호 보완적이거나 무관하여 포트폴리오 리스크 헤지에 기여합니다.`);
      }
    }
  }

  const avgCorr = countCorr > 0 ? totalCorr / countCorr : 1.0;
  let corrSummaryDesc = `비교 자산들의 평균 상관계수는 **${avgCorr.toFixed(2)}**입니다. `;
  
  if (avgCorr > 0.75) {
    corrSummaryDesc += `전반적으로 자산 간의 흐름이 한 방향으로 쏠려 있어, 위기 발생 시 자산들이 동시에 하락할 확률이 큽니다. 헤지 수단(예: 미국 국채, 달러, 방어적 ETF 등)을 포트폴리오에 혼합하는 것을 적극 권장합니다.`;
  } else if (avgCorr < 0.30) {
    corrSummaryDesc += `평균 상관관계가 매우 낮아 이상적인 분산투자 포트폴리오를 구성하고 있습니다. 서로 다른 자산군의 강점이 결합하여 변동성 대비 우수한 위험조정 수익률을 낼 수 있는 이상적인 상태입니다.`;
  } else {
    corrSummaryDesc += `자산들 간의 연동 흐름이 적당히 분산되어 있어, 무난한 자산 다각화 혜택을 누릴 수 있습니다.`;
  }
  report += `- ${corrSummaryDesc}\n\n`;

  if (highCorrAlerts.length > 0) {
    report += `⚠️ **상관관계가 높은 조합 (중복 투자 위험)**:\n`;
    highCorrAlerts.forEach(alert => report += `- ${alert}\n`);
  }
  if (lowCorrAlerts.length > 0) {
    report += `✅ **상관관계가 낮은 조합 (훌륭한 분산 효과)**:\n`;
    lowCorrAlerts.forEach(alert => report += `- ${alert}\n`);
  }
  report += `\n`;

  // 4. 결론 및 종합 전략 제안
  report += `### 4. 🎯 결론 및 포트폴리오 구축 제안\n`;
  
  let suggestion = '';
  if (stocks.length > 0 && etfs.length > 0) {
    suggestion = `개별 기업의 높은 성장력(${stocks.map(getDisplayName).join(', ')})과 시장 지배력을 지닌 ETF 자산들(${etfs.map(getDisplayName).join(', ')})이 적절히 혼합된 구조입니다. 추천 전략으로는 코어-위클리(Core-Satellite) 모델을 적용하여, 전체 포트폴리오의 **70~80%는 ETF**에 장기 배분하고, 나머지 **20~30% 범위 내에서 개별 주식**의 적극적인 초과 성과를 도모하는 배분 방식이 장기 투자 관점에서 가장 조화롭습니다.`;
  } else if (stocks.length > 0) {
    suggestion = `순수 개별 주식으로만 구성된 고성장·고위험 지형입니다. 시장 국면 전환 시 개별 악재나 섹터 전체의 하강 충격을 그대로 흡수할 위험이 높습니다. 안정성 보강을 위해 포트폴리오의 일정 비중(예: 30%)은 시장 대표 지수를 추종하는 ETF나 고배당 안정형 자산으로 전환하는 리밸런싱을 강력히 권장합니다.`;
  } else {
    suggestion = `안정적인 시장 추종 및 특정 섹터 분산 목적의 ETF형 포트폴리오입니다. 성과 편차와 보수 부담을 고려할 때, 수수료 비용이 극도로 합리적이면서 자산 간 상관관계가 매우 낮게 유지되는 종목들의 비중을 점진적으로 높여나가는 방향이 장기 복리 효과를 극대화하는 올바른 전략입니다.`;
  }
  report += `- **포트폴리오 제안**: ${suggestion}\n`;

  return report;
}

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

        // 2. 역사적 가격 및 배당 데이터 조회
        const chartResult = await yahooFinance.chart(ticker, {
          period1: startDate,
          period2: endDate,
          interval: '1d',
        });

        const historyResult = chartResult.quotes || [];

        if (!historyResult || historyResult.length === 0) {
          throw new Error('역사적 주가 데이터를 찾을 수 없습니다.');
        }

        // 지표 정리
        const priceModule = summary.price;
        const summaryDetailModule = summary.summaryDetail;
        const fundProfileModule = summary.fundProfile;
        const defaultKeyStatisticsModule = summary.defaultKeyStatistics;

        const rawName = priceModule?.longName || priceModule?.shortName || ticker;
        const name = await getFriendlyName(ticker, rawName);
        const type = priceModule?.quoteType === 'ETF' ? 'ETF' : 'Stock';
        const price = priceModule?.regularMarketPrice || null;
        const currency = priceModule?.currency || 'USD';
        const description = summary.assetProfile?.longBusinessSummary || null;

        // 시가총액 (주식) 또는 운용자산 (ETF AUM)
        const marketCapOrAum =
          priceModule?.quoteType === 'ETF'
            ? (summaryDetailModule as any)?.totalAssets || (fundProfileModule as any)?.totalAssets || priceModule?.marketCap || null
            : priceModule?.marketCap || summaryDetailModule?.marketCap || null;

        // ETF 운용보수 (Expense Ratio)
        let expenseRatio: number | null = null;
        if (priceModule?.quoteType === 'ETF') {
          expenseRatio =
            (fundProfileModule as any)?.feesExpensesInvestment?.annualReportExpenseRatio ||
            (fundProfileModule as any)?.feesExpenses?.annualReportExpenseRatio ||
            (summaryDetailModule as any)?.annualReportExpenseRatio ||
            null;
        }

        // 배당금 계산 로직 고도화 (월배당/분기배당의 연간 환산 배당수익률 계산)
        let dividendYield: number | null = null;
        const divs = chartResult.events?.dividends || [];
        const currentPrice = price || (historyResult.length > 0 ? historyResult[historyResult.length - 1].close : null) || null;

        if (divs.length > 0 && currentPrice && currentPrice > 0) {
          // 날짜 순 정렬
          const sortedDivs = [...divs].sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
          const latestDiv = sortedDivs[sortedDivs.length - 1];
          const latestAmount = latestDiv.amount || 0;

          if (sortedDivs.length >= 2) {
            // 배당 주기(간격) 계산
            let totalDaysGap = 0;
            for (let i = 1; i < sortedDivs.length; i++) {
              const diffTime = new Date(sortedDivs[i].date).getTime() - new Date(sortedDivs[i - 1].date).getTime();
              totalDaysGap += diffTime / (1000 * 60 * 60 * 24);
            }
            const avgDaysGap = totalDaysGap / (sortedDivs.length - 1);

            let multiplier = 4; // 기본 분기 배당
            if (avgDaysGap < 40) {
              multiplier = 12; // 월배당
            } else if (avgDaysGap >= 40 && avgDaysGap < 120) {
              multiplier = 4;  // 분기배당
            } else if (avgDaysGap >= 120 && avgDaysGap < 240) {
              multiplier = 2;  // 반기배당
            } else {
              multiplier = 1;  // 연배당
            }

            dividendYield = (latestAmount * multiplier) / currentPrice;
          } else {
            // 배당 내역이 1개만 잡히면 기본 정보 또는 최신 배당의 4배(분기) 환산 적용
            if (priceModule?.quoteType === 'ETF') {
              dividendYield = summaryDetailModule?.yield || null;
            } else {
              dividendYield = summaryDetailModule?.dividendYield || summaryDetailModule?.trailingAnnualDividendYield || null;
            }
            if (dividendYield === null) {
              dividendYield = (latestAmount * 4) / currentPrice;
            }
          }
        } else {
          // 배당 이력이 차트 이벤트에 없는 경우 기본 요약 정보 활용
          if (priceModule?.quoteType === 'ETF') {
            dividendYield = summaryDetailModule?.yield || null;
          } else {
            dividendYield = summaryDetailModule?.dividendYield || summaryDetailModule?.trailingAnnualDividendYield || null;
          }
        }

        // 베타 (Beta) - 3년 베타(ETF)와 일반 베타 혼용 처리
        let beta = summaryDetailModule?.beta ?? defaultKeyStatisticsModule?.beta ?? null;
        if (beta === null && defaultKeyStatisticsModule?.beta3Year !== undefined && defaultKeyStatisticsModule?.beta3Year !== 0) {
          beta = defaultKeyStatisticsModule.beta3Year;
        }

        // PER (P/E Ratio)
        const peRatio = summaryDetailModule?.trailingPE ?? defaultKeyStatisticsModule?.trailingPE ?? null;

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
          dividendYield,
          beta,
          peRatio,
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
      return res.status(404).json({
        error: '입력된 모든 티커에 대해 데이터를 불러올 수 없습니다.',
        details: errors,
      });
    }

    // 역사적 데이터를 일자 기준으로 정렬하여 통합 및 수익률 계산
    const allDates = Array.from(
      new Set(successfulData.flatMap((item) => item.chart.map((c: any) => c.date)))
    ).sort();

    const chartData = allDates.map((date) => {
      const dataPoint: any = { date };
      successfulData.forEach((item) => {
        const dayData = item.chart.find((c: any) => c.date === date);
        if (dayData) {
          dataPoint[item.ticker] = dayData.close;
        } else {
          dataPoint[item.ticker] = null;
        }
      });
      return dataPoint;
    });

    // 보간 처리
    for (let i = 0; i < chartData.length; i++) {
      successfulData.forEach((item) => {
        const ticker = item.ticker;
        if (chartData[i][ticker] === null && i > 0) {
          chartData[i][ticker] = chartData[i - 1][ticker];
        }
      });
    }

    // 종목별 3M, 6M, 1Y 수익률 계산
    const tickerMetrics = await Promise.all(
      successfulData.map(async (item) => {
        const ticker = item.ticker;
        const prices = item.chart;
        const latestPrice = prices[prices.length - 1].close;

        const getPeriodReturn = (months: number) => {
          const targetDate = new Date();
          targetDate.setMonth(targetDate.getMonth() - months);
          const targetDateStr = targetDate.toISOString().split('T')[0];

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
          dividendYield: item.dividendYield,
          beta: item.beta,
          peRatio: item.peRatio,
          return3m,
          return6m,
          return1y,
        };
      })
    );

    // 상관계수 계산을 위한 일별 수익률 구하기
    const returnsMap: Record<string, number[]> = {};
    const successTickers = successfulData.map(d => d.ticker);
    successTickers.forEach((ticker) => {
      returnsMap[ticker] = [];
    });

    for (let i = 1; i < chartData.length; i++) {
      successTickers.forEach((ticker) => {
        const prevPrice = chartData[i - 1][ticker];
        const currPrice = chartData[i][ticker];
        if (prevPrice && currPrice && prevPrice > 0) {
          const dailyReturn = (currPrice - prevPrice) / prevPrice;
          returnsMap[ticker].push(dailyReturn);
        } else {
          returnsMap[ticker].push(0);
        }
      });
    }

    // 상관계수 행렬 계산
    const correlationMatrix: Record<string, Record<string, number>> = {};
    successTickers.forEach((t1) => {
      correlationMatrix[t1] = {};
      successTickers.forEach((t2) => {
        if (t1 === t2) {
          correlationMatrix[t1][t2] = 1.0;
        } else {
          correlationMatrix[t1][t2] = calculateCorrelation(returnsMap[t1], returnsMap[t2]);
        }
      });
    });

    // 투자 인사이트 보고서 생성
    const aiInsight = generateInsightReport(tickerMetrics, correlationMatrix, period);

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
      correlationMatrix,
      aiInsight,
      errors: errors.length > 0 ? errors : null,
    });
  } catch (error: any) {
    console.error('API Error:', error);
    res.status(500).json({ error: '서버 에러가 발생했습니다.', details: error.message });
  }
});

// 한국어 검색어 영어 변환 맵 (야후 파이낸스 검색 API 호환성 개선용)
const KOREAN_TRANSLATION_MAP: Record<string, string> = {
  '삼성': 'Samsung',
  '삼성전자': 'Samsung Electronics',
  '현대': 'Hyundai',
  '현대자동차': 'Hyundai Motor',
  'sk하이닉스': 'SK Hynix',
  '하이닉스': 'Hynix',
  '네이버': 'Naver',
  '카카오': 'Kakao',
  '애플': 'Apple',
  '테슬라': 'Tesla',
  '엔비디아': 'Nvidia',
  '마이크로소프트': 'Microsoft',
  '마소': 'Microsoft',
  '구글': 'Google',
  '알파벳': 'Alphabet',
  '아마존': 'Amazon',
  '메타': 'Meta',
  '페이스북': 'Facebook',
  '넷플릭스': 'Netflix',
  '쿠팡': 'Coupang',
  '코카콜라': 'Coca-Cola',
  '펩시': 'Pepsi',
  '스타벅스': 'Starbucks',
  '맥도날드': 'McDonalds',
  '디즈니': 'Disney',
  '나이키': 'Nike',
  '어도비': 'Adobe',
  '인텔': 'Intel',
  'amd': 'AMD',
  '퀄컴': 'Qualcomm',
  '브로드컴': 'Broadcom',
  'tsmc': 'TSMC',
  'asml': 'ASML',
};

// 티커 및 이름 자동완성 검색 API (야후 파이낸스 Search API 사용)
app.get('/api/search', async (req, res): Promise<any> => {
  const queryParam = req.query.q as string;
  if (!queryParam || queryParam.trim().length < 2) {
    return res.json([]);
  }

  const trimmedQuery = queryParam.trim();
  const lowerQuery = trimmedQuery.toLowerCase();
  const cacheKey = lowerQuery;
  const cached = searchCache[cacheKey];
  const now = Date.now();
  if (cached && (now - cached.timestamp < SEARCH_CACHE_TTL)) {
    return res.json(cached.data);
  }

  // 한글 검색어 매핑 지원
  let searchQuery = trimmedQuery;
  if (KOREAN_TRANSLATION_MAP[lowerQuery]) {
    searchQuery = KOREAN_TRANSLATION_MAP[lowerQuery];
  }

  try {
    const searchResult = await yahooFinance.search(searchQuery, {
      newsCount: 0,
      quotesCount: 6
    });

    const suggestions = await Promise.all(
      (searchResult.quotes || [])
        .filter((q: any) => q.symbol && (q.quoteType === 'EQUITY' || q.quoteType === 'ETF'))
        .map(async (q: any) => ({
          ticker: q.symbol,
          name: await getFriendlyName(q.symbol, q.longname || q.shortname || q.symbol),
          type: q.quoteType === 'ETF' ? 'ETF' : 'Stock',
          exchange: q.exchange
        }))
    );

    // 캐시 저장
    searchCache[cacheKey] = {
      data: suggestions,
      timestamp: Date.now()
    };

    res.json(suggestions);
  } catch (err: any) {
    // Yahoo Finance API가 한글 검색을 지원하지 않아 발생하는 BadRequestError 등 처리
    console.warn(`Autocomplete search warning for query "${trimmedQuery}" (searched as "${searchQuery}"):`, err.message || err);
    // 에러 발생 시 프론트엔드 크래시를 방지하기 위해 빈 배열 반환
    res.json([]);
  }
});

app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
