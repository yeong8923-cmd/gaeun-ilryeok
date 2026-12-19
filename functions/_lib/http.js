/* 개운일력 · API 공통 HTTP 헬퍼 */

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  });
}

export async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    const v = JSON.parse(text);
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : null;
  } catch (e) {
    return null;
  }
}

export function methodNotAllowed(allow) {
  return json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: '허용되지 않은 요청 방식이에요.' }, 405, { Allow: allow.join(', ') });
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || '';
}
