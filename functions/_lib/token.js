/* =========================================================================
   개운일력 · 서명 토큰 & 8자리 이용권 코드 (Web Crypto — Workers · Node 공용)
   -------------------------------------------------------------------------
   · 토큰: base64url(payload).base64url(HMAC-SHA256)  (무상태 검증)
   · 이용권 코드: 8자 = 40비트 = [생년월일 15비트 + 출생시 5비트 + 경도보정 1비트 + 자시 1비트 + 분(30분 기준) 1비트 + MAC 17비트]
     → KV 없이도 코드만으로 그 사람의 리포트를 정확히 재생성할 수 있음
     (출생 분은 00~29분 / 30~59분 두 구간만 구분 — 시진·자시·경도보정 판정에 필요한 정보)
   ========================================================================= */
import { jdn } from '../../public/js/manseryeok.js';

const TEXT_ENC = new TextEncoder();
const TEXT_DEC = new TextDecoder();
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; /* Crockford Base32 (I·L·O·U 제외) */
const CODE_EPOCH_JDN = jdn(1940, 1, 1); /* 코드 생년월일 기준일 */

function bytesToB64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64urlToBytes(s) {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function strToB64url(str) { return bytesToB64url(TEXT_ENC.encode(str)); }
function b64urlToStr(s) { return TEXT_DEC.decode(b64urlToBytes(s)); }

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey('raw', TEXT_ENC.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, TEXT_ENC.encode(message));
  return new Uint8Array(sig);
}
function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* ---------- 서명 토큰 ---------- */
export async function signToken(payload, secret) {
  const body = strToB64url(JSON.stringify(payload));
  const sig = bytesToB64url(await hmac(secret, 'GAEUN-TOKEN-V1|' + body));
  return body + '.' + sig;
}
/** 유효하면 payload, 아니면 null */
export async function verifyToken(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  let expected;
  try { expected = await hmac(secret, 'GAEUN-TOKEN-V1|' + parts[0]); } catch (e) { return null; }
  let given;
  try { given = b64urlToBytes(parts[1]); } catch (e) { return null; }
  if (!timingSafeEqualBytes(expected, given)) return null;
  try {
    const payload = JSON.parse(b64urlToStr(parts[0]));
    if (!payload || typeof payload !== 'object') return null;
    if (typeof payload.exp === 'number' && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch (e) { return null; }
}

/* ---------- 8자리 이용권 코드 ---------- */
function dayIndexToSolar(di) {
  const j = CODE_EPOCH_JDN + di;
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    y: 100 * b + d - 4800 + Math.floor(m / 10),
    m: m + 3 - 12 * Math.floor(m / 10),
    d: e - Math.floor((153 * m + 2) / 5) + 1
  };
}

/**
 * @param {{y:number,m:number,d:number,hour:(number|null),minute:(number|null),longCorr:boolean,jasi:'23'|'00'}} birth 양력 기준
 */
export async function encodeAccessCode(birth, secret) {
  const di = jdn(birth.y, birth.m, birth.d) - CODE_EPOCH_JDN;
  if (!Number.isInteger(di) || di < 0 || di > 0x7fff) throw new Error('ACCESS_CODE_RANGE');
  const hourCode = (birth.hour === null || birth.hour === undefined) ? 24 : Number(birth.hour);
  const minuteHalf = (birth.hour !== null && birth.hour !== undefined && Number(birth.minute || 0) >= 30) ? 1 : 0;
  const payload = (di & 0x7fff)
    | ((hourCode & 0x1f) << 15)
    | ((birth.longCorr ? 1 : 0) << 20)
    | ((birth.jasi === '00' ? 1 : 0) << 21)
    | (minuteHalf << 22); /* 23비트 */
  const macFull = await hmac(secret, 'GAEUN-CODE-V1|' + payload.toString(36));
  const mac = ((macFull[0] << 10) | (macFull[1] << 2) | (macFull[2] >> 6)) & 0x1ffff; /* 17비트 */
  const full = payload + mac * (1 << 23); /* 40비트 (비트 연산 32비트 한계 회피) */
  let out = '';
  for (let i = 0; i < 8; i++) {
    const shift = 35 - i * 5;
    out += CODE_ALPHABET[Math.floor(full / Math.pow(2, shift)) % 32];
  }
  return out;
}

/** 사용자가 입력한 코드 정규화 (대소문자·공백·하이픈 무시, O→0, I/L→1) */
export function normalizeAccessCode(code) {
  return String(code || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/** 유효하면 { solar:{y,m,d}, hour:number|null, longCorr:boolean, jasi:'23'|'00' } 아니면 null */
export async function decodeAccessCode(code, secret) {
  const c = normalizeAccessCode(code);
  if (c.length !== 8) return null;
  let full = 0;
  for (let i = 0; i < 8; i++) {
    const v = CODE_ALPHABET.indexOf(c[i]);
    if (v === -1) return null;
    full = (full * 32) + v;
  }
  /* 40비트 → JS number 안전 범위(2^53) 내 */
  const payload = full % (1 << 23); /* 하위 23비트 */
  const mac = Math.floor(full / (1 << 23)); /* 상위 17비트 */
  const macFull = await hmac(secret, 'GAEUN-CODE-V1|' + payload.toString(36));
  const expectMac = ((macFull[0] << 10) | (macFull[1] << 2) | (macFull[2] >> 6)) & 0x1ffff;
  if (mac !== expectMac) return null;
  const di = payload & 0x7fff;
  const hourCode = (payload >>> 15) & 0x1f;
  const longCorr = ((payload >>> 20) & 1) === 1;
  const jasi = ((payload >>> 21) & 1) === 1 ? '00' : '23';
  const minuteHalf = (payload >>> 22) & 1;
  if (hourCode > 24) return null;
  const solar = dayIndexToSolar(di);
  return { solar, hour: hourCode === 24 ? null : hourCode, minute: hourCode === 24 ? null : (minuteHalf ? 30 : 0), longCorr, jasi };
}

/** 이 코드가 속한 생년 정보를 만세력 입력 형태로 되돌리기 */
export function birthInputFromCode(decoded, name) {
  return {
    cal: 'solar', y: decoded.solar.y, m: decoded.solar.m, d: decoded.solar.d,
    leap: false, hour: decoded.hour, minute: decoded.minute,
    longCorr: decoded.longCorr, jasi: decoded.jasi, name: name || ''
  };
}
