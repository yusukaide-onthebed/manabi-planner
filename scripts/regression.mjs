import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// UIと同じインラインJSを実行。DOM描画はブラウザで別に検証する。
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const code = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const listeners = new Map(), stored = new Map(), elements = new Map();
const element = id => {
  if (!elements.has(id)) {
    const classes = new Set(id.endsWith('-modal') ? ['hidden'] : []);
    elements.set(id, { value: '', textContent: '', style: {}, dataset: {},
      classList: { contains: c => classes.has(c), add: (...cs) => cs.forEach(c => classes.add(c)), remove: (...cs) => cs.forEach(c => classes.delete(c)) } });
  }
  return elements.get(id);
};
let nextId=0;
const context = vm.createContext({ console, setTimeout: () => 1, clearTimeout() {},crypto:{randomUUID:()=>`fixture-${++nextId}`},
  localStorage: { getItem: k => stored.get(k) ?? null, setItem: (k,v) => stored.set(k,v) },
  document: { addEventListener: (name,fn) => { if (!listeners.has(name)) listeners.set(name,[]); listeners.get(name).push(fn); }, getElementById: element, querySelectorAll: () => [] },
  window: { addEventListener() {} },
});
vm.runInContext(code.replace(/    switchMainTab\('editor'\);\s*renderAll\(\);\s*$/, ''), context);
const run = source => vm.runInContext(source, context, { timeout: 3000 });
run(`renderEditorView=()=>{};renderPalette=()=>{};renderAll=()=>{};showToast=()=>{};updateUndoRedoButtons=()=>{};`);
const test = (name, fn) => { fn(); console.log('OK', name); };
const reset = () => run(`state=createInitialState();historyStack=[];redoStack=[];selectedCell=null;dragPayload=null;activeTab='editor';templateDraft=null;designHistory=[];designRedo=[];`);
const drop = (date,slot,sub='3',extra='') => run(`handleCellDrop({preventDefault(){},stopPropagation(){},currentTarget:{classList:{remove(){}}},shiftKey:false,${extra}},'${date}','${slot}','${sub}');`);
const start = (date,slot,sub='3',copy=false) => run(`handleCellDragStart({preventDefault(){},stopPropagation(){},ctrlKey:${copy},dataTransfer:{setData(){}}},'${date}','${slot}','${sub}');`);
test('通常・Ctrlの同一位置ドロップは変更せず、Shiftは結合・分割できる', () => {
  for (const copy of [false,true]) {
    reset(); const before = run('JSON.stringify(state)'); start('2026-12-21','p1','3',copy); drop('2026-12-21','p1','3',`ctrlKey:${copy}`);
    assert.equal(run('JSON.stringify(state)'),before); assert.equal(run('historyStack.length'),0);
  }
  reset();const before=run('JSON.stringify(state)');start('2026-12-23','p3','merged');drop('2026-12-23','p3','merged');assert.equal(run('JSON.stringify(state)'),before);
  reset();start('2026-12-21','p1','3');drop('2026-12-21','p1','4','shiftKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').isSplit`),false);
  start('2026-12-21','p1','merged');drop('2026-12-21','p1','merged','shiftKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['4'].topic`),'詩の世界');
});
test('複式の左右入れ替え・別コマへの移動・複製', () => {
  reset();start('2026-12-21','p1');drop('2026-12-21','p1','4');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic`),'詩の世界');
  reset();start('2026-12-21','p1');drop('2026-12-22','p1');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'算数');
  reset();start('2026-12-21','p1');drop('2026-12-21','p2');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3']`),undefined);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').sub['3'].subjectName`),'国語');
  reset();start('2026-12-21','p1','3',false);drop('2026-12-21','p2','3','ctrlKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
});
test('Ctrlはドロップ時点で判定し、同じ形態をコピー。Shift+Ctrlは反転',()=>{
  reset();start('2026-12-23','p3','merged');drop('2026-12-21','p2','3','ctrlKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').isSplit`),false);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-23','p3').merged.subjectName`),'道徳');
  reset();start('2026-12-23','p3','merged');drop('2026-12-21','p1','3','ctrlKey:true');
  start('2026-12-21','p1','merged');drop('2026-12-21','p1','merged','shiftKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['4'].subjectName`),'道徳');
  reset();start('2026-12-21','p1','3');drop('2026-12-21','p2','3','ctrlKey:true,shiftKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').isSplit`),false);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
  reset();start('2026-12-23','p3','merged');drop('2026-12-21','p2','3','ctrlKey:true,shiftKey:true');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').isSplit`),true);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').sub['4'].subjectName`),'道徳');
  reset();start('2026-12-21','p1','3',true);drop('2026-12-21','p2','3');
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3']`),undefined);
});
test('削除は学年ごとに行い、結合を消しても古い分割ブロックが復活しない',()=>{
  reset();run(`removeTimetableBlock({source:'cell',dateISO:'2026-12-21',slotId:'p1',subKey:'3'});`);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['4'].topic`),'詩の世界');
  run(`undoAction();`);assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
  start('2026-12-21','p1','3');drop('2026-12-21','p1','3','shiftKey:true');
  run(`removeTimetableBlock({source:'cell',dateISO:'2026-12-21',slotId:'p1',subKey:'merged'});`);
  assert.equal(run(`Object.keys(getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub).length`),0);
  reset();assert.equal(run(`removeTimetableBlock({source:'palette'})`),false);assert.equal(run('historyStack.length'),0);
});
test('時間割外ドロップは削除、Ctrlまたはキャンセル時は元を保持',()=>{
  const previous=context.document.elementFromPoint;context.document.elementFromPoint=()=>null;
  for(const [copy,cancel] of [[false,false],[true,false],[false,true]]){
    reset();start('2026-12-21','p1');run(`blockPointer={pointer:1,active:true,source:{hasPointerCapture(){return true;},releasePointerCapture(){}},ghost:{remove(){}}};endBlockPointer({pointerId:1,clientX:0,clientY:0,ctrlKey:${copy},preventDefault(){}},${cancel});`);
    assert.equal(run(`!!getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3']`),copy||cancel);
  }
  context.document.elementFromPoint=previous;
});
test('空の授業欄の右クリックは内容を変更せず選択だけ解除',()=>{
  reset();run(`selectedCell={dateISO:'2026-12-21',slotId:'p1',subKey:'3'};`);
  const cell={dataset:{date:'2026-12-21',slot:'p2',sub:'3'}};
  context.timetableContextMenu({target:{closest:s=>s==='[data-date][data-slot][data-sub]'?cell:null},preventDefault(){}});
  assert.equal(run('selectedCell'),null);assert.equal(run('historyStack.length'),0);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
});
test('種類違い・休業日・存在しない授業行へのドロップを拒否', () => {
  for (const [kind,slot] of [['subject','mod'],['subject','items'],['routine','p1'],['routine','items'],['item','p1'],['item','lunch']]) {
    reset();const before=run('JSON.stringify(state)');run(`dragPayload={source:'palette',kind:'${kind}',name:'テスト'};`);drop('2026-12-21',slot);assert.equal(run('JSON.stringify(state)'),before);
  }
  reset();run(`dragPayload={source:'palette',kind:'subject',name:'算数'};`);drop('2026-12-23','p6');assert.equal(run('historyStack.length'),0);
  run(`dragPayload={source:'palette',kind:'item',name:'体操服'};`);drop('2026-12-26','items');assert.equal(run('historyStack.length'),0);
});
test('日課・持ち物は複数保持し、重複は追加しない', () => {
  reset();for (const name of ['掃除','朝学習','掃除']) { run(`dragPayload={source:'palette',kind:'routine',name:'${name}'};`);drop('2026-12-21','mod','list'); }
  assert.equal(run(`getList(getActiveProfile(),'2026-12-21','mod').join(',')`),'朝読書,掃除,朝学習');
  for (const name of ['体操服','タブレット','体操服']) { run(`dragPayload={source:'palette',kind:'item',name:'${name}'};`);drop('2026-12-21','items','list'); }
  assert.equal(run(`getList(getActiveProfile(),'2026-12-21','items').join(',')`),'体操服,タブレット');
  run(`dragPayload={source:'list',dateISO:'2026-12-21',slotId:'items',kind:'item',name:'体操服'};`);drop('2026-12-22','items','list');
  assert.equal(run(`getList(getActiveProfile(),'2026-12-21','items').includes('体操服')`),false);
  assert.equal(run(`getList(getActiveProfile(),'2026-12-22','items').includes('体操服')`),true);
});
test('旧データの活動名を保持し、持ち物の表示切り替えと曜日集約ができる', () => {
  reset();run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','mod').merged.subjectName='独自日課';`);
  assert.equal(run(`getList(getActiveProfile(),'2026-12-21','mod')[0]`),'独自日課');
  assert.equal(run(`dailyItemSummary(getActiveProfile(),'2026-12-24').filter(i=>i.name==='習字セット').length`),1);
  run(`getActiveProfile().itemDisplay='daily';`);
  assert.equal(run(`renderLessonItems(getActiveProfile(),'2026-12-24',{subjectName:'国語',item:'習字セット'})`),'');
  const print=run(`buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),getVisibleDates(getActiveProfile(),'2026-12-21'))`);
  assert.match(print,/持ち物/);assert.match(print,/習字セット/);
});
test('下校時刻の時・分を個別に変更し、保存復元する', () => {
  reset();run(`setDismissalPart('2026-12-21','hour','14');setDismissalPart('2026-12-21','minute','5');state=loadState();`);
  assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-21']`),'14:05');
  assert.equal(run(`displayDate('2026-01-05')`),'1/5');
});
test('ダイヤルは上下キーと高解像度ホイールに対応し、値を循環させる',()=>{
  reset();const attributes=new Map([['aria-valuenow','59'],['aria-valuemax','59']]),nodes=new Map();
  const dial={dataset:{date:'2026-12-21',part:'minute'},getAttribute:k=>attributes.get(k),setAttribute:(k,v)=>attributes.set(k,v),querySelector:k=>{if(!nodes.has(k))nodes.set(k,{textContent:''});return nodes.get(k);}};
  context.fixtureDial=dial;
  context.timeDialKey({key:'ArrowUp',currentTarget:dial,preventDefault(){},stopPropagation(){}});assert.equal(attributes.get('aria-valuenow'),'58');
  context.timeDialKey({key:'ArrowDown',currentTarget:dial,preventDefault(){},stopPropagation(){}});assert.equal(attributes.get('aria-valuenow'),'59');
  const wheel={target:{closest:()=>dial},deltaX:0,deltaY:-1,deltaMode:0,preventDefault(){},stopPropagation(){}};
  for(let i=0;i<25;i++)context.timeDialWheel(wheel);
  assert.equal(attributes.get('aria-valuenow'),'58');
  assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-21']`),'15:58');
});
test('週ショートカットは未選択・未編集・モーダルなしの場合のみ', () => {
  const press = (key,{editing=false,mod=false}={}) => listeners.get('keydown').forEach(listener=>listener({key,isComposing:false,ctrlKey:mod,preventDefault(){},target:{closest:()=>editing?{}:null}}));
  reset();press('d');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-28');press('ArrowLeft');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-21');
  press('a',{editing:true});press('ArrowRight',{mod:true});assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-21');
  run(`selectedCell={dateISO:'2026-12-21',slotId:'p1',subKey:'3'};`);press('d');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-21');press('Escape');press('a');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-14');
  for(const id of ['cell-modal','profile-modal','holiday-modal','print-preview-modal','list-edit-modal']){element(id).classList.remove('hidden');press('d');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-14');element(id).classList.add('hidden');}
});
test('画像の移動範囲・先生別保存・トリミング・Undo', () => {
  reset();run(`renderDesignControls=()=>{};refreshPrintPreview=()=>{};const design=getPrintDesign(getActiveProfile());design.headerMm=24;design.images.push({id:'image-test',zone:'header',x:999,y:999,width:30,height:20,aspect:1.5,lockRatio:true,crop:{left:0,right:0,top:0,bottom:0}});selectedDesignImage='image-test';constrainDesignImage(design.images[0]);`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).images[0].x`),267);
  assert.equal(run(`getPrintDesign(getActiveProfile()).images[0].y`),190);
  run(`updateDesignImage('left',90);updateDesignImage('right',90);`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).images[0].crop.right`),4);
  assert.equal(run(`getPrintDesign(state.profiles[1]).images.length`),0);
  run(`removeDesignImage();undoPrintDesign();`);assert.equal(run(`getPrintDesign(getActiveProfile()).images.length`),1);
  run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic='画像編集と独立した授業';removeDesignImage();undoPrintDesign();`);
  assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic`),'画像編集と独立した授業');
});
test('画像貼り付けはテンプレート編集画面内だけで受け付ける', () => {
  const original=context.addDesignImages;let received=0,prevented=0;
  context.addDesignImages=files=>{received+=files.length;};
  const event={target:{closest:()=>null},clipboardData:{getData:()=>'',files:[{type:'image/png'}]},preventDefault(){prevented++;}};
  const paste=listeners.get('paste').at(-1);paste(event);assert.equal(received,0);
  element('template-editor-modal').classList.remove('hidden');paste(event);assert.equal(received,1);assert.equal(prevented,1);
  element('template-editor-modal').classList.add('hidden');context.addDesignImages=original;
});
test('テンプレートは下書きと適用済みを分離し、複数保存・再読込できる',()=>{
  reset();run(`openTemplateEditor();namePrintTemplate('ロゴ入り');updatePrintDesign('fontSize',16);`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).fontSize`),13);
  assert.equal(run(`getDesignProfile().printDesign.fontSize`),16);
  assert.equal(run(`savePrintTemplate()`),true);
  assert.equal(run(`getPrintDesign(getActiveProfile()).fontSize`),16);
  run(`newPrintTemplate();namePrintTemplate('白黒用');updatePrintDesign('fontSize',11);savePrintTemplate();`);
  assert.equal(run(`getActiveProfile().printTemplates.length`),2);
  run(`loadPrintTemplate(getActiveProfile().printTemplates[0].id);updatePrintDesign('fontSize',17);closeTemplateEditor();state=loadState();`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).fontSize`),11);
  assert.equal(run(`getActiveProfile().printTemplateDraft.design.fontSize`),17);
  run(`applyPrintTemplate(getActiveProfile().printTemplates[0].id);`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).fontSize`),16);
  assert.equal(run(`state.profiles[1].printTemplates`),undefined);
});
test('既存の上下画像デザインを位置を保って全面座標へ移行する',()=>{
  reset();run(`getActiveProfile().printDesign={headerMm:24,footerMm:20,fontSize:13,fontFamily:'gothic',images:[{id:'old-top',zone:'header',x:10,y:2},{id:'old-bottom',zone:'footer',x:5,y:3}]};getPrintDesign(getActiveProfile());`);
  assert.equal(run(`getPrintDesign(getActiveProfile()).images[0].x`),18);
  assert.equal(run(`getPrintDesign(getActiveProfile()).images[1].y`),185);
  run(`getPrintDesign(getActiveProfile());`);assert.equal(run(`getPrintDesign(getActiveProfile()).images[0].x`),18);
});


test('移動後の空の合同枠は複式の既定形態へ戻り、非表示データは復活しない',()=>{
 reset();run(`const p=getActiveProfile();const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-23','p3');e.sub={'3':{subjectName:'旧データ'}};`);
 start('2026-12-23','p3','merged');drop('2026-12-21','p2');
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-23','p3').isSplit`),true);
 assert.equal(run(`Object.keys(getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-23','p3').sub).length`),0);
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-23','p3').inactiveSub['3'].subjectName`),'旧データ');
 run(`state=loadState();`);assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-23','p3').isSplit`),true);
});

