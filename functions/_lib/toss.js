/* 개운일력 · 토스페이먼츠 결제 승인 API (서버 전용)
   POST https://api.tosspayments.com/v1/payments/confirm
   Authorization: Basic base64(TOSS_SECRET_KEY + ':')                        */

export const TOSS_CONFIRM_URL = 'https://api.tosspayments.com/v1/payments/confirm';

export async function confirmTossPayment({ paymentKey, orderId, amount, secretKey, fetchImpl }) {
  const f = fetchImpl || fetch;
  const basic = btoa(String(secretKey) + ':');
  let res;
  try {
    res = await f(TOSS_CONFIRM_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + basic,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ paymentKey, orderId, amount })
    });
  } catch (e) {
    return { ok: false, httpStatus: 0, error: { code: 'NETWORK_ERROR', message: '결제사 승인 서버에 연결하지 못했어요.' } };
  }
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  const ok = res.ok && !!data && data.status === 'DONE' && (data.totalAmount === undefined || Number(data.totalAmount) === Number(amount));
  if (ok) return { ok: true, httpStatus: res.status, payment: data };
  return {
    ok: false,
    httpStatus: res.status,
    error: {
      code: (data && data.code) || 'TOSS_CONFIRM_FAILED',
      message: (data && data.message) || '결제 승인에 실패했어요.'
    }
  };
}
