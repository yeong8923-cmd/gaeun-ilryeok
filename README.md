# 개운일력(開運日曆) — 2027 정미년 신년운세 · Cloudflare Pages 패키지

생년월일(음력·윤달 지원) 하나로 만세력 8글자를 직접 계산해 **2027 정미년 개운력 점수·개운 유형·12개월 운세·개운일 5일·개운 루틴**을 알려주는 모바일 웹 서비스의 프로덕션 패키지입니다. 랜딩 메뉴에서 **연애운·재물운·직업운·궁합(상대 생년월일 입력)**도 기본 결과를 무료로 볼 수 있고, 주제별 상세 리포트는 결제 없이 관심 클릭만 측정하는 잠금 자리(990~1,900원 예정)가 있습니다.

- 기본 런치 모드: **`free_viral`** — 전면 무료 공개 + 공유 바이럴 CTA + AdFit 3슬롯 + 쿠팡 파트너스 맞춤 아이템
- 선택 런치 모드: **`paid_toss`** — 무료 결과 + ₩4,900 토스페이먼츠 심층 리포트(8자리 이용권 코드, 1년 재열람)

배포·환경변수·전환 절차는 **[DEPLOY.md](./DEPLOY.md)** 를 보세요.

## 빠른 시작

```bash
node --test tests/*.test.mjs          # 자동 테스트 60개
node scripts/dev-server.mjs           # http://localhost:8788 (public + /api/* 로컬 실행)

# 유료 모드 데모 결제 테스트
PORT=8789 LAUNCH_MODE=paid_toss node scripts/dev-server.mjs
```

## 구조

- `public/` — 정적 프런트(배포 출력). `config.js` 하나로 모든 설정을 바꿉니다.
- `public/js/` — 만세력 엔진(`manseryeok.js`), 음력·절기 데이터(`calendar-data.js`), 무료 분석·렌더·공유 카드, 통합 운세 주제(`topics.js`: 기존 4영역 점수·십성·오행 재사용)
- `functions/api/` — Cloudflare Pages Functions: `orders.js`, `confirm.js`, `report.js`
- `functions/_lib/` — 서버 전용: 서명 토큰·8자리 코드(`token.js`), 토스 승인(`toss.js`), 심층 리포트 빌더·문구(`deep.js`, `content-deep.js`)
- `scripts/` — 데이터·OG 이미지 생성, 로컬 dev 서버, (선택) jsdom E2E
- `tests/` — Node 테스트 60개 + 절기 픽스처

## 만세력 정확도

- **음력·윤달**: 한국천문연구원(KARI) 음력 기준 1939~2028 (`korean-lunar-calendar`)
- **12절 절입 시각(KST)**: 1939~2028 천문 계산(`lunar_python`, `sxtwl` 교차검증) — 2027 입춘 2/4 10:46:18
- **서울 경도 보정(−30분)**, **자시 기준(23:00 조자시 / 00:00 야자시)** 옵션
- 검증: 2027-02-07 → 정미년 임인월 정사일(KASI), 1949-10-01·2024-01-01 갑자일, 설날 15개, 전 날짜 왕복 변환