test('一覧キーと週移動は先生ごとの割り当てを使い、入力中や設定中は無効',()=>{
 const press=(key,editing=false,ctrlKey=false)=>listeners.get('keydown').forEach(fn=>fn({key,ctrlKey,preventDefault(){},target:{closest:()=>editing?{}:null}}));
 reset();press('x');assert.equal(run('paletteTab'),'routines');press('c');assert.equal(run('paletteTab'),'items');press('z');assert.equal(run('paletteTab'),'subjects');press('x',true);assert.equal(run('paletteTab'),'subjects');
 run(`getActiveProfile().interactionSettings=defaultInteractionSettings();getActiveProfile().interactionSettings.bindings.nextWeek=['g'];`);
 press('d');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-21');press('g');assert.equal(run('getActiveProfile().currentWeekMonday'),'2026-12-28');
 element('interaction-modal').classList.remove('hidden');press('x');assert.equal(run('paletteTab'),'subjects');element('interaction-modal').classList.add('hidden');
 assert.equal(run(`interactionSettings(state.profiles[1]).bindings.nextWeek[0]`),'d');
 assert.equal(run(`validateInteractionSettings(defaultInteractionSettings())`),'');
 assert.match(run(`const prefs=defaultInteractionSettings();prefs.bindings.nextWeek=['a'];validateInteractionSettings(prefs);`),/重複/);
});

