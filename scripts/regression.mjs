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
    elements.set(id, { id, before(node){node.parentNode=this.parentNode;},prepend(node){node.parentNode=this;}, value: '', textContent: '', style: {}, dataset: {}, focus() {},setAttribute(k,v){this[k]=v;},closest(){return {classList:{toggle(){},add(){},remove(){}}};},
      classList: { contains: c => classes.has(c), add: (...cs) => cs.forEach(c => classes.add(c)), toggle: (c,force) => {if(force??!classes.has(c))classes.add(c);else classes.delete(c);}, remove: (...cs) => cs.forEach(c => classes.delete(c)) } });
  }
  return elements.get(id);
};
let nextId=0;
const context = vm.createContext({ console, requestAnimationFrame:()=>1, setTimeout: () => 1, clearTimeout() {},crypto:{randomUUID:()=>`fixture-${++nextId}`},
  localStorage: { getItem: k => stored.get(k) ?? null, setItem: (k,v) => stored.set(k,v) },
  document: { createElement:()=>({setAttribute(){},replaceWith(node){node.parentNode=this.parentNode;}}), documentElement:{dataset:{}},addEventListener: (name,fn) => { if (!listeners.has(name)) listeners.set(name,[]); listeners.get(name).push(fn); }, getElementById: element, querySelector: () => null, querySelectorAll: () => [] },
  window: { addEventListener() {} },
});
vm.runInContext(code.replace(/    switchMainTab\('editor'\);\s*renderAll\(\);\s*$/, ''), context);
const run = source => vm.runInContext(source, context, { timeout: 3000 });
run(`renderEditorView=()=>{};renderPalette=()=>{};renderAll=()=>{};showToast=()=>{};updateUndoRedoButtons=()=>{};`);
const test = (name, fn) => { fn(); console.log('OK', name); };
const reset = () => run(`closeItemPalette(itemPaletteOwner);for(const id of ['cell-modal','list-edit-modal'])document.getElementById(id).classList.add('hidden');state=createInitialState();historyStack=[];redoStack=[];selectedCell=null;dragPayload=null;selectedPrintText=null;selectedPrintTexts=[];printTextEdit=null;activeTab='editor';templateDraft=null;designHistory=[];designRedo=[];schoolPatternDraft=null;schoolPatternOwner=null;settingsCatalogKind='subject';`);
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
  reset();run("getActiveProfile().interactionSettings={dialWheelModifier:'none'}");const attributes=new Map([['aria-valuenow','59'],['aria-valuemax','59']]),nodes=new Map();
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
 reset();const widths=run(`defaultPrintColumnWidths(1000,92,[{holiday:true,weekend:true,size:22},...Array.from({length:6},()=>({holiday:false}))])`);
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



test('平日の休日名は休日を標準とし、日付ごとの変更を保存・印刷する',()=>{
 reset();run(`updateDayPattern('2026-12-21','holiday')`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-21')`),'休日');
 run(`setDayHolidayName(getActiveProfile(),'2026-12-21','振替休業日');saveStateToStorage();state=loadState();`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-21')`),'振替休業日');
 assert.ok(run(`buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21')).includes('振替休業日')`));run(`setDayHolidayName(getActiveProfile(),'2026-12-21','')`);assert.equal(run(`dayOffLabel(getActiveProfile(),'2026-12-21')`),'休日');
});

test('2026・2027年の祝日と振替休日・国民の休日を公式日付どおり補完する',()=>{
 reset();assert.equal(run(`Object.keys(buildJapaneseHolidays(2026)).length`),18);assert.equal(run(`Object.keys(buildJapaneseHolidays(2027)).length`),17);
 for(const [date,name] of [['2026-02-23','天皇誕生日'],['2026-05-06','振替休日'],['2026-09-22','国民の休日'],['2027-01-11','成人の日'],['2027-03-22','振替休日']])assert.equal(run(`buildJapaneseHolidays(${date.slice(0,4)})['${date}']`),name);
 run(`state.holidays={};saveStateToStorage();state=loadState();`);assert.equal(run(`state.holidays['2027-03-22']`),'振替休日');
 run(`state.holidays['2027-01-11']='学校独自名';ensureHolidayYears(state,[2027]);`);assert.equal(run(`state.holidays['2027-01-11']`),'学校独自名');
});

test('意図的に除外した祝日は自動復活せず、年単位の補完で復元できる',()=>{
 reset();run(`deleteHoliday('2026-02-23');ensureHolidayYears(state,[2026]);`);assert.equal(run(`state.holidays['2026-02-23']`),undefined);
 element('holiday-year').value='2026';run('importJapaneseHolidays()');assert.equal(run(`state.holidays['2026-02-23']`),'天皇誕生日');
});

test('独自の教科・日課・持ち物は先生別で、重複せず、教科の時数にも反映する',()=>{
 reset();run(`registerBlock(getActiveProfile(),'subject','地域探究クラブ');registerBlock(getActiveProfile(),'routine','児童集会');registerBlock(getActiveProfile(),'item','観察ノート');`);
 assert.equal(run(`registerBlock(getActiveProfile(),'subject','地域探究クラブ')`),false);assert.equal(run(`subjectDefs(state.profiles[1]).some(s=>s.name==='地域探究クラブ')`),false);
 run(`dragPayload={source:'palette',kind:'subject',name:'地域探究クラブ'};`);drop('2026-12-21','p2','3');
 assert.equal(run(`computeSubjectStats(getActiveProfile(),3,'year').actual[subjectDefs(getActiveProfile()).find(s=>s.name==='地域探究クラブ').id]`),1);
 run(`saveStateToStorage();state=loadState();`);assert.ok(run(`getActiveProfile().routines.includes('児童集会')&&getActiveProfile().items.includes('観察ノート')`));
});

test('一覧の背景・文字サイズ・高さは標準と個別指定を先生ごとに合成する',()=>{
 reset();run(`getActiveProfile().paletteAppearance={fill:'match',fontSize:18,height:64};getActiveProfile().blockLooks={subject:{'国語':{fontSize:20}}};`);
 assert.equal(run(`blockAppearance(getActiveProfile(),'subject','国語').background`),run(`lessonBackground(getActiveProfile(),'国語')`));assert.equal(run(`blockAppearance(getActiveProfile(),'subject','国語').fontSize`),20);assert.equal(run(`blockAppearance(getActiveProfile(),'subject','国語').height`),64);assert.equal(run(`blockAppearance(state.profiles[1],'subject','国語').fontSize`),14);
});

test('漢字・ひらがな・ふりがなを表示だけ変更し、部分指定と自由入力の読みを優先する',()=>{
 reset();run(`getActiveProfile().textMode='hiragana';`);assert.equal(run(`renderStudentText(getActiveProfile(),'国語')`),'こくご');assert.equal(run(`renderStudentText(getActiveProfile(),'タブレット')`),'たぶれっと');assert.equal(run(`renderStudentText(getActiveProfile(),'国語',{mode:'kanji'})`),'国語');
 assert.equal(run(`renderStudentText(getActiveProfile(),'特別活動',{mode:'ruby',reading:'とくべつかつどう'})`),'<ruby>特別活動<rt>とくべつかつどう</rt></ruby>');
 run(`getActiveProfile().displayWords={'地域探究':{reading:'ちいきたんきゅう',mode:'hiragana'}};`);assert.equal(run(`renderStudentText(getActiveProfile(),'地域探究')`),'ちいきたんきゅう');
 assert.equal(run(`getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName`),'国語');
 assert.equal(run(`studentHTML(getActiveProfile(),'<div data-name="国語">国語</div>')`),'<div data-name="国語">こくご</div>');
 assert.ok(!run(`renderStudentText(getActiveProfile(),'<script>',{mode:'ruby',reading:'<img>'})`).includes('<script>'));
 assert.equal(run(`encodeInlineName("先生's")`),'%E5%85%88%E7%94%9F%27s');
});

test('タブ切替で確定した履歴へ戻らず、設定・時数タブ内でUndo/Redoが働く',()=>{
 reset();for(const [id,el] of elements)if(id.endsWith('-modal'))el.classList.add('hidden');
 run(`pushHistory();getActiveProfile().className='確定する学級';switchMainTab('settings');undoAction();`);assert.equal(run(`getActiveProfile().className`),'確定する学級');assert.equal(run('historyStack.length'),0);
 run(`updateProfileSetting('shortRatio',0.75);undoAction();`);assert.equal(run(`getActiveProfile().shortRatio`),0.9);run('redoAction()');assert.equal(run(`getActiveProfile().shortRatio`),0.75);
 run(`switchMainTab('hours');toggleHaitoLock();`);assert.equal(run(`getActiveProfile().haitoLocked`),false);run('undoAction()');assert.equal(run(`getActiveProfile().haitoLocked`),true);
 run(`switchMainTab('annual');`);assert.equal(run('activeTab'),'editor');assert.ok(!html.includes('data-tab="annual"'));
});

test('新しい先生は表記モードを選択でき、他の先生の独自ブロックを引き継がない',()=>{
 reset();run(`registerBlock(getActiveProfile(),'subject','独自教科');modalEditContext={mode:'new'};`);
 for(const [id,value] of Object.entries({'profile-class-input':'1年ひまわり','profile-teacher-input':'先生','profile-type-select':'single','profile-grades-input':'1','profile-shift-mode':'toggle','profile-default-split':'split','profile-text-mode':'hiragana'}))element(id).value=value;
 run('saveProfileModal()');assert.equal(run('getActiveProfile().textMode'),'hiragana');assert.equal(run('getActiveProfile().grades[0]'),1);assert.equal(run(`subjectDefs(getActiveProfile()).some(s=>s.name==='独自教科')`),false);
 run(`saveStateToStorage();state=loadState();`);assert.equal(run('getActiveProfile().textMode'),'hiragana');
});


test('平日の臨時休業は平日と等幅、土日の休日も標準幅の65%以上を保つ',()=>{
 reset();const widths=run('defaultPrintColumnWidths(1000,92,[{holiday:true,weekend:true,size:22},{holiday:true,weekend:false,size:22},...Array.from({length:4},()=>({holiday:false})),{holiday:false,weekend:true}])');
 assert.equal(widths[2],widths[3]);assert.equal(widths[7],widths[3]);assert.ok(Math.abs(widths[1]/widths[3]-.65)<.001);assert.ok(Math.abs(widths.reduce((a,b)=>a+b,0)-1000)<.001);
});

test('授業と日課の直接入力では一覧追加を毎回オンで開く',()=>{
 reset();element('cell-register-blocks').checked=false;run("openCellModal('2026-12-21','p1','3')");assert.equal(element('cell-register-blocks').checked,true);
 element('list-register-blocks').checked=false;run("openListEditor('2026-12-21','mod')");assert.equal(element('list-register-blocks').checked,true);
});

test('使用中の教科は削除前に警告し、一覧削除でも授業・配当・時数を保持する',()=>{
 reset();const before=run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'year'))"),cell=run("JSON.stringify(getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1'))");
 element('block-kind').value='subject';element('block-existing').value='国語';run('requestCatalogDelete()');assert.equal(element('catalog-delete-modal').classList.contains('hidden'),false);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),false);
 run('confirmCatalogDelete()');assert.equal(run("blockNames(getActiveProfile(),'subject').includes('国語')"),false);assert.equal(run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'year'))"),before);assert.equal(run("JSON.stringify(getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1'))"),cell);
 assert.equal(run("registerBlock(getActiveProfile(),'subject','国語')"),false);assert.equal(run("blockNames(getActiveProfile(),'subject').includes('国語')"),false);
 run('saveStateToStorage();state=loadState()');assert.equal(run("blockNames(getActiveProfile(),'subject').includes('国語')"),false);assert.equal(run("blockNames(state.profiles[1],'subject').includes('国語')"),true);
 run("setCatalogHidden(getActiveProfile(),'subject','国語',false)");assert.equal(run("blockNames(getActiveProfile(),'subject').includes('国語')"),true);
});

test('未使用の独自項目も削除・復元でき、配当警告は対象学年だけを数える',()=>{
 reset();run("registerBlock(getActiveProfile(),'item','予備ノート');getActiveProfile().grades=[3];getActiveProfile().haito={3:{1:{kokugo:10}},4:{1:{kokugo:999}}};");
 const id=run("subjectForName(getActiveProfile(),'国語').id");run('getActiveProfile().haito={3:{1:{['+JSON.stringify(id)+']:10}},4:{1:{['+JSON.stringify(id)+']:999}}}');assert.equal(run("catalogUsage(getActiveProfile(),'subject','国語').allocations"),10);
 element('block-kind').value='item';element('block-existing').value='予備ノート';run('requestCatalogDelete()');assert.equal(run("blockNames(getActiveProfile(),'item').includes('予備ノート')"),false);run('requestCatalogDelete()');assert.equal(run("blockNames(getActiveProfile(),'item').includes('予備ノート')"),true);
});

test('教科の名前変更は集計IDと旧名の参照を保ち、日課・持ち物も既存週を更新する',()=>{
 reset();const id=run("subjectForName(getActiveProfile(),'国語').id"),before=run("computeSubjectStats(getActiveProfile(),3,'year').actual[subjectForName(getActiveProfile(),'国語').id]");
 assert.equal(run("renameCatalogBlock(getActiveProfile(),'subject','国語','ことば')"),true);assert.equal(run("subjectForName(getActiveProfile(),'ことば').id"),id);assert.equal(run("subjectForName(getActiveProfile(),'国語').id"),id);assert.equal(run("computeSubjectStats(getActiveProfile(),3,'year').actual[subjectForName(getActiveProfile(),'ことば').id]"),before);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName"),'ことば');assert.equal(run("renameCatalogBlock(getActiveProfile(),'subject','ことば','算数')"),false);
 run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','mod').list=['朝読書'];renameCatalogBlock(getActiveProfile(),'routine','朝読書','読書の時間')");assert.equal(run("getList(getActiveProfile(),'2026-12-21','mod')[0]"),'読書の時間');
 run("registerBlock(getActiveProfile(),'item','予備ノート');getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','items').list=['予備ノート'];getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].item='予備ノート';renameCatalogBlock(getActiveProfile(),'item','予備ノート','連絡ノート')");assert.equal(run("getList(getActiveProfile(),'2026-12-21','items')[0]"),'連絡ノート');assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].item"),'連絡ノート');
});

test('ふりがなは漢字だけに分割し、かな・括弧・句読点には付けない',()=>{
 reset();const output=(text,reading)=>run('renderStudentText(getActiveProfile(),'+JSON.stringify(text)+',{mode:"ruby",reading:'+JSON.stringify(reading)+'})');
 assert.equal(output('詩を楽しもう','しをたのしもう'),'<ruby>詩<rt>し</rt></ruby>を<ruby>楽<rt>たの</rt></ruby>しもう');
 assert.equal(output('書写（毛筆）','しょしゃ（もうひつ）'),'<ruby>書写<rt>しょしゃ</rt></ruby>（<ruby>毛筆<rt>もうひつ</rt></ruby>）');
 assert.equal(output('思いやり・親切','おもいやり・しんせつ'),'<ruby>思<rt>おも</rt></ruby>いやり・<ruby>親切<rt>しんせつ</rt></ruby>');assert.equal(output('えいご','えいご'),'えいご');
 run("var chosen=smartRubyParts('分数のたし算','ぶんすうのたしざん');chosen[2].enabled=false;");assert.equal(run("rubyTextHTML('分数のたし算','ぶんすうのたしざん',{},chosen)"),'<ruby>分数<rt>ぶんすう</rt></ruby>のたし算');
});

test('テンプレートの個別表記と選択した読み範囲を保存し、新しい内容には古い読みを流用しない',()=>{
 reset();run("openTemplateEditor();selectedPrintText='2:p1:3:topic';updateSelectedPrintTextMode('ruby');getPrintDesign(getDesignProfile()).textFormats[selectedPrintText]={mode:'ruby',base:'分数のたし算',reading:'ぶんすうのたしざん',rubyParts:smartRubyParts('分数のたし算','ぶんすうのたしざん').map(part=>({...part,enabled:part.text==='分数'}))};namePrintTemplate('読みの範囲');savePrintTemplate();closeTemplateEditor();state=loadState()");
 assert.ok(run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21')).includes('<ruby>分数<rt>ぶんすう</rt></ruby>のたし算')"));
 assert.equal(run("getActiveProfile().printTemplates[0].design.textFormats['2:p1:3:topic'].rubyParts[2].enabled"),false);
 assert.equal(run("printTextSpec(getPrintDesign(getActiveProfile()),'2:p1:3:topic','詩の世界').mode"),'ruby');assert.equal(run("printTextSpec(getPrintDesign(getActiveProfile()),'2:p1:3:topic','詩の世界').reading"),undefined);assert.equal(run("printTextSpec(getPrintDesign(getActiveProfile()),'2:p1:3:topic','詩の世界').rubyParts"),undefined);
});


test('サイト外実施時数を学年・学期別に加算し、年間と残時数へ反映・保存・Undoする',()=>{
 reset();const id=run("subjectForName(getActiveProfile(),'国語').id"),base=run("computeSubjectStats(getActiveProfile(),3,'term2').actual[subjectForName(getActiveProfile(),'国語').id]");
 run('updateExternalHours(3,"term2",'+JSON.stringify(id)+',12.5)');assert.equal(run('computeSubjectStats(getActiveProfile(),3,"term2").actual['+JSON.stringify(id)+']'),base+12.5);assert.equal(run('computeSubjectStats(getActiveProfile(),3,"term1").external['+JSON.stringify(id)+']'),0);assert.equal(run('computeSubjectStats(getActiveProfile(),4,"year").external['+JSON.stringify(id)+']'),0);
 run('updateExternalHours(3,"term1",'+JSON.stringify(id)+',20);saveStateToStorage();state=loadState()');assert.equal(run('computeSubjectStats(getActiveProfile(),3,"year").external['+JSON.stringify(id)+']'),32.5);run('undoAction()');assert.equal(run('externalHoursFor(getActiveProfile(),3,"year",'+JSON.stringify(id)+')'),12.5);
 run('updateExternalHours(3,"term2",'+JSON.stringify(id)+',-1)');assert.equal(run('externalHoursFor(getActiveProfile(),3,"year",'+JSON.stringify(id)+')'),12.5);
});

test('削除済みの教科は配当・集計から外れ、削除済みタブで復元できる',()=>{
 reset();run("hoursTab='active';setCatalogHidden(getActiveProfile(),'subject','国語',true);renderHoursView()");assert.equal(element('haito-table').innerHTML.includes("openSubjectEditor('%E5%9B%BD%E8%AA%9E')"),false);assert.equal(element('hours-stats-table').innerHTML.includes("openSubjectEditor('%E5%9B%BD%E8%AA%9E')"),false);
 run("setHoursTab('archive')");assert.ok(element('hours-archive').innerHTML.includes('国語'));assert.equal(element('hours-active-content').classList.contains('hidden'),true);run("restoreArchivedSubject(subjectForName(getActiveProfile(),'国語').id);setHoursTab('active')");assert.ok(element('haito-table').innerHTML.includes("openSubjectEditor('%E5%9B%BD%E8%AA%9E')"));
});

test('教科の完全削除は関連授業・退避データ・配当・サイト外時数を消し、別の教科と先生は保持する',()=>{
 reset();const other=run('JSON.stringify(state.profiles[1])');run("var purgeId=subjectForName(getActiveProfile(),'国語').id;setCatalogHidden(getActiveProfile(),'subject','国語',true);updateExternalHours(3,'term2',purgeId,12);getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').splitBackup={3:{subjectName:'国語'}};pushHistory();purgeSubject(getActiveProfile(),purgeId);saveStateToStorage();state=loadState()");
 assert.equal(run("subjectForName(getActiveProfile(),'国語')"),undefined);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3']?.subjectName"),undefined);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').splitBackup?.['3']?.subjectName"),undefined);assert.equal(run('externalHoursFor(getActiveProfile(),3,"year",purgeId)'),0);assert.equal(run('JSON.stringify(state.profiles[1])'),other);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-22','p1').sub['3'].subjectName"),'算数');run('undoAction()');assert.equal(run("subjectForName(getActiveProfile(),'国語').id"),run('purgeId'));
});

