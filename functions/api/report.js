/* =========================================================================
   /api/report — 심층 리포트 조회
   -------------------------------------------------------------------------
   GET  /api/report?token=...   또는   GET /api/report?code=XXXXXXXX
   POST /api/report  body: { token } | { code, name? } | { birth:{...}, name? }
        · 서버 모드가 free_viral 이면 birth 만으로도 무료 열람 가능
        · paid_toss 모드에서는 서명 토큰 또는 이용권 코드가 있어야 열람(없으면 402)
   ========================================================================= */
import { resolveMode, getSecret } from '../_lib/mode.js';
import { verifyToken } from '../_lib/token.js';
import { buildDeepReport, reportFromAccessCode, inputErrorPayload } from '../_lib/deep.js';
import { json, readJson, methodNotAllowed } from '../_lib/http.js';
import { ManseryeokError } from '../../public/js/manseryeok.js';

async function respondWithToken(token, secret, mode) {
  const payload = await verifyToken(token, secret);
  if (!payload || payload.k !== 'r' || !payload.code) {
    return json({ ok: false, code: 'INVALID_TOKEN', message: '열람 권한이 유효하지 않거나 만료됐어요.' }, 401);
  }
  const report = await reportFromAccessCode(payload.code, secret, payload.name || '');
  if (!report) return json({ ok: false, code: 'INVALID_TOKEN', message: '열람 권한을 확인할 수 없어요.' }, 401);
  return json({ ok: true, mode, orderId: payload.oid || null, expiresAt: payload.exp || null, report });
}

async function respondWithCode(code, secret, mode, name) {
  const report = await reportFromAccessCode(code, secret, name || '');
  if (!report) return json({ ok: false, code: 'INVALID_CODE', message: '이용권 코드를 확인할 수 없어요. 코드를 다시 확인해 주세요.' }, 401);
  return json({ ok: true, mode, report });
}

export async function handleReport(context) {
  const { request, env } = context || {};
  const mode = resolveMode(env);
  const secret = getSecret(env);
  const url = new URL(request.url);

  if (request.method === 'GET') {
    const token = url.searchParams.get('token');
    const code = url.searchParams.get('code');
    const name = url.searchParams.get('name') || '';
    if (token) return respondWithToken(token, secret, mode);
    if (code) return respondWithCode(code, secret, mode, name);
    return json({ ok: false, code: 'MISSING_CREDENTIALS', message: '토큰(token) 또는 이용권 코드(code)가 필요해요.' }, 400);
  }

  if (request.method === 'POST') {
    const body = await readJson(request);
    if (body === null) return json({ ok: false, code: 'BAD_JSON', message: '요청 본문을 읽을 수 없어요.' }, 400);
    if (body.token) return respondWithToken(String(body.token), secret, mode);
    if (body.code) return respondWithCode(String(body.code), secret, mode, body.name || '');
    if (mode === 'free_viral') {
      const birth = body.birth;
      if (!birth || typeof birth !== 'object') {
        return json({ ok: false, code: 'BIRTH_REQUIRED', message: '사주 정보가 필요해요.' }, 400);
      }
      try {
        const report = buildDeepReport({ ...birth, name: body.name || '' });
        return json({ ok: true, mode, report });
      } catch (e) {
        if (e instanceof ManseryeokError) return json(inputErrorPayload(e), 400);
        throw e;
      }
    }
    return json({ ok: false, code: 'PAYMENT_REQUIRED', message: '심층 리포트는 결제 후 열람할 수 있어요.' }, 402);
  }

  return methodNotAllowed(['GET', 'POST']);
}

export async function onRequestGet(context) { return handleReport(context); }
export async function onRequestPost(context) { return handleReport(context); }
export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
  return methodNotAllowed(['GET', 'POST']);
}
