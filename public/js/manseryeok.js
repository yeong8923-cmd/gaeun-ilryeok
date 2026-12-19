/* =========================================================================
   개운일력(開運日曆) · 만세력 엔진 (브라우저 · Cloudflare Functions · Node 공용)
   -------------------------------------------------------------------------
   · 양력/음력(윤달) 변환: 한국천문연구원(KARI) 음력 데이터 1939~2028
   · 24절기 중 12절(월절) 절입 시각 테이블(KST) 1939~2028 — 연주·월주 경계에 사용
   · 서울 경도 보정(동경 127.5°, -30분) 옵션
   · 자시 처리: '23' (조자시설 · 23:00부터 다음 날) / '00' (야자시설 · 자정 교체)
   ========================================================================= */
import {
  STEMS, STEM_H, BRANCHES, BRANCH_H, Y2027,
  MIN_YEAR, MAX_YEAR, LONG_CORR_MINUTES
} from './constants.js';
import {
  LUNAR_BASE_YEAR, LUNAR_END_YEAR, LUNAR_DATA,
  TERM_BASE_YEAR, TERM_END_YEAR, TERM_DATA, TERM_NAMES_KO
} from './calendar-data.js';

/* ---------- 오류 ---------- */
export class ManseryeokError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ManseryeokError';
    this.code = code;
  }
}

/* ---------- 율리우스일 ---------- */
export function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
export function fromJDN(j) {
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { y: year, m: month, d: day };
}

/* ---------- 음력 데이터 (KARI 기준) ---------- */
function lunarRaw(year) {
  if (year < LUNAR_BASE_YEAR || year > LUNAR_END_YEAR) {
    throw new ManseryeokError('RANGE', `음력 ${year}년은 지원 범위(${LUNAR_BASE_YEAR}~${LUNAR_END_YEAR})를 벗어났어요.`);
  }
  return LUNAR_DATA[year - LUNAR_BASE_YEAR];
}
export function lunarLeapMonth(year) {
  return (lunarRaw(year) >>> 12) & 0xF;
}
export function lunarYearDays(year) {
  return (lunarRaw(year) >>> 17) & 0x1FF;
}
export function lunarMonthDays(year, month, isLeap = false) {
  const data = lunarRaw(year);
  if (isLeap) {
    if (lunarLeapMonth(year) !== month) return 0;
    return ((data >>> 16) & 0x1) ? 30 : 29;
  }
  return ((data >>> (12 - month)) & 0x1) ? 30 : 29;
}
/** 음력 1/1 이전(연초부터) 누적 일수 기준 음력 절대일 (1940년 1/1 = 1) */
function lunarAbs(year, month, day, isLeap = false) {
  let days = 0;
  for (let yy = LUNAR_BASE_YEAR; yy < year; yy++) days += lunarYearDays(yy);
  const leap = lunarLeapMonth(year);
  for (let mm = 1; mm < month; mm++) {
    days += lunarMonthDays(year, mm, false);
    if (leap === mm) days += lunarMonthDays(year, mm, true);
  }
  days += day;
  if (isLeap) days += lunarMonthDays(year, month, false);
  return days;
}
const LUNAR_ANCHOR_SOLAR = { y: 1940, m: 2, d: 8 }; /* 음력 1940-01-01 = 양력 1940-02-08 (KARI) */
const LUNAR_ANCHOR_ABS = lunarAbs(1940, 1, 1, false);
const LUNAR_ANCHOR_JDN = jdn(LUNAR_ANCHOR_SOLAR.y, LUNAR_ANCHOR_SOLAR.m, LUNAR_ANCHOR_SOLAR.d);

