import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const PAGES = ['index.html', '2027-jeongmi-year.html', 'samjae-2027.html', 'zodiac-fortune-2027.html'];
const read = (p) => fs.readFileSync(p, 'utf8');

test('config.js: LAUNCH_MODE 기본 free_viral + 필수 키 존재', () => {
  const src = read(path.join(PUB, 'config.js'));
  const sandbox = { window: {} };
  vm.runInNewContext(src, sandbox);
  const c = sandbox.window.GAEUN_CONFIG;
  assert.equal(c.LAUNCH_MODE, 'free_viral');
  assert.equal(typeof c.SITE_URL, 'string');
  assert.ok('GA4_ID' in c);
  assert.ok(c.ADFIT_UNIT_IDS && 'landing' in c.ADFIT_UNIT_IDS && 'resultMid' in c.ADFIT_UNIT_IDS && 'resultBottom' in c.ADFIT_UNIT_IDS);
  assert.ok(c.COUPANG_LINKS && ['wood', 'fire', 'earth', 'metal', 'water'].every(k => Array.isArray(c.COUPANG_LINKS[k])));
  assert.equal(typeof c.TOSS_CLIENT_KEY, 'string');
  assert.ok(c.BIZ_INFO && c.BIZ_INFO.name && c.BIZ_INFO.owner);
  assert.ok(src.includes("'paid_toss'"), 'paid_toss 모드 언급');
  assert.equal(c.PRICE_KRW, 4900);
});

