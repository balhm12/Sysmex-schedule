/* 사이니지 「FS그룹 서비스 현황」 자동 생성(fsg-report/kpi-board.js, 2026-12-03) — 합성 숫자·합성 사진으로만 확인 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const root = path.join(__dirname, '..');
const KB = require(path.join(root, 'fsg-report', 'kpi-board.js'));
const jpeg = require('jpeg-js');

/* 합성 report-data — 엔진이 내는 필드 이름 그대로 */
const team = (t, f, r, m) => ({ team: 'FS ' + t, ftfr: f, revisit: r, mttr: m });
const mon = (label, f, r, m) => ({ label, kpi: { period: label, ftfr: f, revisitRate: r, mttr: m } });
function rd(over) {
  const d = {
    meta: { period: { key: '2026-11', months: ['2026-11'] }, cut: '2026-12-02', files: { activity: '2. 모든 약속_활동 2026_12_02 AM 8-00-00.xlsx' } },
    kpi: { period: '2026-11', ftfr: 91.46, revisitRate: 10.62, mttr: 104.4, repairCount: 700, pmCount: 1200,
      teams: [team('EAST', 92, 9, 110), team('WEST', 95, 11, 90), team('SOUTH', 93, 10, 125), team('CENTRAL', 88, 12, 95)] },
    kpiTrend: [mon('2026-07', 89, 10, 110), mon('2026-08', 92, 10, 118), mon('2026-09', 95, 9, 117), mon('2026-10', 92, 10, 106), mon('2026-11', 91.46, 10.62, 104.4)],
    installBlock: { detail: { rows: Array.from({ length: 30 }, (_, i) => ({ gubun: i % 3 ? '설치' : '이전설치' })) } },
    repairDrivers: { calCompare: { evalMonthRows: [['2026-10', 9], ['2026-11', 7]] } },
    caseAnalysis: { calTeams: { total: 100 } } };
  return Object.assign(d, over || {});
}
const LEADS = { WEST: '팀장가', EAST: '팀장나', CENTRAL: '팀장다', SOUTH: '팀장라' };

/* 1) 숫자 옮기기 */
const B = KB.buildBoardData(rd(), LEADS);
assert.strictEqual(B.total, 1200 + 700 + 30 + 107, '현장 서비스 = 정기 점검 + 고장 수리 + 설치 + 평가·Calibration');
assert.deepStrictEqual(B.work.map(w => w[0]), ['정기 점검', '고장 수리', '설치', '평가·Calibration'], '업무 순서 고정');
assert.deepStrictEqual(B.teams.map(t => t.team), ['WEST', 'EAST', 'CENTRAL', 'SOUTH'], '팀 순서 고정');
assert.strictEqual(B.teams[0].lead, '팀장가');
assert.strictEqual(B.streak, '4개월 연속 품질 목표 3가지 모두 달성', '7월(FTFR 89)에서 끊김 → 8~11월 4개월');
assert.deepStrictEqual(B.core.map(c => c[2]), ['91.5', '10.6', '104']);
assert.strictEqual(B.core[0][6], '100건 중 91건은 한 번에');
assert.strictEqual(B.core[1][6], '100건 중 89건은 재방문 없음');
assert.strictEqual(B.core[2][6], '평균 1시간 44분 만에 정상화');
assert.strictEqual(KB.feelMttr(45), '평균 45분 만에 정상화'); assert.strictEqual(KB.feelMttr(120), '평균 2시간 만에 정상화');
assert.deepStrictEqual(B.missTeams, ['CENTRAL FTFR', 'SOUTH MTTR'], '미달 팀(게시 전 팀장 공유용)');
assert.strictEqual(B.period, '2026.11.01–11.30'); assert.strictEqual(B.crm, '2026-12-02'); assert.strictEqual(B.draft, false);
/* 목표를 놓친 달 → 연속 대신 그 달 달성 수 */
{ const x = rd(); x.kpi.mttr = 130; x.kpiTrend[4].kpi.mttr = 130; const b = KB.buildBoardData(x, LEADS);
  assert.strictEqual(b.streak, '품질 목표 3가지 중 2가지 달성'); assert.strictEqual(b.core[2][5], false); }
