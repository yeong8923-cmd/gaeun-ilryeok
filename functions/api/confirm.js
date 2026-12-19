/* =========================================================================
   POST /api/confirm — 결제 승인 + 8자리 이용권 코드 · 서명 토큰 · 심층 리포트 발급
   -------------------------------------------------------------------------
   body: { paymentKey?, orderId, amount, orderToken?, birth:{...}, name? }
   · paid_toss 모드에서만 동작
   · env.TOSS_SECRET_KEY 가 있으면 토스페이먼츠 승인 API로 검증
   · 없으면 데모 승인(demo:true) — 키 없이 종단 테스트용
   ========================================================================= */
import {
  resolveMode, getSecret, kvOf, PRICE_KRW, PRODUCT_NAME,
  REPORT_TTL_SEC, KV_ORDER_PREFIX, KV_CODE_PREFIX, KV_ORDER_TTL_SEC, KV_CODE_TTL_SEC
} from '../_lib/mode.js';
import { signToken, verifyToken, encodeAccessCode } from '../_lib/token.js';
import { confirmTossPayment } from '../_lib/toss.js';
import { buildDeepReport, reportFromAccessCode, inputErrorPayload } from '../_lib/deep.js';
import { json, readJson, methodNotAllowed } from '../_lib/http.js';
import { ManseryeokError } from '../../public/js/manseryeok.js';

async function issueReport({ code, secret, name, now }) {
  const token = await signToken(
    { v: 1, k: 'r', code, name: name || '', oid: '', iat: now, exp: now + REPORT_TTL_SEC },
    secret
  );
  const report = await reportFromAccessCode(code, secret, name || '');
  return { token, report };
}

export async function handleConfirm(context) {
  const { request, env, fetchImpl } = context || {};
  const body = await readJson(request);
  if (body === null) return json({ ok: false, code: 'BAD_JSON', message: '요청 본문을 읽을 수 없어요.' }, 400);

  const mode = resolveMode(env);
  if (mode !== 'paid_toss') {
    return json({ ok: false, code: 'FREE_MODE', message: '지금은 전면 무료 공개 모드라 결제가 필요하지 않아요.' }, 409);
  }

  const secret = getSecret(env);
  const kv = kvOf(env);
  const now = Math.floor(Date.now() / 1000);
  const orderId = String(body.orderId || '').trim();
  const amount = Number(body.amount);
  if (!orderId) return json({ ok: false, code: 'ORDER_ID_REQUIRED', message: '주문번호가 없어요.' }, 400);
  if (amount !== PRICE_KRW) return json({ ok: false, code: 'AMOUNT_MISMATCH', message: '결제 금액이 주문 금액과 달라요.' }, 400);

  /* ---------- 1. 주문 확인 ---------- */
  let orderRecord = null;
  if (kv) {
    try {
      const raw = await kv.get(KV_ORDER_PREFIX + orderId);
      if (raw) orderRecord = JSON.parse(raw);
    } catch (e) { orderRecord = null; }
    if (orderRecord && Number(orderRecord.amount) !== amount) {
      return json({ ok: false, code: 'AMOUNT_MISMATCH', message: '결제 금액이 주문 금액과 달라요.' }, 400);
    }
    if (!orderRecord) {
      /* KV에 없으면(만료·장애) 서명 주문 토큰으로 대체 검증 */
      const p = await verifyToken(body.orderToken, secret);
      if (!p || p.k !== 'o' || p.oid !== orderId || Number(p.amt) !== amount) {
        return json({ ok: false, code: 'ORDER_NOT_FOUND', message: '주문을 찾을 수 없어요. 다시 시도해 주세요.' }, 400);
      }
    }
    /* 이미 결제 완료된 주문 → 같은 코드로 멱등 응답 */
    if (orderRecord && orderRecord.status === 'paid' && orderRecord.code) {
      const issued = await issueReport({ code: orderRecord.code, secret, name: body.name || '', now });
      return json({
        ok: true, mode, demo: !!orderRecord.demo, orderId, amount, orderName: PRODUCT_NAME, paidAt: orderRecord.paidAt || now,
        accessCode: orderRecord.code, token: issued.token, report: issued.report, idempotent: true
      });
    }
  } else {
    const p = await verifyToken(body.orderToken, secret);
    if (!p || p.k !== 'o' || p.oid !== orderId || Number(p.amt) !== amount) {
      return json({ ok: false, code: 'ORDER_INVALID', message: '주문 정보가 유효하지 않아요. 다시 주문해 주세요.' }, 400);
    }
  }

  /* ---------- 2. 결제 승인 ---------- */
  let demo = false;
  let payment = null;
  if (env && env.TOSS_SECRET_KEY) {
    const paymentKey = typeof body.paymentKey === 'string' ? body.paymentKey.trim() : '';
    if (!paymentKey) return json({ ok: false, code: 'PAYMENT_KEY_REQUIRED', message: '결제 승인 키가 없어요.' }, 400);
    payment = await confirmTossPayment({ paymentKey, orderId, amount, secretKey: env.TOSS_SECRET_KEY, fetchImpl });
    if (!payment.ok) {
      return json({
        ok: false, code: 'PAYMENT_NOT_VERIFIED',
        message: (payment.error && payment.error.message) || '결제 승인에 실패했어요.',
        toss: payment.error || null
      }, 402);
    }
  } else {
    demo = true;
  }

  /* ---------- 3. 리포트 생성 + 코드·토큰 발급 ---------- */
  const birth = body.birth;
  if (!birth || typeof birth !== 'object') {
    return json({ ok: false, code: 'BIRTH_REQUIRED', message: '사주 정보가 없어 결제를 완료할 수 없어요.' }, 400);
  }
  let report;
  try {
    report = buildDeepReport({ ...birth, name: body.name || '' });
  } catch (e) {
    if (e instanceof ManseryeokError) return json(inputErrorPayload(e), 400);
    throw e;
  }
  const code = await encodeAccessCode({
    y: report.solar.y, m: report.solar.m, d: report.solar.d,
    hour: report.input.hour, minute: report.input.minute,
    longCorr: report.input.longCorr, jasi: report.input.jasi
  }, secret);
  const token = await signToken(
    { v: 1, k: 'r', code, name: report.name, oid: orderId, iat: now, exp: now + REPORT_TTL_SEC },
    secret
  );

  if (kv) {
    try {
      await kv.put(KV_ORDER_PREFIX + orderId, JSON.stringify({
        orderId, amount, status: 'paid', code, paidAt: now, demo
      }), { expirationTtl: KV_ORDER_TTL_SEC });
      await kv.put(KV_CODE_PREFIX + code, JSON.stringify({
        code, orderId, paidAt: now, demo,
        birth: { y: report.solar.y, m: report.solar.m, d: report.solar.d, hour: report.input.hour, minute: report.input.minute, longCorr: report.input.longCorr, jasi: report.input.jasi }
      }), { expirationTtl: KV_CODE_TTL_SEC });
    } catch (e) { /* KV 저장 실패해도 코드·토큰은 무상태로 유효 */ }
  }

  return json({
    ok: true,
    mode,
    demo,
    orderId,
    amount,
    orderName: PRODUCT_NAME,
    paidAt: now,
    paymentStatus: payment && payment.payment ? payment.payment.status : (demo ? 'DEMO' : 'DONE'),
    accessCode: code,
    token,
    report
  });
}

export async function onRequestPost(context) { return handleConfirm(context); }
export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
  return methodNotAllowed(['POST']);
}