test('サイト外実施だけがある独自教科も、削除前の警告対象になる',()=>{
 reset();run("registerBlock(getActiveProfile(),'subject','校外学習');var outsideId=subjectForName(getActiveProfile(),'校外学習').id;updateExternalHours(3,'term2',outsideId,4)");assert.equal(run("catalogUsage(getActiveProfile(),'subject','校外学習').external"),4);assert.equal(run("catalogUsage(getActiveProfile(),'subject','校外学習').used"),true);
});

test('持ち物の詳細欄へドロップしたものは重複せず、教科は受け付けない',()=>{
 reset();element('cell-item-input').value='習字セット';run("dragPayload={source:'palette',kind:'item',name:'絵の具セット'};acceptCellItemDrop({preventDefault(){},stopPropagation(){}})");assert.equal(element('cell-item-input').value,'習字セット、絵の具セット');run("appendCellItem(encodeInlineName('絵の具セット'))");assert.equal(element('cell-item-input').value,'習字セット、絵の具セット');run("dragPayload={kind:'subject',name:'国語'}");assert.equal(run('acceptCellItemDrop({})'),false);
});

test('学年別持ち物を年のみの注記で集約し、合同・共通の持ち物は注記しない',()=>{
 reset();run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['4'].item='彫刻刀';getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['4'].itemGrades=[4]");assert.equal(run("dailyItemSummary(getActiveProfile(),'2026-12-21').find(i=>i.name==='彫刻刀').label"),'彫刻刀（4年のみ）');run("var commonEntry=getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2');commonEntry.isSplit=false;commonEntry.merged={subjectName:'図工',item:'彫刻刀'}");assert.equal(run("dailyItemSummary(getActiveProfile(),'2026-12-21').find(i=>i.name==='彫刻刀').label"),'彫刻刀');
});

test('画像の前後を一段ずつ繰り返して移動し、端では変更せずUndoできる',()=>{
 reset();run("openTemplateEditor();getPrintDesign(getDesignProfile()).images=[{id:'a'},{id:'b'},{id:'c'}];selectedDesignImage='a';arrangeDesignImage('forward');arrangeDesignImage('forward')");assert.equal(run("getPrintDesign(getDesignProfile()).images.map(i=>i.id).join('')"),'bca');const before=run('designHistory.length');run("arrangeDesignImage('forward')");assert.equal(run('designHistory.length'),before);run('undoPrintDesign()');assert.equal(run("getPrintDesign(getDesignProfile()).images.map(i=>i.id).join('')"),'bac');
});

test('トリミングは表示枠と画像の縮尺を保ち、回転後にもマウス方向で切り取れる',()=>{
 reset();const fixture={x:20,y:20,width:40,height:20,rotation:0,crop:{left:0,right:0,top:0,bottom:0}},cut=context.cropImageFromDrag(fixture,'e',-10,0);assert.equal(cut.crop.right,25);assert.equal(cut.width,30);assert.equal(cut.height,20);assert.equal(cut.x,20);assert.equal(cut.width/(1-cut.crop.right/100),40);
 const left=context.cropImageFromDrag(fixture,'w',10,0);assert.equal(left.x,30);assert.equal(left.width,30);assert.equal(left.crop.left,25);const rotated=context.cropImageFromDrag({...fixture,rotation:90},'e',0,-10);assert.ok(Math.abs(rotated.crop.right-25)<.0001);const limited=context.cropImageFromDrag(fixture,'e',-1000,0);assert.equal(limited.crop.right,94);assert.ok(limited.width>0);assert.equal(fixture.crop.right,0);
});

test('テンプレートの文字サイズ・下線・太字と表記を独立して保存し他の文字へ影響させない',()=>{
 reset();run("openTemplateEditor();getPrintDesign(getDesignProfile()).textFormats={'2:p1:3:topic':{mode:'kanji',fontSize:18,bold:true,underline:true}};namePrintTemplate('文字の書式');savePrintTemplate();closeTemplateEditor();state=loadState()");const output=run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21'))");assert.ok(output.includes('font-size:18px;font-weight:700;text-decoration:underline'));assert.ok(output.includes('>分数のたし算</span>'));assert.equal(run("getActiveProfile().printDesign.textFormats['2:p1:4:topic']"),undefined);
});

test('テンプレートの削除は他のテンプレートを保持し、初期化は保存前の下書きだけ変更する',()=>{
 reset();run("openTemplateEditor();namePrintTemplate('一つ目');savePrintTemplate();newPrintTemplate();namePrintTemplate('二つ目');savePrintTemplate();pendingTemplateAction='delete';confirmTemplateAction()");assert.equal(run('getActiveProfile().printTemplates.length'),1);assert.equal(run('getActiveProfile().printTemplates[0].name'),'一つ目');assert.equal(run('templateDraft.templateId'),null);
 run("getPrintDesign(getDesignProfile()).fontSize=22;getPrintDesign(getDesignProfile()).images=[{id:'dummy'}];pendingTemplateAction='reset';confirmTemplateAction()");assert.equal(run('getPrintDesign(getDesignProfile()).images.length'),0);assert.equal(run('getPrintDesign(getDesignProfile()).fontSize'),13);assert.equal(run('getActiveProfile().printTemplates.length'),1);
});

test('休日列のヘッダーと下校時刻を標準で同色にし、活動欄のみ・背景なしも選べる',()=>{
 reset();run("getActiveProfile().weekdayLayout='sun-sat'");const output=()=>run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21'))");assert.ok(output().includes('class="print-day-off-heading holiday-gray"'));assert.ok(output().includes('class="holiday-gray" data-print-key="0:dismissal:merged"'));run("getPrintDesign(getActiveProfile()).holidayFill='body'");assert.ok(!output().includes('class="print-day-off-heading holiday-gray"'));assert.ok(output().includes('class="" data-print-key="0:dismissal:merged"'));run("getPrintDesign(getActiveProfile()).holidayFill='none'");assert.ok(output().includes('class="holiday-none"'));
});

test('配布表示項目はテンプレート別に保存され、元の学級設定へ漏れない',()=>{
 reset();run("openTemplateEditor();togglePrintOption('topic',false);namePrintTemplate('単元なし');savePrintTemplate();closeTemplateEditor()");assert.equal(run('getActiveProfile().printOptions.topic'),true);assert.equal(run('getPrintDesign(getActiveProfile()).printOptions.topic'),false);assert.ok(!run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21')).includes('詩を楽しもう')"));
});

test('全ブロックのサイズ指定は個別の古いサイズを解除し、アイコン色と授業背景は別に保持する',()=>{
 reset();run("getActiveProfile().blockLooks={subject:{'国語':{fontSize:22,height:80,color:'#ff0000',lessonColor:'#123456'}}};openBlockManager('subject')");element('block-existing').value='__all__';run('loadBlockForm()');element('block-font').value='16';element('block-height').value='54';run('saveBlockForm()');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語').fontSize"),16);assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語').height"),54);assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語').color"),'#ff0000');assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#123456');
});

test('Sで現在の週へ移動でき、テーマと時数サイドバーは先生別に保存する',()=>{
 reset();run('goCurrentWeek()');const today=new Date(),iso=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');assert.equal(run('getActiveProfile().currentWeekMonday'),context.addDays(iso,-((today.getDay()+6)%7)));assert.equal(run("interactionSettings().bindings.currentWeek[0]"),'s');run("setTheme('dark');toggleHoursSidebar();saveStateToStorage();state=loadState()");assert.equal(run('getActiveProfile().theme'),'dark');assert.equal(run('getActiveProfile().showHoursSidebar'),false);assert.equal(run('state.profiles[1].theme'),undefined);
});


test('テンプレート名の番号を重ねず、連続した複製は番号を増やす',()=>{
 reset();assert.equal(context.uniqueTemplateName('マイテンプレート (2) (2) (2)',[{id:'a',name:'マイテンプレート'},{id:'b',name:'マイテンプレート (2)'}]),'マイテンプレート (3)');assert.equal(context.uniqueTemplateName('試案（2）（2）',[{id:'a',name:'試案'}]),'試案 (2)');
 run("openTemplateEditor();namePrintTemplate('配布用');savePrintTemplate();savePrintTemplate(true);savePrintTemplate(true)");assert.equal(run("getActiveProfile().printTemplates.map(t=>t.name).join('|')"),'配布用|配布用 (2)|配布用 (3)');run('savePrintTemplate()');assert.equal(run('getActiveProfile().printTemplates.length'),3);run('newPrintTemplate()');assert.match(run('templateDraft.name'),/^テンプレート \d{4}\/\d{2}\/\d{2}/);
});

test('直接入力はテンプレートだけへ保存し、元文章が変わった週では古い上書きを使わない',()=>{
 reset();const original=run("JSON.stringify(getActiveProfile().weeks)");run("openTemplateEditor();pushDesignHistory();storePrintTextOverride(getPrintDesign(getDesignProfile()),'2:p1:3:topic','分数のたし算','分数の復習');namePrintTemplate('直接入力');savePrintTemplate();closeTemplateEditor();state=loadState()");
 assert.equal(run("printTextValue(getPrintDesign(getActiveProfile()),'2:p1:3:topic','分数のたし算')"),'分数の復習');assert.equal(run("printTextValue(getPrintDesign(getActiveProfile()),'2:p1:3:topic','小数のかけ算')"),'小数のかけ算');assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),original);assert.ok(run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21')).includes('分数の復習')"));
});

test('直接入力のHTMLを文字として扱い、変更前の文章の読みを引き継がない',()=>{
 reset();run("var directDesign=getPrintDesign(getActiveProfile());storePrintTextOverride(directDesign,'custom:test','元の文章','<img src=x onerror=alert(1)>')");const out=run("printTextField(getActiveProfile(),directDesign,'custom:test','見出し','元の文章')");assert.ok(!out.includes('<img src'));assert.ok(out.includes('&lt;img'));
 run("storePrintTextOverride(directDesign,'custom:reading','分数','国語')");const literal=run("printTextField(getActiveProfile(),directDesign,'custom:reading','教科','分数',{mode:'ruby',reading:'ぶんすう'})");assert.ok(literal.endsWith('>国語</span>'));assert.ok(!literal.includes('<ruby>'));run("directDesign.textFormats['custom:reading'].literalText=false;directDesign.textFormats['custom:reading'].mode='ruby'");const ruby=run("printTextField(getActiveProfile(),directDesign,'custom:reading','教科','分数',{mode:'ruby',reading:'ぶんすう'})");assert.ok(ruby.includes('<ruby>国語<rt>こくご</rt></ruby>'));assert.ok(!ruby.includes('<rt>ぶんすう</rt>'));
});

test('B5縦横とA4の寸法・印刷設定・列幅を分けて保存する',()=>{
 reset();run("openTemplateEditor();updatePrintDesign('orientation','b5-portrait')");assert.deepEqual({...run('printPageSize(getDesignProfile())')},{width:182,height:257});const b5key=run("printColumnLayoutKey(getDesignProfile(),getVisibleDates(getDesignProfile(),'2026-12-21'))");assert.ok(b5key.startsWith('B5:portrait:'));run("namePrintTemplate('B5用');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run('getActiveProfile().printDesign.paperSize'),'B5');run("openTemplateEditor();updatePrintDesign('orientation','b5-landscape')");assert.deepEqual({...run('printPageSize(getDesignProfile())')},{width:257,height:182});run("updatePrintDesign('orientation','landscape')");assert.deepEqual({...run('printPageSize(getDesignProfile())')},{width:297,height:210});assert.ok(!run("printColumnLayoutKey(getDesignProfile(),getVisibleDates(getDesignProfile(),'2026-12-21'))").startsWith('B5:'));run('undoPrintDesign()');assert.equal(run('paperLabel(getDesignProfile())'),'B5');
});

test('ホイールの小さい変化で滑らかに拡大縮小し、20〜200%に制限する',()=>{
 reset();assert.ok(context.zoomFromWheel(1,-10)>1);assert.ok(context.zoomFromWheel(1,10)<1);assert.ok(context.zoomFromWheel(1,-1)<context.zoomFromWheel(1,-10));assert.equal(context.zoomFromWheel(2,-1000),2);assert.equal(context.zoomFromWheel(.2,1000),.2);
});

test('複式の学年見出しを学年ごとの同じ幅の列に分ける',()=>{
 reset();const out=run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],getVisibleDates(getActiveProfile(),'2026-12-21'))");assert.ok(out.includes('print-grades print-grade-columns'));assert.ok(out.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));assert.ok(out.includes('data-print-text="heading:grade:1:3"'));assert.ok(out.includes('data-print-text="heading:grade:1:4"'));assert.ok(!out.includes('>3・4年</span>'));
});

test('全体の背景設定は個別背景を解除し、アイコンと時間割の色は保つ',()=>{
 reset();run("getActiveProfile().blockLooks={subject:{'国語':{fill:'custom',background:'#ffaaaa',color:'#ff0000',lessonColor:'#123456'}},item:{'習字セット':{fill:'custom',background:'#aaeeff'}}};openBlockManager('subject')");element('block-existing').value='__all__';run('loadBlockForm()');element('block-fill').value='custom';element('block-background').value='#aabbcc';run('saveBlockForm()');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語').background"),'#aabbcc');assert.equal(run("blockAppearance(getActiveProfile(),'item','習字セット').background"),'#aabbcc');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語').color"),'#ff0000');assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#123456');
});

test('短文フィットは常にオンとし、読み設定の保存で直接入力と個別書式を失わない',()=>{
 reset();run("getActiveProfile().printDesign={version:2,autoFitText:false,headerMm:0,footerMm:0,fontSize:13,fontFamily:'gothic',images:[]};openTemplateEditor();getPrintDesign(getDesignProfile()).textFormats={'notice:caption':{textSource:'元の見出し',textValue:'学習の予定',bold:true,fontSize:16}};printReadingDraft={key:'notice:caption',text:'学習の予定',parts:smartRubyParts('学習の予定','がくしゅうのよてい')}");element('print-reading-mode').value='ruby';element('print-reading-full').value='がくしゅうのよてい';run('savePrintReadingEditor()');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['notice:caption'].textValue"),'学習の予定');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['notice:caption'].fontSize"),16);assert.equal(run('getPrintDesign(getDesignProfile()).autoFitText'),true);
});

test('Enterキーでトリミングを終え、通常の文字入力中のEnterと分離する',()=>{
 reset();for(const [id,el]of elements)if(id.endsWith('-modal'))el.classList.add('hidden');run("openTemplateEditor();cropImageId='crop-fixture'");listeners.get('keydown')[0]({key:'Enter',target:{isContentEditable:false,closest(){return null;}},preventDefault(){},stopPropagation(){}});assert.equal(run('cropImageId'),null);
});


test('既存の重複した番号名を連番へ整理し、保存済みID・デザイン・手動の下書き名は保つ',()=>{
 reset();run("getActiveProfile().printTemplates=[{id:'n1',name:'マイテンプレート',design:{fontSize:13}},{id:'n2',name:'マイテンプレート (2)',design:{fontSize:14}},{id:'n3',name:'マイテンプレート (2) (2)',design:{fontSize:15}},{id:'n4',name:'マイテンプレート (2) (2) (2)',design:{fontSize:16}}];getActiveProfile().printTemplateDraft={templateId:'n3',name:'マイテンプレート (2) (2)'};saveStateToStorage();state=loadState()");assert.equal(run("getActiveProfile().printTemplates.map(t=>t.name).join('|')"),'マイテンプレート|マイテンプレート (2)|マイテンプレート (3)|マイテンプレート (4)');assert.equal(run("getActiveProfile().printTemplates.find(t=>t.id==='n3').design.fontSize"),15);assert.equal(run('getActiveProfile().printTemplateDraft.name'),'マイテンプレート (3)');run("getActiveProfile().printTemplateDraft.name='自分で決めた下書き';normalizeTemplateNames(getActiveProfile())");assert.equal(run('getActiveProfile().printTemplateDraft.name'),'自分で決めた下書き');
});


test('ドラッグ中は移動せずCtrl・Shiftの押下と解放だけで表示を切り替える',()=>{
 reset();const ghost={textContent:'',classList:{toggle(){}}};context.testGhost=ghost;run("dragPayload={source:'cell',kind:'subject',data:{subjectName:'国語'},wasSplit:true};blockPointer={active:true,ghost:testGhost,target:null,outside:false}");
 listeners.get('keydown')[0]({key:'Control',ctrlKey:true});assert.equal(ghost.textContent,'コピー：国語');listeners.get('keydown')[0]({key:'Shift',ctrlKey:true,shiftKey:true});assert.equal(ghost.textContent,'コピー：国語（結合）');listeners.get('keyup')[0]({key:'Control',shiftKey:true});assert.equal(ghost.textContent,'国語（結合）');listeners.get('keyup')[0]({key:'Shift'});assert.equal(ghost.textContent,'国語');run('blockPointer=null;dragPayload=null');
});