/* 월 마감 전 자료 → 「확정 전」, 설치 자료 없음 → 「-」 + 경고 */
{ const x = rd({ installBlock: null }); x.meta.files.activity = '2. 모든 약속_활동 2026_11_20.xlsx'; const b = KB.buildBoardData(x, LEADS);
  assert.strictEqual(b.draft, true); assert.strictEqual(b.work[2][1], null); assert.ok(b.warn.some(w => /설치 건수/.test(w)) && b.warn.some(w => /확정 전/.test(w))); }
assert.throws(() => KB.buildBoardData(rd({ meta: { period: { key: '2026-10~2026-12' } } }), LEADS), /한 달 단위/);
/* 설치 = CRM 설치 표 「전체 · 합계」 기관 수(2026-12-03 결정). 표가 없을 때만 일정 수 + 경고 */
{ const x = rd(); x.installBlock.summary = { head: ['팀', '구분', '기관 수', '장비 합계'], mat: [['FS EAST', '소계', 6, 7], ['전체', '신규', 20, 39], ['전체', '이전설치', 2, 2], ['전체', '합계', 22, 41]] };
  const b = KB.buildBoardData(x, LEADS); assert.strictEqual(b.work[2][1], 22, 'CRM 설치 기관 수(일정 30건이 아니라)'); assert.strictEqual(b.total, 1200 + 700 + 22 + 107);
  assert.ok(!b.warn.some(w => /일정 수로/.test(w)), '표가 있으면 경고 없음'); }
assert.ok(B.warn.some(w => /설치 일정 수로 셌습니다/.test(w)), '표가 없으면 일정 수로 세고 알린다');
/* 팀장 이름은 KPI 명단(ROSTER)의 「팀장」 */
{ const L = KB.rosterLeads(); assert.deepStrictEqual(Object.keys(L).sort(), ['CENTRAL', 'EAST', 'SOUTH', 'WEST']); }

/* 2) 사진 자르기 — 흰 배경, 머리는 가운데보다 오른쪽(x=320), 가장자리에 얼룩 줄 */
{ const W = 534, H = 800, data = Buffer.alloc(W * H * 4, 245);
  const put = (x, y, v) => { const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const head = (x - 320) ** 2 / 55 ** 2 + (y - 190) ** 2 / 70 ** 2 <= 1, body = y > 270 && Math.abs(x - 300) < 170 - Math.max(0, 300 - y) * 0;
    if (head || body) put(x, y, 60); }
  for (let y = 100; y < 400; y++) for (let x = 0; x < 6; x++) put(x, y, 150);   // 왼쪽 가장자리 얼룩
  const src = jpeg.encode({ data, width: W, height: H }, 90).data;
  const r = KB.cropFace(src), b = r.box, cx = b.x0 + b.side / 2;
  assert.ok(Math.abs(cx - 320) < 25, '가로 중심이 머리에 맞아야 함(얼룩·어깨에 끌려가지 않게): ' + cx);
  assert.ok(b.y0 <= 120 && b.y0 + b.side >= 260, '머리 전체가 들어가야 함: ' + JSON.stringify(b));
  const out = jpeg.decode(r.jpg); assert.ok(out.width === 400 && out.height === 400, '400×400 으로 줄임'); }

/* 3) PPTX 만들기(합성 숫자, 사진 없이) */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-test-')), out = path.join(dir, 'kpi_board_test.pptx');
  await KB.render(B, { out, logo: path.join(root, 'fsg-report', 'assets', 'sysmex_logo_mono_blue.png'), photos: {} });
  const buf = fs.readFileSync(out); assert.ok(buf.length > 20000 && buf.slice(0, 2).toString() === 'PK', 'PPTX(zip) 파일');
  const s = buf.toString('latin1'); assert.ok(/ppt\/slides\/slide1\.xml/.test(s), '슬라이드 1장');
  /* Colab 노트북이 사이니지를 만들고 같은 폴더에 올린다 */
  const nb = JSON.parse(fs.readFileSync(path.join(root, 'fsg-report', 'colab_report.ipynb'), 'utf8'));
  const cell = nb.cells.map(c => Array.isArray(c.source) ? c.source.join('') : c.source).find(t => /4-1\) 사이니지/.test(t));
  assert.ok(cell && /kpi-board\.js --json/.test(cell) && /FSG 인물사진/.test(cell) && /upload\(f, 'image\/png'\)/.test(cell), 'Colab 4-1 칸');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('test_kpi_board: 통과 (숫자 옮기기·연속 달성·미달 팀·확정 전·사진 자르기·PPTX·Colab 칸)');
})().catch(e => { console.error(e); process.exit(1); });
