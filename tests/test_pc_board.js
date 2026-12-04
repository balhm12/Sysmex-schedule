/* PC 「FSG 대시보드 올리기」가 사이니지도 만들어 Drive 로 올린다(2026-12-03)
   ① push-dashboard.ps1 의 흐름(정적 확인 — 리눅스에는 PowerShell·PowerPoint 가 없다)
   ② 만족도 Apps Script 업로드 입구 uploadCore_ 가 사이니지 파일을 받고, 다른 이름은 계속 막는다(가짜 Drive 로 실제 실행) */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert');
const root = path.join(__dirname, '..');

/* ① PC 스크립트 */
const ps = fs.readFileSync(path.join(root, 'fsg-report', 'windows', 'push-dashboard.ps1'), 'utf8');
assert.ok(/\[switch\]\$NoBoard/.test(ps), '-NoBoard 로 끌 수 있어야 함');
const iRep = ps.indexOf("'fsg-report/report-data.js'"), iBoard = ps.indexOf("'fsg-report/kpi-board.js', '--json', (Join-Path $outDir \"report-data_$per.json\"), '--out', $outDir");
assert.ok(iRep > 0 && iBoard > iRep, '보고 데이터를 만든 뒤 같은 json 으로 사이니지를 만든다');
assert.ok(ps.indexOf('if (-not $NoBoard)') > iRep && ps.indexOf('if (-not $NoBoard)') < iBoard, '보고 데이터가 성공했을 때만');
assert.ok(/try \{ \$pres\.Slides\.Item\(1\)\.Export\(\$png, 'PNG', 4500, 6500\) \}/.test(ps) && /Export\(\$png, 'PNG', 2250, 3250\)/.test(ps), 'PNG 는 PowerPoint 로 600dpi(4500×6500), 안 되면 300dpi');
assert.ok(/\$wasOpen = \$app\.Presentations\.Count -gt 0/.test(ps) && /if \(-not \$wasOpen\) \{ \$app\.Quit\(\) \}/.test(ps), '사용자가 열어 둔 PowerPoint 를 닫지 않는다');
/* #144 전에 설치한 PC 는 pptxgenjs·jpeg-js 가 없다 → 처음 한 번 npm install. npm 출력이 함수 결과에 섞이면 판정이 틀어진다 */
assert.ok(/function Ensure-BoardModules/.test(ps) && /node_modules\\pptxgenjs/.test(ps) && /node_modules\\jpeg-js/.test(ps), '부품 확인');
assert.ok(/& \$npm install [^\r\n]*\| Out-Host/.test(ps), 'npm 출력은 Out-Host 로');
assert.ok(ps.indexOf('-not (Ensure-BoardModules)') < iBoard, '부품 확인 뒤에 만든다');
assert.ok(/'FSG 인물사진'/.test(ps) && /'내 드라이브', 'My Drive'/.test(ps), '사진 폴더: 설정 → CRM 폴더 → Google Drive(PC용)');
assert.ok(/if \(\$isNew -and -not \$NoOpen\)/.test(ps), '그 달 처음 만들 때만 열어 본다');
/* 사이니지는 따로 올린다 — 받는 쪽을 새 버전으로 배포하기 전이어도 CRM·보고 데이터 올리기 결과($driveDone)에 영향이 없게 */
const iMainUp = ps.indexOf('if ($LASTEXITCODE -eq 0) { $driveDone = $true }'), iBoardUp = ps.indexOf('foreach ($f in $boardFiles)');
assert.ok(iMainUp > 0 && iBoardUp > iMainUp, '사이니지 올리기는 본 올리기 뒤에 따로');
assert.ok(!/\$driveDone = \$false/.test(ps.slice(iBoardUp)), '사이니지 올리기 실패가 driveDone 을 바꾸지 않는다');
/* 원래 줄바꿈(CRLF)·BOM 유지 — Windows PowerShell 5.1 은 BOM 없는 UTF-8 한글을 깨뜨린다 */
const raw = fs.readFileSync(path.join(root, 'fsg-report', 'windows', 'push-dashboard.ps1'));
assert.ok(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, 'BOM 이 있어야 함');
assert.ok(!/[^\r]\n/.test(raw.toString('utf8')), '줄바꿈은 CRLF');