test('ダイヤル方向を反転保存でき、校時変更は手動時刻を解除しUndoで復元',()=>{
 reset();assert.equal(run('dialInputStep(1)'),-1);run(`getActiveProfile().interactionSettings={dialDirection:'up-increase'};saveStateToStorage();state=loadState();`);assert.equal(run('dialInputStep(1)'),1);
 run(`setDismissalPart('2026-12-21','hour','13');`);
 run(`updateDayPattern('2026-12-21',Object.keys(SCHEDULE_PATTERNS).find(k=>k!=='normal6'));`);
 assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-21']`),undefined);
 run('undoAction()');assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-21']`),'13:40');
});

test('曜日パターンは日曜授業と先頭日曜に対応し祝日は優先する',()=>{
 reset();run(`const p2=getActiveProfile();p2.customWeekLayouts=[{id:'custom',name:'月金日',days:[0,4,6],weekendClasses:true}];p2.weekdayLayout='custom';`);
 assert.equal(run(`getVisibleDates(getActiveProfile(),'2026-12-21').join(',')`),'2026-12-21,2026-12-25,2026-12-27');
 assert.equal(run(`slotKind(getActiveProfile(),'2026-12-27','p1')`),'subject');
 run(`state.holidays['2026-12-27']='学校休日';`);assert.equal(run(`slotKind(getActiveProfile(),'2026-12-27','p1')`),null);
 run(`getActiveProfile().customWeekLayouts[0].days=[-1,0,4];`);assert.equal(run(`getVisibleDates(getActiveProfile(),'2026-12-21')[0]`),'2026-12-20');
 assert.notEqual(run(`validateWeekLayout('重複',[-1,6])`),'');assert.notEqual(run(`validateWeekLayout('',[0])`),'');
});

