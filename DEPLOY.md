# 개운일력(開運日曆) — Cloudflare Pages 배포·운영 가이드

> 2027 정미년 신년운세 · 만세력 기반 개운력 테스트 (정적 프런트 + Cloudflare Pages Functions)
> 이 문서 하나로 **로컬 확인 → Cloudflare Pages 배포 → 무료 바이럴 모드 운영 → (나중에) 유료 토스 모드 전환**까지 끝낼 수 있습니다.

---

## 0. 한눈에

| 항목 | 내용 |
| --- | --- |
| 배포 대상 | `public/` (정적) + `functions/` (Pages Functions, 자동 감지) |
| 기본 런치 모드 | **`free_viral`** — 전면 무료 공개, 결제창 없음. 하단 고정 CTA는 공유 바이럴 CTA. AdFit 3슬롯 + 쿠팡 파트너스 아이템 노출 |
| 선택 런치 모드 | **`paid_toss`** — 무료 결과 + ₩4,900 심층 리포트(토스페이먼츠), 8자리 이용권 코드·1년 재열람 |
| 프런트 계산 | 만세력(양력/음력·윤달, 12절 절입 시각, 서울 경도 보정 −30분, 자시 기준) → 무료 점수·유형 즉시 계산 |
| 서버 계산 | 심층 리포트(12개월 운세·개운일 5일·쉬어갈 날 3일·띠 궁합·루틴 TOP3·3일 챌린지·아이템)는 `/api/report`에서 **서버가 생성** (유료 텍스트는 `functions/_lib`에만 존재) |
| KV | **선택**. 없어도 무상태 HMAC 토큰/8자리 코드로 전부 동작 |
| 필수 환경변수 | 운영 시 `REPORT_HMAC_SECRET` (없으면 개발용 기본 시크릿 사용 → 배포 전 반드시 설정) |

### 디렉터리 구조

```
work/gaeun-ilryeok/
├── public/                       # ▶ Cloudflare Pages 출력 디렉터리
│   ├── index.html                #   랜딩 · 입력 · 결과 (단일 앱)
│   ├── styles.css                #   프로토타입 디자인 계승 + 신규 스타일
│   ├── config.js                 #   ★ 모든 설정 (LAUNCH_MODE·GA4·AdFit·쿠팡·토스·사업자정보)
│   ├── app.js                    #   UI 컨트롤러 (ES module)
│   ├── js/
│   │   ├── constants.js          #   천간·지지·오행·합충·2027 상수
│   │   ├── calendar-data.js      #   (자동생성) 한국 음력 1939~2028 + 12절 절입 시각 KST
│   │   ├── manseryeok.js         #   만세력 엔진 (음력 변환·절기·경도보정·자시)
│   │   ├── content.js            #   무료 해석 문구 (일간 10종·개운 유형 5종)
│   │   ├── analysis.js           #   무료 분석 (점수·4영역·띠 궁합)
│   │   ├── summary.js            #   무료 요약 객체 빌더
│   │   ├── render.js             #   결과 HTML 렌더러 (순수 함수)
│   │   └── share-card.js         #   Canvas 1080×1350 공유 카드 + 공유 문구/URL
│   ├── 2027-jeongmi-year.html    #   SEO: 정미년 뜻·입춘·설날
│   ├── samjae-2027.html          #   SEO: 2027 날삼재 띠 (돼지·토끼·양)
│   ├── zodiac-fortune-2027.html  #   SEO: 12띠별 신년운세
│   ├── og-image.png              #   OG 이미지 1200×630
│   ├── sitemap.xml · robots.txt
├── functions/
│   ├── api/
│   │   ├── orders.js             #   POST /api/orders   주문번호 + 4,900원 + 서명 주문 토큰 (+KV pending)
│   │   ├── confirm.js            #   POST /api/confirm  토스 결제 승인 → 8자리 코드·토큰·심층 리포트
│   │   └── report.js             #   GET/POST /api/report  토큰/코드 검증 → 심층 리포트 (free_viral은 birth만으로 무료)
│   └── _lib/
│       ├── mode.js · token.js · toss.js · http.js
│       ├── content-deep.js       #   유료/심층 전용 문구 (브라우저에 전송되지 않음)
│       └── deep.js               #   심층 리포트 빌더 (public/js 엔진 재사용)
├── scripts/
│   ├── gen_calendar_data.py      #   음력·절기 데이터 재생성 (Python)
│   ├── gen_og_image.py           #   OG 이미지 재생성 (Pillow)
│   ├── dev-server.mjs            #   로컬 풀스택 미리보기 (Functions 포함, Node 18+)
│   └── e2e-jsdom.mjs             #   (선택) jsdom E2E — 실제 app.js 흐름 검증
├── tests/                        #   node --test 테스트 60개 + fixtures
├── package.json
├── README.md
└── DEPLOY.md                     #   (이 문서)
```

