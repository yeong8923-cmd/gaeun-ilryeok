/* =========================================================================
   개운일력 · 공유 카드 (Canvas 1080×1350 PNG) + 공유 문구/링크
   ========================================================================= */
import {
  STEM_H, BRANCH_H, STEM_ELEM, BRANCH_ELEM, ELEM_COLORS, Y2027
} from './constants.js';

export function buildShareUrl(siteUrl, typeKey) {
  const base = String(siteUrl || 'https://gaeun-ilryeok.pages.dev').replace(/\/+$/, '');
  return base + '/' + (typeKey ? '?ref=' + encodeURIComponent(typeKey) : '');
}
export function shareHost(siteUrl) {
  try { return new URL(siteUrl).host; } catch (e) { return 'gaeun-ilryeok.pages.dev'; }
}
export function buildShareText(r, url) {
  return '2027 정미년, 내 개운력은 ' + r.score + '점 — ‘' + r.type.name + '’\n' +
    '2027년 내게 필요한 기운은 ' + r.type.elName + '(' + r.type.elHan + ')! ' + r.type.kw + '\n' +
    '“' + r.dm.title + '”\n' +
    '너도 2027 개운력 테스트 해봐 → ' + url;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrapLines(ctx, text, maxW) {
  const lines = []; let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * @param {HTMLCanvasElement} cv  1080×1350 canvas
 * @param {object} r              심층 리포트 페이로드 (또는 동일 필드를 가진 요약)
 * @param {{siteUrl?:string}} opts
 */
export function drawShareCard(cv, r, opts) {
  const host = shareHost(opts && opts.siteUrl);
  const ctx = cv.getContext('2d');
  const W = 1080, H = 1350;
  ctx.clearRect(0, 0, W, H);
  let g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#161f4c'); g.addColorStop(0.55, '#0c1231'); g.addColorStop(1, '#080c1f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  let rg = ctx.createRadialGradient(900, 80, 10, 900, 80, 560); rg.addColorStop(0, 'rgba(229,82,79,.45)'); rg.addColorStop(1, 'rgba(229,82,79,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  rg = ctx.createRadialGradient(60, 1000, 10, 60, 1000, 560); rg.addColorStop(0, 'rgba(106,168,255,.22)'); rg.addColorStop(1, 'rgba(106,168,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(242,199,107,.5)'; ctx.lineWidth = 3; rr(ctx, 34, 34, W - 68, H - 68, 44); ctx.stroke();
  /* seal */
  const sg = ctx.createLinearGradient(96, 104, 182, 190); sg.addColorStop(0, '#c8433c'); sg.addColorStop(1, '#8f2a28');
  ctx.fillStyle = sg; rr(ctx, 96, 104, 86, 86, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,.55)'; ctx.lineWidth = 2; rr(ctx, 96, 104, 86, 86, 18); ctx.stroke();
  ctx.fillStyle = '#ffe6b0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 32px "AppleMyungjo","Nanum Myeongjo","Batang",serif'; ctx.fillText('丁未', 139, 149);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f2c76b'; ctx.font = '700 28px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('2027 정미년 · 丁未 · 붉은 양의 해', 204, 160);
  ctx.fillStyle = '#ffe4a8'; ctx.font = '800 54px "AppleMyungjo","Nanum Myeongjo","Batang",serif'; ctx.fillText('개운일력', 96, 250);
  ctx.fillStyle = '#f5f2e9'; ctx.font = '700 38px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText((r.name ? r.name + '님의' : '나의') + ' 2027 개운력', 96, 336);
  /* score ring */
  const cx = 830, cy = 480, rad = 112;
  ctx.lineWidth = 24; ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
  const ag = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad); ag.addColorStop(0, '#ffe09a'); ag.addColorStop(1, '#d9963a');
  ctx.strokeStyle = ag; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.score / 100); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffe4a8'; ctx.font = '800 100px "AppleMyungjo","Nanum Myeongjo","Batang",serif'; ctx.fillText(String(r.score), cx, cy + 24);
  ctx.fillStyle = '#a8adc6'; ctx.font = '600 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('개운력 점수', cx, cy + 70);
  ctx.fillStyle = '#f2c76b'; ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText(r.grade.label, cx, cy + 158);
  /* type */
  ctx.textAlign = 'left'; ctx.fillStyle = '#f5f2e9'; ctx.font = '800 76px "AppleMyungjo","Nanum Myeongjo","Batang",serif'; ctx.fillText(r.type.name, 96, 470);
  ctx.fillStyle = r.type.hex; ctx.font = '700 32px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText(r.type.elName + '(' + r.type.elHan + ') 보충 · ' + r.type.kw, 96, 530);
  ctx.fillStyle = '#f5f2e9'; ctx.font = '600 34px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const lines = wrapLines(ctx, r.dm.line, 850); lines.forEach((ln, i) => { ctx.fillText(ln, 96, 612 + i * 48); });
  ctx.fillStyle = '#f2c76b'; ctx.font = '700 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('“' + r.dm.title + '”', 96, 742 - (lines.length - 1) * 24 + 24);
  ctx.strokeStyle = 'rgba(242,199,107,.28)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(96, 796); ctx.lineTo(W - 96, 796); ctx.stroke();
  /* tags */
  const tags = ['행운의 색 · ' + r.type.color, '숫자 · ' + r.type.numbers, '귀인 띠 · ' + r.zodiac.bestName];
  let tx = 96; ctx.font = '700 26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  tags.forEach(t => {
    const w = ctx.measureText(t).width + 36;
    ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(ctx, tx, 820, w, 52, 26); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1.5; rr(ctx, tx, 820, w, 52, 26); ctx.stroke();
    ctx.fillStyle = '#ffe4a8'; ctx.fillText(t, tx + 18, 855); tx += w + 12;
  });
  /* pillars */
  const all = r.chart.pillars.map(p => ({ label: p.label, s: p.s, b: p.b, future: false }));
  all.push({ label: '2027 세운', s: Y2027.s, b: Y2027.b, future: true });
  const n = all.length, gap = 14, bw = (920 - gap * (n - 1)) / n, y0 = 906;
  let px = (W - (bw * n + gap * (n - 1))) / 2;
  all.forEach(p => {
    ctx.fillStyle = p.future ? 'rgba(229,82,79,.20)' : 'rgba(255,255,255,.055)'; rr(ctx, px, y0, bw, 150, 20); ctx.fill();
    ctx.strokeStyle = p.future ? 'rgba(229,82,79,.65)' : 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; rr(ctx, px, y0, bw, 150, 20); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = p.future ? '#ff9a8c' : '#a8adc6'; ctx.font = '600 20px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText(p.label, px + bw / 2, y0 + 30);
    ctx.fillStyle = ELEM_COLORS[STEM_ELEM[p.s]]; ctx.font = '800 52px "AppleMyungjo","Nanum Myeongjo","Batang",serif'; ctx.fillText(STEM_H[p.s], px + bw / 2, y0 + 86);
    ctx.fillStyle = ELEM_COLORS[BRANCH_ELEM[p.b]]; ctx.fillText(BRANCH_H[p.b], px + bw / 2, y0 + 136);
    px += bw + gap;
  });
  /* CTA band */
  const cg = ctx.createLinearGradient(96, 1120, W - 96, 1212); cg.addColorStop(0, '#ffe09a'); cg.addColorStop(1, '#eab959');
  ctx.fillStyle = cg; rr(ctx, 96, 1110, W - 192, 94, 28); ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = '#231704'; ctx.font = '800 40px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('나도 내 2027 개운력 보기 →', W / 2, 1171);
  ctx.fillStyle = '#a8adc6'; ctx.font = '600 26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText(host + ' · 재미로 보는 운세, 참고용', W / 2, 1264);
}