test('모든 HTML 페이지: SEO 메타 · canonical · OG · JSON-LD · h1 하나 · 스타일시트', () => {
  for (const page of PAGES) {
    const html = read(path.join(PUB, page));
    const label = page;
    assert.match(html, /<title>[^<]{10,}<\/title>/, `${label} title`);
    assert.match(html, /<meta name="description" content="[^"]{40,}">/, `${label} description`);
    assert.match(html, /<link rel="canonical" href="https:\/\/gaeun-ilryeok\.pages\.dev\/[^"]*">/, `${label} canonical`);
    assert.match(html, /<meta property="og:title" content="[^"]+">/, `${label} og:title`);
    assert.match(html, /<meta property="og:description" content="[^"]+">/, `${label} og:description`);
    assert.match(html, /<meta property="og:image" content="https:\/\/gaeun-ilryeok\.pages\.dev\/og-image\.png">/, `${label} og:image`);
    assert.match(html, /<meta property="og:url" content="https:\/\/gaeun-ilryeok\.pages\.dev\/[^"]*">/, `${label} og:url`);
    assert.match(html, /<link rel="stylesheet" href="\/styles\.css">/, `${label} styles`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${label} h1 정확히 1개`);
    // JSON-LD 파싱
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(blocks.length >= 1, `${label} JSON-LD 존재`);
    const types = [];
    for (const b of blocks) {
      const json = JSON.parse(b[1]);
      const graph = json['@graph'] || [json];
      for (const g of graph) types.push(g['@type']);
    }
    assert.ok(types.includes('FAQPage'), `${label} FAQPage 스키마`);
    if (page !== 'index.html') {
      assert.ok(types.includes('Article'), `${label} Article 스키마`);
      assert.ok(html.includes('href="/"'), `${label} 홈 CTA 링크`);
      assert.ok(/class="btn"/.test(html) && html.includes('무료로 내 2027 개운력 보기'), `${label} 강한 CTA 버튼`);
    }
    // 내부 링크 파일 존재 확인
    for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:\?[^"]*)?"/g)) {
      const p = m[1];
      if (p === '/') continue;
      const fp = path.join(PUB, p.replace(/^\//, ''));
      assert.ok(fs.existsSync(fp), `${label} 내부 링크 대상 존재: ${p}`);
    }
  }
});

test('index.html: 프로토타입·데모 표기 없음 · config/app 모듈 로드', () => {
  const html = read(path.join(PUB, 'index.html'));
  assert.equal(html.includes('PROTOTYPE'), false);
  assert.ok(html.includes('<script src="/config.js"></script>'));
  assert.ok(html.includes('<script type="module" src="/app.js"></script>'));
  assert.ok(html.includes('id="stickyActions"'));
  assert.ok(html.includes('id="inCal"') && html.includes('id="inLeap"') && html.includes('id="inLongCorr"'));
  assert.ok(html.includes('name="jasi" value="23"') && html.includes('name="jasi" value="00"'));
  for (const p of ['2027-jeongmi-year.html', 'samjae-2027.html', 'zodiac-fortune-2027.html']) {
    assert.ok(html.includes('href="/' + p + '"'), `SEO 링크 ${p}`);
  }
});

test('SEO 페이지 콘텐츠 핵심 사실 확인', () => {
  const jeongmi = read(path.join(PUB, '2027-jeongmi-year.html'));
  assert.ok(jeongmi.includes('2027년 2월 4일 10시 46분') || jeongmi.includes('2월 4일 10:46'));
  assert.ok(jeongmi.includes('2027년 2월 7일'));
  assert.ok(jeongmi.includes('천하수'));
  assert.ok(jeongmi.includes('병오'));
  const samjae = read(path.join(PUB, 'samjae-2027.html'));
  assert.ok(samjae.includes('돼지') && samjae.includes('토끼') && samjae.includes('양'));
  assert.ok(samjae.includes('날삼재') && samjae.includes('들삼재') && samjae.includes('눌삼재'));
  assert.ok(samjae.includes('2028'));
  const zodiac = read(path.join(PUB, 'zodiac-fortune-2027.html'));
  for (const z of ['쥐띠', '소띠', '호랑이띠', '토끼띠', '용띠', '뱀띠', '말띠', '양띠', '원숭이띠', '닭띠', '개띠', '돼지띠']) {
    assert.ok(zodiac.includes(z), `12띠 카드: ${z}`);
  }
  assert.equal((zodiac.match(/class="zz-card"/g) || []).length, 12);
  assert.ok(zodiac.includes('육합') && zodiac.includes('삼합') && zodiac.includes('충'));
});

test('sitemap.xml · robots.txt', () => {
  const sm = read(path.join(PUB, 'sitemap.xml'));
  for (const u of ['/', '/2027-jeongmi-year.html', '/samjae-2027.html', '/zodiac-fortune-2027.html']) {
    assert.ok(sm.includes('<loc>https://gaeun-ilryeok.pages.dev' + u + '</loc>'), `sitemap ${u}`);
  }
  const rb = read(path.join(PUB, 'robots.txt'));
  assert.ok(rb.includes('Sitemap: https://gaeun-ilryeok.pages.dev/sitemap.xml'));
  assert.ok(rb.includes('Disallow: /api/'));
  assert.ok(fs.existsSync(path.join(PUB, 'og-image.png')));
});

test('유료 심층 콘텐츠는 public(브라우저 번들)에 포함되지 않는다', () => {
  const publicJs = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|html)$/.test(e.name)) publicJs.push(p);
    }
  };
  walk(PUB);
  const all = publicJs.map(p => read(p)).join('\n');
  // functions/_lib/content-deep.js 전용 문구·구조가 public에 없어야 함
  assert.equal(all.includes('DEEP_BY_TYPE'), false);
  assert.equal(all.includes('대용량 스테인리스 텀블러'), false);
  assert.equal(all.includes('잠들기 전 10분 휴대폰 내려놓기'), false);
  assert.equal(all.includes('월급날 자동이체 1%'), false);
  assert.equal(all.includes('흐름이 크게 열리는 달이에요'), false);
  assert.equal(all.includes('phase'), false);
});

test('functions/_lib: 서버 전용 심층 콘텐츠 존재', () => {
  const cd = read(path.join(ROOT, 'functions/_lib/content-deep.js'));
  assert.ok(cd.includes('DEEP_BY_TYPE'));
  for (const k of ['wood', 'fire', 'earth', 'metal', 'water']) assert.ok(cd.includes(k + ': {'));
  const deep = read(path.join(ROOT, 'functions/_lib/deep.js'));
  assert.ok(deep.includes('buildDeepReport'));
  assert.ok(deep.includes('months') && deep.includes('luckyDays') && deep.includes('cautionDays'));
});