---

## 1. 사전 준비

- **Node.js 18+** (테스트·로컬 서버용, 로컬 PC)
- **Cloudflare 계정** (Pages 무료 플랜)
- (유료 전환 시에만) **토스페이먼츠 가맹점** + 사업자등록
- 도메인 (기본: `gaeun-ilryeok.pages.dev`, 사용자 도메인은 Cloudflare에 연결 권장)

---

## 2. 로컬에서 먼저 확인하기

```bash
cd work/gaeun-ilryeok

# 1) 자동 테스트 (만세력·음력·절기·토큰·API·렌더·사이트 60개)
node --test tests/*.test.mjs

# 2) 로컬 풀스택 미리보기 — http://localhost:8788
#    public/ 정적 파일 + /api/orders·confirm·report 까지 그대로 동작 (KV는 메모리)
node scripts/dev-server.mjs

# 유료 모드 미리보기 (데모 결제 — 키 없이 전체 흐름 테스트)
PORT=8789 LAUNCH_MODE=paid_toss node scripts/dev-server.mjs

# 실제 Cloudflare 런타임에 가깝게 (선택)
npx wrangler pages dev public
```

> ⚠️ `python3 -m http.server` 같은 정적 서버만으로는 `/api/report`가 없어 **심층 리포트가 표시되지 않습니다.** 반드시 `dev-server.mjs` 또는 `wrangler pages dev`를 사용하세요.

---

## 3. Cloudflare Pages 배포

### 방법 A — Wrangler CLI (가장 빠름)

```bash
cd work/gaeun-ilryeok
npx wrangler login
npx wrangler pages project create gaeun-ilryeok --production-branch main

# 환경변수(시크릿) 설정 — 아래 §4 참고. 값은 프롬프트에 붙여넣기
npx wrangler pages secret put REPORT_HMAC_SECRET --project-name gaeun-ilryeok
# 무료 모드 기본값이므로 LAUNCH_MODE 는 생략 가능(또는 free_viral 로 명시)

# 배포 (프로젝트 루트에서 실행 → ./functions 자동 포함, ./public 업로드)
npx wrangler pages deploy public --project-name gaeun-ilryeok
```

### 방법 B — GitHub 저장소 연결 (자동 배포)

1. 이 폴더를 Git 저장소에 올립니다 (`package.json`, `public/`, `functions/`가 저장소 루트 또는 하위 폴더에 함께 있게).
2. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git**.
3. 빌드 설정:
   - Framework preset: **None**
   - Build command: **(비움)** — 빌드가 필요한 단계가 없습니다
   - Build output directory: **`public`**
   - Functions 디렉터리: 저장소 루트의 **`functions/`** 자동 감지 (루트가 아니라 하위 폴더라면 저장소 루트가 `work/gaeun-ilryeok`가 되도록 하거나 `wrangler.toml`로 `pages_build_output_dir = "public"` 지정)
4. Settings → **Environment variables**에 §4 값 설정 → 재배포.

### 도메인 연결

- Pages 프로젝트 → **Custom domains** → 도메인 추가 → DNS 레코드(CNAME `gaeun-ilryeok.pages.dev` 또는 Cloudflare 네임서버) 자동 구성.
- 기본 도메인(`*.pages.dev`)으로도 바로 동작합니다.

### 배포 후 확인 (curl)

