#!/usr/bin/env node
/**
 * FS그룹 서비스 현황 — 월간 사이니지 한 장(PPTX + 600dpi PNG) 자동 생성 (2026-12-03)
 * ─────────────────────────────────────────────────────────────
 * 월간보고 엔진 결과(report-data_YYYY-MM.json)에서 숫자를 바로 읽어, 2026-10월분으로 확정한 양식
 * (스킬 fsg-kpi-board-poster)과 같은 게시물을 만든다. 좌표·색·문구는 그 양식 그대로다.
 *
 *   node fsg-report/kpi-board.js --json out/report-data_2026-11.json [--out out] [--photos 사진폴더] [--png]
 *
 *   --photos  팀장 사진 폴더(Drive 「FSG 인물사진」을 내려받은 것). 「<팀장 이름>.jpg」를 찾아 흰 배경 기준으로 자동으로 자른다.
 *             「WEST.jpg」처럼 팀 이름 파일이 있으면 이미 자른 사진으로 보고 그대로 쓴다. 없으면 빈 원 + 경고.
 *   --png     LibreOffice(soffice)·pdftoppm 이 있으면 PDF·600dpi PNG(4500×6500)·미리보기 JPG 도 만든다. --dpi 로 바꿀 수 있다(150~1200).
 *
 * 지키는 것
 *  · 숫자 계산은 엔진(report-data.js)이 원본 — 여기서는 옮기기만 한다.
 *  · 월 마감 전(엔진의 CRM 추출일이 그 달 말일 이전)이면 오른쪽 위에 「확정 전」을 붙인다.
 *  · 미달은 빨강이 아니라 회색. 야간·휴일 숫자는 넣지 않는다.
 *  · 팀장 이름은 fsg-kpi.html 의 ROSTER(팀·직급 원본)에서 「팀장」을 찾는다.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

const TEAMS = ['WEST', 'EAST', 'CENTRAL', 'SOUTH'];
const AREA = { WEST: '수도권 서부·인천·제주', EAST: '수도권 동부·강원', CENTRAL: '충청·전라 (대전·광주)', SOUTH: '경상 (부산·대구)' };
const TARGET = { ftfr: 90, revisit: 15, mttr: 120 };
const okFtfr = v => v >= TARGET.ftfr, okRev = v => v <= TARGET.revisit, okMttr = v => v <= TARGET.mttr;
const nf = n => Number(n).toLocaleString('en-US');

/* ---------- report-data json → 게시물 숫자 ---------- */
function rosterLeads(htmlPath) {
  const html = fs.readFileSync(htmlPath || path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8');
  const m = html.match(/const ROSTER = (\[\[[\s\S]*?\]\]);/);
  if (!m) throw new Error('fsg-kpi.html 에서 ROSTER 를 찾지 못했습니다');
  const out = {};
  JSON.parse(m[1]).forEach(r => { const t = String(r[1]).replace(/^FS\s+/, ''); if (r[2] === '팀장' && TEAMS.includes(t)) out[t] = r[0]; });
  return out;
}
function feelFtfr(v) { return `100건 중 ${Math.round(v)}건은 한 번에`; }
function feelRev(v) { return `100건 중 ${100 - Math.round(v)}건은 재방문 없음`; }
function feelMttr(v) { const m = Math.round(v), h = Math.floor(m / 60), r = m % 60; return h ? `평균 ${h}시간${r ? ' ' + r + '분' : ''} 만에 정상화` : `평균 ${m}분 만에 정상화`; }
function allOk(k) { return k && okFtfr(k.ftfr) && okRev(k.revisitRate) && okMttr(k.mttr); }

function buildBoardData(rd, leads) {
  const k = rd.kpi || {}, meta = rd.meta || {};
  const key = (meta.period && meta.period.key) || k.period || '';
  const pm = /^(\d{4})-(\d{2})$/.exec(key);
  if (!pm) throw new Error('한 달 단위 report-data 만 씁니다(기간 ' + key + ')');
  const year = +pm[1], month = +pm[2];
  for (const f of ['ftfr', 'revisitRate', 'mttr', 'repairCount', 'pmCount']) if (typeof k[f] !== 'number') throw new Error('report-data 에 kpi.' + f + ' 가 없습니다');
  // 고객을 찾아간 서비스 — 순서 고정: 정기 점검 · 고장 수리 · 설치 · 평가·Calibration
  const ib = rd.installBlock || null;
  /* 설치 = 그 달 CRM 설치 기관 수(월간보고 설치 현황 표 「전체 · 합계」의 기관 수, 신규 + 이전설치) — 2026-12-03 사용자 결정.
     설치 일정 표(detail.rows)는 PC 폴더의 설치 캘린더 파일이 오래되면 그 달 일정이 빠진다(11월: 10-26 판 → 10건, CRM 22건). 표가 없을 때만 일정 수로 대신한다 */
  const sm = ib && ib.summary, ci = sm && Array.isArray(sm.head) ? sm.head.indexOf('기관 수') : -1;
  const sumRow = ci >= 0 && Array.isArray(sm.mat) ? sm.mat.find(r => r[0] === '전체' && r[1] === '합계') : null;
  const install = sumRow && typeof sumRow[ci] === 'number' ? sumRow[ci] : (ib && ib.detail && Array.isArray(ib.detail.rows) ? ib.detail.rows.length : null);
  const installFromRows = !sumRow && install != null;
  const evalRow = (((rd.repairDrivers || {}).calCompare || {}).evalMonthRows || []).find(r => r[0] === key);
  const evalN = evalRow ? evalRow[1] : 0, calN = ((rd.caseAnalysis || {}).calTeams || {}).total || 0;
  const work = [['정기 점검', k.pmCount], ['고장 수리', k.repairCount], ['설치', install], ['평가·Calibration', evalN + calN]];
  const total = work.reduce((a, w) => a + (w[1] || 0), 0);
  // 품질 목표 — 이번 달 달성 수, 다 달성했으면 연속 개월
  const met = [okFtfr(k.ftfr), okRev(k.revisitRate), okMttr(k.mttr)];
  let streak;
  if (met.every(Boolean)) {
    const tr = (rd.kpiTrend || []).slice().sort((a, b) => a.label < b.label ? -1 : 1).filter(x => x.label <= key);
    let n = 0; for (let i = tr.length - 1; i >= 0 && allOk(tr[i].kpi); i--) n++;
    n = Math.max(n, 1);
    streak = n > 1 ? `${n}개월 연속 품질 목표 3가지 모두 달성` : '품질 목표 3가지 모두 달성';
  } else streak = `품질 목표 3가지 중 ${met.filter(Boolean).length}가지 달성`;
  const core = [
    ['FTFR', '한 번에 해결', k.ftfr.toFixed(1), '%', '목표 90% 이상', met[0], feelFtfr(k.ftfr)],
    ['재방문율', '같은 문제 재방문', k.revisitRate.toFixed(1), '%', '목표 15% 이하', met[1], feelRev(k.revisitRate)],
    ['MTTR', '평균 수리 시간', String(Math.round(k.mttr)), '분', '목표 120분 이하', met[2], feelMttr(k.mttr)]];
  const byTeam = {}; (k.teams || []).forEach(t => { byTeam[String(t.team).replace(/^FS\s+/, '')] = t; });
  const teams = TEAMS.map(t => { const x = byTeam[t]; if (!x) throw new Error('report-data 에 ' + t + ' 팀 KPI 가 없습니다'); return { team: t, lead: (leads || {})[t] || '', ftfr: x.ftfr, revisit: x.revisit, mttr: x.mttr }; });
  // 집계 기간·추출일
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const period = `${year}.${String(month).padStart(2, '0')}.01–${String(month).padStart(2, '0')}.${last}`;
  const af = ((meta.files || {}).activity || ''), dm = /(20\d{2})[_.-](\d{2})[_.-](\d{2})/.exec(af);
  const crm = dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : (meta.cut || '');
  const monthEnd = `${year}-${String(month).padStart(2, '0')}-${last}`;
  const draft = !crm || crm <= monthEnd;   // 그 달이 끝나기 전 자료면 확정 전
  const warn = [];
  if (installFromRows) warn.push('CRM 설치 표(installBlock.summary)가 없어 설치는 설치 일정 수로 셌습니다 — 설치 캘린더 파일이 그 달 것인지 확인하세요.');
  if (install == null) warn.push('설치 건수가 없습니다(installBlock — 설치 캘린더·Serial 파일이 필요). 0건으로 두지 않고 「-」로 표시합니다.');
  if (draft) warn.push(`CRM 추출일(${crm || '알 수 없음'})이 ${month}월 말일 이전이라 「확정 전」으로 표시합니다 — 월 마감 뒤 다시 만드세요.`);
  TEAMS.forEach(t => { if (!(leads || {})[t]) warn.push(t + ' 팀장 이름을 ROSTER 에서 찾지 못했습니다.'); });
  const missT = teams.filter(t => !(okFtfr(t.ftfr) && okRev(t.revisit) && okMttr(t.mttr))).map(t => t.team + ' ' + [!okFtfr(t.ftfr) && 'FTFR', !okRev(t.revisit) && '재방문율', !okMttr(t.mttr) && 'MTTR'].filter(Boolean).join('·'));
  return { year, month, key, period, crm, draft, total, streak, core, work, teams, missTeams: missT, warn };
}

/* ---------- 팀장 사진 자르기(흰 배경 스튜디오 사진, OpenCV 없이) ---------- */
function cropFace(buf, size) {
  const jpeg = require('jpeg-js');
  const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
  const W = img.width, H = img.height, D = img.data, S = 4, w = Math.floor(W / S), h = Math.floor(H / S);
  const px = (x, y, c) => D[(y * W + x) * 4 + c];
  const a = new Float32Array(w * h * 3);   // 1/4 크기(4×4 평균)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) s += px(x * S + dx, y * S + dy, c); a[(y * w + x) * 3 + c] = s / (S * S); }
  const bg = [0, 0, 0]; let nb = 0;
  for (let y = 0; y < Math.min(12, h); y++) for (let x = 0; x < Math.min(12, w); x++) { for (let c = 0; c < 3; c++) bg[c] += a[(y * w + x) * 3 + c]; nb++; }
  bg.forEach((v, c) => { bg[c] = v / nb; });
  const mask = new Uint8Array(w * h), widths = new Int32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; const d = Math.abs(a[i * 3] - bg[0]) + Math.abs(a[i * 3 + 1] - bg[1]) + Math.abs(a[i * 3 + 2] - bg[2]); if (d > 60) { mask[i] = 1; widths[y]++; } }
  let ytop = 0; while (ytop < h && widths[ytop] <= w * 0.02) ytop++;
  if (ytop >= h) throw new Error('사진에서 인물을 찾지 못했습니다(흰 배경 사진인지 확인)');
  const hw = Array.from(widths.slice(ytop, ytop + Math.max(1, Math.floor(h * 0.04)))).sort((p, q) => p - q), headw = hw[Math.floor(hw.length / 2)];
  let yshd = -1; for (let y = ytop; y < h; y++) if (widths[y] > headw * 2) { yshd = y; break; }
  if (yshd < 0) yshd = ytop + Math.floor(h * 0.25);
  const headh = Math.max(1, yshd - ytop);
  // 가로 중심 = 머리 행마다 「가장 긴 인물 구간」의 가운데, 그 중앙값 — 어깨가 기운 사진·가장자리 얼룩에 끌려가지 않게
  const mids = [];
  for (let y = ytop; y < yshd; y++) { let best = 0, bs = -1, run = 0;
    for (let x = 0; x <= w; x++) { if (x < w && mask[y * w + x]) run++; else { if (run > best) { best = run; bs = x - run; } run = 0; } }
    if (best > 0) mids.push(bs + best / 2); }
  mids.sort((p, q) => p - q);
  const cx = (mids.length ? mids[Math.floor(mids.length / 2)] : w / 2) * S;
  let side = Math.min(headh * 1.2 * S, W, H); const y0q = (ytop - headh * 0.08) * S;   // 사이니지 계수(게시물 1.62·0.16 보다 크게)
  const x0 = Math.round(Math.max(0, Math.min(W - side, cx - side / 2))), y0 = Math.round(Math.max(0, Math.min(H - side, y0q)));
  side = Math.floor(side);
  const N = size || 400, out = Buffer.alloc(N * N * 4), k = side / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {   // 넓이 평균으로 줄이기
    const sx0 = x0 + x * k, sy0 = y0 + y * k, sx1 = sx0 + k, sy1 = sy0 + k; const acc = [0, 0, 0]; let n = 0;
    for (let yy = Math.floor(sy0); yy < Math.ceil(sy1) && yy < H; yy++) for (let xx = Math.floor(sx0); xx < Math.ceil(sx1) && xx < W; xx++) { for (let c = 0; c < 3; c++) acc[c] += px(xx, yy, c); n++; }
    const o = (y * N + x) * 4; for (let c = 0; c < 3; c++) out[o + c] = n ? Math.round(acc[c] / n) : 255; out[o + 3] = 255; }
  return { jpg: jpeg.encode({ data: out, width: N, height: N }, 86).data, box: { x0, y0, side, W, H } };
}
function teamPhoto(dir, team, lead, tmp) {
  if (!dir) return null;
  for (const ext of ['.jpg', '.jpeg', '.JPG', '.png']) { const f = path.join(dir, team + ext); if (fs.existsSync(f)) return f; }   // 이미 자른 사진
  if (!lead) return null;
  const src = ['.jpg', '.jpeg', '.JPG'].map(e => path.join(dir, lead + e)).find(f => fs.existsSync(f));
  if (!src) return null;
  const r = cropFace(fs.readFileSync(src)), out = path.join(tmp, team + '.jpg');
  fs.writeFileSync(out, r.jpg); return out;
}