test('結合・分割の表示を移動先とコピー後の形態に一致させる',()=>{
 reset();run("dragPayload={source:'cell',kind:'subject',dateISO:'2026-12-21',slotId:'p1',data:{subjectName:'国語'},wasSplit:true}");const target={dataset:{date:'2026-12-23',slot:'p3'}};assert.equal(context.blockDragCaption(run('getActiveProfile()'),run('dragPayload'),{shiftKey:true},target),'国語（分割）');assert.equal(context.blockDragCaption(run('getActiveProfile()'),run('dragPayload'),{ctrlKey:true,shiftKey:true},target),'コピー：国語（結合）');
 assert.equal(run("dragShapeSplit(getActiveProfile(),dragPayload,{isSplit:false,dateISO:'2026-12-23',slotId:'p3'},true,true)"),false);run("getActiveProfile().shiftDropMode='merge'");assert.equal(context.blockDragCaption(run('getActiveProfile()'),run('dragPayload'),{shiftKey:true},target),'国語（結合）');
});

test('授業の持ち物を曜日欄から消す前に確認し、キャンセルとUndoで保持する',()=>{
 reset();run("getList(getActiveProfile(),'2026-12-24','items');requestItemRemoval('2026-12-24',encodeInlineName('習字セット'))");assert.equal(element('item-remove-modal').classList.contains('hidden'),false);assert.ok(run("itemLessonReferences(getActiveProfile(),'2026-12-24','習字セット')")>=2);run('closeItemRemoval()');assert.ok(run("itemLessonReferences(getActiveProfile(),'2026-12-24','習字セット')")>=2);
 run("requestItemRemoval('2026-12-24',encodeInlineName('習字セット'));confirmItemRemoval()");assert.equal(run("itemLessonReferences(getActiveProfile(),'2026-12-24','習字セット')"),0);assert.ok(!run("dailyItemSummary(getActiveProfile(),'2026-12-24').some(i=>i.name==='習字セット')"));run('undoAction()');assert.ok(run("itemLessonReferences(getActiveProfile(),'2026-12-24','習字セット')")>=2);
});

test('持ち物の削除は分割バックアップにも反映し、別の日や別の品は変えない',()=>{
 reset();run("var row=getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-24','p1');row.sub['3'].item='習字セット、連絡帳';row.splitBackup={3:{subjectName:'国語',item:'習字セット'}};getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-25','p1').sub['3']={subjectName:'国語',item:'習字セット'};removeDayItem(getActiveProfile(),'2026-12-24','習字セット')");assert.equal(run("row.sub['3'].item"),'連絡帳');assert.equal(run("row.splitBackup['3'].item"),'');assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-25','p1').sub['3'].item"),'習字セット');
 run("getList(getActiveProfile(),'2026-12-21','items').push('null')");assert.equal(run("removeTimetableBlock({source:'list',dateISO:'2026-12-21',slotId:'items',name:null})"),false);assert.equal(run("getList(getActiveProfile(),'2026-12-21','items')[0]"),'null');
});

test('直接登録した持ち物だけなら即座に削除でき、授業内容を消さない',()=>{
 reset();run("getList(getActiveProfile(),'2026-12-21','items').push('予備ノート');requestItemRemoval('2026-12-21',encodeInlineName('予備ノート'))");assert.equal(run("getList(getActiveProfile(),'2026-12-21','items').length"),0);assert.equal(element('item-remove-modal').classList.contains('hidden'),true);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName"),'国語');
});

test('Ctrl選択の追加・解除と複数箇所の表記変更を1操作として保存・復元する',()=>{
 reset();run("openTemplateEditor();togglePrintText('row:p1:label');togglePrintText('row:p2:label');updateSelectedPrintTextMode('hiragana')");assert.equal(run('printTextTargets().length'),2);assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p1:label'].mode"),'hiragana');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p2:label'].mode"),'hiragana');run('undoPrintDesign()');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats?.['row:p1:label']"),undefined);run('undoPrintDesign(true)');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p2:label'].mode"),'hiragana');run("togglePrintText('row:p1:label')");assert.equal(run('printTextTargets().length'),1);run("namePrintTemplate('複数選択');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run("getActiveProfile().printDesign.textFormats['row:p2:label'].mode"),'hiragana');
});

test('複数のサイズ・太字・文字内容を一括変更し、元の文章は個別に保つ',()=>{
 reset();run("openTemplateEditor();selectedPrintText='row:p2:label';selectedPrintTexts=['row:p1:label','row:p2:label']");
 const oldQuery=context.document.querySelector,oldStyle=context.getComputedStyle,rows=new Map();for(const [key,text]of [['row:p1:label','1校時'],['row:p2:label','2校時']]){const el=element('batch-'+key);el.dataset={printText:key,printSource:encodeURIComponent(text),printBase:encodeURIComponent(text),printMode:'kanji',printTextLabel:'校時'};rows.set(key,el);}
 context.document.querySelector=selector=>rows.get(selector.match(/data-print-text="([^"]+)"/)?.[1])||null;context.getComputedStyle=()=>({fontSize:'13px',fontWeight:'400',textDecorationLine:'none'});
 run("changeSelectedTextStyle('fontSize',1);changeSelectedTextStyle('bold')");assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p1:label'].fontSize"),14);assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p2:label'].bold"),true);element('batch-print-text').value='学習';run('applyBatchPrintText()');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p1:label'].textSource"),'1校時');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p2:label'].textSource"),'2校時');assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['row:p2:label'].textValue"),'学習');
 context.document.querySelector=oldQuery;context.getComputedStyle=oldStyle;
});

test('下校時刻は標準でCtrl/⌘ホイールだけを受け付け、無効化や別キーにも対応する',()=>{
 reset();assert.equal(run('interactionSettings().dialWheelModifier'),'mod');for(const [keys,expected]of [[{},false],[{ctrlKey:true},true],[{metaKey:true},true],[{shiftKey:true},false]])assert.equal(Boolean(context.wheelDialAllowed(keys)),expected);
 assert.ok(context.wheelDialAllowed({shiftKey:true},{dialWheelModifier:'shift'}));assert.ok(!context.wheelDialAllowed({ctrlKey:true},{dialWheelModifier:'disabled'}));
 const attrs=new Map([['aria-valuenow','15'],['aria-valuemax','23']]),dial={dataset:{date:'2026-12-21',part:'hour'},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),querySelector:()=>({textContent:''})};let prevented=false;const e={target:{closest:()=>dial},deltaX:0,deltaY:-120,deltaMode:0,preventDefault(){prevented=true;},stopPropagation(){}};
 context.timeDialWheel(e);assert.equal(attrs.get('aria-valuenow'),'15');assert.equal(prevented,false);context.timeDialWheel({...e,ctrlKey:true});assert.equal(attrs.get('aria-valuenow'),'14');assert.equal(prevented,true);run("getActiveProfile().interactionSettings={dialWheelModifier:'disabled'};saveStateToStorage();state=loadState()");assert.equal(run('interactionSettings().dialWheelModifier'),'disabled');context.timeDialWheel({...e,ctrlKey:true});assert.equal(attrs.get('aria-valuenow'),'14');
});

test('上下中央は余白を等分し、授業ブロックの形は先生別で時数と印刷内容を変えない',()=>{
 reset();assert.equal(context.printVerticalOffset(1000,600,'center'),200);assert.equal(context.printVerticalOffset(1000,600,'top'),0);assert.equal(context.printVerticalOffset(600,1000,'center'),0);
 const stats=run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'year'))");run("setLessonShape('rounded');saveStateToStorage();state=loadState()");assert.equal(run('getActiveProfile().lessonShape'),'rounded');assert.equal(run('state.profiles[1].lessonShape'),undefined);assert.equal(run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'year'))"),stats);run("openTemplateEditor();setPrintVerticalAlign('center');namePrintTemplate('上下中央');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run('getActiveProfile().printDesign.verticalAlign'),'center');
});

test('ライトの配色を維持し、ダークと高コントラストは別の初期配色を使う',()=>{
 reset();run("getActiveProfile().blockLooks={subject:{'国語':{lessonColor:'#ffeeee',textColor:'#332222',reading:'こくご'}}};getActiveProfile().paletteAppearance={fill:'custom',background:'#aabbcc'}");
 assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#ffeeee');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','light').textColor"),'#332222');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','dark').background"),'#293740');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','dark').textColor"),'#edf4f2');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','contrast').textColor"),'#000000');assert.equal(run("themeBlockLook(getActiveProfile(),'subject','国語','dark').reading"),'こくご');
});

test('モード別の背景・文字色は保存再読込と先生切替で混ざらない',()=>{
 reset();run("saveThemeBlockSpec(getActiveProfile(),'item','習字セット',{lessonColor:'#425b6d',textColor:'#d8f3ff',fill:'match',reading:'しゅうじせっと',mode:'hiragana'},'dark');saveStateToStorage();state=loadState()");
 assert.equal(run("blockAppearance(getActiveProfile(),'item','習字セット','dark').textColor"),'#d8f3ff');assert.equal(run("lessonBackground({...getActiveProfile(),theme:'dark'},'習字セット','item')"),'#425b6d');assert.notEqual(run("blockAppearance(getActiveProfile(),'item','習字セット','light').textColor"),'#d8f3ff');assert.notEqual(run("blockAppearance(state.profiles[1],'item','習字セット','dark').textColor"),'#d8f3ff');assert.equal(run("themeBlockLook(getActiveProfile(),'item','習字セット','light').mode"),'hiragana');
});

test('モード別の全体文字色・背景変更は同じモードの個別指定だけ解除する',()=>{
 reset();run("saveThemeBlockSpec(getActiveProfile(),'subject','国語',{textColor:'#aaeeff',background:'#112233',fill:'custom'},'dark');saveThemeBlockSpec(getActiveProfile(),'subject','国語',{textColor:'#445566',background:'#ffffff',fill:'custom'},'light');saveThemeBlockSpec(getActiveProfile(),'subject','__all__',{textColor:'#ffffff',background:'#223344',fill:'custom',fontSize:16,height:50,mode:'kanji'},'dark')");
 assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','dark').textColor"),'#ffffff');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','dark').background"),'#223344');assert.equal(run("blockAppearance(getActiveProfile(),'subject','国語','light').textColor"),'#445566');
});

test('日課と授業由来の持ち物に背景色・文字色を反映し、削除動作を保つ',()=>{
 reset();run("getActiveProfile().blockLooks={routine:{'朝読書':{lessonColor:'#ddeeff',textColor:'#123456'}},item:{'習字セット':{lessonColor:'#ffeedd',textColor:'#654321'}}}");
 const routine=run("renderListCell(getActiveProfile(),'2026-12-21',{id:'mod'},getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','mod'))");assert.ok(routine.includes('--entry-text:#123456'));assert.ok(routine.includes('--entry-bg:#ddeeff'));assert.ok(routine.includes('removeListItem'));
 const items=run("renderListCell(getActiveProfile(),'2026-12-24',{id:'items'},getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-24','items'))");assert.ok(items.includes('--entry-text:#654321'));assert.ok(items.includes('requestItemRemoval'));
});

test('名称変更と完全削除は各モードの配色にも反映する',()=>{
 reset();run("saveThemeBlockSpec(getActiveProfile(),'subject','国語',{lessonColor:'#112233',textColor:'#ffffff'},'dark');renameCatalogBlock(getActiveProfile(),'subject','国語','ことば')");assert.equal(run("themeBlockLook(getActiveProfile(),'subject','ことば','dark').lessonColor"),'#112233');assert.equal(run("themeBlockLook(getActiveProfile(),'subject','国語','dark').lessonColor"),undefined);run("purgeSubject(getActiveProfile(),'kokugo')");assert.equal(run("themeBlockLook(getActiveProfile(),'subject','ことば','dark').lessonColor"),undefined);
});

test('ダークモードの標準教科カードは明るい文字で読みやすくする',()=>{
 reset();const luminance=hex=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
 for(const name of run('subjectDefs(getActiveProfile()).map(s=>s.name)')){const bg=run(`lessonBackground({...getActiveProfile(),theme:'dark'},${JSON.stringify(name)})`),fg=run(`blockAppearance(getActiveProfile(),'subject',${JSON.stringify(name)},'dark').textColor`);assert.ok((luminance(fg)+.05)/(luminance(bg)+.05)>=4.5,name);}
});

test('日課と持ち物の一括設定は種類ごとに個別指定を解除し、他の種類を保つ',()=>{
 reset();run("getActiveProfile().blockLooks={routine:{'朝読書':{lessonColor:'#112233',textColor:'#334455'}},item:{'習字セット':{lessonColor:'#445566'}}};saveThemeBlockSpec(getActiveProfile(),'routine','__all__',{lessonColor:'#d9eee5',textColor:'#164631',fill:'match',fontSize:16,height:48},'light')");
 assert.equal(run("lessonBackground(getActiveProfile(),'朝読書','routine')"),'#d9eee5');assert.equal(run("lessonBackground(getActiveProfile(),'朝学習','routine')"),'#d9eee5');assert.equal(run("blockAppearance(getActiveProfile(),'routine','朝読書').textColor"),'#164631');assert.equal(run("lessonBackground(getActiveProfile(),'習字セット','item')"),'#445566');
 run("saveThemeBlockSpec(getActiveProfile(),'item','__all__',{lessonColor:'#eeddff',textColor:'#332244',fill:'match'},'light');saveStateToStorage();state=loadState()");assert.equal(run("blockAppearance(getActiveProfile(),'item','習字セット').background"),'#eeddff');assert.equal(run("lessonBackground(getActiveProfile(),'朝読書','routine')"),'#d9eee5');
});

test('日課の一括設定はダークだけに保存でき、あとから個別に上書きできる',()=>{
 reset();run("saveThemeBlockSpec(getActiveProfile(),'routine','__all__',{lessonColor:'#234567',textColor:'#ffffff',fill:'match'},'dark')");assert.equal(run("blockAppearance(getActiveProfile(),'routine','朝読書','dark').background"),'#234567');assert.notEqual(run("blockAppearance(getActiveProfile(),'routine','朝読書','light').background"),'#234567');run("saveThemeBlockSpec(getActiveProfile(),'routine','朝読書',{lessonColor:'#345678'},'dark')");assert.equal(run("blockAppearance(getActiveProfile(),'routine','朝読書','dark').background"),'#345678');assert.equal(run("blockAppearance(getActiveProfile(),'routine','朝学習','dark').background"),'#234567');
});

test('リストの連続クリックは標準400msを超えると編集を開かない',()=>{
 reset();const original=context.openPaletteBlock;let opened=0;context.openPaletteBlock=()=>opened++;
 const source={dataset:{paletteKind:'subject',paletteName:'国語'}},event={clientX:10,clientY:20};run('lastPaletteTap=null');context.consumePaletteTap(source,event,1000);context.consumePaletteTap(source,event,3000);assert.equal(opened,0);context.consumePaletteTap(source,event,3300);assert.equal(opened,1);context.consumePaletteTap(source,event,3400);assert.equal(opened,1);context.openPaletteBlock=original;
});

test('ダブルクリックは違う項目・遠い位置のクリックを合算しない',()=>{
 reset();const original=context.openPaletteBlock;let opened=0;context.openPaletteBlock=()=>opened++;
 const a={dataset:{paletteKind:'item',paletteName:'A'}},b={dataset:{paletteKind:'item',paletteName:'B'}},event={clientX:0,clientY:0};run('lastPaletteTap=null');context.consumePaletteTap(a,event,1000);context.consumePaletteTap(b,event,1100);context.consumePaletteTap(b,{clientX:20,clientY:0},1200);assert.equal(opened,0);context.consumePaletteTap(b,{clientX:21,clientY:0},1300);assert.equal(opened,1);context.openPaletteBlock=original;
});

test('リスト編集のジェスチャーと間隔は先生ごとに保存し、右クリックモードでは連続クリックを無視する',()=>{
 reset();run("getActiveProfile().interactionSettings={paletteEditGesture:'right',paletteDoubleClickMs:600};saveStateToStorage();state=loadState()");assert.equal(run('paletteDoubleClickDelay()'),600);assert.equal(run('interactionSettings(state.profiles[1]).paletteEditGesture'),'double');
 const original=context.openPaletteBlock;let opened=0;context.openPaletteBlock=()=>opened++;const source={dataset:{paletteKind:'routine',paletteName:'朝読書'}},e={clientX:0,clientY:0};context.consumePaletteTap(source,e,1000);context.consumePaletteTap(source,e,1100);assert.equal(opened,0);let prevented=false;context.paletteContextMenu({target:{closest:()=>source},preventDefault(){prevented=true;},stopPropagation(){}});assert.equal(opened,1);assert.equal(prevented,true);context.openPaletteBlock=original;
});

test('長めの間隔設定では500msの連続クリックを受け付ける',()=>{
 reset();run("getActiveProfile().interactionSettings={paletteEditGesture:'both',paletteDoubleClickMs:600};lastPaletteTap=null");const original=context.openPaletteBlock;let opened=0;context.openPaletteBlock=()=>opened++;const source={dataset:{paletteKind:'subject',paletteName:'算数'}},e={clientX:0,clientY:0};context.consumePaletteTap(source,e,1000);context.consumePaletteTap(source,e,1500);assert.equal(opened,1);context.openPaletteBlock=original;
});

test('発行日と曜日横の日付は独立して表示し、旧テンプレートでも曜日の日付を保持する',()=>{
 reset();run("getActiveProfile().printOptions.date=false");const build=()=>run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");
 let sheet=build();assert.ok(!sheet.includes('data-print-text="heading:issue"'));assert.ok(sheet.includes('class="print-date"'));run("getActiveProfile().printOptions.dayDates=false;getActiveProfile().printOptions.date=true");sheet=build();assert.ok(sheet.includes('data-print-text="heading:issue"'));assert.ok(!sheet.includes('class="print-date"'));assert.ok(sheet.includes('class="print-weekday"'));
});