test('休日は塗りつぶしを標準とし、移行後の明示的な斜線設定は維持',()=>{
 reset();assert.equal(run('getActiveProfile().holidayDisplayStyle'),'gray');run(`delete getActiveProfile().holidayStyleVersion;getActiveProfile().holidayDisplayStyle='hatch';saveStateToStorage();state=loadState();`);assert.equal(run('getActiveProfile().holidayDisplayStyle'),'gray');
 run(`getActiveProfile().holidayDisplayStyle='hatch';saveStateToStorage();state=loadState();`);assert.equal(run('getActiveProfile().holidayDisplayStyle'),'hatch');
});

test('複製・結合の修飾キーと右クリック動作を変更できる',()=>{
 reset();run(`getActiveProfile().interactionSettings={copyModifier:'alt',shapeModifier:'ctrl',rightOccupied:'select',rightEmpty:'none'};`);
 start('2026-12-21','p1');drop('2026-12-21','p2','3','altKey:true,ctrlKey:true');
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').isSplit`),false);
 const cell={dataset:{date:'2026-12-21',slot:'p1',sub:'3'}};context.fixtureCell=cell;
 run(`timetableContextMenu({preventDefault(){},target:{closest(s){return s==='[data-date][data-slot][data-sub]'?fixtureCell:null;}}});`);
 assert.equal(run('selectedCell.subKey'),'3');
});

