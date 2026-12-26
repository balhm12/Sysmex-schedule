// 수도권 vs 지방 비교 카드(2026-12-13) — 근무일·비교표·종합 지수 손계산 대조. 가명 인원·합성 값만 사용
const fs=require('fs'), path=require('path'), assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','fsg-kpi.html'),'utf8');
const a=html.indexOf('/* ===== 수도권 vs 지방 업무량 비교'), b=html.indexOf('/* 두 탭 보고 기간 동기화 */',a);
assert(a>0&&b>a,'지역 비교 블록을 찾지 못함');
const KR=eval(html.match(/const KR_HOLIDAYS=(\[[^\]]*\])/)[1]);
const api=new Function(html.slice(a,b)+';return {rgWorkDays,rgCalc,RG_W,RG_SENS};')();
const near=(x,y,msg)=>assert(Math.abs(x-y)<1e-6,msg+' '+x+' vs '+y);

// 1) 근무일 — 2026-10 영업일 20일(10-05 대체공휴일·10-09 한글날 제외, 10-03 은 토요일), 2026-11 영업일 21일
const sched={west:{
  '2026-11-11':{'테스트1':{am1:'휴가',am2:'',pm1:'휴가',pm2:''}},          // 전일 휴가 = 1일
  '2026-11-12':{'테스트1':{am1:'오전휴가',pm1:'ON'}},                       // 반일 = 0.5
  '2026-11-14':{'테스트1':{am1:'OFF',pm1:'OFF'}},                           // 토요일 = 영업일 아님 → 빼지 않음
  '2026-11-13':{'테스트2':{am1:'ON',pm2:'교육:신제품'}},                    // 교육(상세 포함) 오후 = 0.5
  '2026-11-16':{'테스트2':{am1:'ON',am2:'ON',pm1:'당직',pm2:''}},           // 당직은 근무 → 빼지 않음
  '2026-11-17':{'남의팀':{am1:'휴가',pm1:'휴가'}}}};                        // 대상 아닌 사람은 무시
const W=api.rgWorkDays(sched,['테스트1','테스트2','테스트3'],['2026-10','2026-11'],KR);
assert.strictEqual(W.biz,41,'영업일 10월 20 + 11월 21 = 41 → '+W.biz);
near(W.days['테스트1'],39.5,'테스트1 = 41 − 1.5'); near(W.days['테스트2'],40.5,'테스트2 = 41 − 0.5'); near(W.days['테스트3'],41,'기록 없음 = 영업일 그대로');
assert.deepStrictEqual(W.covered,['2026-11'],'근무일정표 기록이 있는 달만 표시');

// 2) 비교표 — 수도권(A) 2명, 지방(B) 2명
const P=[
  {n:'가1',g:'A',u:'FS WEST', eq:50,inst:20,cnt:500,w:10,fix:5, wt:700,wd:200,ot:120,nv:20,vn:100,km:10000},
  {n:'가2',g:'A',u:'FS EAST', eq:50,inst:20,cnt:500,w:20,fix:5, wt:700,wd:200,ot:120,nv:10,vn:100,km:10000},
  {n:'나1',g:'B',u:'FS CENTRAL 대전',eq:60,inst:25,cnt:420,w:30,fix:12,wt:650,wd:230,ot:60,nv:5,vn:50,km:20000},
  {n:'나2',g:'B',u:'FS SOUTH 부산', eq:40,inst:25,cnt:400,w:40,fix:0, wt:650,wd:230,ot:60,nv:5,vn:150,km:20000}];
const R=api.rgCalc(P,{w:1},[]);
near(R.rows.w.ma,15,'수도권 가중 업무량 평균'); near(R.rows.w.mb,35,'지방 평균'); near(R.rows.w.diff,(35-15)/15*100,'차이 %');
assert.strictEqual(R.rows.eq.same,true,'담당 장비 50 vs 50 = 차이 없음');
near(R.rows.fix.mb,12/100*100,'지방 장비 100대당 고장수리 = 고장수리 합 12 ÷ 장비 합 100 × 100(사람별 평균이 아님)');
near(R.rows.ng.ma,30/200*100,'수도권 야간·휴일 비중 = 30 ÷ 200'); near(R.rows.ng.mb,10/200*100,'지방 = 10 ÷ 200');
near(R.rows.wpd.ma,(10/200+20/200)/2,'근무일당 가중 업무량 = 사람별 비율의 평균');
near(R.rows.w.pa,15,'중앙값(2명) = 가운데 두 값 평균');
// 3) 종합 지수 — 축 하나(w)면 z = (x−25)/√125, 지수 = 100+15z
const z=x=>(x-25)/Math.sqrt(125);
near(R.index.a,100+15*(z(10)+z(20))/2,'수도권 지수'); near(R.index.b,100+15*(z(30)+z(40))/2,'지방 지수');
near((R.index.a*2+R.index.b*2)/4,100,'전체 평균 = 100');
// 값이 비어 있는 사람은 지수에서 빠지고, 축 전체가 비면 그 축을 빼고 비중을 다시 나눈다
const P2=P.map(p=>Object.assign({},p,{km:null})); P2[0].ot=null;
const R2=api.rgCalc(P2,api.RG_W,[]);
assert(!R2.index.ax.includes('km'),'이동 자료가 하나도 없으면 이동 축 제외');
assert.strictEqual(R2.index.out,1,'연장근무가 빈 1명은 지수에서 제외'); assert.strictEqual(R2.index.na+R2.index.nb,3);
// 4) 민감도 — 이동 비중 0·10·20%, 결과 3개, 어느 쪽이 높은지 바뀌면 flip
const R3=api.rgCalc(P,api.RG_W,api.RG_SENS);
assert.strictEqual(R3.sens.length,3); assert.strictEqual(typeof R3.flip,'boolean');
const sumW=w=>Object.values(w).reduce((s,x)=>s+x,0);
api.RG_SENS.forEach(([t,w])=>near(sumW(w),1,t+' 비중 합 = 100%')); near(api.RG_W.km,.10,'적용 이동 비중 10%');
// 5) 화면 규칙 — 증감에 달성 색(ovSt·tgSt)을 쓰지 않고, 카드 자리가 있음
const blk=html.slice(a,b);
assert(!/ovSt\(|tgSt\(/.test(blk),'지역 비교는 목표가 없어 달성 색을 쓰지 않는다');
assert(/<section class="ovcard" data-scr="org"[^>]*aria-labelledby="ogRgT">/.test(html),'Organization 화면에 카드 자리');
assert(/try\{ renderRegionCmp\(\); \}catch/.test(html),'renderOrgTop 에서 그리기(오류는 카드 안에만)');
console.log('✅ 지역 비교 계산 테스트 통과');