test('画像の回転リセットと削除は切り取りを壊さず、専用履歴で復元できる',()=>{
 reset();run("openTemplateEditor();getPrintDesign(getDesignProfile()).images=[{id:'rotate-test',src:'fixture',x:40,y:40,width:30,height:20,aspect:1.5,rotation:32,crop:{left:5,right:0,top:3,bottom:0}}];selectedDesignImage='rotate-test';updateImageRotation(0)");assert.equal(run('getPrintDesign(getDesignProfile()).images[0].rotation'),0);assert.equal(run('getPrintDesign(getDesignProfile()).images[0].crop.left'),5);run('undoPrintDesign()');assert.equal(run('getPrintDesign(getDesignProfile()).images[0].rotation'),32);run("selectedDesignImage='rotate-test';removeDesignImage()");assert.equal(run('getPrintDesign(getDesignProfile()).images.length'),0);run('undoPrintDesign()');assert.equal(run('getPrintDesign(getDesignProfile()).images.length'),1);
});

test('左の学期だけを切り替え、年間合計は常に右の表として保持する',()=>{
 reset();run("haitoGrade=3;updateExternalHours(3,'term1','kokugo',12.5);updateExternalHours(3,'term2','kokugo',7);setHoursStatsTerm('term1')");let content=element('hours-stats-table').innerHTML;assert.ok(content.includes('data-stats-scope="term1"'));assert.ok(!content.includes('data-stats-scope="term2"'));assert.equal((content.match(/class="hours-stat-card"/g)||[]).length,2);const annual=content.split('data-stats-scope="year"')[1];assert.ok(annual.includes('19.5'));assert.ok(!annual.includes('type="number"'));run("setHoursStatsTerm('term3')");content=element('hours-stats-table').innerHTML;assert.ok(content.includes('data-stats-scope="term3"'));assert.ok(content.includes('data-stats-scope="year"'));assert.ok(!content.includes('data-stats-scope="term1"'));
});

test('学期の選択を先生別に保存し、切り替えとUndoでも入力時数を維持する',()=>{
 reset();run("haitoGrade=3;getActiveProfile().hoursStatsVisibility={term1:false,year:false};updateExternalHours(3,'term1','kokugo',15);setHoursStatsTerm('term1');saveStateToStorage();state=loadState();renderHoursStats()");assert.ok(element('hours-stats-table').innerHTML.includes('data-stats-scope="term1"'));assert.ok(element('hours-stats-table').innerHTML.includes('data-stats-scope="year"'));assert.equal(run("externalHoursFor(getActiveProfile(),3,'term1','kokugo')"),15);assert.equal(run('state.profiles[1].hoursStatsTerm'),undefined);run("setHoursStatsTerm('term2');undoAction()");assert.equal(run('getActiveProfile().hoursStatsTerm'),'term1');assert.equal(run("externalHoursFor(getActiveProfile(),3,'term1','kokugo')"),15);
});

test('編集ボタンは標準表示、追加ボタンは新規入力、個別選択はその項目を開く',()=>{
 reset();run("openBlockManager('routine')");assert.equal(element('block-existing').value,'__all__');run("openBlockCreator('item')");assert.equal(element('block-existing').value,'');assert.equal(element('block-name').value,'');element('block-name').value='観察ケース';run('saveBlockForm()');assert.equal(run("blockNames(getActiveProfile(),'item').includes('観察ケース')"),true);run("openPaletteBlock('item',encodeInlineName('観察ケース'))");assert.equal(element('block-existing').value,'観察ケース');
});

test('時間割と一覧の文字色は別々に保存でき、一致チェックで再び連動する',()=>{
 reset();run("openBlockManager('subject')");element('block-existing').value='算数';run('loadBlockForm()');element('block-match-text').checked=false;element('block-list-text').value='#993322';element('block-text-color').value='#123456';element('block-fill').value='match';run('saveBlockForm();saveStateToStorage();state=loadState()');assert.equal(run("blockAppearance(getActiveProfile(),'subject','算数').textColor"),'#123456');assert.equal(run("blockAppearance(getActiveProfile(),'subject','算数').listTextColor"),'#993322');run("openPaletteBlock('subject',encodeInlineName('算数'))");element('block-match-text').checked=true;run('saveBlockForm()');assert.equal(run("blockAppearance(getActiveProfile(),'subject','算数').listTextColor"),'#123456');
});

test('標準の時間割背景を直接変更した場合だけ個別背景もまとめて更新する',()=>{
 reset();run("getActiveProfile().blockLooks={subject:{'国語':{lessonColor:'#ffeeee'}}};openBlockManager('subject')");element('block-lesson-color').value='#ddeeff';element('block-lesson-color').dataset.changed='true';run('saveBlockForm()');assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#ddeeff');assert.equal(run("lessonBackground(getActiveProfile(),'算数')"),'#ddeeff');assert.notEqual(run("lessonBackground(state.profiles[1],'国語')"),'#ddeeff');
});

test('ヘルプをクリックすると待たずに説明を表示し、通常のヘルプ消去も機能する',()=>{
 reset();const help={dataset:{hoverTip:'色の説明'},getAttribute(){return null;},removeAttribute(){},getBoundingClientRect(){return {left:20,bottom:50};}};let prevented=false;context.window.innerWidth=1280;context.window.innerHeight=720;context.clickHelpTooltip({target:{closest:()=>help},preventDefault(){prevented=true;},stopPropagation(){}});assert.equal(element('smart-hover-tooltip').textContent,'色の説明');assert.equal(element('smart-hover-tooltip').style.opacity,'1');assert.equal(prevented,true);run('hideHoverTooltip()');assert.equal(element('smart-hover-tooltip').style.opacity,'0');
});

test('削除した教科をひらがなで再入力しても別項目として復活させない',()=>{
 reset();run("setCatalogHidden(getActiveProfile(),'subject','国語',true)");assert.equal(run("registerBlock(getActiveProfile(),'subject','こくご')"),false);assert.equal(run("blockNames(getActiveProfile(),'subject').includes('こくご')"),false);
});

test('削除状態は漢字・ひらがな・ふりがなと全配色の切り替えで保持する',()=>{
 reset();run("setCatalogHidden(getActiveProfile(),'subject','こくご',true);setCatalogHidden(getActiveProfile(),'routine','あさどくしょ',true);setCatalogHidden(getActiveProfile(),'item','しゅうじせっと',true)");
 for(const mode of ['kanji','hiragana','ruby'])for(const theme of ['light','dark','contrast']){run(`saveClassTextMode('${mode}');setTheme('${theme}');saveStateToStorage();state=loadState()`);assert.equal(run("blockNames(getActiveProfile(),'subject').includes('国語')"),false);assert.equal(run("blockNames(getActiveProfile(),'routine').includes('朝読書')"),false);assert.equal(run("blockNames(getActiveProfile(),'item').includes('習字セット')"),false);assert.equal(run("isCatalogHidden(state.profiles[1],'subject','国語')"),false);}
 assert.ok(run("getActiveProfile().hiddenSubjectIds.includes('kokugo')"));assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].subjectName"),'国語');
});

test('旧データの削除名を移行しても、別IDで登録済みのかな名は巻き込まない',()=>{
 reset();run("getActiveProfile().hiddenBlocks={subject:['国語'],item:['しゅうじせっと']};getActiveProfile().customSubjects=[{id:'legacy-kokugo',name:'こくご',color:'#64748b'}];saveStateToStorage();state=loadState()");assert.equal(run("blockNames(getActiveProfile(),'subject').includes('こくご')"),true);assert.equal(run("blockNames(getActiveProfile(),'item').includes('習字セット')"),false);assert.equal(run("getActiveProfile().customSubjects.length"),1);run("setCatalogHidden(getActiveProfile(),'subject','国語',false)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),false);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','こくご')"),false);
});

test('削除中の教科を改名してもIDで保持し、復元後に古い別表記の削除を残さない',()=>{
 reset();run("setCatalogHidden(getActiveProfile(),'subject','国語',true);renameCatalogBlock(getActiveProfile(),'subject','国語','ことば');saveStateToStorage();state=loadState()");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','ことば')"),true);assert.equal(run("registerBlock(getActiveProfile(),'subject','国語')"),false);run("setCatalogHidden(getActiveProfile(),'subject','ことば',false)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','ことば')"),false);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),false);
});

test('日課と持ち物の別表記を再入力しても削除状態を解除したり重複登録したりしない',()=>{
 reset();run("setCatalogHidden(getActiveProfile(),'routine','朝読書',true);setCatalogHidden(getActiveProfile(),'item','体操服',true)");assert.equal(run("registerBlock(getActiveProfile(),'routine','あさどくしょ')"),false);assert.equal(run("registerBlock(getActiveProfile(),'item','たいそうふく')"),false);assert.equal(run("registerBlock(getActiveProfile(),'item','タイソウフク')"),false);assert.equal(run("isCatalogHidden(getActiveProfile(),'item','体操服')"),true);
});

test('外部時数の入力では表の要素を置き換えず、年間合計だけをその場で更新する',()=>{
 reset();run('haitoGrade=3');const originalQuery=context.document.querySelectorAll,originalRender=context.renderHoursView;let redraws=0;context.renderHoursView=()=>redraws++;
 const makeRow=scope=>({dataset:{subjectId:'shakai'},closest:()=>({dataset:{statsScope:scope}}),cells:Array.from({length:6},()=>({textContent:'',querySelector(){return this;}}))}),term=makeRow('term1'),year=makeRow('year');const cells=term.cells;context.document.querySelectorAll=()=>[term,year];run("updateExternalHours(3,'term1','shakai',12.5)");assert.equal(redraws,0);assert.equal(term.cells,cells);assert.equal(term.cells[4].textContent,12.5);assert.equal(year.cells[3].textContent,12.5);assert.equal(year.cells[4].textContent,12.5);context.document.querySelectorAll=originalQuery;context.renderHoursView=originalRender;
});

test('週コピーは授業・日課・持ち物・書式と休日のスナップショットを保持する',()=>{
 reset();run(`var copiedProfile=getActiveProfile(),copiedSource=ensureWeekData(copiedProfile,copiedProfile.currentWeekMonday);getList(copiedProfile,'2026-12-21','mod').push('特別日課');copiedSource.title='コピー元';copiedSource.notice='お知らせ';copiedSource.format={font:'maru',size:15};copiedSource.dayTypes={'2026-12-24':'holiday'};copiedSource.holidayNames={'2026-12-24':'学校休業日'};copyCurrentWeek();copiedSource.notice='変更後';copiedSource.cells['2026-12-21'].p1.sub['3'].topic='変更後'`);
 assert.equal(run('getActiveProfile().weekClipboard.week.notice'),'お知らせ');assert.equal(run("getActiveProfile().weekClipboard.week.cells['2026-12-21'].p1.sub['3'].topic"),'詩を楽しもう');
 run("shiftWeek(3);pasteCopiedWeek()");const pasted=JSON.parse(run('JSON.stringify(ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday))'));
 assert.equal(pasted.title,'コピー元');assert.equal(pasted.notice,'お知らせ');assert.equal(pasted.format.font,'maru');assert.equal(pasted.dayTypes['2027-01-14'],'holiday');assert.equal(pasted.holidayNames['2027-01-14'],'学校休業日');assert.equal(pasted.cells['2027-01-11'].p1.sub['3'].topic,'詩を楽しもう');assert.ok(!pasted.cells['2026-12-21']);assert.ok(JSON.stringify(pasted).includes('習字セット'));assert.ok(JSON.stringify(pasted).includes('朝読書'));
});

test('週コピーは非表示の曜日も曜日の位置で移し、年越し・うるう日にも対応する',()=>{
 reset();run(`var edgeClip={monday:'2028-02-28',week:{cells:{'2028-02-27':{name:'前日曜'},'2028-02-29':{name:'火曜'},'2028-03-05':{name:'翌日曜'}},patterns:{'2028-03-04':'short'},dismissals:{'2028-02-29':'14:30'}}};var edgePaste=remapCopiedWeek(edgeClip,'2026-12-28')`);
 assert.equal(run("edgePaste.cells['2026-12-27'].name"),'前日曜');assert.equal(run("edgePaste.cells['2026-12-29'].name"),'火曜');assert.equal(run("edgePaste.cells['2027-01-03'].name"),'翌日曜');assert.equal(run("edgePaste.patterns['2027-01-02']"),'short');assert.equal(run("edgePaste.dismissals['2026-12-29']"),'14:30');assert.equal(run("edgeClip.week.cells['2028-02-29'].name"),'火曜');
});

test('週の貼り付けは1回のUndo・Redoで戻せ、コピー元は変更しない',()=>{
 reset();run("copyCurrentWeek();var sourceBeforePaste=JSON.stringify(getActiveProfile().weeks['2026-12-21']);shiftWeek(1);ensureWeekData(getActiveProfile(),'2026-12-28').notice='移動先の元データ';var destinationBeforePaste=JSON.stringify(getActiveProfile().weeks['2026-12-28']);pasteCopiedWeek()");assert.equal(run('historyStack.length'),1);assert.equal(run("JSON.stringify(getActiveProfile().weeks['2026-12-21'])"),run('sourceBeforePaste'));
 const after=run("JSON.stringify(getActiveProfile().weeks['2026-12-28'])");run('undoAction()');assert.equal(run("JSON.stringify(getActiveProfile().weeks['2026-12-28'])"),run('destinationBeforePaste'));run('redoAction()');assert.equal(run("JSON.stringify(getActiveProfile().weeks['2026-12-28'])"),after);
});

test('週のコピー内容は再読み込みしても残り、先生ごとに独立する',()=>{
 reset();run('copyCurrentWeek();state=loadState();updateWeekPasteButton()');assert.equal(element('paste-week-button').disabled,false);assert.equal(run('getActiveProfile().weekClipboard.monday'),'2026-12-21');run('state.activeProfileId=state.profiles[1].id;updateWeekPasteButton()');assert.equal(element('paste-week-button').disabled,true);const before=run('JSON.stringify(state)');run('pasteCopiedWeek()');assert.equal(run('JSON.stringify(state)'),before);assert.equal(run('historyStack.length'),0);
});

test('保存確認は標準で左クリック無効・右クリック保存・外側クリック破棄',()=>{
 reset();const inner={closest:()=>null},outer={closest:()=>null};for(const [kind,target,expected] of [['left',inner,null],['right',inner,'save'],['left',outer,'discard'],['right',outer,'save']]){let result=null,prevented=false;context.fixtureResolver=v=>result=v;run('confirmResolver=fixtureResolver');context.confirmMouseAction({target,currentTarget:outer,preventDefault(){prevented=true;},stopPropagation(){}},kind);assert.equal(result,expected);assert.equal(prevented,expected!==null);}
});

test('保存確認のマウス操作は無効化・再割当でき、ボタンやヘルプの操作を横取りしない',()=>{
 reset();run("getActiveProfile().interactionSettings={confirmLeft:'none',confirmRight:'discard',confirmOutside:'cancel'}");const inner={closest:()=>null},outer={closest:()=>null};let result=null;context.fixtureResolver=v=>result=v;run('confirmResolver=fixtureResolver');context.confirmMouseAction({target:inner,currentTarget:outer,preventDefault(){throw Error('無効操作');},stopPropagation(){}},'left');assert.equal(result,null);context.confirmMouseAction({target:{closest:()=>({})},currentTarget:outer,preventDefault(){throw Error('ボタン操作');}},'right');assert.equal(result,null);
 for(const [kind,target,expected] of [['right',inner,'discard'],['left',outer,'cancel']]){context.fixtureResolver=v=>result=v;run('confirmResolver=fixtureResolver');context.confirmMouseAction({target,currentTarget:outer,preventDefault(){},stopPropagation(){}},kind);assert.equal(result,expected);}
});

test('保存確認の操作設定は先生別に保存され、既存設定は標準動作へ補完する',()=>{
 reset();run('openInteractionSettings()');element('operation-confirmLeft').value='save';element('operation-confirmRight').value='cancel';element('operation-confirmOutside').value='cancel';run('saveInteractionSettings();state=loadState()');assert.equal(run('interactionSettings().confirmLeft'),'save');assert.equal(run('interactionSettings().confirmRight'),'cancel');assert.equal(run('interactionSettings().confirmOutside'),'cancel');run('state.activeProfileId=state.profiles[1].id');assert.equal(run('interactionSettings().confirmLeft'),'none');assert.equal(run('interactionSettings().confirmRight'),'save');assert.equal(run('interactionSettings().confirmOutside'),'discard');
});

test('入力欄から外側へドラッグして離しても各編集ウィンドウを閉じない',()=>{
 for(const id of ['cell-modal','block-manager-modal','word-modal','interaction-modal','confirm-modal']){const modal={id},input={closest:()=>modal};let prevented=0,stopped=0;context.rememberModalPointer({target:input,clientX:300,clientY:200});context.guardModalBackdropClick({type:'click',detail:1,target:modal,clientX:50,clientY:200,preventDefault(){prevented++;},stopImmediatePropagation(){stopped++;}});assert.equal(prevented,1);assert.equal(stopped,1);}
});

test('通常の外側クリックは許可し、外側でドラッグした場合と右ドラッグは閉じない',()=>{
 const modal={closest(){return this;}},click=(x,y,type='click',detail=1)=>{let blocked=false;context.guardModalBackdropClick({type,detail,target:modal,clientX:x,clientY:y,preventDefault(){blocked=true;},stopImmediatePropagation(){}});return blocked;};context.rememberModalPointer({target:modal,clientX:40,clientY:70});assert.equal(click(41,71),false);assert.equal(click(150,70),true);const input={closest:()=>modal};context.rememberModalPointer({target:input,clientX:300,clientY:100});assert.equal(click(40,100,'contextmenu',0),true);context.rememberModalPointer({target:{closest:()=>null},clientX:1,clientY:1});assert.equal(click(40,100),false);
});

test('カラー変更は重複・不正値を履歴に積まず、最近の色を12色まで先生別に保存する',()=>{
 reset();const base=run("getActiveProfile().subjectColors.kokugo");run(`updateSubjectColor('kokugo','${base}');updateSubjectColor('kokugo','bad-color');updateSubjectColor('missing','#123456')`);assert.equal(run('historyStack.length'),0);for(let i=1;i<=15;i++)run(`updateSubjectColor('kokugo','#${i.toString(16).padStart(6,'0')}')`);assert.equal(run('getActiveProfile().subjectColorHistory.kokugo.length'),12);assert.equal(run('getActiveProfile().subjectColorHistory.kokugo[0]'),'#00000f');run('state=loadState()');assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#00000f');assert.equal(run('state.profiles[1].subjectColorHistory'),undefined);assert.equal(run('state.profiles[1].subjectColors.kokugo'),base);
});