test('印刷縮小後も左右の余白が等しく、日課を強制改行しない',()=>{
 reset();run(`globalThis.getComputedStyle=()=>({fontSize:'13px'});`);
 const content={style:{},scrollWidth:1000,scrollHeight:1000,querySelectorAll:()=>[]},body={clientWidth:1000,clientHeight:800};
 context.fixtureSheet={dataset:{},querySelector:s=>s==='.print-body'?body:content};run('fitPrintPage(fixtureSheet)');
 const scale=Number(context.fixtureSheet.dataset.printScale);assert.ok(Math.abs(Number.parseFloat(content.style.left)-(1000-1000*scale)/2)<0.01);
 assert.ok(run(`buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),getVisibleDates(getActiveProfile(),'2026-12-21')).includes('routine-label')`));
});



test('ドラッグ開始・終了でヘルプを消し、待機中のタイマーを解除する',()=>{
 reset();element('smart-hover-tooltip').style.opacity='1';run('hoverTimer=42;hideHoverTooltip()');assert.equal(element('smart-hover-tooltip').style.opacity,'0');assert.equal(run('hoverTimer'),null);
 element('smart-hover-tooltip').style.opacity='1';listeners.get('dragstart').at(-1)();assert.equal(element('smart-hover-tooltip').style.opacity,'0');
 element('smart-hover-tooltip').style.opacity='1';listeners.get('dragend').at(-1)();assert.equal(element('smart-hover-tooltip').style.opacity,'0');
});