```bash
DOMAIN=https://gaeun-ilryeok.pages.dev

curl -sI $DOMAIN/ | head -5                                   # 200 OK

# 무료 모드 심층 리포트 (서버 계산 확인)
curl -s -X POST $DOMAIN/api/report -H 'Content-Type: application/json' \
  -d '{"birth":{"cal":"solar","y":1995,"m":3,"d":14,"hour":8,"minute":0},"name":"테스트"}' | head -c 220
# → {"ok":true,"mode":"free_viral","report":{... "months":[12개] ...}}

# 유료 모드에서 결제 없이 호출하면 402
# → {"ok":false,"code":"PAYMENT_REQUIRED",...}
```

---

## 4. 환경변수 (Cloudflare Pages → Settings → Variables and Secrets)

| 변수 | 필수 | 값 / 설명 |
| --- | --- | --- |
| `REPORT_HMAC_SECRET` | **운영 필수** | 토큰·이용권 코드 서명 키. 충분히 긴 랜덤 문자열 (예: `openssl rand -hex 32`). **미설정 시에는 코드에 포함된 개발용 기본 키가 쓰이므로 반드시 설정하세요.** 설정 후 기존 이용권 코드/토큰은 무효(재발급 필요) |
| `LAUNCH_MODE` | 선택 | `free_viral`(기본) 또는 `paid_toss`. 미설정 시 `TOSS_SECRET_KEY`가 있으면 `paid_toss`, 없으면 `free_viral` |
| `TOSS_SECRET_KEY` | `paid_toss`만 | 토스페이먼츠 시크릿 키 (`test_sk_…` / `live_sk_…`). **서버에만** 두며 `config.js`에 넣지 마세요 |
| KV 바인딩 `GAEUN_KV` | 선택 | KV 네임스페이스를 바인딩 변수 이름 **`GAEUN_KV`**(또는 `KV`)로 연결. 없으면 무상태 모드로 동작(아래 §7) |

> KV 바인딩 방법: 대시보드 → Pages 프로젝트 → **Settings → Bindings → Add → KV namespace** → Variable name `GAEUN_KV` → 미리 만든 KV 네임스페이스 선택 → 저장(재배포).

---

## 5. `public/config.js` — 사이트 설정 (배포 전에 손볼 것)

```js
window.GAEUN_CONFIG = {
  LAUNCH_MODE: 'free_viral',          // 'free_viral' | 'paid_toss'
  SITE_URL: 'https://gaeun-ilryeok.pages.dev', // 공유 링크·카드 하단 호스트
  GA4_ID: 'G-XXXXXXXXXX',             // 비우면 GA4 미전송
  ADFIT_UNIT_IDS: { landing: 'DAN-…', resultMid: 'DAN-…', resultBottom: 'DAN-…' }, // 비우면 AD 플레이스홀더
  COUPANG_LINKS: { wood: [4개 URL], fire: […], earth: […], metal: […], water: […] }, // 비우면 쿠팡 검색 링크로 연결
  TOSS_CLIENT_KEY: 'demo',            // paid_toss: 'test_ck_…' → 'live_ck_…'
  PRICE_KRW: 4900, LIST_PRICE_KRW: 9900,
  BIZ_INFO: { name, owner, address, bizNo, mailOrderNo, contact, email } // 전자상거래법 표기 — 실제 정보로 교체
};
```

### 사이트 도메인이 다르면 일괄 치환

`canonical`·OG·JSON-LD·sitemap·robots에는 `https://gaeun-ilryeok.pages.dev`가 정적으로 박혀 있습니다.

```bash
grep -rl 'gaeun-ilryeok\.pages\.dev' public | xargs sed -i.bak 's#https://gaeun-ilryeok\.pages\.dev#https://내도메인#g' && rm -f public/*.bak
```

### 광고·제휴 설정 체크

- **카카오 AdFit**: 애드핏 가입 → 광고단위 생성(DAN-…) → `ADFIT_UNIT_IDS`의 `landing` / `resultMid` / `resultBottom` 3곳에 입력.
  슬롯이 비어 있으면 점선 `AD` 플레이스홀더가 표시되고, ID가 들어가면 `<ins class="kakao_ad_area">` + `ba.min.js`가 자동 로드됩니다(페이지당 광고 3개, 정책상 4개 이하 준수).