test('カラーのUndo・Redo後も過去の色を選択でき、授業や他の教科を保持する',()=>{
 reset();const other=run("getActiveProfile().subjectColors.shakai"),topic=run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic");run("updateSubjectColor('kokugo','#112233');updateSubjectColor('kokugo','#445566');undoAction()");assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#112233');assert.equal(run("getActiveProfile().subjectColorHistory.kokugo.includes('#445566')"),true);run('redoAction()');assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#445566');run("undoAction();updateSubjectColor('kokugo','#445566')");assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#445566');assert.equal(run('redoStack.length'),0);assert.equal(run('getActiveProfile().subjectColors.shakai'),other);assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p1').sub['3'].topic"),topic);
});

test('色の入力欄にフォーカス中もCtrl+Z/Yが動作し、通常の文字入力は横取りしない',()=>{
 reset();for(const [id,e] of elements)if(id.endsWith('-modal'))e.classList.add('hidden');run("activeTab='settings';updateSubjectColor('kokugo','#123456');updateSubjectColor('kokugo','#abcdef')");let colorTarget=true;const event=key=>({key,ctrlKey:true,isComposing:false,target:{matches:()=>colorTarget,closest:()=>({})},preventDefault(){}});for(const fn of listeners.get('keydown'))fn(event('z'));assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#123456');for(const fn of listeners.get('keydown'))fn(event('y'));assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#abcdef');colorTarget=false;for(const fn of listeners.get('keydown'))fn(event('z'));assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#abcdef');
});

test('操作設定の分類を切り替えてもキーとマウスの未保存設定を維持する',()=>{
 reset();run("openInteractionSettings();captureBinding({key:'j',preventDefault(){},stopImmediatePropagation(){},currentTarget:{}},'currentWeek',0);setInteractionPage('pointer')");element('operation-confirmRight').value='cancel';element('operation-paletteDoubleClickMs').value='600';run("setInteractionPage('all');setInteractionPage('main')");assert.ok(element('binding-table-body').innerHTML.includes('value="J"'));assert.ok(!element('binding-table-body').innerHTML.includes('元に戻す'));run("setInteractionPage('pointer')");assert.equal(element('operation-confirmRight').value,'cancel');assert.equal(element('operation-paletteDoubleClickMs').value,'600');run('saveInteractionSettings();state=loadState()');assert.equal(run("interactionSettings().bindings.currentWeek[0]"),'j');assert.equal(run('interactionSettings().confirmRight'),'cancel');assert.equal(run('interactionSettings().paletteDoubleClickMs'),'600');
});

test('別分類のキーとの重複も保存前に検出し、保存済み設定を変更しない',()=>{
 reset();run("openInteractionSettings();captureBinding({key:'z',ctrlKey:true,preventDefault(){},stopImmediatePropagation(){},currentTarget:{}},'currentWeek',0);setInteractionPage('template');saveInteractionSettings()");assert.ok(element('binding-error').textContent.includes('重複'));assert.equal(run('interactionSettings().bindings.currentWeek[0]'),'s');run('closeInteractionSettings()');
});

test('学期の設定は年度をまたいで適用し、実施時数も境界日に合わせて再集計する',()=>{
 reset();assert.equal(run("termForDate(getActiveProfile(),'2026-12-21')"),'term2');run("getActiveProfile().termCalendar={term1:{start:'04-01',end:'08-31'},term2:{start:'09-01',end:'12-20'},term3:{start:'12-21',end:'03-31'}}");assert.equal(run("termForDate(getActiveProfile(),'2026-12-21')"),'term3');assert.equal(run("termForDate(getActiveProfile(),'2027-01-12')"),'term3');assert.equal(run("termForDate(getActiveProfile(),'2027-12-21')"),'term3');assert.equal(run("computeSubjectStats(getActiveProfile(),3,'term2').actual.kokugo"),0);assert.equal(run("computeSubjectStats(getActiveProfile(),3,'term3').actual.kokugo"),2);assert.equal(run("computeSubjectStats(getActiveProfile(),3,'year').actual.kokugo"),2);assert.equal(run("termForDate(state.profiles[1],'2026-12-21')"),'term2');
});

test('学期の期間は重複・逆順・別年度を拒否し、保存と再読み込みに対応する',()=>{
 reset();for(const [term,range] of Object.entries(JSON.parse(run('JSON.stringify(termRanges(getActiveProfile()))')))){element(term+'-start').value=range.start;element(term+'-end').value=range.end;}element('term2-start').value='2026-08-20';assert.equal(run('saveTermSettings()'),false);assert.equal(run('historyStack.length'),0);element('term2-start').value='2026-09-01';element('term3-start').value='2026-12-21';element('term2-end').value='2026-12-20';assert.equal(run('saveTermSettings()'),true);run('state=loadState()');assert.equal(run("termForDate(getActiveProfile(),'2026-12-21')"),'term3');
});

const patternFields=()=>{const pattern=JSON.parse(run('JSON.stringify(schoolPatternDraft)'));element('school-pattern-name').value=pattern.name;element('school-pattern-dismissal').value=pattern.dismissal;element('school-lunch-after').value=pattern.lunchAfter??4;for(const s of pattern.slots){element('schedule-label-'+s.id).value=s.label;const [start,end]=s.time.split('-');element('schedule-start-'+s.id).value=start;element('schedule-end-'+s.id).value=end;element('schedule-ratio-'+s.id).value=s.ratioKey;if(!s.isClass){element('schedule-enabled-'+s.id).checked=s.enabled!==false;element('schedule-text-'+s.id).value=s.defaultText||'';}}};
test('4校時パターンは日課の省略と下校時刻を保存し、元の授業を消さない',()=>{
 reset();run("loadSchoolPattern('normal6');schoolPatternId='';schoolPatternDraft.name='午前4校時';schoolPatternDraft.slots=schoolPatternDraft.slots.filter(s=>!['p5','p6'].includes(s.id))");patternFields();element('school-pattern-dismissal').value='12:25';element('schedule-enabled-lunch').checked=false;assert.equal(run('saveSchoolPattern()'),true);const id=run('schoolPatternId');run(`updateDayPattern('2026-12-21','${id}')`);assert.equal(run("slotKind(getActiveProfile(),'2026-12-21','p5')"),null);assert.equal(run("schedulePattern(getActiveProfile(),schoolPatternId).dismissal"),'12:25');assert.equal(run("schedulePattern(getActiveProfile(),schoolPatternId).slots.some(s=>s.id==='lunch')"),false);assert.equal(run('SCHEDULE_PATTERNS.normal6.slots.length'),8);run('state=loadState()');assert.equal(run(`getActiveProfile().schedulePatterns['${id}'].name`),'午前4校時');
});

test('7校時の授業を配置・時数集計・印刷に含め、短縮授業の換算も使用する',()=>{
 reset();run("getActiveProfile().schedulePatterns={seven:{...cloneData(SCHEDULE_PATTERNS.normal6),name:'7校時',dismissal:'16:30'}};getActiveProfile().schedulePatterns.seven.slots.push({id:'p7',label:'7校時',time:'15:30-16:15',isClass:true,ratioKey:'short'});updateDayPattern('2026-12-22','seven');dragPayload={source:'palette',kind:'subject',name:'算数'}");drop('2026-12-22','p7');assert.equal(run("slotKind(getActiveProfile(),'2026-12-22','p7')"),'subject');assert.equal(run("computeSubjectStats(getActiveProfile(),3,'term2').actual.sansu"),1.9);const print=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),getVisibleDates(getActiveProfile(),'2026-12-21'))");assert.match(print,/7校時/);assert.match(print,/16:30/);assert.equal(run("schedulePatterns(state.profiles[1]).seven"),undefined);
});

test('校時編集の旧時刻表記と逆転を補正し、空の時刻では保存しない',()=>{
 reset();run("loadSchoolPattern('normal6')");assert.equal(run('schoolPatternDraft.slots[0].time'),'08:15-08:30');patternFields();element('schedule-end-p1').value='';assert.equal(run('saveSchoolPattern()'),false);assert.equal(run('historyStack.length'),0);element('schedule-end-p1').value='07:00';assert.equal(run('saveSchoolPattern()'),true);assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p1').time"),'08:40-09:25');
});