/* ---------- 그리기(2026-10 확정 양식, 좌표 그대로) ---------- */
async function render(B, opt) {
  const pptxgen = require('pptxgenjs');
  const W = 720, H = 1040, P = px => px / 96;
  const BLUE = '005BAC', CYAN = '00B9EF', LIGHT = 'EAF4FB', INK = '434343', SUB = '65717D', DARK = '1A2433', GOOD = '26782D', GOODBG = 'E6F5E8', MISS = '9FA0A0', MISST = '65717D', MISSBG = 'EEF1F4';
  const KR = 'Malgun Gothic', NUM = 'Arial';
  const pres = new pptxgen(); pres.defineLayout({ name: 'FSS', width: P(W), height: P(H) }); pres.layout = 'FSS';
  pres.author = 'Sysmex Korea FS Group'; pres.title = `${B.year}년 ${B.month}월 FS그룹 서비스 현황`;
  const s = pres.addSlide(); s.background = { color: 'FFFFFF' };
  const box = o => s.addShape(pres.ShapeType.rect, o);
  const pill = (x, y, w, h, fill) => s.addShape(pres.ShapeType.roundRect, { x: P(x), y: P(y), w: P(w), h: P(h), rectRadius: Math.min(0.5, h / 96 / 2), fill: { color: fill }, line: { type: 'none' } });
  const txt = (t, o) => s.addText(t, Object.assign({ isTextBox: true, margin: 0, fontFace: KR, color: INK }, o));
  const rich = (runs, o) => s.addText(runs, Object.assign({ isTextBox: true, margin: 0 }, o));
  /* 헤더 */
  txt(`${B.year}년 ${B.month}월`, { x: P(34), y: P(30), w: P(300), h: P(17), fontSize: 12.5, bold: true, color: CYAN });
  txt('FS그룹 서비스 현황', { x: P(34), y: P(48), w: P(400), h: P(36), fontSize: 26, bold: true, color: BLUE });
  s.addImage({ path: opt.logo, x: P(578), y: P(40), w: P(108), h: P(108 * 539 / 1772) });   // 로고 원본 비율
  if (B.draft) txt('확정 전 · 월 마감 뒤 다시 만듦', { x: P(476), y: P(80), w: P(210), h: P(13), fontSize: 8.5, bold: true, color: 'C8312E', align: 'right' });
  /* 1. 현장 서비스 건수 */
  box({ x: P(34), y: P(100), w: P(652), h: P(112), fill: { color: BLUE }, line: { type: 'none' } });
  rich([{ text: `${B.month}월 현장 서비스  `, options: { fontSize: 16, bold: true, color: 'CFE6F7', fontFace: KR } },
    { text: nf(B.total), options: { fontSize: 46, bold: true, color: 'FFFFFF', fontFace: NUM } },
    { text: '건', options: { fontSize: 20, bold: true, color: 'FFFFFF', fontFace: KR } }], { x: P(34), y: P(110), w: P(652), h: P(58), align: 'center', valign: 'middle' });
  txt('고객의 안정적인 검사 환경을 지원했습니다', { x: P(34), y: P(172), w: P(652), h: P(24), fontSize: 16, color: 'FFFFFF', align: 'center' });
  /* 2. 연속 달성 */
  box({ x: P(34), y: P(212), w: P(652), h: P(42), fill: { color: LIGHT }, line: { type: 'none' } });
  txt(B.streak, { x: P(34), y: P(220), w: P(652), h: P(26), fontSize: 18, bold: true, color: BLUE, align: 'center' });
  /* 3. 핵심 3지표 */
  const cw = 652 / 3;
  B.core.forEach(([ab, plain, v, u, tg, isOk, feel], i) => { const x = 34 + i * cw;
    rich([{ text: ab, options: { fontSize: 15, bold: true, color: DARK, fontFace: KR } }, { text: '  ' + plain, options: { fontSize: 11, color: SUB, fontFace: KR } }], { x: P(x), y: P(272), w: P(cw), h: P(20), align: 'center' });
    rich([{ text: v, options: { fontSize: 56, bold: true, color: isOk ? BLUE : MISS, fontFace: NUM } }, { text: u, options: { fontSize: 20, bold: true, color: isOk ? BLUE : MISS, fontFace: KR } }], { x: P(x), y: P(294), w: P(cw), h: P(68), align: 'center' });
    txt(feel, { x: P(x), y: P(364), w: P(cw), h: P(17), fontSize: 11, color: DARK, align: 'center' });
    const pw = 136; pill(x + cw / 2 - pw / 2, 386, pw, 22, isOk ? GOODBG : MISSBG);
    txt(`${tg} ${isOk ? '달성' : '미달'}`, { x: P(x + cw / 2 - pw / 2), y: P(390), w: P(pw), h: P(15), fontSize: 10, bold: true, color: isOk ? GOOD : MISST, align: 'center' });
  });
  /* 4. 고객을 찾아간 서비스 */
  txt('고객을 찾아간 서비스', { x: P(34), y: P(430), w: P(300), h: P(22), fontSize: 15, bold: true, color: BLUE });
  const ww = 652 / B.work.length;
  B.work.forEach(([l, v], i) => { const x = 34 + i * ww;
    rich([{ text: v == null ? '-' : nf(v), options: { fontSize: 32, bold: true, color: DARK, fontFace: NUM } }, { text: ' 건', options: { fontSize: 13, color: SUB, fontFace: KR } }], { x: P(x), y: P(460), w: P(ww), h: P(42), align: 'center' });
    txt(l, { x: P(x), y: P(503), w: P(ww), h: P(16), fontSize: 12, color: SUB, align: 'center' });
  });
  /* 5. 지역별 — 팀장 사진 크게, 지표 세로 */
  txt('지역별 고객 서비스', { x: P(34), y: P(534), w: P(300), h: P(22), fontSize: 15, bold: true, color: BLUE });
  const CY = 564, CH = 362;
  const TC = { WEST: { band: '00B8EE', bg: 'E8F7FD', fg: '007DA1' }, EAST: { band: '005BAC', bg: 'EAF2FB', fg: '005BAC' }, CENTRAL: { band: 'E69E0B', bg: 'FDF5E6', fg: 'B37A08' }, SOUTH: { band: '3FBA46', bg: 'ECF8ED', fg: '2E8A34' } };
  const MET = [['FTFR', 'ftfr', '%', okFtfr], ['재방문율', 'revisit', '%', okRev], ['MTTR', 'mttr', '분', okMttr]];
  B.teams.forEach((t, i) => { const x = 34 + i * 165, w = 157, c = TC[t.team];
    box({ x: P(x), y: P(CY), w: P(w), h: P(CH), fill: { color: c.bg }, line: { type: 'none' } });
    box({ x: P(x), y: P(CY), w: P(w), h: P(6), fill: { color: c.band }, line: { type: 'none' } });
    s.addShape(pres.ShapeType.ellipse, { x: P(x + w / 2 - 45), y: P(CY + 14), w: P(90), h: P(90), fill: { color: 'FFFFFF' }, line: { color: c.band, width: 2 } });
    const ph = (opt.photos || {})[t.team];
    if (ph) s.addImage({ path: ph, x: P(x + w / 2 - 42), y: P(CY + 17), w: P(84), h: P(84), rounding: true });
    txt(t.team, { x: P(x), y: P(CY + 110), w: P(w), h: P(22), fontSize: 17, bold: true, color: c.fg, align: 'center' });
    txt(AREA[t.team], { x: P(x), y: P(CY + 132), w: P(w), h: P(15), fontSize: 10.5, bold: true, color: DARK, align: 'center' });
    if (t.lead) txt(t.lead + ' 팀장', { x: P(x), y: P(CY + 148), w: P(w), h: P(15), fontSize: 11, color: SUB, align: 'center' });
    MET.forEach(([k, f, u, okf], j) => { const y = CY + 172 + j * 62, v = t[f], g = okf(v);
      txt(k, { x: P(x), y: P(y), w: P(w), h: P(13), fontSize: 9.5, color: SUB, align: 'center' });
      rich([{ text: u === '%' ? v.toFixed(1) : String(Math.round(v)), options: { fontSize: 22, bold: true, color: g ? DARK : MISS, fontFace: NUM } }, { text: u, options: { fontSize: 10, color: SUB, fontFace: KR } }], { x: P(x), y: P(y + 13), w: P(w), h: P(28), align: 'center' });
      const pw = 46; pill(x + w / 2 - pw / 2, y + 42, pw, 19, 'FFFFFF');   // 칩은 흰 바탕(팀 색 카드 위에서 묻히지 않게)
      txt(g ? '달성' : '미달', { x: P(x + w / 2 - pw / 2), y: P(y + 45), w: P(pw), h: P(13), fontSize: 9.5, bold: true, color: g ? GOOD : MISST, align: 'center' });
    });
  });
  /* 6. 마무리 */
  txt('고객이 검사를 멈추지 않도록, Sysmex 서비스가 함께합니다', { x: P(34), y: P(948), w: P(652), h: P(22), fontSize: 14, bold: true, color: BLUE, align: 'center' });
  txt('FTFR 한 번의 방문으로 해결한 비율 · 재방문율 2주 안에 같은 장비를 다시 찾은 비율 · MTTR 평균 수리 시간', { x: P(34), y: P(978), w: P(652), h: P(13), fontSize: 8.5, color: SUB, align: 'center' });
  txt(`집계 ${B.period} · CRM ${B.crm} 추출 · 담당자·참석 엔지니어 기준 건수(취소·온라인 점검 제외) · 문의 FSS Team`, { x: P(34), y: P(1014), w: P(652), h: P(13), fontSize: 8, color: MISS, align: 'center' });
  await pres.writeFile({ fileName: opt.out });
  return opt.out;
}