- **쿠팡 파트너스**: 가입·승인 후 상품 추천 링크(클릭당 1회, 최대 4개)를 생성해 `COUPANG_LINKS[유형][순서]`에 넣습니다. 링크가 없으면 `coupang.com` 검색 링크로 자동 연결되며, 링크가 있으면 `rel="sponsored"`, `target="_blank"`로 열리고 “쿠팡 파트너스 활동의 일환” 대가성 문구가 항상 표시됩니다.
- **GA4**: `GA4_ID`를 넣으면 자동 로드되며 `result_view`, `share_open`, `share_download`, `share_native`, `share_copy`, `click_item`, `begin_checkout`, `purchase`, `ref_visit` 이벤트가 전송됩니다.
- **검색 등록**: Google Search Console·네이버 서치어드바이저에 도메인 등록 후 `sitemap.xml` 제출(SEO 페이지 3종 + `/`).

---

## 6. 런치 모드 1 — `free_viral` (기본값 · 지금 바로 운영)

- 사용자 흐름: 랜딩 → 입력(양력/음력·윤달, 시간·분, 고급 옵션) → 로딩 → **무료 전면 공개 결과**
  (점수·유형·8글자·오행·4영역·루틴1 + 12개월 운세·개운일 5일·쉬어갈 날 3일·띠 궁합·루틴 TOP3·3일 챌린지·개운 아이템).
- 결제 UI·잠금 패널·데모 문구는 **화면에 나오지 않습니다** (`LAUNCH_MODE === 'free_viral'`이면 결제 모달을 열지 않음).
- 하단 고정(sticky) CTA: **“🎴 카드 공유” + “친구·가족 보기”** — 스크롤을 내리면 나타납니다.
- 공유 링크: `https://도메인/?ref=<유형키>` (GA4 `ref_visit` 이벤트로 K-factor 측정).
- 서버: `POST /api/report { birth, name }` → 무료로 심층 리포트 생성. `GET /api/report?code=…` / `?token=…`도 동작. KV에는 **아무것도 쓰지 않습니다.**
- 유의: 공유 카드 PNG는 `canvas.toBlob`으로 저장(카카오톡 인앱 브라우저 등 일부 환경에서는 “이미지 저장”이 안 될 수 있어 웹 공유/복사 버튼 제공).

---

## 7. 런치 모드 2 — `paid_toss` (반응 보고 전환할 때)

### 전환 순서 (4단계)

1. **토스페이먼츠 키 발급** — 사업자등록 → 전자결제 신청 → 테스트 키(`test_sk_…`, `test_ck_…`) 발급.
2. **Cloudflare 환경변수**: `LAUNCH_MODE=paid_toss`, `TOSS_SECRET_KEY=test_sk_…`, `REPORT_HMAC_SECRET=…(고정)`.
3. **`public/config.js`**: `LAUNCH_MODE: 'paid_toss'`, `TOSS_CLIENT_KEY: 'test_ck_…'` 로 변경 후 배포.
4. **테스트 결제** → 정상 확인 후 `TOSS_CLIENT_KEY`/`TOSS_SECRET_KEY`를 live 키로 교체 (토스 콘솔에 사이트 URL 등록 필요).

> 앱은 서버 응답의 `mode`를 확인합니다. 만약 `config.js`는 무료인데 서버가 유료(`PAYMENT_REQUIRED` 402)를 응답하면 자동으로 유료(잠금) UI로 전환합니다. 반대(클라이언트 유료인데 서버 무료)는 피해야 하므로 두 곳을 함께 바꾸세요.

### 결제 흐름 (구현 완료)

```
[결제 버튼] → POST /api/orders { }  → { orderId, amount: 4900, orderToken }
   → window.TossPayments(clientKey).requestPayment({ method: CARD|KAKAOPAY|TOSSPAY, amount, orderId, orderName, successUrl: /?pay=success, failUrl: /?pay=fail })
   → (리다이렉트) /?paymentKey=…&orderId=…&amount=…
   → POST /api/confirm { paymentKey, orderId, amount, orderToken, birth, name }
        · 서버가 https://api.tosspayments.com/v1/payments/confirm 호출(Authorization: Basic base64(secret+':'))
        · state 'DONE' + totalAmount 일치 확인
        · 심층 리포트 생성 → 8자리 accessCode + 서명 token + report 반환
   → localStorage 'gaeun:entitlement' 저장(토큰·코드·출생정보) → 심층 리포트 표시
```

