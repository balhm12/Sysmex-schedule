#!/usr/bin/env node
/* FSG KPI 대시보드(fsg-kpi.html)에 CRM 데이터 올리기 — 브라우저 「CRM 데이터 올리기」(?admin)와 같은 포맷·같은 암호화.
 * 활동 → act(열 사전 압축 encodeAct) · 자산대장 '사용' 장비 → ser(encodeSer) · meta(actSrc·actRows·serSrc·updatedAt·check)
 * gzip → PBKDF2(200,000회)+AES-GCM(접근 코드) → Firebase RTDB <FIREBASE_URL>/kpi-dashboard/{act,ser,meta}. 올리기 전 기존 데이터를 backups/날짜/ 에 복사(30일 보관).
 * 올린 뒤 「직원용 자료」(이름 없는 사본, kpi-dashboard/staff/{data,meta})도 같이 갱신한다 — 일반 직원 화면이 쓰는 자료(staff-core.js, 대시보드와 같은 방법).
 *
 *   node fsg-report/push-dashboard.js --dir "CRM_원본"            (활동 필수 · Serial 있으면 함께)
 *   환경변수  FSG_KPI_CODE(접근 코드)  FSG_ADMIN_EMAIL / FSG_ADMIN_PW(관리자 계정)  — 어디에도 기록하지 않는다
 *   --activity / --serial 파일 직접 지정 · --token 관리자 idToken 직접(로그인 생략) · --dry-run 올리지 않고 포맷만 만들어 --out 에 저장
 *   --firebase-url / --api-key / --data-path  기본값은 fsg-kpi.html 안의 상수(대시보드와 항상 같게)
 *   환경변수 FSG_FB_SERVER_KEY 가 있으면 키는 그것(서버용 키 — 화면용 키에 리퍼러 제한을 건 뒤에 필요, server-key.js)
 *   --force-code  기존 데이터의 접근 코드와 달라도 올린다(팀장들이 새 코드를 입력해야 함)
 *   --no-staff    직원용 자료를 갱신하지 않는다(기본은 갱신)
 *   --allow-older 대시보드에 이미 올라간 활동 파일보다 오래된 파일도 올린다(기본은 막는다 — 여러 PC를 번갈아 쓸 때 예전 다운로드 파일로 덮어쓰는 사고 방지).
 *                 자산대장(Serial)이 대시보드의 것보다 오래되면 활동만 올리고 자산대장은 건너뛴다(--allow-older 면 함께 올림)
 *   회사 보안 프로그램이 HTTPS를 검사하는 PC: Windows 인증서 저장소의 회사 인증서를 자동으로 믿는다(Node 22.19 이상) */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./lib/read-crm');
const SC = require('./staff-core');   // 직원용 자료 만들기 — fsg-kpi.html 에서 글자 그대로 떼어 낸 사본
/* 회사 보안 프로그램(HTTPS 검사)이 쓰는 인증서는 Windows 저장소에만 있고 Node 기본 목록에는 없다 → 시스템 인증서를 더해 준다. 지원 안 하는 Node 면 false. */
function trustSystemCerts() {
  try { const tls = require('tls'); if (typeof tls.getCACertificates !== 'function' || typeof tls.setDefaultCACertificates !== 'function') return false;
    const sys = tls.getCACertificates('system'); if (!sys.length) return false; tls.setDefaultCACertificates(tls.getCACertificates('default').concat(sys)); return true; } catch (e) { return false; }
}
/* fetch 실패는 e.message 가 늘 "fetch failed" 뿐이라 원인(e.cause)을 풀어서 보여 준다 */
function explainError(e) {
  const msg = (e && e.message) || String(e), c = e && e.cause; if (!c) return msg;
  const code = c.code || '', why = c.message || '';
  if (/CERT|SELF_SIGNED|ISSUER|LEAF_SIGNATURE/.test(code)) {
    const v = process.versions.node.split('.').map(Number), canTrust = v[0] > 22 || (v[0] === 22 && v[1] >= 19);
    return msg + ' — 인증서를 믿을 수 없습니다(' + code + '). 회사 보안 프로그램이 HTTPS를 검사하는 환경으로 보입니다.' + (canTrust ? ' 이 PC의 인증서 저장소에 회사 인증서가 없는지 IT 담당에 확인하세요.' : ' Node ' + process.versions.node + ' 는 Windows 인증서 저장소를 쓰지 못합니다 — Node 를 22.19 이상으로 올리세요(README 「Node 업데이트」).');
  }
  return msg + (code || why ? ' — ' + [code, why].filter(Boolean).join(' ') : '');
}
const subtle = require('crypto').webcrypto.subtle, rnd = n => require('crypto').webcrypto.getRandomValues(new Uint8Array(n));