/* PNG 해상도 — 2026-12-03 사용자 요청으로 300 → 600dpi(4500×6500). 사진은 원본(534×800)이 작아 400px 로 자른 그대로 */
const DPI = 600;
function toPng(pptx, outDir, dpi) {
  const has = c => { try { cp.execFileSync('which', [c], { stdio: 'ignore' }); return true; } catch (e) { return false; } };
  if (!has('soffice') || !has('pdftoppm')) return { skipped: 'LibreOffice(soffice)·pdftoppm 이 없어 PNG 는 건너뜀 — PowerPoint 에서 「파일 › 내보내기 › PNG」로도 됩니다' };
  // 맑은 고딕이 없는 곳(리눅스·Colab)에서는 나눔고딕으로 그린다 — 다른 한글 글꼴로 바뀌면 글자 폭이 넓어 줄이 넘친다(fonts-nanum 필요)
  const env = Object.assign({}, process.env);
  if (has('fc-list') && /NanumGothic/.test(cp.execFileSync('fc-list', [':lang=ko', 'family']).toString())) {
    const conf = path.join(os.tmpdir(), 'kpiboard-fonts.conf');
    fs.writeFileSync(conf, '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include>' +
      '<alias binding="same"><family>Malgun Gothic</family><prefer><family>NanumGothic</family></prefer></alias>' +
      '<alias binding="same"><family>맑은 고딕</family><prefer><family>NanumGothic</family></prefer></alias></fontconfig>');
    env.FONTCONFIG_FILE = conf;
  }
  cp.execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', outDir, pptx], { stdio: 'ignore', timeout: 180000, env });
  const pdf = pptx.replace(/\.pptx$/, '.pdf'), stem = pptx.replace(/\.pptx$/, '');
  cp.execFileSync('pdftoppm', ['-png', '-r', String(dpi || DPI), '-singlefile', pdf, stem]);
  cp.execFileSync('pdftoppm', ['-jpeg', '-r', '110', '-singlefile', pdf, stem + '_preview']);
  return { pdf, png: stem + '.png', preview: stem + '_preview.jpg' };
}