- **`TOSS_CLIENT_KEY: 'demo'`** (또는 비움): 토스 SDK를 열지 않고 `POST /api/confirm`을 바로 호출해 **데모 승인**으로 종단 테스트를 합니다. 서버는 `TOSS_SECRET_KEY`가 없을 때만 데모 승인을 허용하고 응답에 `demo: true`를 붙입니다. 데모 화면에서만 “결제 완료 (데모)” 문구가 보입니다.
- **재열람**: ① 같은 브라우저: 랜딩 상단 “이전에 보신 리포트가 있어요 — 이어서 보기” / ② 아무 기기에서: 푸터 “이용권 코드로 다시 열기”에 8자리 코드 입력.
- **8자리 이용권 코드 설계**: 40비트 = 양력 생년월일 15비트 + 출생시 5비트(모름 포함) + 서울 보정 1비트 + 자시 기준 1비트 + 출생 분(00~29/30~59) 1비트 + HMAC-SHA256 17비트. Crockford Base32(혼동 문자 I·L·O·U 제외, 입력 시 `O→0`, `I/L→1` 보정). **KV 없이도** 코드만으로 리포트를 재생성합니다. 코드에는 이름이 없어 이름은 토큰(또는 KV 레코드)에서만 복원됩니다.
  - ⚠️ 코드의 위조 방지 강도는 17비트(약 13만분의 1)입니다. 유료 콘텐츠 보호를 더 강하게 하려면 **KV 바인딩**을 켜고, 코드는 그대로 두되 없는 주문의 코드 재발급을 막거나 `REPORT_HMAC_SECRET`을 비밀로 유지하세요. KV가 있으면 `code:<코드>` 레코드(출생 정보·주문번호, 1년 TTL)를 저장합니다.
  - 같은 생년월일·옵션이면 같은 코드가 나옵니다(리포트 내용이 동일하므로 실사용 문제는 없습니다).
- **환불**: 토스 대시보드 또는 `POST https://api.tosspayments.com/v1/payments/{paymentKey}/cancel` (현재 UI에는 환불 버튼 없음 — 문의 후 수동 처리, `paymentKey`는 confirm 시 받은 값을 토스 대시보드에서 확인).
- **PG 금액·주문 검증**: 서버가 `amount === 4900` 고정, 주문 만료 30분, 금액·토큰 위조 시 400, 토스 승인 실패 시 402로 응답합니다.

---

## 8. KV 없이 / KV 있을 때

| | KV 없음(무상태) | KV 바인딩(`GAEUN_KV`) |
| --- | --- | --- |
| 주문(`/api/orders`) | 서명된 `orderToken`(30분) 반환 | `order:<id>` pending 저장(3일) + 토큰 |
| 결제 승인(`/api/confirm`) | `orderToken` 서명·주문번호·금액 검증 | KV 주문 확인(금액·상태) → 없으면 토큰으로 대체 검증. 이미 결제된 주문은 **멱등 응답** |
| 이용권 코드 재열람 | 코드 디코딩 + HMAC 검증 | 코드 검증 + `code:<코드>` 레코드 저장(1년 TTL) |
| 무료 모드 저장 | 없음 | 없음 (free_viral은 KV 쓰기 없음) |

---

## 9. 개인정보·보안 메모

- **무료 모드**: 생년월일·이름은 `POST /api/report` 계산 요청 body로만 전송되고 **저장하지 않습니다**(KV 쓰기 없음, 로그 출력 없음). 결과 렌더에는 브라우저가 보관하지 않습니다.
- **유료 모드**: 결제 시 `orderId·결제일시·이용권 코드·코드에 담긴 출생정보(양력 생년월일·출생시)`를 1년간 보관(KV 사용 시). 카드 정보는 토스페이먼츠가 처리하며 서비스는 받지 않습니다.
- 개인정보처리방침·이용약관·결제/환불 안내·계산 방식은 푸터 모달에 탑재되어 있으며 모드에 따라 문구가 바뀝니다. **사업자 정보(`BIZ_INFO`)는 실제 정보로 교체하고, 통신판매업 신고·약관은 전문가 검토를 권장합니다.**
- `REPORT_HMAC_SECRET`을 반드시 설정하세요. 미설정 시 개발용 기본 키가 쓰여 코드·토큰 위조가 가능해집니다.