test('休日の下校時刻は入力できず、土日授業パターンなら編集できる',()=>{
 reset();assert.ok(run(`dismissalControls('2026-12-20','15:40').includes('aria-disabled="true"')`));assert.ok(!run(`dismissalControls('2026-12-21','15:40').includes('<button')`));
 run(`state.holidays['2026-12-21']='学校休日';setDismissalPart('2026-12-21','hour','12');`);assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-21']`),undefined);
 run(`getActiveProfile().customWeekLayouts=[{id:'school',name:'日曜授業',days:[6],weekendClasses:true}];getActiveProfile().weekdayLayout='school';setDismissalPart('2026-12-27','hour','12');`);assert.equal(run(`ensureWeekData(getActiveProfile(),'2026-12-21').dismissals['2026-12-27']`),'12:40');
});

test('自由回転の角度・15度スナップ・回転後の四隅をA4内に保つ',()=>{
 reset();assert.equal(run('Math.round(rotationFromPointer(0,-Math.PI/2,1,0,0,0))'),90);assert.equal(run('rotationFromPointer(0,0,1,.3,0,0,true)'),15);
 const image={x:290,y:200,width:90,height:45,rotation:37,lockRatio:true};context.rotatedFixture=image;run('constrainDesignImage(rotatedFixture)');
 const a=image.rotation*Math.PI/180;for(const x of [-image.width/2,image.width/2])for(const y of [-image.height/2,image.height/2]){const px=image.x+image.width/2+x*Math.cos(a)-y*Math.sin(a),py=image.y+image.height/2+x*Math.sin(a)+y*Math.cos(a);assert.ok(px>=-0.001&&px<=297.001&&py>=-0.001&&py<=210.001);}
 assert.ok(run(`designImageHTML({...rotatedFixture,id:'test',name:'test',src:'fixture',crop:{left:0,right:0,top:0,bottom:0}},true).includes('image-rotation-handle')`));
});

test('画像の貼り付けは回転と切り取りを複製し、独立して編集・Undoできる',()=>{
 reset();run(`openTemplateEditor();designImageClipboard={id:'original',name:'fixture',src:'fixture',x:20,y:20,width:30,height:20,rotation:27,aspect:1.5,crop:{left:5,right:10,top:0,bottom:0}};pasteDesignImage();`);
 assert.equal(run('getDesignProfile().printDesign.images[0].rotation'),27);assert.equal(run('getDesignProfile().printDesign.images[0].x'),25);assert.notEqual(run('getDesignProfile().printDesign.images[0].id'),'original');
 run('getDesignProfile().printDesign.images[0].crop.left=15');assert.equal(run('designImageClipboard.crop.left'),5);run('undoPrintDesign()');assert.equal(run('getDesignProfile().printDesign.images.length'),0);
 run(`for(let i=0;i<8;i++)pasteDesignImage();`);assert.equal(run('pasteDesignImage()'),false);assert.equal(run('getDesignProfile().printDesign.images.length'),8);
});