function args(argv) { const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } } return o; }
function dashConst(name, fallback) {
  try { const html = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8'); const m = html.match(new RegExp("const " + name + "\\s*=\\s*'([^']*)'")); if (m) return m[1]; } catch (e) { /* 없으면 기본값 */ }
  return fallback;
}
/* --- fsg-kpi.html 과 같은 인코딩·암호화 (encodeAct · encodeSer · seal) --- */
function encodeAct(recs, src) {
  const keys = ['st', 'ft', 'own', 'att', 'err', 'acct', 'sn', 'prod', 'purp', 'subj'], d = {}, c = {}, idx = {};
  keys.forEach(k => { d[k] = []; c[k] = new Array(recs.length); idx[k] = new Map(); });
  const t = new Array(recs.length), e = new Array(recs.length), cr = new Array(recs.length); let hasCr = false;
  recs.forEach((r, i) => { const T = r.t0 !== undefined ? r.t0 : r.t, Ee = r.e0 !== undefined ? r.e0 : r.e;
    t[i] = T == null ? -1 : Math.round(T / 60000); e[i] = Ee == null ? -1 : Math.round(Ee / 60000); cr[i] = r.c == null ? -1 : Math.round(r.c / 60000); if (r.c != null) hasCr = true;
    keys.forEach(k => { const v = r[k] || ''; let j = idx[k].get(v); if (j === undefined) { j = d[k].length; d[k].push(v); idx[k].set(v, j); } c[k][i] = j; }); });
  const o = { v: 1, n: recs.length, t, e, d, c, src }; if (hasCr) o.cr = cr; return o;
}
// v3: 4번째 칸 = 설치일자(1970-01-01부터의 일수, 없으면 null). 대시보드 decodeSer 는 v2(3칸)도 읽는다
function encodeSer(list) { return { v: 3, used: list.map(s => [s.acct, s.sn, s.model || '', s.install == null ? null : Math.floor(s.install / 86400000)]) }; }
const b64 = u8 => Buffer.from(u8).toString('base64'), unb64 = s => new Uint8Array(Buffer.from(s, 'base64'));
async function streamThrough(u8, ts) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ts)).arrayBuffer()); }
async function deriveKey(code, salt) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(obj, code) {
  const salt = rnd(16), iv = rnd(12);
  const z = await streamThrough(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(code, salt), z));
  return { v: 1, salt: b64(salt), iv: b64(iv), data: b64(ct) };
}
async function open_(rec, code) {
  const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, await deriveKey(code, unb64(rec.salt)), unb64(rec.data)));
  return JSON.parse(new TextDecoder().decode(await streamThrough(pt, new DecompressionStream('gzip'))));
}
async function codeOk(code, meta) { if (!meta || !meta.check) return true; try { return (await open_(meta.check, code)) === 'FSG-KPI'; } catch (e) { return false; } }
const nowStr = () => { const d = new Date(Date.now() + 9 * 3600000); return d.toISOString().slice(0, 16).replace('T', ' '); };   // 한국 시각(대시보드는 관리자 PC 시각)

/* --- 직원용 자료(이름 없는 사본) — 대시보드 staffSync 와 같은 일 ---
   명단·사무소·신입은 fsg-kpi.html 의 상수를 그대로 읽는다(report-data.js 와 같은 방식). */