export function isValidSolarDate(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** 음력 → 양력. 유효하지 않으면 ManseryeokError */
export function lunarToSolar(lunarYear, lunarMonth, lunarDay, isLeap = false) {
  if (!Number.isInteger(lunarYear) || !Number.isInteger(lunarMonth) || !Number.isInteger(lunarDay)) {
    throw new ManseryeokError('INVALID', '생년월일을 올바르게 입력해 주세요.');
  }
  if (lunarYear < MIN_YEAR - 1 || lunarYear > LUNAR_END_YEAR - 1) {
    throw new ManseryeokError('RANGE', `음력 ${MIN_YEAR}~${MAX_YEAR}년 생일만 지원해요.`);
  }
  if (lunarMonth < 1 || lunarMonth > 12) throw new ManseryeokError('INVALID', '음력 월은 1~12 사이여야 해요.');
  const leapOfYear = lunarLeapMonth(lunarYear);
  if (isLeap && leapOfYear !== lunarMonth) {
    throw new ManseryeokError('NO_LEAP', `${lunarYear}년은 윤${lunarMonth}월이 없는 해예요.`);
  }
  const maxDay = lunarMonthDays(lunarYear, lunarMonth, !!isLeap);
  if (lunarDay < 1 || lunarDay > maxDay) {
    throw new ManseryeokError('INVALID', `음력 ${lunarYear}년 ${isLeap ? '윤' : ''}${lunarMonth}월은 ${maxDay}일까지 있어요.`);
  }
  const abs = lunarAbs(lunarYear, lunarMonth, lunarDay, !!isLeap);
  const solar = fromJDN(LUNAR_ANCHOR_JDN + (abs - LUNAR_ANCHOR_ABS));
  return { y: solar.y, m: solar.m, d: solar.d };
}

/** 양력 → 음력 (표시용) */
export function solarToLunar(solarYear, solarMonth, solarDay) {
  const abs = LUNAR_ANCHOR_ABS + (jdn(solarYear, solarMonth, solarDay) - LUNAR_ANCHOR_JDN);
  let year = solarYear;
  while (year > LUNAR_BASE_YEAR && lunarDaysBeforeYear(year) >= abs) year--;
  while (year < LUNAR_END_YEAR && abs > lunarDaysBeforeYear(year + 1)) year++;
  let rest = abs - lunarDaysBeforeYear(year);
  const leap = lunarLeapMonth(year);
  for (let mm = 1; mm <= 12; mm++) {
    const nd = lunarMonthDays(year, mm, false);
    if (rest <= nd) return { y: year, m: mm, d: rest, leap: false };
    rest -= nd;
    if (leap === mm) {
      const ld = lunarMonthDays(year, mm, true);
      if (rest <= ld) return { y: year, m: mm, d: rest, leap: true };
      rest -= ld;
    }
  }
  return { y: year, m: 12, d: rest, leap: false };
}
function lunarDaysBeforeYear(year) {
  let s = 0;
  for (let yy = LUNAR_BASE_YEAR; yy < year; yy++) s += lunarYearDays(yy);
  return s;
}

/* ---------- 12절(월절) 절입 시각 테이블 ---------- */
/* TERM_DATA[year - TERM_BASE_YEAR] = 12개 × 'MMDDHHmmss' (KST), 월 순서: 소한, 입춘, …, 대설 */
const termCache = new Map();
export function hasTermYear(year) {
  return year >= TERM_BASE_YEAR && year <= TERM_END_YEAR;
}
/** 절입 시각을 'KST 벽시계를 UTC 필드에 담은' 타임스탬프(Date.UTC)로 반환 */
export function termInstant(year, monthIndex) {
  const key = year * 16 + monthIndex;
  if (termCache.has(key)) return termCache.get(key);
  if (!hasTermYear(year)) throw new ManseryeokError('RANGE', `절기 데이터가 없는 연도예요 (${year}).`);
  const row = TERM_DATA[year - TERM_BASE_YEAR];
  const s = row.slice(monthIndex * 10, monthIndex * 10 + 10);
  const mm = Number(s.slice(0, 2));
  const dd = Number(s.slice(2, 4));
  const hh = Number(s.slice(4, 6));
  const mi = Number(s.slice(6, 8));
  const ss = Number(s.slice(8, 10));
  const t = Date.UTC(year, mm - 1, dd, hh, mi, ss);
  termCache.set(key, t);
  return t;
}
export function termInfo(year, monthIndex) {
  const t = termInstant(year, monthIndex);
  const d = new Date(t);
  return {
    year, index: monthIndex, name: TERM_NAMES_KO[monthIndex],
    y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(), ts: t
  };
}
/** 주어진 시각(이하 ts, KST 벽시계 타임스탬프) 이전의 마지막 월절 */
export function termBefore(ts) {
  const y = new Date(ts).getUTCFullYear();
  let best = null;
  for (const yy of [y - 1, y]) {
    if (!hasTermYear(yy)) continue;
    for (let i = 0; i < 12; i++) {
      const t = termInstant(yy, i);
      if (t <= ts && (!best || t > best.ts)) {
        best = { year: yy, index: i, name: TERM_NAMES_KO[i], ts: t };
      }
    }
  }
  if (!best) throw new ManseryeokError('RANGE', '절기 데이터 범위를 벗어난 날짜예요.');
  return best;
}

/* ---------- 입력 정규화 ---------- */
export function normalizeBirthInput(raw, opts) {
  const opt = opts || {};
  const minYear = opt.minYear !== undefined ? opt.minYear : MIN_YEAR;
  const maxYear = opt.maxYear !== undefined ? opt.maxYear : MAX_YEAR;
  const inp = raw || {};
  const cal = inp.cal === 'lunar' ? 'lunar' : 'solar';
  const y = Number(inp.y), m = Number(inp.m), d = Number(inp.d);
  let hour = inp.hour === null || inp.hour === undefined || inp.hour === '' ? null : Number(inp.hour);
  let minute = inp.minute === null || inp.minute === undefined || inp.minute === '' ? null : Number(inp.minute);
  const leap = cal === 'lunar' && !!inp.leap;
  const longCorr = !!inp.longCorr;
  const jasi = inp.jasi === '00' ? '00' : '23';
  if (!Number.isInteger(y) || y < minYear || y > maxYear) {
    throw new ManseryeokError('RANGE', `${minYear}년~${maxYear}년 사이의 생년월일을 입력해 주세요.`);
  }
  if (!Number.isInteger(m) || m < 1 || m > 12) throw new ManseryeokError('INVALID', '생월을 선택해 주세요.');
  if (!Number.isInteger(d) || d < 1 || d > 31) throw new ManseryeokError('INVALID', '생일을 선택해 주세요.');
  if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) hour = null;
  if (hour === null) minute = null;
  else if (minute === null || !Number.isInteger(minute) || minute < 0 || minute > 59) minute = 0;
  if (cal === 'solar') {
    if (!isValidSolarDate(y, m, d)) throw new ManseryeokError('INVALID', '달력에 없는 날짜예요. 다시 확인해 주세요.');
  } else {
    const sp = lunarToSolar(y, m, d, leap);
    if (sp.y > maxYear + 1) throw new ManseryeokError('RANGE', '양력으로 변환한 생년월일이 지원 범위를 벗어났어요.');
  }
  return { cal, y, m, d, leap, hour, minute, longCorr, jasi };
}

