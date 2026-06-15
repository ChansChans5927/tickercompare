# Ticker Compare (주식 및 ETF 실시간 비교 서비스)

주식 및 ETF의 실시간 가격, 수익률(3개월/6개월/1년), 자산 규모(Market Cap/AUM), 운용 보수(Expense Ratio)를 시각적으로 비교하고 차트로 분석할 수 있는 웹 애플리케이션입니다.

---

## 🛠️ 기술 스택 및 버전에 대한 정보

이 프로젝트는 프론트엔드(React + Vite)와 백엔드(Express + TypeScript)가 통합된 구조로 되어 있습니다.

### 1. 환경 요구사항
* **Node.js**: `v18.x` 이상 권장
* **npm**: `v9.x` 이상 권장

### 2. 프론트엔드 (Frontend)
* **Framework**: React `^19.2.6` (Vite `^8.0.12` 빌드 도구 사용)
* **Language**: TypeScript (버전 `~6.0.2`로 설정)
* **UI & Charting**:
  * Recharts `^2.15.0` (수익률 트렌드 시각화 차트)
  * Lucide React `^0.379.0` (아이콘 라이브러리)
* **Styling**: Vanilla CSS (유연하고 세밀한 애니메이션 및 디자인 제어)

### 3. 백엔드 (Backend)
* **Framework**: Express `^4.19.2`
* **Language**: TypeScript (`^5.4.5`, 실행 도구 `tsx ^4.7.2` 사용)
* **Data Provider**: `yahoo-finance2` `3.15.3` (야후 파이낸스 실시간 및 역사적 데이터 조회)
* **Middleware**: `cors ^2.8.5` (CORS 에러 방지), `dotenv ^16.4.5` (환경 변수 관리)

---

## 🚀 프로젝트 실행 방법

루트 디렉토리의 `package.json`에 정의된 통합 스크립트를 사용하여 손쉽게 의존성을 설치하고 서비스를 실행할 수 있습니다.

### Step 1: 의존성 패키지 설치
루트 폴더, 백엔드 폴더, 프론트엔드 폴더의 의존성 패키지를 한 번에 설치합니다.
```bash
npm run install:all
```
*(내부적으로 `npm install` 및 백엔드/프론트엔드 개별 `npm install` 스크립트가 실행됩니다.)*

### Step 2: 개발 서버 실행 (동시 실행)
프론트엔드(Vite 개발 서버, 기본 포트 `5173`)와 백엔드(Express API 서버, 기본 포트 `5001`)를 동시에 실행합니다.
```bash
npm run dev
```
*(실행 후 브라우저에서 `http://localhost:5173`으로 접속하면 서비스를 이용하실 수 있습니다.)*

### Step 3: 서비스 빌드 (배포용)
실제 운영 및 배포 서버에 올리기 위한 정적 파일 빌드를 진행합니다.
```bash
npm run build
```

---

## 📁 프로젝트 폴더 구조

```text
tickercompare/
├── backend/                # Express 백엔드 API 서버
│   ├── server.ts           # 메인 API 서버 로직 (Yahoo Finance 연동)
│   ├── package.json        # 백엔드 의존성 및 스크립트
│   └── tsconfig.json       # 백엔드 TypeScript 컴파일 설정
│
├── frontend/               # React 프론트엔드 클라이언트
│   ├── src/
│   │   ├── components/     # UI 공통 컴포넌트 (차트, 표, 카드)
│   │   ├── App.tsx         # 메인 React 컴포넌트 및 API 요청 처리
│   │   └── main.tsx        # React 엔트리 포인트
│   ├── index.html          # HTML 템플릿
│   ├── package.json        # 프론트엔드 의존성 및 스크립트
│   └── vite.config.ts      # Vite 빌드 설정
│
├── package.json            # 루트 스크립트 (동시 설치 및 동시 실행용)
└── README.md               # 프로젝트 가이드라인 (현재 파일)
```

---

## 📡 API 엔드포인트 안내 (백엔드)

백엔드 서버(`http://localhost:5001`)에서 제공하는 주요 API 규격입니다.

### 1. `GET /api/compare`
여러 티커들을 입력받아 역사적 주가 데이터와 투자 지표(수익률, 시가총액 등)를 비교 분석하여 반환합니다.
* **파라미터**:
  * `tickers`: 비교할 티커명을 쉼표(,)로 구분 (예: `AAPL,MSFT,QQQ`)
  * `period`: 분석 기간 (`3m`, `6m`, `1y` 중 선택, 기본값 `1y`)
* **예시**: `http://localhost:5001/api/compare?tickers=AAPL,MSFT&period=1y`

### 2. `GET /api/search`
검색창에 입력한 키워드를 바탕으로 야후 파이낸스에서 자동완성 제안 리스트를 가져옵니다.
* **파라미터**:
  * `q`: 검색 키워드 (예: `Apple` 또는 `삼성전자`)
* **예시**: `http://localhost:5001/api/search?q=Apple`

### 3. `GET /api/health`
백엔드 서버의 정상 작동 여부를 체크하는 상태 확인 API입니다.