test('枠の文字・休日名・サイズはテンプレートに保存し、授業と別先生に影響しない',()=>{
 reset();run(`openTemplateEditor();selectedPrintCell='1:p1:3';updatePrintCellFont(11);updatePrintLabelSetting('showWeekendNames',false);updatePrintLabelSetting('holidayFontSize',42);namePrintTemplate('文字確認');savePrintTemplate();closeTemplateEditor();state=loadState();`);
 assert.equal(run(`getPrintDesign(getActiveProfile()).cellFonts['1:p1:3']`),11);assert.equal(run('getPrintDesign(getActiveProfile()).showWeekendNames'),false);assert.equal(run('getPrintDesign(state.profiles[1]).cellFonts'),undefined);
 run(`getActiveProfile().weekdayLayout='sun-sat';state.holidays['2026-12-21']='学校記念日';`);
 const markup=run(`buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),getVisibleDates(getActiveProfile(),'2026-12-21'))`);
 assert.ok(!markup.includes('>日曜日<'));assert.ok(!markup.includes('>土曜日<'));assert.ok(markup.includes('font-size:42px'));assert.ok(markup.includes('学校記念日'));
 assert.ok(markup.includes('width:92px'));assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic`),'詩を楽しもう');
});



test('日課メニューで土日・祝日を授業日にし、平日を休日にしても授業を保持する',()=>{
 reset();run(`updateDayPattern('2026-12-26','normal6');updateDayPattern('2026-12-21','holiday');`);
 assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-26')`),'');assert.equal(run(`slotKind(getActiveProfile(),'2026-12-26','p1')`),'subject');
 assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-21')`),'休日');assert.equal(run(`slotKind(getActiveProfile(),'2026-12-21','p1')`),null);
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
 assert.ok(run(`dayPatternOptions(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],'2026-12-21').includes('value="holiday" selected')`));
 run(`updateDayPattern('2026-12-21','normal6');state.holidays['2026-12-26']='学校休日';`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-26')`),'');
 run(`updateDayPattern('2026-12-26','holiday');saveStateToStorage();state=loadState();`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-26')`),'学校休日');
 run(`undoAction()`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-26')`),'');
});

test('休日にした授業は時数集計から除外し、別の週の休日設定も正しく扱う',()=>{
 reset();const total=()=>run(`computeSubjectStats(getActiveProfile(),3,'year').actual[SUBJECT_DEFS.find(s=>s.name==='国語').id]`),before=total();
 run(`updateDayPattern('2026-12-21','holiday')`);assert.equal(total(),before-1);
 run(`ensureWeekData(getActiveProfile(),'2026-12-28').cells['2026-12-28']={p1:{isSplit:false,merged:{subjectName:'国語'},sub:{}}};getActiveProfile().weeks['2026-12-28'].dayTypes={'2026-12-28':'holiday'};`);assert.equal(total(),before-1);
 run(`getActiveProfile().weeks['2026-12-28'].dayTypes['2026-12-28']='school'`);assert.equal(total(),before);
});

test('標準の印刷列幅は授業日の土日を平日と等幅にし、休日だけ細くする',()=>{
 reset();const widths=run(`defaultPrintColumnWidths(1000,92,[{holiday:true,size:22},...Array.from({length:6},()=>({holiday:false}))])`);
 assert.equal(widths.length,8);assert.ok(Math.abs(widths.reduce((a,b)=>a+b,0)-1000)<.001);for(const width of widths.slice(2))assert.equal(width,widths[2]);assert.ok(widths[1]<widths[2]);
 const closed=run(`defaultPrintColumnWidths(700,88,Array.from({length:7},()=>({holiday:true,size:22})))`);assert.ok(closed.every(n=>Number.isFinite(n)&&n>0));assert.ok(Math.abs(closed.reduce((a,b)=>a+b,0)-700)<.001);
 run(`getActiveProfile().weekdayLayout='sun-sat';`);const before=run(`printColumnLayoutKey(getActiveProfile(),getVisibleDates(getActiveProfile(),'2026-12-21'))`);
 run(`updateDayPattern('2026-12-26','normal6');`);assert.notEqual(run(`printColumnLayoutKey(getActiveProfile(),getVisibleDates(getActiveProfile(),'2026-12-21'))`),before);
});

test('列境界の調整は隣接列だけを変え、総幅と最小幅を保持する',()=>{
 reset();const widths=[90,100,100,100],next=Array.from(context.resizePrintColumnPair(widths,1,20));assert.deepEqual(next,[90,120,80,100]);assert.equal(next.reduce((a,b)=>a+b,0),390);
 const limited=Array.from(context.resizePrintColumnPair(widths,1,1000));assert.equal(limited[2],32);assert.equal(limited[1]+limited[2],200);
});

test('青い文字ハンドルはサイズを連続変更し、向きと範囲を制御する',()=>{
 reset();assert.equal(run(`fontSizeFromDrag(12,'e',100,50,150,50,50,50)`),24);assert.equal(run(`fontSizeFromDrag(12,'s',50,100,50,75,50,50)`),9);assert.equal(run(`fontSizeFromDrag(12,'se',100,100,200,200,50,50)`),36);
 assert.equal(run(`fontSizeFromDrag(22,'s',50,100,50,250,50,50,64)`),64);
 run(`openTemplateEditor();selectedPrintCell='1:p1:3';updatePrintCellFont(19);`);assert.equal(run(`getDesignProfile().printDesign.cellFonts['1:p1:3']`),19);run(`undoPrintDesign()`);assert.equal(run(`getDesignProfile().printDesign.cellFonts?.['1:p1:3']`),undefined);
});

console.log('時間割の回帰検証が完了しました（33グループ）。');