/* ---------- 사주 4기둥 ---------- */
/**
 * @param {object} raw { y, m, d, hour|null, minute|null, cal:'solar'|'lunar', leap, longCorr, jasi }
 * @returns 만세력 계산 결과
 */
export function buildChart(raw, opts) {
  const input = normalizeBirthInput(raw, opts);
  let solar;
  if (input.cal === 'lunar') solar = lunarToSolar(input.y, input.m, input.d, input.leap);
  else solar = { y: input.y, m: input.m, d: input.d };
  const lunar = solarToLunar(solar.y, solar.m, solar.d);
  const hasTime = input.hour !== null;

  /* 보정 후 시각 (KST 벽시계 기준): 서울 경도 보정 −30분 */
  const nowClock = hasTime ? input.hour : 12;
  const nowMin = hasTime ? input.minute : 0;
  const baseTs = Date.UTC(solar.y, solar.m - 1, solar.d, nowClock, nowMin, 0);
  const effTs = baseTs - (input.longCorr ? LONG_CORR_MINUTES * 60000 : 0);
  const ed = new Date(effTs);
  const effective = { y: ed.getUTCFullYear(), m: ed.getUTCMonth() + 1, d: ed.getUTCDate(), hh: ed.getUTCHours(), mm: ed.getUTCMinutes() };

  /* 연주: 입춘 절입 시각 기준 */
  const lichun = termInstant(effective.y, 1);
  const yp = effTs < lichun ? effective.y - 1 : effective.y;
  const yi = ((yp - 4) % 60 + 60) % 60;
  const ys = yi % 10, yb = yi % 12;

  /* 월주: 가장 최근 월절의 지지·오호둔 천간 */
  const tb = termBefore(effTs);
  const mb = (tb.index + 1) % 12;              /* 소한→축(1) … 대설→자(0) */
  const k = ((mb - 2 + 12) % 12) + 1;          /* 인월=1 … 축월=12 … 자월=11 */
  const ms = (2 * ys + 1 + k) % 10;

  /* 일주: 자시 기준에 따라 날짜 결정 */
  let dayJDN = jdn(effective.y, effective.m, effective.d);
  if (hasTime && input.jasi === '23' && effective.hh >= 23) dayJDN += 1; /* 23:00부터 다음 날 일주 */
  const di = ((dayJDN + 49) % 60 + 60) % 60;
  const ds = di % 10, db = di % 12;

  const pillars = [
    { key: 'year', label: '연주', s: ys, b: yb },
    { key: 'month', label: '월주', s: ms, b: mb },
    { key: 'day', label: '일주', s: ds, b: db }
  ];
  let hourBranch = null;
  if (hasTime) {
    hourBranch = Math.floor(((effective.hh + 1) % 24) / 2);
    const hs = (ds * 2 + hourBranch) % 10; /* 오서둔: 일간 기준 */
    pillars.push({ key: 'hour', label: '시주', s: hs, b: hourBranch });
  }

  const dayInfo = fromJDN(dayJDN);
  return {
    input,
    solar,
    lunar,
    hasTime,
    birthHour: input.hour,
    birthMinute: input.minute,
    hourBranch,
    effective,
    corrected: input.longCorr,
    jasi: input.jasi,
    yp,
    pillars,
    dayPillarIndex: di,
    dayDate: dayInfo,
    term: { name: tb.name, year: tb.year, index: tb.index, ts: tb.ts },
    inLichunYear: effTs >= lichun
  };
}