---

## 10. 테스트 (현재 결과: 60 / 60 통과)

```bash
node --test tests/*.test.mjs
```

| 파일 | 검증 내용 |
| --- | --- |
| `manseryeok.test.mjs` (14) | JDN 왕복, 1949-10-01·2024-01-01 갑자일, **2027-02-07 → 정미년 임인월 정사일(KASI)**, 2027 입춘 10:46:18 경계, 2025 입춘, 경칩 월주 전환, 서울 −30분 보정, 23:00~23:30 자시(해시↔자시), 조자시/야자시, 오서둔, 음력=양력 동일 사주, 입력 오류, 왕복 변환 |
| `lunar.test.mjs` (6) | 한국 음력 데이터 1939~2028 연간 일수, 설날 15개(KARI), **한국 고유 윤달(2012 윤3월·2017 윤5월·2025 윤6월)**, 월 일수·잘못된 날짜 오류, 1940-01-01~2027-02-06 **전 날짜(31,814일) 왕복 무결성** |
| `solarterms.test.mjs` (5) | 절기 테이블 구조(90년×12절), KASI 대조 샘플(2024~2028 입춘 등, sxtwl 교차검증 최대 오차 22.9초), 연말연초 termBefore, 2027 월건 |
| `analysis.test.mjs` (6) | 무료 분석 필드, 이름 무관 결정론, 음력=양력 동일 점수, 보정/자시 옵션, **무작위 300명** NaN/undefined 0·유형 5종 출현·개운일 서로 다른 달 5개, 삼재·궁합 규칙 |
| `token.test.mjs` (5) | 8자리 코드 형식·왕복·정규화, 1글자 변조 248회·다른 시크릿 거부, 토큰 서명/만료/변조, 코드→리포트 재생성 |
| `api.test.mjs` (7) | free_viral `POST /api/report`(KV 쓰기 0), `GET ?code/?token`, 유료: 주문→데모 승인→코드/토큰→재열람→**402 차단**, KV 저장·멱등, **토스 승인 API 모의 fetch 검증**(URL·Basic 인증·body·실패 402·금액 불일치), 메서드 가드 |
| `render.test.mjs` (8) | 6개 입력×2모드 렌더에 **undefined·NaN·null 없음**, 12개월/5일/3일/루틴3/챌린지3/아이템4, 쿠팡 제휴↔검색 링크, AdFit ins↔플레이스홀더, 잠금 화면에 실제 데이터 미노출, 생년월일 표기, 모드별 랜딩, 공유 문구/URL |
| `summary.test.mjs` (1) | 브라우저 무료 요약(잠금 화면) 렌더 무결성 |
| `site.test.mjs` (6) | config.js 키·기본 모드, 4개 HTML SEO 메타·canonical·OG·JSON-LD(FAQPage/Article)·h1 1개·내부 링크, SEO 사실(입춘·설날·천하수·삼재·12띠 12카드), sitemap·robots, **유료 심층 문구가 public에 없음**, 서버 전용 콘텐츠 존재 |

추가(선택): `npm i -D jsdom` 후 `scripts/e2e-jsdom.mjs`로 실제 `app.js`를 jsdom에서 실행하는 E2E(랜딩→입력→결과→공유 모달→무료/유료 전환·데모 결제·토큰/코드 재열람, 60여 개 체크)를 돌릴 수 있습니다. (이번 제작에서 실행해 전 항목 통과 확인)

### 만세력 데이터 출처·재생성