function dashRoster() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8'), grab = re => { const m = src.match(re); return m ? m[1] : null; };
  const ro = grab(/const ROSTER = (\[[\s\S]*?\]\]);/), office = grab(/const OFFICE = (\{[\s\S]*?\});/), nb = grab(/const NEWBIE=(\[[^\]]*\]);/);
  const units = grab(/const PROD_UNITS = (\[[^\]]*\]);/), groups = grab(/const PROD_GROUPS = (\{[^;]*\});/), gh = grab(/const GRADE_HIST=(\[[\s\S]*?\]\]);/), lf = grab(/^const LEFT=(\{[^}\n]*\});/m);
  if (!ro) throw new Error('fsg-kpi.html 에서 ROSTER 상수를 찾지 못했습니다');
  return { roster: JSON.parse(ro), office: office ? eval('(' + office + ')') : {}, newbie: nb ? eval(nb) : [],
    units: units ? eval(units) : null, groups: groups ? eval('(' + groups + ')') : {}, gradeHist: gh ? eval('(' + gh + ')') : [], left: lf ? eval('(' + lf + ')') : {} };
}
/* 올린 포맷(encodeAct)을 다시 행으로 — 대시보드 decodeEmbed 와 같은 값(S/N 정리 snOf 는 대시보드가 읽을 때 한다) */
function rowsOfAct(E) {
  const out = new Array(E.n), c = E.c, d = E.d, g = (k, i) => (d[k] && c[k] ? d[k][c[k][i]] : '') || '';
  for (let i = 0; i < E.n; i++) out[i] = { st: g('st', i), t: E.t[i] < 0 ? null : E.t[i] * 60000, e: E.e[i] < 0 ? null : E.e[i] * 60000, own: g('own', i), err: g('err', i), acct: g('acct', i), sn: g('sn', i), prod: g('prod', i), purp: g('purp', i), subj: g('subj', i), ft: g('ft', i), att: g('att', i), c: E.cr && E.cr[i] >= 0 ? E.cr[i] * 60000 : null };
  return out;
}
/* 대시보드가 저장한 가중치(kpi-dashboard/weights) → buildProdData 의 opt.weights 모양(시작월 순) — 대시보드 WGT_LIST 와 같다 */
function weightList(w) { const it = (w && w.items) || {}; return Object.keys(it).sort().map(k => ({ from: k, score: it[k].score || {}, grade: it[k].grade || {} })); }
async function buildStaff(o) {
  const raw = SC.fixTz(rowsOfAct(o.actPayload));
  /* 팀·사무소별 가중 업무량 합계(사람별 값 없음) — 대시보드와 같은 buildProdData·같은 가중치·같은 추출일 기준. 못 만들면 직원 화면에서 그 열만 빠진다 */
  let score = null;
  if (o.units) try { const cut = SC.staffCutOf(o.actPayload.src || '', o.made).t, off = o.office || {};
    score = await SC.staffScore({ raw: raw.filter(r => r.t == null || r.t < cut), roster: o.roster.map(r => [r[0], off[r[0]] ? r[1] + ' ' + off[r[0]] : r[1], r[2]]), units: o.units, groups: o.groups || {},
      exclAvg: o.roster.filter(r => r[2] === '팀장' || (o.newbie || []).includes(r[0])).map(r => r[0]), gradeHist: o.gradeHist || [], left: o.left || {}, weights: weightList(o.weights), buildProdData: require('./kpi-core').buildProdData, rev: (o.weights && o.weights.rev) || '' });
  } catch (e) { console.warn('  (가중 업무량 합계는 직원용 자료에 넣지 못함: ' + e.message + ')'); }
  const B = SC.staffBundle({ raw, roster: o.roster, office: o.office, newbie: o.newbie, left: o.left || {}, encodeAct, rnd: o.rnd || rnd, ser: o.serPayload || null, eq: o.eq || null, inst: o.inst || null, acad: o.acad || null, score,
    src: { act: o.actPayload.src || '', ser: o.serSrc || '' }, tzN: raw.tzFixed || 0, made: o.made });
  const sc = await SC.staffCodeOf(o.code, subtle);
  return { bundle: B, data: await seal(B, sc), meta: { v: 1, updatedAt: o.made, actRows: o.actPayload.n, check: await seal('FSG-KPI', sc) } };
}