/* ② Apps Script 업로드 입구 */
const gs = fs.readFileSync(path.join(root, 'apps-script', 'survey_analysis.gs'), 'utf8');
const grab = n => { const a = gs.indexOf('\nfunction ' + n + '('); assert.ok(a >= 0, n); const b = gs.indexOf('\nfunction ', a + 1); return gs.slice(a, b); };
const upConst = gs.slice(gs.indexOf('const UPLOAD_ = {'), gs.indexOf('\nfunction uploadTokenEq_('));
const TOKEN = 'x'.repeat(40), saved = [];
const env = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'UPLOAD_TOKEN' ? TOKEN : null), setProperty() {} }) },
  Utilities: { sleep() {}, base64Decode: b => Array.from(Buffer.from(b, 'base64')).map(v => (v > 127 ? v - 256 : v)),
    DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (_, bytes) => Array.from(crypto.createHash('sha256').update(Buffer.from(bytes.map(v => v & 255))).digest()).map(v => (v > 127 ? v - 256 : v)),
    newBlob: (bytes, mime, name) => ({ bytes, mime, name }) },
};
const folder = where => ({ getFilesByName: () => ({ hasNext: () => false }), createFile: blob => { saved.push({ where, name: blob.name, mime: blob.mime }); return { getId: () => 'id', setDescription() {} }; } });
const core = new Function('PropertiesService', 'Utilities', 'mkFolder', [upConst, grab('uploadTokenEq_'), grab('uploadHex_'), grab('uploadCore_'),
  'function uploadReportFolder_(p) { return mkFolder("보고/" + p); }', 'function crmFindFolder_() { return { folder: mkFolder("CRM_원본") }; }',
  'function crmNowStr_() { return "now"; }', 'function uploadScheduleRefresh_() { return "scheduled"; }', 'return uploadCore_;'].join('\n'))(env.PropertiesService, env.Utilities, folder);
const send = (name, body) => { const b = Buffer.from(body || 'abc'); return core({ token: TOKEN, name, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex'), b64: b.toString('base64') }); };

let r = send('kpi_board_202611.pptx'); assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual(saved.pop(), { where: '보고/2026-11', name: 'kpi_board_202611.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
r = send('kpi_board_202611.png'); assert.ok(r.ok); assert.deepStrictEqual(saved.pop(), { where: '보고/2026-11', name: 'kpi_board_202611.png', mime: 'image/png' });
r = send('report-data_2026-11.json'); assert.ok(r.ok); assert.deepStrictEqual(saved.pop(), { where: '보고/2026-11', name: 'report-data_2026-11.json', mime: 'application/json' });
r = send('검산_2026-11.xlsx'); assert.ok(r.ok); assert.strictEqual(saved.pop().where, '보고/2026-11');
r = send('2. 모든 약속_활동 2026_12_02.xlsx'); assert.ok(r.ok && r.refresh === 'scheduled'); assert.strictEqual(saved.pop().where, 'CRM_원본');
/* 막아야 하는 이름 — 미리보기·PDF·다른 형식·경로 끼워 넣기 */
for (const bad of ['kpi_board_202611_preview.jpg', 'kpi_board_202611.pdf', 'kpi_board_2026-11.pptx', 'kpi_board_202611.pptx.exe', '../kpi_board_202611.png', 'x.png'])
  assert.ok(!send(bad).ok, '막아야 함: ' + bad);
assert.strictEqual(saved.length, 0, '막은 파일은 저장하지 않음');
assert.ok(!core({ token: 'y'.repeat(40), name: 'kpi_board_202611.png', size: 3, sha256: '', b64: 'YWJj' }).ok, '토큰이 틀리면 거부');
console.log('test_pc_board: 통과 (PC 사이니지 흐름·업로드 입구 허용/거부)');
