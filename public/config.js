/* =========================================================================
   개운일력(開運日曆) · 중앙 설정
   -------------------------------------------------------------------------
   이 파일 하나만 수정하면 사이트의 모든 설정이 바뀝니다.
   (배포 전 DEPLOY.md의 체크리스트를 함께 확인하세요.)
   ========================================================================= */
window.GAEUN_CONFIG = {
  /* 런치 모드
     - 'free_viral' : 전면 무료 공개 + 광고(AdFit)·쿠팡 파트너스 (기본값)
     - 'paid_toss'  : 무료 결과 + ₩4,900 심층 리포트 (토스페이먼츠)
     ※ 'paid_toss' 로 전환할 때는 Cloudflare 환경변수 LAUNCH_MODE=paid_toss 와
       TOSS_SECRET_KEY 도 함께 설정해야 서버가 유료 검증을 켭니다. */
  LAUNCH_MODE: 'free_viral',

  /* 사이트 주소 (끝에 / 없이). canonical·공유 링크·카드 하단에 사용 */
  SITE_URL: 'https://gaeun-ilryeok.pages.dev',

  /* Google Analytics 4 측정 ID (예: 'G-AB12CD34EF'). 비우면 전송하지 않음 */
  GA4_ID: '',

  /* 카카오 AdFit 광고 단위 ID (DAN-xxxxxxx). 비우면 부드러운 AD 플레이스홀더 표시
     · landing       : 랜딩 히어로 아래
     · resultMid     : 결과 화면 무료 리포트 아래
     · resultBottom  : 심층 리포트(개운 아이템) 아래 */
  ADFIT_UNIT_IDS: {
    landing: '',
    resultMid: '',
    resultBottom: ''
  },

  /* 쿠팡 파트너스 상품 링크 (부족 오행 유형별 4개씩, 아이템 순서대로)
     예: wood: ['https://link.coupang.com/a/xxxx', ...]
     비우면 쿠팡 검색 링크로 자동 연결됩니다. */
  COUPANG_LINKS: {
    wood: [],
    fire: [],
    earth: [],
    metal: [],
    water: []
  },

  /* 토스페이먼츠 클라이언트 키 (paid_toss 모드에서 사용)
     - 'demo'            : 키 없이 데모 결제로 종단 테스트
     - 'test_ck_...'     : 토스 테스트 키
     - 'live_ck_...'     : 토스 실 결제 키 */
  TOSS_CLIENT_KEY: 'demo',

  /* 상품 가격 (원) */
  PRICE_KRW: 4900,
  LIST_PRICE_KRW: 9900,

  /* 사업자 정보 — 전자상거래법에 따른 표기. 실제 정보로 바꿔 주세요 */
  BIZ_INFO: {
    name: '개운일력',
    owner: '이준영',
    address: '서울특별시 ○○구 ○○로 (사업장 주소 입력)',
    bizNo: '000-00-00000 (사업자등록번호 입력)',
    mailOrderNo: '제2026-서울○○-0000호 (통신판매업 신고번호 입력)',
    contact: 'help@gaeun-ilryeok.kr',
    email: 'help@gaeun-ilryeok.kr'
  }
};
