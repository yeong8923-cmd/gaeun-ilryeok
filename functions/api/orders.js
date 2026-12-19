/* =========================================================================
   POST /api/orders — 주문 생성 (주문번호 + 금액 4,900원 + 서명 주문 토큰)
   -------------------------------------------------------------------------
   · Cloudflare KV(env.GAEUN_KV)가 바인딩되어 있으면 pending 주문을 저장
   · KV 없이도 서명된 orderToken(HMAC)으로 무상태 검증 가능
   ========================================================================= */
import {
  resolveMode, getSecret, kvOf, PRICE_KRW, PRODUCT_NAME,
  ORDER_TTL_SEC, KV_ORDER_PREFIX, KV_ORDER_TTL_SEC
} from '../_lib/mode.js';
import { signToken } from '../_lib/token.js';
import { json, readJson, methodNotAllowed } from '../_lib/http.js';

const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomCode(n) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < n; i++) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return out;
}
function dateStampUTC() {
  const d = new Date();
  return String(d.getUTCFullYear()).slice(2) + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
}

export async function handleOrders(context) {
  const { request, env } = context || {};
  const body = await readJson(request);
  if (body === null) return json({ ok: false, code: 'BAD_JSON', message: '요청 본문을 읽을 수 없어요.' }, 400);

  const mode = resolveMode(env);
  const secret = getSecret(env);
  const now = Math.floor(Date.now() / 1000);
  const orderId = 'GAEUN-' + dateStampUTC() + '-' + randomCode(8);
  const orderToken = await signToken(
    { v: 1, k: 'o', oid: orderId, amt: PRICE_KRW, iat: now, exp: now + ORDER_TTL_SEC },
    secret
  );

  const kv = kvOf(env);
  if (kv) {
    try {
      await kv.put(
        KV_ORDER_PREFIX + orderId,
        JSON.stringify({ orderId, amount: PRICE_KRW, status: 'pending', createdAt: now }),
        { expirationTtl: KV_ORDER_TTL_SEC }
      );
    } catch (e) {
      /* KV 장애 시에도 무상태 주문 토큰으로 진행 */
    }
  }

  return json({
    ok: true,
    orderId,
    amount: PRICE_KRW,
    currency: 'KRW',
    orderName: PRODUCT_NAME,
    orderToken,
    mode,
    demo: mode === 'paid_toss' && !(env && env.TOSS_SECRET_KEY),
    expiresAt: now + ORDER_TTL_SEC
  });
}

export async function onRequestPost(context) { return handleOrders(context); }
export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
  return methodNotAllowed(['POST']);
}