/* --- Firebase REST --- */
async function adminLogin(email, pw, apiKey) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw, returnSecureToken: true }) });
  const d = await r.json();
  if (!r.ok) { const m = (d.error && d.error.message) || ''; throw new Error(/INVALID|PASSWORD|EMAIL_NOT_FOUND|USER/.test(m) ? '관리자 이메일 또는 비밀번호가 맞지 않습니다.' : '로그인 실패: ' + m); }
  return d.idToken;
}
function makeFb(baseUrl, dataPath, token) {
  return async function fb(p, opt = {}) {
    const url = baseUrl.replace(/\/$/, '') + '/' + dataPath + '/' + p + '.json?auth=' + encodeURIComponent(token) + (opt.query ? '&' + opt.query : '');
    const r = await fetch(url, { method: opt.method || 'GET', body: opt.body, headers: { 'Content-Type': 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new Error((opt.method && opt.method !== 'GET' ? '쓰기' : '읽기') + ' 권한이 없습니다(' + p + '). 관리자 계정인지, Firebase 규칙의 관리자 UID가 맞는지 확인해 주세요.');
    if (!r.ok) throw new Error('저장소 오류 ' + r.status + ' (' + p + ')');
    return r.status === 204 ? null : await r.json();
  };
}

/* 일부만 담긴 자산대장(필터 뷰·테스트 내보내기)이 전체 대장을 덮어쓰지 않게: 직전 '사용' 수의 절반 미만이거나(직전 수를 모르면 200대 미만) */
function serialLooksPartial(newUsed, curUsed) { return curUsed > 0 ? newUsed < curUsed * 0.5 : newUsed < Number(process.env.FSG_MIN_SERIAL || 200); }

async function main() {
  const o = args(process.argv.slice(2));
  trustSystemCerts();
  if (o.help || (!o.dir && !o.activity)) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*|^ \* ?/gm, '')); process.exit(o.help ? 0 : 1); }
  const code = process.env.FSG_KPI_CODE || '', email = process.env.FSG_ADMIN_EMAIL || '', pw = process.env.FSG_ADMIN_PW || '';
  // 입력 파일 (report-data 와 같은 규칙)
  let actFiles = o.activity ? [{ path: o.activity, name: path.basename(o.activity), mtime: fs.statSync(o.activity).mtimeMs }] : null, serPath = o.serial || null;
  if (o.dir) { const picked = R.pickLatest(o.dir);
    if (!actFiles) { if (!picked.ACT) throw new Error('폴더에서 활동 파일(이름에 "약속_활동")을 찾지 못했습니다: ' + o.dir); actFiles = picked.ACT_ALL || [picked.ACT]; }
    if (!serPath && picked.SER) serPath = picked.SER.path; }
  const act = R.loadActivity(actFiles);
  const actSrc = (act.used || actFiles.map(f => f.name)).join(' + ');
  const actPayload = encodeAct(act.rows, actSrc);
  let serPayload = null, serSrc = '', serAll = 0;
  if (serPath) { const all = R.parseSerial(fs.readFileSync(serPath)); serAll = all.length; serPayload = encodeSer(all.filter(x => x.state === '사용')); serSrc = path.basename(serPath); }
  console.log(`활동 ${actSrc}: ${act.rows.length.toLocaleString()}행` + (act.merged ? ` (파일 ${act.merged}개 합침, 똑같은 행 ${act.dup}개 제외)` : '') + (act.superseded && act.superseded.length ? `\n⚠ 같은 기간을 다시 내보낸 파일 ${act.superseded.length}개는 쓰지 않음(최신 파일만 사용): ${act.superseded.join(', ')}` : '') + (act.hasAtt ? '' : ' ⚠ 필수 참석자 열 없음'));
  if (serPayload) console.log(`자산대장 ${serSrc}: 장비 ${serAll.toLocaleString()}대 중 '사용' ${serPayload.used.length.toLocaleString()}대`);

  if (o['dry-run']) {
    const out = { act: actPayload, ser: serPayload, meta: { actSrc, actRows: act.rows.length, serSrc } };
    if (code) { out.sealed = { act: await seal(actPayload, code), ser: serPayload ? await seal(serPayload, code) : null, check: await seal('FSG-KPI', code) }; }
    if (o.out) { fs.writeFileSync(o.out, JSON.stringify(out)); console.log('dry-run: ' + o.out + ' 에 저장 (올리지 않음)'); } else console.log('dry-run: 올리지 않음 · act ' + JSON.stringify(actPayload).length.toLocaleString() + '자');
    return;
  }
  if (!code) throw new Error('접근 코드가 없습니다 — 환경변수 FSG_KPI_CODE');
  const baseUrl = o['firebase-url'] || dashConst('FIREBASE_URL', ''), apiKey = o['api-key'] || require('./server-key').serverKey(dashConst('FIREBASE_API_KEY', '')), dataPath = o['data-path'] || dashConst('DATA_PATH', 'kpi-dashboard');
  if (!baseUrl) throw new Error('FIREBASE_URL을 찾지 못했습니다(fsg-kpi.html 또는 --firebase-url)');
  let token = o.token; if (!token) { if (!email || !pw) throw new Error('관리자 계정이 없습니다 — 환경변수 FSG_ADMIN_EMAIL / FSG_ADMIN_PW (또는 --token)'); token = await adminLogin(email, pw, apiKey); }
  const fb = makeFb(baseUrl, dataPath, token);
  const cur = await fb('meta');
  if (cur && !(await codeOk(code, cur))) {
    if (!o['force-code']) throw new Error('입력한 접근 코드가 기존 데이터의 코드와 다릅니다. 코드를 확인하거나, 코드를 바꾸려면 --force-code (팀장들도 새 코드를 입력해야 하고 연장근무·좌표 자료도 다시 올려야 합니다)');
    console.log('⚠ 접근 코드가 바뀝니다(--force-code)');
  }
  if (cur && cur.actSrc) console.log(`대시보드에 올라가 있는 활동 파일: ${cur.actSrc}` + (cur.updatedAt ? ` (올린 시각 ${cur.updatedAt})` : ''));
  if (cur && cur.actSrc && R.isOlderSrc(actSrc, cur.actSrc)) {
    if (!o['allow-older']) throw new Error(`올리려는 활동 파일(${actSrc})이 대시보드에 이미 올라가 있는 것(${cur.actSrc})보다 오래됐습니다. 예전 데이터로 덮어쓰지 않으려고 올리지 않았습니다. CRM에서 새로 내려받아 다시 시도하세요. (일부러 되돌리려면 --allow-older)`);
    console.log('⚠ 더 오래된 파일로 덮어씁니다(--allow-older)');
  }
  if (serPayload && cur && cur.serSrc && R.isOlderSrc(serSrc, cur.serSrc)) {
    if (!o['allow-older']) { console.log(`⚠ 자산대장 ${serSrc} 는 대시보드에 올라가 있는 것(${cur.serSrc})보다 오래돼 올리지 않고 기존 자료를 유지합니다. 새 Serial 을 받으면 함께 올라갑니다.`); serPayload = null; }
    else console.log('⚠ 더 오래된 자산대장으로 덮어씁니다(--allow-older)');
  }
  if (serPayload && serialLooksPartial(serPayload.used.length, cur && cur.serUsed ? cur.serUsed : 0)) {
    const prev = cur && cur.serUsed ? `대시보드의 ${cur.serUsed.toLocaleString()}대` : '정상 자산대장(수천 대)';
    if (!o['allow-small-serial']) { console.log(`⚠ 자산대장 ${serSrc} 는 '사용' ${serPayload.used.length.toLocaleString()}대뿐이라 ${prev}보다 훨씬 적습니다. 일부만 담긴 파일로 보고 올리지 않습니다. CRM_원본 폴더에서 이 파일을 치우거나, CRM 「Serial No」 전체 목록을 새로 내려받으세요. (일부러 올리려면 --allow-small-serial)`); serPayload = null; }
    else console.log('⚠ 적은 수의 자산대장을 올립니다(--allow-small-serial)');
  }
  // 하루 1회 백업 + 30일 지난 백업 정리 (대시보드와 같음)
  const today = nowStr().slice(0, 10), kinds = ['act'].concat(serPayload ? ['ser'] : []);
  try {
    for (const k of kinds) { const old = await fb(k); if (old) await fb(`backups/${today}/${k}`, { method: 'PUT', body: JSON.stringify(old) }); }
    const keys = await fb('backups', { query: 'shallow=true' }).catch(() => null);
    if (keys) { const lim = new Date(Date.now() - 30 * 86400000 + 9 * 3600000).toISOString().slice(0, 10); for (const k of Object.keys(keys)) if (k < lim) await fb('backups/' + k, { method: 'DELETE' }); }
  } catch (e) { console.warn('백업 건너뜀: ' + e.message); }
  await fb('act', { method: 'PUT', body: JSON.stringify(await seal(actPayload, code)) });
  const now = nowStr(), meta = Object.assign({}, cur || {}, { actSrc, actRows: act.rows.length, updatedAt: now, actAt: now, check: await seal('FSG-KPI', code) });
  if (serPayload) { await fb('ser', { method: 'PUT', body: JSON.stringify(await seal(serPayload, code)) }); meta.serSrc = serSrc; meta.serAt = now; meta.serUsed = serPayload.used.length; }
  await fb('meta', { method: 'PUT', body: JSON.stringify(meta) });
  console.log(`올리기 완료 ${now} — 대시보드는 새로고침하거나 5분 안에 자동 반영됩니다` + (serPayload ? '' : ' (자산대장은 올리지 않음 — 기존 자료 유지)'));
  /* 직원용 자료(이름 없는 사본) — 자산대장·관리표·기관 분류·학술 파일은 대시보드에 올라가 있는 것을 받아 같이 넣는다. 실패해도 위 올리기는 끝난 것이다 */
  if (!o['no-staff']) try {
    const got = async k => { try { const r = await fb(k); return r ? await open_(r, code) : null; } catch (e) { console.warn(`  (${k} 는 직원용 자료에 넣지 못함: ${e.message})`); return null; } };
    const S = await buildStaff(Object.assign({ code, actPayload, serPayload: serPayload || (meta.serSrc ? await got('ser') : null), serSrc: meta.serSrc || '',
      eq: meta.eqSrc ? await got('eq') : null, inst: meta.instAt ? await got('inst') : null, acad: meta.acadAt ? await got('acad') : null, weights: await fb('weights').catch(() => null), made: now }, dashRoster()));
    await fb('staff/data', { method: 'PUT', body: JSON.stringify(S.data) });
    await fb('staff/meta', { method: 'PUT', body: JSON.stringify(S.meta) });
    console.log('직원용 자료도 갱신했습니다(이름 없는 사본 — 일반 직원 화면)');
  } catch (e) { console.warn('⚠ 직원용 자료는 갱신하지 못했습니다(대시보드 올리기는 끝났습니다): ' + explainError(e)); }
}
if (require.main === module) main().catch(e => { console.error('오류: ' + explainError(e)); process.exit(1); });
module.exports = { serialLooksPartial, encodeAct, encodeSer, seal, open_, codeOk, nowStr, explainError, trustSystemCerts, buildStaff, rowsOfAct, dashRoster, weightList };
