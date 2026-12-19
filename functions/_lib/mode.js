/* 개운일력 · 서버 모드/공통 설정 (Cloudflare Pages Functions 전용) */

export const PRICE_KRW = 4900;
export const LIST_PRICE_KRW = 9900;
export const PRODUCT_NAME = '개운일력 2027 심층 리포트 이용권';
export const ORDER_TTL_SEC = 30 * 60;          /* 주문 토큰 유효 30분 */
export const REPORT_TTL_SEC = 365 * 24 * 3600; /* 열람 1년 */
export const KV_ORDER_PREFIX = 'order:';
export const KV_CODE_PREFIX = 'code:';
export const KV_ORDER_TTL_SEC = 3 * 24 * 3600; /* 주문 기록 3일 */
export const KV_CODE_TTL_SEC = REPORT_TTL_SEC;

/**
 * 서버 런치 모드 결정
 *  - env.LAUNCH_MODE 가 있으면 그 값('free_viral' | 'paid_toss')
 *  - 없으면 TOSS_SECRET_KEY 유무로 자동 판별: 키 있음 → paid_toss, 없음 → free_viral
 */
export function resolveMode(env) {
  const explicit = String((env && env.LAUNCH_MODE) || '').toLowerCase().trim();
  if (explicit === 'paid_toss' || explicit === 'free_viral') return explicit;
  if (env && env.TOSS_SECRET_KEY) return 'paid_toss';
  return 'free_viral';
}

export function getSecret(env) {
  const s = env && env.REPORT_HMAC_SECRET;
  if (s && String(s).length >= 16) return String(s);
  /* 개발/데모용 기본 시크릿 — 운영 배포 시 REPORT_HMAC_SECRET 환경변수를 반드시 설정하세요 (DEPLOY.md) */
  return 'gaeun-ilryeok-dev-secret-change-me-before-launch';
}

export function kvOf(env) {
  return (env && (env.GAEUN_KV || env.KV)) || null;
}