/* ---------- 십성 · 지지 관계 ---------- */
import { STEM_ELEM, GEN, CTRL, YUKHAP, CHUNG, HAE, HYEONG, PA, SAMHAP } from './constants.js';

export function tenGod(dayStem, otherStem) {
  const de = STEM_ELEM[dayStem], oe = STEM_ELEM[otherStem];
  const same = (dayStem % 2) === (otherStem % 2);
  if (de === oe) return same ? '비견' : '겁재';
  if (GEN[de] === oe) return same ? '식신' : '상관';
  if (CTRL[de] === oe) return same ? '편재' : '정재';
  if (CTRL[oe] === de) return same ? '편관' : '정관';
  return same ? '편인' : '정인';
}
export function branchRel(a, b) {
  if (a === b) return 'same';
  if (YUKHAP[a] === b) return 'yukhap';
  if (CHUNG[a] === b) return 'chung';
  if (HYEONG[a] && HYEONG[a].indexOf(b) !== -1) return 'hyeong';
  if (PA[a] === b) return 'pa';
  if (HAE[a] === b) return 'hae';
  if (SAMHAP[a] === SAMHAP[b]) return 'samhap';
  return null;
}

export function pillarText(p) {
  return STEMS[p.s] + BRANCHES[p.b] + '(' + STEM_H[p.s] + BRANCH_H[p.b] + ')';
}
export { Y2027 };