- **한국 음력 1939~2028**: `korean-lunar-calendar` (한국천문연구원 KARI 음양력 기준). 중국 음력과 다른 해(2012 윤3월, 2017 윤5월)도 한국 기준으로 수록.
- **12절(소한~대설) 절입 시각 KST 1939~2028**: `lunar_python`(寿星天文历 계열 천문 계산, UTC+8 → KST +1h)로 생성, `sxtwl`과 전 연도 교차검증(최대 오차 22.9초). 2027 입춘 = 2027-02-04 10:46:18 KST (KASI 10:46 일치), 2025 입춘 = 2025-02-03 23:10:28 KST.
- 재생성:
  ```bash
  pip install korean-lunar-calendar lunar_python sxtwl
  python3 scripts/gen_calendar_data.py     # → public/js/calendar-data.js, tests/fixtures/term-samples.json
  python3 scripts/gen_og_image.py          # → public/og-image.png (Pillow, Noto CJK KR)
  ```
- 절입 시각은 분 단위로 반올림해 저장합니다(경계 ±1분 미만 오차 가능). 시간을 모르는 입력은 그날 정오(KST) 기준으로 절입을 판정합니다.

---

## 11. 배포 후 체크리스트

- [ ] `REPORT_HMAC_SECRET` 환경변수 설정 (강한 랜덤값)
- [ ] `config.js`의 `SITE_URL`·`BIZ_INFO` 실제 값 반영, 도메인 일괄 치환(grep)
- [ ] `curl` 확인: `/` 200, `POST /api/report` → `mode: "free_viral"` 응답
- [ ] 모바일 실기기에서 입력 → 결과 → 공유 카드 저장(카카오톡 인앱 브라우저 포함) 확인
- [ ] 음력·윤달·시간 모름·서울 보정·자시 옵션 각각 1회씩 확인
- [ ] GA4 `GA4_ID` 입력 → 실시간 이벤트(`result_view`, `share_open`) 확인
- [ ] AdFit 광고단위 3곳 ID 입력 → 광고 노출 확인
- [ ] 쿠팡 파트너스 링크 입력(유형별 4개) → 새 창 열림·대가성 문구 확인
- [ ] Search Console·네이버 서치어드바이저 등록, `sitemap.xml` 제출
- [ ] SEO 3페이지 톤·수치 재확인(입춘 2/4 10:46, 설날 2/7, 삼재 띠)
- [ ] (유료 전환 시) `LAUNCH_MODE=paid_toss` + 토스 테스트 키로 결제→재열람→(새 브라우저) 코드 재열람 확인 후 live 키 교체

---

## 12. 트러블슈팅

| 증상 | 원인 / 해결 |
| --- | --- |
| `/api/report` 404 | `functions/`가 배포 루트에 없음. 프로젝트 루트(`package.json`이 있는 곳)에서 `npx wrangler pages deploy public` 실행 또는 Git 연결 시 Functions 디렉터리 확인 |
| 무료인데 결과 화면에 “심층 리포트를 불러오지 못했어요” | `/api/report` 응답 실패. dev-server/wrangler로 실행 중인지, Functions 로그 확인. “다시 불러오기” 버튼 제공 |
| 유료인데 결제 없이 열림 | 서버 `LAUNCH_MODE`가 `free_viral`(또는 `TOSS_SECRET_KEY` 없음)로 판정됨. Pages 환경변수 확인 |
| 결제 버튼 후 “결제를 완료하지 못했어요: 주문 정보가 유효하지 않아요” | 30분 넘게 지난 주문 토큰이거나 `REPORT_HMAC_SECRET`이 주문 생성과 승인 사이에 바뀜 |
| 토스 결제창이 열리지 않음 | `TOSS_CLIENT_KEY` 형식(`test_ck_…`/`live_ck_…`), 토스 콘솔에 사이트 URL 등록 여부, `js.tosspayments.com` 차단 여부 확인 |
| AdFit 광고가 안 보임 | `ADFIT_UNIT_IDS` 값이 `DAN-…`인지, 광고 차단기/심사 상태 확인. 값이 없으면 AD 플레이스홀더가 정상 표시 |
| 공유 카드 저장이 안 됨 (인앱 브라우저) | 일부 인앱 브라우저는 다운로드 제한 → “공유하기”“텍스트 복사” 사용 또는 외부 브라우저로 열기 안내 |
| `REPORT_HMAC_SECRET`을 바꾼 뒤 기존 코드가 안 먹음 | 키가 바뀌면 기존 코드·토큰 무효. 고객 문의 시 결제 내역 확인 후 새 코드 발급 |