test('教科・日課・持ち物の手動順を保存し、Undoと先生の分離を維持する',()=>{
 for(const kind of ['subject','routine','item']){reset();const names=JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`)),before=run("JSON.stringify(getActiveProfile().weeks)");assert.equal(run(`reorderCatalog('${kind}',${JSON.stringify(names[0])},${JSON.stringify(names[2])})`),true);assert.equal(run(`orderedCatalogNames(getActiveProfile(),'${kind}')[2]`),names[0]);assert.equal(run("JSON.stringify(getActiveProfile().weeks)"),before);run('state=loadState()');assert.equal(run(`orderedCatalogNames(getActiveProfile(),'${kind}')[2]`),names[0]);assert.equal(run('state.profiles[1].paletteOrder'),undefined);run('undoAction()');assert.equal(run(`orderedCatalogNames(getActiveProfile(),'${kind}')[0]`),names[0]);}
});

test('一覧からの改名でも固定ID・時数・コピーした週・手動順を維持する',()=>{
 reset();run("copyCurrentWeek();getActiveProfile().paletteOrder={subject:['国語','算数']};renameCatalogInput('subject',encodeInlineName('国語'),'ことば')");assert.equal(run("subjectForName(getActiveProfile(),'ことば').id"),'kokugo');assert.equal(run("getActiveProfile().haito[3].term2.kokugo"),67);assert.equal(run("getActiveProfile().paletteOrder.subject[0]"),'ことば');assert.equal(run("getActiveProfile().weekClipboard.week.cells['2026-12-21'].p1.sub['3'].subjectName"),'ことば');assert.equal(run("computeSubjectStats(getActiveProfile(),3,'term2').actual.kokugo"),2);run("renameCatalogInput('subject',encodeInlineName('ことば'),'算数')");assert.equal(run("subjectForName(getActiveProfile(),'ことば').id"),'kokugo');
});

test('日課の改名は新しい週の日課にも適用し、一覧の見出しも先生別に保存する',()=>{
 reset();run("renameCatalogInput('routine',encodeInlineName('朝読書'),'読書タイム');shiftWeek(1)");assert.equal(run("getList(getActiveProfile(),'2026-12-28','mod')[0]"),'読書タイム');run("saveCatalogLabel('subject','教科・活動');state=loadState()");assert.equal(run("catalogLabel(getActiveProfile(),'subject')"),'教科・活動');assert.equal(run("catalogLabel(state.profiles[1],'subject')"),'教科');
});

test('設定の色変更は保存済みの背景指定より優先し、日課・持ち物でも反映する',()=>{
 for(const kind of ['subject','routine','item']){reset();const name=run(`blockNames(getActiveProfile(),'${kind}')[0]`);run(`getActiveProfile().paletteAppearance={lessonColor:'#aabbcc'};setCatalogColor('${kind}',encodeInlineName(${JSON.stringify(name)}),'#112233')`);assert.equal(run(`lessonBackground(getActiveProfile(),${JSON.stringify(name)},'${kind}')`),'#112233');assert.equal(run(`blockAppearance(getActiveProfile(),'${kind}',${JSON.stringify(name)}).background`),'#112233');assert.equal(run(`blockAppearance(getActiveProfile(),'${kind}',${JSON.stringify(name)}).textColor`),'#ffffff');assert.equal(run('state.profiles[1].blockLooks'),undefined);}
});

test('ダークで指定した色はライトのブロックと基本教科色を上書きしない',()=>{
 reset();const original=run('getActiveProfile().subjectColors.kokugo');run("setCatalogColor('subject',encodeInlineName('国語'),'#ddccaa');getActiveProfile().theme='dark';setCatalogColor('subject',encodeInlineName('国語'),'#224455')");assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#224455');assert.equal(run('getActiveProfile().subjectColors.kokugo'),'#ddccaa');assert.equal(run("lessonBackground(getActiveProfile(),'国語','subject','light')"),'#ddccaa');assert.notEqual(original,'#224455');run('saveStateToStorage();state=loadState()');assert.equal(run("lessonBackground(getActiveProfile(),'国語')"),'#224455');
});

test('並べ替え済み・色履歴付きの項目でも使用状況の確認はデータを変更しない',()=>{
 reset();run("getActiveProfile().paletteOrder={routine:['朝読書','朝学習']};getActiveProfile().catalogColorHistory={routine:{'朝読書':['#123456']}}");const before=run('JSON.stringify(state)');run("catalogUsage(getActiveProfile(),'routine','朝読書');catalogUsage(getActiveProfile(),'subject','国語')");assert.equal(run('JSON.stringify(state)'),before);
});

test('日によって校時の時刻が異なる場合は印刷にもその時刻を示す',()=>{
 reset();run("getActiveProfile().schedulePatterns={late:cloneData(SCHEDULE_PATTERNS.normal6)};getActiveProfile().schedulePatterns.late.slots.find(s=>s.id==='p1').time='09:00-09:45';updateDayPattern('2026-12-22','late')");assert.equal(run("timeDifference('08:40-09:25','8:40-9:25')"),'');const print=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),getVisibleDates(getActiveProfile(),'2026-12-21'))");assert.match(print,/09:00-09:45/);
});

test('新規パターンは上書き済み通常6校時ではなく不変の標準テンプレートから始める',()=>{
 reset();run("getActiveProfile().schedulePatterns={normal6:{name:'上書き済み',dismissal:'12:00',slots:[{id:'p1',label:'1校時',time:'09:00-09:45',isClass:true,ratioKey:'normal'}]}};newSchoolPattern(false)");assert.equal(run('schoolPatternId'),'');assert.equal(run('schoolPatternDraft.slots.filter(s=>s.isClass).length'),6);assert.equal(run('schoolPatternDraft.dismissal'),'15:40');assert.equal(run('getActiveProfile().schedulePatterns.normal6.name'),'上書き済み');
});

test('標準パターンを明示選択して保存しても別IDへ保存し元の定義を変更しない',()=>{
 reset();const original=run('JSON.stringify(SCHEDULE_PATTERNS)');run("loadSchoolPattern('normal6')");patternFields();element('school-pattern-name').value='通常6校時';assert.equal(run('saveSchoolPattern()'),true);assert.ok(run("schoolPatternId.startsWith('custom-')"));assert.equal(run('getActiveProfile().schedulePatterns.normal6'),undefined);assert.equal(run('JSON.stringify(SCHEDULE_PATTERNS)'),original);assert.equal(run('schoolPatternDraft.name'),'通常6校時 (2)');
});

test('途中の校時を追加・削除すると校時番号と時刻と下校時刻を連動させる',()=>{
 reset();run('newSchoolPattern(false)');patternFields();run("editSchoolPeriod('p2',1)");assert.equal(run('schoolPatternDraft.slots.filter(s=>s.isClass).length'),7);assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p3').time"),'10:20-11:05');assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p4').label"),'4校時');assert.equal(run('schoolPatternDraft.lunchAfter'),5);assert.equal(run('schoolPatternDraft.dismissal'),'16:30');patternFields();run("editSchoolPeriod('p3',-1)");assert.equal(run('schoolPatternDraft.slots.filter(s=>s.isClass).length'),6);assert.equal(run('schoolPatternDraft.dismissal'),'15:40');assert.equal(run('schoolPatternDraft.lunchAfter'),4);assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p3').time"),'10:35-11:20');
});

test('時刻を変更すると後続の授業時間と休憩を維持し、下校の逆転も自動補正する',()=>{
 reset();run('newSchoolPattern(false)');patternFields();run("changeSchoolPatternTime('p2','start','10:00')");assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p2').time"),'10:00-10:45');assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p3').time"),'11:05-11:50');assert.equal(run('schoolPatternDraft.dismissal'),'16:10');patternFields();run("changeSchoolDismissal('08:00')");assert.equal(run('schoolPatternDraft.dismissal'),'16:10');assert.equal(element('school-pattern-dismissal').value,'16:10');
});

test('朝や給食を省略しても後続時刻が破綻せず、元へ戻す操作にも追従する',()=>{
 reset();run('newSchoolPattern(false)');patternFields();element('schedule-enabled-lunch').checked=false;run('changeSchoolRoutine()');assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p5').time"),'12:15-13:00');assert.equal(run('schoolPatternDraft.dismissal'),'14:10');patternFields();element('schedule-enabled-lunch').checked=true;run('changeSchoolRoutine()');assert.equal(run('schoolPatternDraft.dismissal'),'15:40');
});

test('カラー履歴は保存数を維持したまま5件だけ表示する',()=>{
 reset();run("getActiveProfile().subjectColorHistory={kokugo:['#111111','#222222','#333333','#444444','#555555','#666666','#777777']};renderCatalogSettings()");const content=element('settings-subject-colors').innerHTML;assert.equal((content.match(/class="color-history-swatch"/g)||[]).length,5);assert.equal(run('getActiveProfile().subjectColorHistory.kokugo.length'),7);
});

test('上書き済みの標準パターンは授業を保持して標準へ戻し、Undoで設定も復元できる',()=>{
 reset();run("getActiveProfile().schedulePatterns={normal6:{...cloneData(SCHEDULE_PATTERNS.wed5),name:'誤って上書き'}};loadSchoolPattern('normal6')");const lessons=run('JSON.stringify(getActiveProfile().weeks)');run('restoreBuiltinSchoolPattern()');assert.equal(run('getActiveProfile().schedulePatterns.normal6'),undefined);assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),lessons);run('undoAction()');assert.equal(run('getActiveProfile().schedulePatterns.normal6.name'),'誤って上書き');
});

test('深夜まで延びた場合も時間を循環させず授業時間を維持した連続時刻にする',()=>{
 reset();run('newSchoolPattern(false)');patternFields();run("changeSchoolPatternTime('mod','start','20:00')");const slots=JSON.parse(run('JSON.stringify(orderedPatternSlots(schoolPatternDraft))'));let previous=0;for(const slot of slots){const [a,b]=slot.time.split('-').map(t=>Number(t.slice(0,2))*60+Number(t.slice(3)));assert.ok(a>=previous);assert.ok(b>a&&b<=1439);if(slot.isClass)assert.equal(b-a,45);previous=b;}assert.ok(run("clockMinutes(schoolPatternDraft.dismissal)")>=previous);
});

test('校時の編集一覧には標準6校時と5校時を初期状態から含める',()=>{
 reset();run('newSchoolPattern(false)');const choices=element('school-pattern-list').innerHTML;assert.match(choices,/data-pattern-id="normal6"/);assert.match(choices,/data-pattern-id="wed5"/);
});

test('時数換算と日課の変更を途中の校時追加・保存・再読込でも維持する',()=>{
 reset();run('newSchoolPattern(false)');patternFields();element('schedule-ratio-p2').value='short';element('schedule-text-mod').value='朝の会・読書';run("editSchoolPeriod('p4',1)");assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p2').ratioKey"),'short');assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='mod').defaultText"),'朝の会・読書');patternFields();run('saveSchoolPattern()');const id=run('schoolPatternId');run('state=loadState()');run(`loadSchoolPattern('${id}')`);assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='p2').ratioKey"),'short');assert.equal(run("schoolPatternDraft.slots.find(s=>s.id==='mod').defaultText"),'朝の会・読書');
});

test('使用中パターンを削除しても既存週の時刻・授業・集計は変えず、復元できる',()=>{
 reset();run("getActiveProfile().schedulePatterns={custom:{...cloneData(SCHEDULE_PATTERNS.wed5),name:'独自5校時'}};updateDayPattern('2026-12-21','custom');loadSchoolPattern('custom')");const weeks=run('JSON.stringify(getActiveProfile().weeks)'),stats=run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'term2'))");run('deleteSchoolPattern()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).custom'),undefined);assert.equal(run("schedulePattern(getActiveProfile(),'custom').dismissal"),'14:45');assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),weeks);assert.equal(run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'term2'))"),stats);assert.equal(run('state.profiles[1].deletedSchedulePatterns'),undefined);assert.match(run("dayPatternOptions(getActiveProfile(),ensureWeekData(getActiveProfile(),'2026-12-21'),'2026-12-21')"),/value="custom" selected/);run('state=loadState()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).custom'),undefined);run("restoreSchoolPattern('custom')");assert.equal(run('availableSchedulePatterns(getActiveProfile()).custom.name'),'独自5校時');run('undoAction()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).custom'),undefined);
});

test('標準2種を削除・変更してもまとめて復元でき、独自設定と週案を保持する',()=>{
 reset();run("getActiveProfile().schedulePatterns={normal6:{...cloneData(SCHEDULE_PATTERNS.wed5),name:'旧6校時'},custom:cloneData(SCHEDULE_PATTERNS.wed5)};loadSchoolPattern('normal6');deleteSchoolPattern();loadSchoolPattern('wed5');deleteSchoolPattern()");assert.equal(run('Object.keys(availableSchedulePatterns(getActiveProfile())).length'),1);const weeks=run('JSON.stringify(getActiveProfile().weeks)');run('restoreDefaultSchoolPatterns()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).normal6.slots.filter(s=>s.isClass).length'),6);assert.equal(run('availableSchedulePatterns(getActiveProfile()).wed5.slots.filter(s=>s.isClass).length'),5);assert.ok(run('availableSchedulePatterns(getActiveProfile()).custom'));assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),weeks);run('undoAction()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).normal6'),undefined);assert.equal(run('getActiveProfile().schedulePatterns.normal6.name'),'旧6校時');
});

test('校時パターンの保存失敗では入力を保持し、削除・復元の変更と履歴を確定しない',()=>{
 reset();run("loadSchoolPattern('normal6')");patternFields();element('school-pattern-name').value='保存失敗検証';const before=run('JSON.stringify(state)');run('originalPatternSave=saveStateToStorage;saveStateToStorage=()=>false');try{assert.equal(run('saveSchoolPattern()'),false);assert.equal(run('JSON.stringify(state)'),before);assert.equal(run('schoolPatternId'),'normal6');assert.equal(run('schoolPatternDraft.name'),'保存失敗検証');run('deleteSchoolPattern();restoreDefaultSchoolPatterns()');assert.equal(run('JSON.stringify(state)'),before);assert.equal(run('historyStack.length'),0);}finally{run('saveStateToStorage=originalPatternSave');}
});

test('教科の丸は背景と同色・淡色でも識別でき、既存の配色・表記・先生別設定を変更しない',()=>{
 const luminance=c=>{const channels=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;};
 for(const theme of ['light','dark','contrast'])for(const color of ['#e6efeb','#283740','#ffffff','#000000','#bbbbbb']){reset();run(`getActiveProfile().theme='${theme}';applyCatalogColor(getActiveProfile(),'subject','理科','${color}')`);const before=run('JSON.stringify(state)'),marker=run("paletteMarkerColor(getActiveProfile(),'理科')"),bg=run("blockAppearance(getActiveProfile(),'subject','理科').background");const a=luminance(marker),b=luminance(bg);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=3);assert.equal(run('JSON.stringify(state)'),before);run("getActiveProfile().textMode='hiragana'");assert.equal(run("paletteMarkerColor(getActiveProfile(),'理科')"),marker);}
 reset();assert.equal(run("paletteMarkerColor(getActiveProfile(),'理科')"),run("getSubjectColorByName(getActiveProfile(),'理科')"));run("getActiveProfile().blockLooks={subject:{'理科':{color:'invalid'}}}");assert.match(run("paletteMarkerColor(getActiveProfile(),'理科')"),/^#[0-9a-f]{6}$/i);
});

test('手動追加したかな名の教科は標準教科と別IDになり、自動登録は重複を作らない',()=>{
 reset();assert.equal(run("registerBlock(getActiveProfile(),'subject','こくご',{exact:true})"),true);assert.notEqual(run("subjectForName(getActiveProfile(),'こくご').id"),'kokugo');assert.equal(run("registerBlock(getActiveProfile(),'subject','こくご',{exact:true})"),false);reset();assert.equal(run("registerBlock(getActiveProfile(),'subject','こくご')"),false);
});

test('国語とこくごは削除・復元・再読込・全配色で独立する',()=>{
 reset();run("registerBlock(getActiveProfile(),'subject','こくご',{exact:true});setCatalogHidden(getActiveProfile(),'subject','こくご',true)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),false);run("setCatalogHidden(getActiveProfile(),'subject','国語',true);setCatalogHidden(getActiveProfile(),'subject','こくご',false)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),true);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','こくご')"),false);
 for(const theme of ['light','dark','contrast'])for(const mode of ['kanji','hiragana','ruby']){run(`getActiveProfile().theme='${theme}';getActiveProfile().textMode='${mode}';saveStateToStorage();state=loadState()`);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),true);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','こくご')"),false);}
});

test('算数の旧名を持つ別教科と新しい算数を、削除・参照・時数で混同しない',()=>{
 reset();run("renameCatalogBlock(getActiveProfile(),'subject','算数','さいあく');registerBlock(getActiveProfile(),'subject','算数',{exact:true})");const other=run("subjectForName(getActiveProfile(),'算数').id");assert.notEqual(other,'sansu');assert.equal(run("subjectForName(getActiveProfile(),'さいあく').id"),'sansu');run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').sub['3']={subjectName:'算数'}");assert.equal(run("computeSubjectStats(getActiveProfile(),3,'term2').actual.sansu"),1);assert.equal(run(`computeSubjectStats(getActiveProfile(),3,'term2').actual['${other}']`),1);run("setCatalogHidden(getActiveProfile(),'subject','さいあく',true)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','算数')"),false);run("setCatalogHidden(getActiveProfile(),'subject','算数',true);setCatalogHidden(getActiveProfile(),'subject','さいあく',false)");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','算数')"),true);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','さいあく')"),false);assert.equal(run("catalogUsage(getActiveProfile(),'subject','算数').lessons"),1);
});

test('旧名と同じ名前の独自教科があっても、もう一方の完全削除で授業や設定を消さない',()=>{
 reset();run("renameCatalogBlock(getActiveProfile(),'subject','算数','さいあく');registerBlock(getActiveProfile(),'subject','算数',{exact:true});getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').sub['3']={subjectName:'算数',topic:'保持する'};getActiveProfile().blockLooks={subject:{'算数':{lessonColor:'#abcdef'}}};getActiveProfile().displayWords={'算数':{reading:'さんすう'}};purgeSubject(getActiveProfile(),'sansu')");assert.ok(run("subjectForName(getActiveProfile(),'算数')"));assert.equal(run("getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-21','p2').sub['3'].topic"),'保持する');assert.equal(run("getActiveProfile().blockLooks.subject['算数'].lessonColor"),'#abcdef');assert.equal(run("getActiveProfile().displayWords['算数'].reading"),'さんすう');
});

test('旧処理で連動して削除された2教科も、個別に一覧へ戻せる',()=>{
 reset();run("getActiveProfile().customSubjects=[{id:'custom-kana',name:'こくご',color:'#64748b'}];getActiveProfile().hiddenBlocks={subject:['国語']};getActiveProfile().hiddenSubjectIds=['kokugo','custom-kana'];saveStateToStorage();state=loadState();setCatalogHidden(getActiveProfile(),'subject','こくご',false);saveStateToStorage();state=loadState()");assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','こくご')"),false);assert.equal(run("isCatalogHidden(getActiveProfile(),'subject','国語')"),true);
});

test('同じ読みの日課・持ち物と、不明な教科の使用件数も別々に扱う',()=>{
 for(const [kind,name,kana] of [['routine','朝読書','あさどくしょ'],['item','習字セット','しゅうじせっと']]){reset();run(`registerBlock(getActiveProfile(),'${kind}','${kana}',{exact:true});setCatalogHidden(getActiveProfile(),'${kind}','${name}',true)`);assert.equal(run(`isCatalogHidden(getActiveProfile(),'${kind}','${kana}')`),false);run(`saveStateToStorage();state=loadState();setCatalogHidden(getActiveProfile(),'${kind}','${kana}',true);setCatalogHidden(getActiveProfile(),'${kind}','${name}',false)`);assert.equal(run(`isCatalogHidden(getActiveProfile(),'${kind}','${kana}')`),true);}
 reset();assert.equal(run("catalogUsage(getActiveProfile(),'subject','未登録の教科').lessons"),0);
});

test('一覧のブロック中央へのドロップは対象2件だけを交換し、Undo・保存にも対応する',()=>{
 for(const kind of ['subject','routine','item']){reset();const names=JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`)),before=run('JSON.stringify(getActiveProfile().weeks)');run(`reorderCatalog('${kind}',${JSON.stringify(names[2])},${JSON.stringify(names[0])})`);const expected=[...names];[expected[0],expected[2]]=[expected[2],expected[0]];assert.deepEqual(JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`)),expected);assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),before);assert.equal(run('state.profiles[1].paletteOrder'),undefined);run('state=loadState()');assert.deepEqual(JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`)),expected);run('undoAction()');assert.deepEqual(JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`)),names);}
 reset();run("getActiveProfile().paletteSort='manual';getActiveProfile().paletteOrder={subject:['国語','算数','理科']};reorderCatalog('subject','理科','国語')");assert.equal(run("orderedCatalogNames(getActiveProfile(),'subject').slice(0,3).join('、')"),'理科、算数、国語');
});

test('隙間へのドロップは前後へ挿入し、隣接位置などの無変更では履歴を作らない',()=>{
 reset();run("getActiveProfile().paletteSort='manual';getActiveProfile().paletteOrder={subject:['国語','算数','理科']};moveCatalogBlock('subject','理科','国語','before')");assert.equal(run("orderedCatalogNames(getActiveProfile(),'subject').slice(0,3).join('、')"),'理科、国語、算数');run('undoAction()');run("moveCatalogBlock('subject','国語','理科','after')");assert.equal(run("orderedCatalogNames(getActiveProfile(),'subject').slice(0,3).join('、')"),'算数、理科、国語');run('undoAction()');const history=run('historyStack.length');for(const args of ["'subject','国語','算数','before'","'subject','算数','国語','after'","'subject','理科','理科','swap'","'subject','不明','国語','swap'","'item','国語','算数','swap'","'subject','国語','算数','bad'"])assert.equal(run('moveCatalogBlock('+args+')'),false);assert.equal(run('historyStack.length'),history);
 for(const kind of ['routine','item']){reset();const names=JSON.parse(run(`JSON.stringify(orderedCatalogNames(getActiveProfile(),'${kind}'))`));run(`moveCatalogBlock('${kind}',${JSON.stringify(names[2])},${JSON.stringify(names[0])},'before')`);assert.equal(run(`orderedCatalogNames(getActiveProfile(),'${kind}').slice(0,3).join('|')`),[names[2],names[0],names[1]].join('|'));}
});

test('一覧の隙間・端とブロックの中央を異なるドロップ操作として判定する',()=>{
 const rows=[{name:'国語',top:4,bottom:64},{name:'算数',top:70,bottom:130},{name:'理科',top:136,bottom:196}],position=y=>JSON.parse(run(`JSON.stringify(catalogDropPosition(${JSON.stringify(rows)},${y}))`));
 for(const y of [0,4,10])assert.deepEqual(position(y),{target:'国語',placement:'before'});assert.deepEqual(position(34),{target:'国語',placement:'swap'});assert.deepEqual(position(62),{target:'国語',placement:'after'});assert.deepEqual(position(67),{target:'算数',placement:'before'});assert.deepEqual(position(100),{target:'算数',placement:'swap'});for(const y of [195,196,250])assert.deepEqual(position(y),{target:'理科',placement:'after'});assert.equal(run('catalogDropPosition([],0)'),null);
});

test('休日名は入力欄のEnterで保存し、IME確定や修飾キーでは保存しない',()=>{
 reset();for(const [id,e] of elements)if(id.endsWith('-modal'))e.classList.add('hidden');run("openDayNameEditor('2026-12-20')");element('day-name-value').value='学校休業日';
 const press=extra=>listeners.get('keydown')[0]({key:'Enter',target:{id:'day-name-value'},preventDefault(){},...extra});
 for(const extra of [{isComposing:true},{keyCode:229},{ctrlKey:true},{shiftKey:true},{target:{id:'cancel-button'}}]){press(extra);assert.equal(element('day-name-modal').classList.contains('hidden'),false);}
 press({});assert.equal(run("ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday).holidayNames['2026-12-20']"),'学校休業日');assert.equal(element('day-name-modal').classList.contains('hidden'),true);
 run("openDayNameEditor('2026-12-20')");element('day-name-value').value='未保存';press({key:'Escape'});assert.equal(run("ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday).holidayNames['2026-12-20']"),'学校休業日');
});

test('編集用の字体とサイズは先生別に全週で共有し、週のコピーや印刷設定から独立する',()=>{
 reset();run("ensureWeekData(getActiveProfile(),'2026-12-21').format={fontFamily:'maru',fontSize:15,bold:true};saveStateToStorage();state=loadState()");assert.equal(run('getEditorFormat(getActiveProfile()).fontFamily'),'maru');
 run("updateFormat('fontFamily','mincho');updateFormat('fontSize','11');getActiveProfile().currentWeekMonday='2026-12-28';ensureWeekData(getActiveProfile(),'2026-12-28').format={fontFamily:'gothic',fontSize:15};saveStateToStorage();state=loadState()");assert.equal(run('getEditorFormat(getActiveProfile()).fontFamily'),'mincho');assert.equal(run('getEditorFormat(getActiveProfile()).fontSize'),11);assert.equal(run('getPrintDesign(getActiveProfile()).fontSize'),13);assert.equal(run('getEditorFormat(state.profiles[1]).fontSize'),13);
 run("updateFormat('fontSize',900);updateFormat('fontFamily','invalid')");assert.equal(run('getEditorFormat(getActiveProfile()).fontSize'),11);assert.equal(run('getEditorFormat(getActiveProfile()).fontFamily'),'mincho');assert.equal(run("getActiveProfile().weeks['2026-12-21'].format.bold"),true);
});

test('列幅の均等化は表示中の対象曜日だけをそろえ、校時列・対象外・総幅を保持する',()=>{
 const widths=[90,50,110,140,180,100,120,70],days=[0,1,2,3,4,5,6];
 const equal=(w,d,scope)=>Array.from(run(`equalizedPrintWidths(${JSON.stringify(w)},${JSON.stringify(d)},'${scope}')`));
 assert.deepEqual(equal(widths,days,'weekdays'),[90,50,130,130,130,130,130,70]);assert.deepEqual(equal([90,100,300,200],[2,4,6],'weekdays'),[90,200,200,200]);assert.deepEqual(equal([90,100,300],[0,6],'weekdays'),[90,100,300]);assert.deepEqual(equal([90,100],[3],'all'),[90,100]);
 const all=equal(widths,days,'all');assert.equal(all[0],90);assert.ok(all.slice(1).every(n=>Math.abs(n-110)<1e-9));assert.equal(all.reduce((a,b)=>a+b,0),widths.reduce((a,b)=>a+b,0));
});

test('上下余白は下書きと名前付きテンプレートに保存し、Undo・リセットに対応する',()=>{
 reset();run("openTemplateEditor();updatePrintDesign('headerMm',12);updatePrintDesign('footerMm',20)");assert.equal(run('getPrintDesign(getActiveProfile()).headerMm'),0);assert.equal(run('getPrintDesign(getDesignProfile()).footerMm'),20);run('undoPrintDesign()');assert.equal(run('getPrintDesign(getDesignProfile()).footerMm'),0);run('undoPrintDesign(true);resetPrintMargins()');assert.equal(run('getPrintDesign(getDesignProfile()).headerMm'),0);run("undoPrintDesign();namePrintTemplate('余白テスト');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run('getPrintDesign(getActiveProfile()).headerMm'),12);assert.equal(run('getPrintDesign(getActiveProfile()).footerMm'),20);
});

test('全体の文字サイズ操作は個別文字サイズや欄の表示値から独立する',()=>{
 reset();run("openTemplateEditor();getPrintDesign(getDesignProfile()).cellFonts={'2:p1:3':20};getPrintDesign(getDesignProfile()).textFormats={'title:text':{fontSize:24}};");element('design-font-size').value=30;run('stepGlobalPrintSize(1)');assert.equal(run('getPrintDesign(getDesignProfile()).fontSize'),14);assert.equal(run("getPrintDesign(getDesignProfile()).cellFonts['2:p1:3']"),20);assert.equal(run("getPrintDesign(getDesignProfile()).textFormats['title:text'].fontSize"),24);run('undoPrintDesign()');assert.equal(run('getPrintDesign(getDesignProfile()).fontSize'),13);
});

test('左右の印刷余白は画像座標・適用済み設定から独立し、保存・リセット・Undoに対応する',()=>{
 reset();run("openTemplateEditor();getPrintDesign(getDesignProfile()).images=[{id:'fixed',x:20,y:24,width:30,height:20,rotation:0,zone:'page'}];updatePrintDesign('leftMm',12);updatePrintDesign('rightMm',18)");assert.equal(run('getPrintDesign(getActiveProfile()).leftMm'),undefined);assert.equal(run('getPrintDesign(getDesignProfile()).leftMm'),12);assert.equal(run("JSON.stringify(getPrintDesign(getDesignProfile()).images[0])"),JSON.stringify({id:'fixed',x:20,y:24,width:30,height:20,rotation:0,zone:'page'}));run("updatePrintDesign('headerMm',7);resetPrintMargins()");for(const key of ['headerMm','footerMm','leftMm','rightMm'])assert.equal(run(`getPrintDesign(getDesignProfile()).${key}`),0);run("undoPrintDesign();namePrintTemplate('左右余白');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run('getPrintDesign(getActiveProfile()).leftMm'),12);assert.equal(run('getPrintDesign(getActiveProfile()).rightMm'),18);
});

test('使用中の独自パターンを完全削除しても過去の7校時・時刻・集計・週コピーを保持する',()=>{
 reset();run("getActiveProfile().schedulePatterns={seven:{...cloneData(SCHEDULE_PATTERNS.normal6),name:'完全削除テスト',dismissal:'16:30'}};getActiveProfile().schedulePatterns.seven.slots.push({id:'p7',label:'7校時',time:'15:30-16:15',isClass:true,ratioKey:'short'});updateDayPattern('2026-12-22','seven');getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-22','p7').isSplit=false;getSlotEntry(getActiveProfile(),'2026-12-21','2026-12-22','p7').merged={subjectName:'算数'};copyCurrentWeek();loadSchoolPattern('seven');deleteSchoolPattern()");const stats=run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'term2'))");run("requestPurgePattern('seven');confirmPurgePattern()");assert.equal(run('getActiveProfile().schedulePatterns.seven'),undefined);assert.equal(run("schoolPatternArchiveHTML().includes('完全削除テスト')"),false);assert.equal(run("slotKind(getActiveProfile(),'2026-12-22','p7')"),'subject');assert.equal(run("JSON.stringify(computeSubjectStats(getActiveProfile(),3,'term2'))"),stats);assert.equal(run("schedulePattern(getActiveProfile(),'seven',getActiveProfile().weeks['2026-12-21'],'2026-12-22').dismissal"),'16:30');assert.match(run("dayPatternOptions(getActiveProfile(),getActiveProfile().weeks['2026-12-21'],'2026-12-22')"),/完全削除テスト（保存済み）/);run("state=loadState();getActiveProfile().currentWeekMonday='2026-12-28';pasteCopiedWeek()");assert.equal(run("slotKind(getActiveProfile(),'2026-12-29','p7')"),'subject');const output=run("buildPrintSheetHTML(getActiveProfile(),getActiveProfile().weeks['2026-12-28'],getVisibleDates(getActiveProfile(),'2026-12-28'))");assert.match(output,/7校時/);assert.match(output,/16:30/);
});

test('完全削除は確認取消・Undo・Redoに対応し、他の先生と授業内容を変更しない',()=>{
 reset();run("getActiveProfile().schedulePatterns={unused:{...cloneData(SCHEDULE_PATTERNS.wed5),name:'未使用'}};loadSchoolPattern('unused');deleteSchoolPattern();requestPurgePattern('unused');closePurgePattern()");assert.ok(run('getActiveProfile().schedulePatterns.unused'));const other=run('JSON.stringify(state.profiles[1])'),cells=run('JSON.stringify(getActiveProfile().weeks)');run("requestPurgePattern('unused');confirmPurgePattern()");assert.equal(run('getActiveProfile().schedulePatterns.unused'),undefined);assert.equal(run('JSON.stringify(state.profiles[1])'),other);assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),cells);run('undoAction()');assert.ok(run('getActiveProfile().schedulePatterns.unused'));assert.equal(run('availableSchedulePatterns(getActiveProfile()).unused'),undefined);run('redoAction()');assert.equal(run('getActiveProfile().schedulePatterns.unused'),undefined);
});

test('標準の完全削除後も原本を復元でき、適用済みの変更版は保持する',()=>{
 reset();run("getActiveProfile().schedulePatterns={normal6:{...cloneData(SCHEDULE_PATTERNS.wed5),name:'以前の変更版'}};loadSchoolPattern('normal6');deleteSchoolPattern();requestPurgePattern('normal6');confirmPurgePattern()");assert.equal(run('availableSchedulePatterns(getActiveProfile()).normal6'),undefined);assert.equal(run("schoolPatternArchiveHTML().includes('以前の変更版')"),false);assert.equal(run("schedulePattern(getActiveProfile(),'normal6',getActiveProfile().weeks['2026-12-21'],'2026-12-22').name"),'以前の変更版');run('restoreDefaultSchoolPatterns()');assert.equal(run('availableSchedulePatterns(getActiveProfile()).normal6.name'),'通常6校時');assert.equal(run("schedulePattern(getActiveProfile(),'normal6',getActiveProfile().weeks['2026-12-21'],'2026-12-22').name"),'以前の変更版');run("updateDayPattern('2026-12-22','normal6')");assert.equal(run("schedulePattern(getActiveProfile(),'normal6',getActiveProfile().weeks['2026-12-21'],'2026-12-22').name"),'通常6校時');
});

test('完全削除の保存失敗では定義・参照・履歴を戻し、確認画面を維持する',()=>{
 reset();run("getActiveProfile().schedulePatterns={failure:cloneData(SCHEDULE_PATTERNS.normal6)};loadSchoolPattern('failure');deleteSchoolPattern();requestPurgePattern('failure')");const before=run('JSON.stringify(state)'),history=run('JSON.stringify(historyStack)'),original=context.localStorage.setItem;context.localStorage.setItem=()=>{throw Error('quota')};try{run('confirmPurgePattern()');assert.equal(run('JSON.stringify(state)'),before);assert.equal(run('JSON.stringify(historyStack)'),history);assert.equal(run('pendingPurgePattern.id'),'failure');assert.equal(element('purge-pattern-modal').classList.contains('hidden'),false);}finally{context.localStorage.setItem=original;run('closePurgePattern()');}
});

test('校時一覧は削除済みを独立表示し、新規と標準の選択を区別する',()=>{
 reset();run("newSchoolPattern(false);setSchoolPatternTab('deleted')");assert.match(element('school-pattern-list').innerHTML,/削除済みのパターンはありません/);run("setSchoolPatternTab('active');loadSchoolPattern('wed5')");assert.match(element('school-pattern-list').innerHTML,/data-pattern-id="wed5" aria-current="true"/);run("deleteSchoolPattern();setSchoolPatternTab('deleted')");assert.match(element('school-pattern-list').innerHTML,/完全削除/);assert.ok(!element('school-pattern-list').innerHTML.includes('<details'));run('newSchoolPattern(false)');assert.equal(run('schoolPatternId'),'');assert.equal(run('schoolPatternTab'),'active');
});

test('手入力した混在表記は学級・単語・以前の個別ひらがな設定より優先する',()=>{
 reset();run("getActiveProfile().textMode='hiragana';getActiveProfile().displayWords={'1年1組 しゅうかん予定表':{mode:'hiragana',reading:'いちねんいちくみ しゅうかんよていひょう'}};openTemplateEditor();getPrintDesign(getDesignProfile()).textFormats={'title:text':{mode:'hiragana',fontSize:19,bold:true}};storePrintTextOverride(getPrintDesign(getDesignProfile()),'title:text','元の見出し','1年1組 しゅうかん予定表')");
 const output=run("printTextField(getDesignProfile(),getPrintDesign(getDesignProfile()),'title:text','表題','元の見出し')");assert.ok(output.endsWith('>1年1組 しゅうかん予定表</span>'));assert.match(output,/data-print-mode="kanji"/);assert.match(output,/font-size:19px;font-weight:700/);
 run("storePrintTextOverride(getPrintDesign(getDesignProfile()),'heading:day:1','(月)','(月)')");assert.ok(run("printTextField(getDesignProfile(),getPrintDesign(getDesignProfile()),'heading:day:1','曜日','(月)')").endsWith('>(月)</span>'));
 for(const mode of ['kanji','ruby','hiragana']){run(`getDesignProfile().textMode='${mode}'`);assert.ok(run("printTextField(getDesignProfile(),getPrintDesign(getDesignProfile()),'heading:day:1','曜日','(月)')").endsWith('>(月)</span>'));}
});

test('既存の手入力も再変換せず、明示した個別モードと変更後の週の自動表記を保持する',()=>{
 reset();run("getActiveProfile().textMode='hiragana';getActiveProfile().printDesign={version:2,headerMm:0,footerMm:0,fontSize:13,fontFamily:'gothic',images:[],textFormats:{a:{textSource:'原文',textValue:'国語とさんすう'},b:{textSource:'原文',textValue:'国語',mode:'ruby'},c:{textSource:'原文',textValue:'国語',mode:'hiragana'}}}");
 assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'a','本文','原文')").endsWith('>国語とさんすう</span>'));assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'b','本文','原文')").includes('<ruby>国語<rt>こくご</rt></ruby>'));assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'c','本文','原文')").endsWith('>こくご</span>'));
 run("storePrintTextOverride(getPrintDesign(getActiveProfile()),'a','原文','国語')");assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'a','本文','算数')").endsWith('>さんすう</span>'));assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'untouched','本文','国語')").endsWith('>こくご</span>'));
});

test('手入力の後に選んだ表記変更は反映し、再入力すると入力内容を優先する',()=>{
 reset();run("getActiveProfile().textMode='hiragana';openTemplateEditor();storePrintTextOverride(getPrintDesign(getDesignProfile()),'heading:day:1','(月)','(月)');selectedPrintText='heading:day:1';selectedPrintTexts=['heading:day:1'];updateSelectedPrintTextMode('hiragana')");assert.ok(run("printTextField(getDesignProfile(),getPrintDesign(getDesignProfile()),'heading:day:1','曜日','(月)')").endsWith('>(げつ)</span>'));
 run("updateSelectedPrintTextMode('ruby');storePrintTextOverride(getPrintDesign(getDesignProfile()),'heading:day:1','(月)','月よう日')");assert.ok(run("printTextField(getDesignProfile(),getPrintDesign(getDesignProfile()),'heading:day:1','曜日','(月)')").endsWith('>月よう日</span>'));
});

test('手入力を優先する設定は名前付き保存・再読込・Undo・Redoで維持する',()=>{
 reset();const weeks=run('JSON.stringify(getActiveProfile().weeks)');run("getActiveProfile().textMode='hiragana';openTemplateEditor();pushDesignHistory();storePrintTextOverride(getPrintDesign(getDesignProfile()),'heading:day:1','(月)','月よう日');persistDesignChange();undoPrintDesign()");assert.equal(run("getPrintDesign(getDesignProfile()).textFormats?.['heading:day:1']"),undefined);run("undoPrintDesign(true);namePrintTemplate('手入力優先');savePrintTemplate();closeTemplateEditor();state=loadState()");assert.equal(run("getPrintDesign(getActiveProfile()).textFormats['heading:day:1'].literalText"),true);assert.ok(run("printTextField(getActiveProfile(),getPrintDesign(getActiveProfile()),'heading:day:1','曜日','(月)')").endsWith('>月よう日</span>'));assert.equal(run('JSON.stringify(getActiveProfile().weeks)'),weeks);
});

test('マウスで選んだドロップダウンだけフォーカスを外し、別の入力欄へ移ったフォーカスは保つ',()=>{
 reset();let blurs=0;context.selectFixture={multiple:false,size:0,blur(){blurs++;}};context.document.activeElement=context.selectFixture;
 run('pointerSelect=selectFixture;releasePointerSelect({target:selectFixture})');assert.equal(blurs,1);assert.equal(run('pointerSelect'),null);
 context.document.activeElement={};run('pointerSelect=selectFixture;releasePointerSelect({target:selectFixture})');assert.equal(blurs,1);
 context.document.activeElement=context.selectFixture;context.selectFixture.multiple=true;run('pointerSelect=selectFixture;releasePointerSelect({target:selectFixture})');assert.equal(blurs,1);context.selectFixture.multiple=false;context.selectFixture.size=4;run('pointerSelect=selectFixture;releasePointerSelect({target:selectFixture})');assert.equal(blurs,1);
});

test('キーボードでのドロップダウン変更はフォーカスを保持する',()=>{
 reset();for(const [id,el]of elements)if(id.endsWith('-modal'))el.classList.add('hidden');let blurs=0;context.selectFixture={multiple:false,size:0,blur(){blurs++;}};context.document.activeElement=context.selectFixture;run('pointerSelect=selectFixture');
 listeners.get('keydown')[0]({key:'ArrowDown',target:{closest:()=>context.selectFixture},preventDefault(){}});run('releasePointerSelect({target:selectFixture})');assert.equal(blurs,0);assert.equal(run('pointerSelect'),null);
});

test('日付・曜日は幅が足りると基準サイズを保ち、狭い時だけ縮小して再拡大で戻す',()=>{
 assert.equal(run('printHeadingFontSize(13,30,60)'),13);assert.equal(run('printHeadingFontSize(13,60,45)'),9.75);assert.equal(run('printHeadingFontSize(13,80,20)'),9);
 const create=context.document.createElement,computed=context.getComputedStyle;const head={clientWidth:65},label={textContent:'12/26',parentElement:head,style:{fontSize:''},querySelector(){return null;}};
 context.document.createElement=()=>({getContext:()=>({measureText:()=>({width:45})})});context.getComputedStyle=el=>el===head?{paddingLeft:'4px',paddingRight:'4px'}:{fontSize:'13px',fontWeight:'700',fontFamily:'sans-serif'};context.headerContent={querySelectorAll:()=>[label]};
 try{run('fitPrintDayHeadings(headerContent)');assert.equal(label.style.fontSize,'');head.clientWidth=40;run('fitPrintDayHeadings(headerContent)');assert.ok(parseFloat(label.style.fontSize)<13);head.clientWidth=65;run('fitPrintDayHeadings(headerContent)');assert.equal(label.style.fontSize,'');label.querySelector=()=>({});head.clientWidth=35;run('fitPrintDayHeadings(headerContent)');assert.equal(label.style.fontSize,'');}finally{context.document.createElement=create;context.getComputedStyle=computed;}
});

test('同じ値の選び直しは変更イベントなしでも閉じた後にフォーカスを解除する',()=>{
 reset();const timeout=context.setTimeout,queue=[];let blurs=0,open=true;context.selectFixture={value:'gothic',multiple:false,size:0,isConnected:true,matches:()=>open,blur(){blurs++;}};context.document.activeElement=context.selectFixture;context.setTimeout=fn=>{queue.push(fn);return 1;};
 try{
  run('beginPointerSelect({target:{closest:()=>selectFixture},button:0})');assert.equal(blurs,0);queue.shift()();assert.equal(blurs,0);assert.ok(run('pointerSelect'));assert.equal(context.document.documentElement.dataset.selectInput,'pointer');
  open=false;queue.shift()();assert.equal(blurs,1);assert.equal(context.selectFixture.value,'gothic');assert.equal(run('pointerSelect'),null);
 }finally{context.setTimeout=timeout;}
});

test('遅延した選択解除はキー操作・別の入力欄・DOMの入替へ干渉しない',()=>{
 reset();const timeout=context.setTimeout,queue=[];let blurs=0;context.selectFixture={multiple:false,size:0,isConnected:true,matches:()=>false,blur(){blurs++;}};context.setTimeout=fn=>{queue.push(fn);return 1;};
 const schedule=()=>run('beginPointerSelect({target:{closest:()=>selectFixture},button:0})');
 try{
  context.document.activeElement=context.selectFixture;schedule();run('pointerSelect=null');queue.shift()();assert.equal(blurs,0);
  schedule();context.document.activeElement={};queue.shift()();assert.equal(blurs,0);
  context.document.activeElement=context.selectFixture;schedule();context.selectFixture.isConnected=false;queue.shift()();assert.equal(blurs,0);
  context.selectFixture.isConnected=true;context.selectFixture.matches=()=>{throw Error('unsupported')};schedule();queue.shift()();assert.equal(blurs,0);
  run('beginPointerSelect({target:{closest:()=>selectFixture},button:2})');assert.equal(queue.length,0);assert.equal(run('pointerSelect'),null);
 }finally{context.setTimeout=timeout;}
});

test('開閉イベントが届かない場合の監視は有限で、キー操作へ切り替えると枠を復帰できる',()=>{
 reset();for(const [id,e] of elements)if(id.endsWith('-modal'))e.classList.add('hidden');const timeout=context.setTimeout,queue=[];let blurs=0,count=0;context.selectFixture={multiple:false,size:0,isConnected:true,matches:()=>false,blur(){blurs++;}};context.document.activeElement=context.selectFixture;context.setTimeout=fn=>{queue.push(fn);return 1;};
 try{run('beginPointerSelect({target:{closest:()=>selectFixture},button:0})');while(queue.length&&count<20){queue.shift()();count++;}assert.equal(queue.length,0);assert.ok(count<20);assert.equal(blurs,0);assert.equal(context.document.documentElement.dataset.selectInput,'pointer');listeners.get('keydown')[0]({key:'ArrowDown',target:{closest:()=>context.selectFixture},preventDefault(){}});assert.equal(context.document.documentElement.dataset.selectInput,'keyboard');assert.equal(run('pointerSelect'),null);}finally{context.setTimeout=timeout;}
});


test('未登録の持ち物・日課は保存直後に一覧を更新し、登録オフでは追加しない',()=>{
 const render=context.renderPalette;let paints=0;context.renderPalette=()=>paints++;
 try{for(const slot of ['items','mod'])for(const registered of [true,false]){
  reset();run("openListEditor('2026-12-22','"+slot+"')");element('list-edit-input').value='検証ハンカチ';element('list-register-blocks').checked=registered;const before=paints;
  run('saveListEditor()');assert.equal(paints,before+1);assert.equal(run("blockNames(getActiveProfile(),'"+(slot==='items'?'item':'routine')+"').includes('検証ハンカチ')"),registered);
  assert.equal(run("getList(getActiveProfile(),'2026-12-22','"+slot+"').includes('検証ハンカチ')"),true);
 }}finally{context.renderPalette=render;}
});
test('授業詳細は持ち物一覧へ切り替え、教科・日課を押しても入力を保持する',()=>{
 reset();element('palette-panel').parentNode=element('editor-workspace');run("paletteTab='subjects';openCellModal('2026-12-22','p1','3')");
 assert.equal(run('paletteTab'),'items');assert.equal(element('palette-panel').parentNode,element('cell-modal'));
 element('cell-topic-input').value='入力中の内容';const toast=context.showToast,messages=[];context.showToast=text=>messages.push(text);
 try{run("switchPaletteTab('subjects');switchPaletteTab('routines')");assert.equal(messages.length,2);assert.equal(run('paletteTab'),'items');assert.equal(element('cell-topic-input').value,'入力中の内容');}finally{context.showToast=toast;}
 run('closeCellModalDirect()');assert.equal(run('itemPaletteOwner'),null);assert.equal(element('palette-panel').parentNode,element('editor-workspace'));
});
test('編集中の一覧クリックは編集画面を開かず持ち物を重複なく追加する',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");element('cell-item-input').value='習字セット';context.itemSource={dataset:{paletteKind:'item',paletteName:encodeURIComponent('絵の具セット')}};
 run('consumePaletteTap(itemSource,{clientX:0,clientY:0},100);consumePaletteTap(itemSource,{clientX:0,clientY:0},200)');assert.equal(element('cell-item-input').value,'習字セット、絵の具セット');assert.equal(run('lastPaletteTap'),null);
 run("dragPayload={source:'palette',kind:'item',name:'絵の具セット'}");assert.equal(run('paletteDropAt(0,0,{closest(){return true}})'),null);
 const open=context.openBlockManager;let opens=0;context.openBlockManager=()=>opens++;try{run("openPaletteBlock('item',encodeInlineName('絵の具セット'))");assert.equal(opens,0);}finally{context.openBlockManager=open;}
});
test('持ち物の追加ウィンドウも左一覧を使い、取消時は週案と一覧を変更しない',()=>{
 reset();run("paletteTab='subjects';openListEditor('2026-12-22','items')");const before=run('JSON.stringify(state)');run("appendEditorItem(encodeInlineName('タブレット'));appendEditorItem(encodeInlineName('タブレット'))");assert.equal(run('paletteTab'),'items');assert.equal(element('list-edit-input').value,'タブレット');
 run("dragPayload={source:'palette',kind:'item',name:'習字セット'};acceptEditorItemDrop({preventDefault(){},stopPropagation(){}})");assert.equal(element('list-edit-input').value,'タブレット\n習字セット');run('closeListEditor()');assert.equal(run('itemPaletteOwner'),null);assert.equal(run('JSON.stringify(state)'),before);
 run("paletteTab='routines';openListEditor('2026-12-22','mod')");assert.equal(run('itemPaletteOwner'),null);assert.equal(run('paletteTab'),'routines');run('closeListEditor()');
});
test('持ち物一覧のEnter・Spaceで追加でき、種類違いのドロップは拒否する',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");element('cell-item-input').value='';context.itemSource={dataset:{paletteName:encodeURIComponent('体操服')}};let prevented=0;
 context.itemKey={key:'Enter',target:{closest:()=>context.itemSource},preventDefault(){prevented++;},stopPropagation(){}};run('itemPaletteKey(itemKey)');assert.equal(element('cell-item-input').value,'体操服');assert.equal(prevented,1);
 context.itemKey.key=' ';run('itemPaletteKey(itemKey)');assert.equal(element('cell-item-input').value,'体操服');run("dragPayload={kind:'subject',name:'国語'}");assert.equal(run('acceptEditorItemDrop({})'),false);
 run('closeCellModalDirect()');assert.equal(run('acceptEditorItemDrop({})'),false);
});

test('持ち物はEnterで1つずつ確定し、重複・空欄は増やさず週案は未保存のまま保持する',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");const before=run('JSON.stringify(state)');element('cell-item-input').value='';let count=0;context.itemEnter={key:'Enter',preventDefault(){count++;},stopPropagation(){}};
 for(const name of ['鍵盤ハーモニカ','連絡帳','鍵盤ハーモニカ','']){element('cell-item-draft').value=name;run("itemDraftKey(itemEnter,'cell')");assert.equal(element('cell-item-draft').value,'');}
 assert.equal(element('cell-item-input').value,'鍵盤ハーモニカ、連絡帳');assert.equal(count,4);assert.equal(run('JSON.stringify(state)'),before);assert.match(element('cell-item-tokens').innerHTML,/連絡帳を入力から外す/);
});
test('日本語変換中のEnter・229・修飾キーでは持ち物を早まって確定しない',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");element('cell-item-input').value='';element('cell-item-draft').value='けんばん';
 for(const flags of [{isComposing:true},{keyCode:229},{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true}]){context.itemEnter={key:'Enter',...flags,preventDefault(){throw Error('should not commit');}};run("itemDraftKey(itemEnter,'cell')");assert.equal(element('cell-item-input').value,'');assert.equal(element('cell-item-draft').value,'けんばん');}
});
test('Enter前の入力も未保存確認に含め、保存すると既存文字列形式へ確定する',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");const before=run('getModalCurrentSnapshot()');element('cell-item-draft').value='検証ハンカチ';assert.notEqual(run('getModalCurrentSnapshot()'),before);
 run('saveCellModal()');assert.match(run("JSON.stringify(getSlotEntry(getActiveProfile(),getActiveProfile().currentWeekMonday,'2026-12-22','p1'))"),/検証ハンカチ/);assert.equal(run("blockNames(getActiveProfile(),'item').includes('検証ハンカチ')"),true);
});
test('曜日の持ち物もEnter確定でき、最後の未確定入力を含めて保存する',()=>{
 reset();run("openListEditor('2026-12-23','items')");element('list-edit-input').value='';context.itemEnter={key:'Enter',preventDefault(){},stopPropagation(){}};element('list-item-draft').value='色鉛筆';run("itemDraftKey(itemEnter,'list')");element('list-item-draft').value='連絡帳';run('saveListEditor()');assert.equal(run("JSON.stringify(getList(getActiveProfile(),'2026-12-23','items'))"),'["色鉛筆","連絡帳"]');
 run("openListEditor('2026-12-23','mod')");assert.equal(element('list-item-editor').classList.contains('hidden'),true);assert.equal(element('list-edit-input').classList.contains('hidden'),false);run('closeListEditor()');
});
test('確定済み持ち物は1つずつ外せ、保留入力と他の項目を保持する',()=>{
 reset();run("openCellModal('2026-12-22','p1','3')");element('cell-item-input').value='鍵盤ハーモニカ、連絡帳';element('cell-item-draft').value='ハンカチ';run("removeItemToken('cell',0)");assert.equal(element('cell-item-input').value,'連絡帳');assert.equal(element('cell-item-draft').value,'ハンカチ');
 run("appendEditorItem(encodeInlineName('体操服'))");assert.equal(element('cell-item-input').value,'連絡帳、ハンカチ、体操服');assert.equal(element('cell-item-draft').value,'');
});
test('複数行貼り付けは別々の持ち物として取り込み、入力文字をHTMLにしない',()=>{
 reset();run("openListEditor('2026-12-23','items')");element('list-edit-input').value='';const input=element('list-item-draft');input.value='古い名前';input.selectionStart=0;input.selectionEnd=input.value.length;
 context.itemPaste={currentTarget:input,clipboardData:{getData:()=> '色鉛筆\n<img src=x>\n色鉛筆'},preventDefault(){}};run("pasteItemDraft(itemPaste,'list')");assert.equal(element('list-edit-input').value,'色鉛筆\n<img src=x>');assert.equal(input.value,'');assert.ok(element('list-item-tokens').innerHTML.includes('&lt;img src=x&gt;'));assert.ok(!element('list-item-tokens').innerHTML.includes('<img'));
});
test('テンプレートの削除確認だけ赤い削除操作とし初期化では通常の操作へ戻す',()=>{
 reset();run("pendingTemplateAction='delete';showTemplateAction()");assert.equal(element('template-action-confirm').classList.contains('danger-action'),true);assert.equal(element('template-action-confirm').textContent,'削除');run("pendingTemplateAction='reset';showTemplateAction()");assert.equal(element('template-action-confirm').classList.contains('danger-action'),false);assert.equal(element('template-action-confirm').textContent,'初期設定に戻す');
});

test('削除済みブロックの復元ボタンは削除色を外し、通常項目の削除は赤にする',()=>{
 reset();const preview=context.previewBlockForm;context.previewBlockForm=()=>{};
 try{run("registerBlock(getActiveProfile(),'item','検証用');setCatalogHidden(getActiveProfile(),'item','検証用',true)");element('block-kind').value='item';element('block-existing').value='検証用';element('block-theme').value='light';run('loadBlockForm()');assert.equal(element('block-delete').textContent,'一覧へ戻す');assert.equal(element('block-delete').classList.contains('danger-action'),false);run("setCatalogHidden(getActiveProfile(),'item','検証用',false);loadBlockForm()");assert.equal(element('block-delete').textContent,'一覧から削除');assert.equal(element('block-delete').classList.contains('danger-action'),true);}finally{context.previewBlockForm=preview;}
});

test('削除済み表示の切替は3種類の選択項目と保存前の入力・履歴を保持する',()=>{
 for(const kind of ['subject','routine','item']){
  reset();element('block-kind').value=kind;const name=run("blockNames(getActiveProfile(),'"+kind+"')[0]");element('block-existing').value=name;element('block-font').value='23';element('block-text-color').value='#123456';const before=run('JSON.stringify(state)'),history=run('historyStack.length');
  const load=context.loadBlockForm;context.loadBlockForm=()=>{throw Error('must not reload form');};
  try{for(const checked of [true,false,true]){element('block-show-hidden').checked=checked;run('toggleHiddenBlockChoices()');assert.equal(element('block-existing').value,name);assert.equal(element('block-font').value,'23');assert.equal(element('block-text-color').value,'#123456');assert.equal(run('JSON.stringify(state)'),before);assert.equal(run('historyStack.length'),history);}}finally{context.loadBlockForm=load;}
 }
});
test('削除済みを編集中に非表示へ戻してもその項目だけを残し、別項目へ切り替えない',()=>{
 reset();run("registerBlock(getActiveProfile(),'item','削除A');registerBlock(getActiveProfile(),'item','削除B');setCatalogHidden(getActiveProfile(),'item','削除A',true);setCatalogHidden(getActiveProfile(),'item','削除B',true)");element('block-kind').value='item';element('block-existing').value='削除A';element('block-show-hidden').checked=false;const before=run('JSON.stringify(state)');run('toggleHiddenBlockChoices()');assert.equal(element('block-existing').value,'削除A');assert.ok(element('block-existing').innerHTML.includes('［削除済み］ 削除A'));assert.ok(!element('block-existing').innerHTML.includes('削除B'));assert.equal(run('JSON.stringify(state)'),before);
});
test('全ブロックの標準表示もチェック切替で維持し、候補には削除済みの名称を付ける',()=>{
 reset();run("registerBlock(getActiveProfile(),'item','削除済み検証');setCatalogHidden(getActiveProfile(),'item','削除済み検証',true)");element('block-kind').value='item';element('block-existing').value='__all__';element('block-show-hidden').checked=true;run('toggleHiddenBlockChoices()');assert.equal(element('block-existing').value,'__all__');assert.ok(element('block-existing').innerHTML.includes('［削除済み］ 削除済み検証'));element('block-show-hidden').checked=false;run('toggleHiddenBlockChoices()');assert.equal(element('block-existing').value,'__all__');assert.ok(!element('block-existing').innerHTML.includes('削除済み検証'));
});

test('通常6校時の後半が未入力なら印刷時だけダッシュを表示する',()=>{
 reset();run("{const p=getActiveProfile();p.defaultSplitMode='merged';const w=ensureWeekData(p,p.currentWeekMonday);w.patterns['2026-12-22']='normal6';for(let n=1;n<=6;n++){const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p'+n);e.isSplit=false;e.merged=n<=4?{subjectName:'算数'}:{};}globalThis.printFixtureWeek=w;}");const before=run("JSON.stringify([1,2,3,4,5,6].map(n=>printFixtureWeek.cells['2026-12-22']['p'+n]))");const out=run("buildPrintSheetHTML(getActiveProfile(),printFixtureWeek,getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");
 for(const n of [5,6])assert.match(out,new RegExp('data-print-text="2:p'+n+':merged:subjectName"[^>]*>—</span>'));assert.match(out,/data-print-text="2:p4:merged:subjectName"[^>]*>算数/);assert.equal(run("JSON.stringify([1,2,3,4,5,6].map(n=>printFixtureWeek.cells['2026-12-22']['p'+n]))"),before);assert.equal(run("printFixtureWeek.patterns['2026-12-22']"),'normal6');
});
test('複式では未入力の学年だけをダッシュにし、教科・内容のある欄は維持する',()=>{
 reset();run("{const p=getActiveProfile();const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p5');e.isSplit=true;e.sub={'3':{subjectName:'理科'},'4':{}};}");let out=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");assert.match(out,/data-print-text="2:p5:3:subjectName"[^>]*>理科/);assert.match(out,/data-print-text="2:p5:4:subjectName"[^>]*>—/);
 run("getSlotEntry(getActiveProfile(),getActiveProfile().currentWeekMonday,'2026-12-22','p5').sub['4']={topic:'調べ学習'}");out=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");assert.doesNotMatch(out,/data-print-text="2:p5:4:subjectName"[^>]*>—/);assert.match(out,/data-print-text="2:p5:4:topic"[^>]*>調べ学習/);
});
test('単式の空欄と対象外校時はダッシュ、休日・持ち物・日課は元の表示を維持する',()=>{
 reset();run("{const p=getActiveProfile();p.type='single';p.grades=[3];const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p6');e.isSplit=false;e.merged={note:'教師だけのメモ'}}");const out=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");assert.match(out,/data-print-text="2:p6:merged:subjectName"[^>]*>—/);assert.ok(out.includes('<td>—</td>'));assert.ok(!out.includes('教師だけのメモ'));assert.ok(!out.includes('data-print-text="2:items:merged:subjectName"'));
});
test('空欄の印刷用手入力と明示的な空文字をダッシュで上書きしない',()=>{
 reset();run("{const p=getActiveProfile();p.defaultSplitMode='merged';const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p5');e.isSplit=false;e.merged={};storePrintTextOverride(getPrintDesign(p),'2:p5:merged:subjectName','','行事準備')}");let out=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");assert.match(out,/data-print-text="2:p5:merged:subjectName"[^>]*>行事準備/);
 run("storePrintTextOverride(getPrintDesign(getActiveProfile()),'2:p5:merged:subjectName','','')");out=run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");assert.doesNotMatch(out,/data-print-text="2:p5:merged:subjectName"[^>]*>—/);
});

const splitPrintFixture=()=>run("buildPrintSheetHTML(getActiveProfile(),ensureWeekData(getActiveProfile(),getActiveProfile().currentWeekMonday),getVisibleDates(getActiveProfile(),getActiveProfile().currentWeekMonday))");
const splitPrintCell=html=>{const at=html.indexOf('data-print-key="2:p5:3"');assert.ok(at>=0);return html.slice(html.lastIndexOf('<td',at),html.indexOf('</td>',at)+5);};
test('複式の両学年が未入力なら中央のダッシュを1つだけ表示し、学年別の編集先を保持する',()=>{
 reset();run("{const p=getActiveProfile();const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p5');e.isSplit=true;e.sub={'3':{},'4':{note:'教師用'}};}");const before=run("JSON.stringify(getSlotEntry(getActiveProfile(),getActiveProfile().currentWeekMonday,'2026-12-22','p5'))");const cell=splitPrintCell(splitPrintFixture());assert.equal((cell.match(/class="print-shared-empty"/g)||[]).length,1);assert.ok(cell.includes('print-split-empty'));assert.ok(!cell.includes('print-empty-lesson'));assert.ok(cell.includes('data-print-key="2:p5:4"'));assert.ok(cell.includes('data-print-text="2:p5:3:subjectName"'));assert.ok(cell.includes('data-print-text="2:p5:4:subjectName"'));assert.equal(run("JSON.stringify(getSlotEntry(getActiveProfile(),getActiveProfile().currentWeekMonday,'2026-12-22','p5'))"),before);
});
test('片方だけ未入力なら左右それぞれの学年の欄にだけダッシュを表示する',()=>{
 for(const filled of ['3','4']){
  reset();run("{const p=getActiveProfile();const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p5');e.isSplit=true;e.sub={'3':{},'4':{}};e.sub['"+filled+"']={subjectName:'理科'};}");const cell=splitPrintCell(splitPrintFixture()),empty=filled==='3'?'4':'3';assert.ok(!cell.includes('print-shared-empty'));assert.match(cell,new RegExp('data-print-text="2:p5:'+empty+':subjectName"[^>]*>—'));assert.match(cell,new RegExp('data-print-text="2:p5:'+filled+':subjectName"[^>]*>理科'));
 }
});
test('学年別の印刷手入力と明示的な空文字を共通ダッシュで上書きしない',()=>{
 reset();run("{const p=getActiveProfile();const e=getSlotEntry(p,p.currentWeekMonday,'2026-12-22','p5');e.isSplit=true;e.sub={'3':{},'4':{}};storePrintTextOverride(getPrintDesign(p),'2:p5:3:subjectName','','行事準備');}");let cell=splitPrintCell(splitPrintFixture());assert.ok(!cell.includes('print-shared-empty'));assert.match(cell,/data-print-text="2:p5:3:subjectName"[^>]*>行事準備/);assert.match(cell,/data-print-text="2:p5:4:subjectName"[^>]*>—/);
 run("{const d=getPrintDesign(getActiveProfile());storePrintTextOverride(d,'2:p5:3:subjectName','','');storePrintTextOverride(d,'2:p5:4:subjectName','','');}");cell=splitPrintCell(splitPrintFixture());assert.ok(!cell.includes('print-shared-empty'));assert.ok(!cell.includes('print-empty-lesson'));
});
console.log('時間割の回帰検証が完了しました（200グループ）。');
