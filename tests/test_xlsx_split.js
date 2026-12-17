/* Excel 내보내기 — 부하도 표의 「값 + Z점수」가 한 칸에 붙지 않고 두 열로 나뉘는지(2026-12-17 사용자 화면 「361.1+2.06」) */
const fs = require('fs'), assert = require('assert'), { JSDOM } = require('jsdom');
const html = fs.readFileSync(__dirname + '/../fsg-kpi.html', 'utf8');
const i = html.indexOf('const xCell='), j = html.indexOf('function xCollect(){');
assert(i > 0 && j > i, 'xCell 을 찾지 못함');
const xNumSrc = html.slice(html.indexOf('const xNum='), html.indexOf('\n', html.indexOf('const xNum=')));
const { xCell, xNum } = new Function(html.slice(i, j) + '\n' + xNumSrc + '\nreturn {xCell, xNum};')();
assert(/data-x2="Z"/.test(html) && /data-xv="'\+\(v==null/.test(html), '부하도 표가 값·Z 를 속성으로 달아야 함');
assert(/\.flatMap\(xCell\)/.test(html), '표 내보내기는 xCell 로 칸을 나눔');
const dom = new JSDOM('<table><thead><tr><th>#</th><th>이름</th><th class="num" data-k="idx">부하도 ▼</th><th class="num" data-k="z_score" data-x2="Z">업무량</th><th data-k="z_ot" data-x2="Z">OT</th></tr></thead>'
  + '<tbody><tr><td>1</td><td>테스트1</td><td class="num"><b>141.2</b></td><td class="num" data-xv="361.1" data-xz="2.06">361.1<small>+2.06</small></td><td data-xv="1,204" data-xz="-1.17">1,204<small>−1.17</small></td></tr>'
  + '<tr><td>2</td><td>테스트2</td><td>98.0</td><td data-xv="" data-xz="">-<small>자료 없음</small></td><td data-xv="9" data-xz="0.00">9<small>+0.00</small></td></tr></tbody></table>');
const rows = [...dom.window.document.querySelector('table').rows].map(r => [...r.cells].flatMap(xCell));
assert.deepStrictEqual(rows[0], ['#', '이름', '부하도', '업무량', '업무량 Z', 'OT', 'OT Z']);
assert.deepStrictEqual(rows[1].map(xNum), [1, '테스트1', 141.2, 361.1, 2.06, 1204, -1.17]);
assert.deepStrictEqual(rows[2].map(xNum), [2, '테스트2', 98, '자료 없음', '', 9, 0]);
// 속성이 없는 다른 표는 예전과 같다
const d2 = new JSDOM('<table><tr><th>팀 ▲</th><td>FS WEST</td><td>12.5%</td></tr></table>');
assert.deepStrictEqual([...d2.window.document.querySelector('tr').cells].flatMap(xCell), ['팀', 'FS WEST', '12.5%']);
console.log('test_xlsx_split OK');