function args(argv) { const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } } return o; }
async function main() {
  const o = args(process.argv.slice(2));
  if (!o.json || o.help) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*\*?|^ \* ?/gm, '')); process.exit(o.json ? 0 : 1); }
  const rd = JSON.parse(fs.readFileSync(o.json, 'utf8'));
  const B = buildBoardData(rd, rosterLeads(o.roster));
  const outDir = path.resolve(o.out || path.join(__dirname, 'out')); fs.mkdirSync(outDir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kpiboard-'));
  const photos = {}, noPhoto = [];
  for (const t of B.teams) { let f = null; try { f = teamPhoto(o.photos, t.team, t.lead, tmp); } catch (e) { B.warn.push(t.team + ' 사진을 자르지 못했습니다: ' + e.message); } if (f) photos[t.team] = f; else noPhoto.push(t.team); }
  if (noPhoto.length) B.warn.push('사진 없음: ' + noPhoto.join('·') + (o.photos ? ' (폴더에 「<팀장 이름>.jpg」 또는 「<팀>.jpg」가 없음)' : ' (--photos 로 사진 폴더를 주세요)'));
  const out = path.join(outDir, `kpi_board_${B.year}${String(B.month).padStart(2, '0')}.pptx`);
  await render(B, { out, logo: o.logo || path.join(__dirname, 'assets', 'sysmex_logo_mono_blue.png'), photos });
  console.log(`사이니지: ${out}`);
  console.log(`  ${B.month}월 현장 서비스 ${nf(B.total)}건 (${B.work.map(w => w[0] + ' ' + (w[1] == null ? '-' : nf(w[1]))).join(' · ')})`);
  console.log(`  ${B.streak} · FTFR ${B.core[0][2]}% · 재방문율 ${B.core[1][2]}% · MTTR ${B.core[2][2]}분`);
  if (B.missTeams.length) console.log(`  미달 팀: ${B.missTeams.join(', ')} — 게시 전에 그 팀장에게 미리 공유하세요`);
  if (Object.keys(photos).length) console.log('  사진을 자른 결과(얼굴이 원 가운데·이름과 맞는지)를 미리보기로 꼭 확인하세요');
  B.warn.forEach(w => console.log('⚠ ' + w));
  if (o.png) { const dpi = Math.min(1200, Math.max(150, +o.dpi || DPI)), r = toPng(out, outDir, dpi); console.log(r.skipped ? '  ' + r.skipped : `  PNG ${dpi}dpi(${Math.round(7.5 * dpi)}×${Math.round(1040 / 96 * dpi)}): ${r.png}\n  미리보기: ${r.preview}`); }
}

module.exports = { buildBoardData, rosterLeads, cropFace, feelFtfr, feelRev, feelMttr, render };
if (require.main === module) main().catch(e => { console.error('사이니지 만들기 실패: ' + (e && e.message || e)); process.exit(1); });
