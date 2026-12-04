import * as THREE from 'three';
import {G} from './core.js';
import {V3,makePerson,poseOf,animateIdle} from './util.js';
import {createIntro} from './intro.js';
import {createCabin,rowZ} from './cabin.js';
import {createSea} from './sea.js';
import {createIsland} from './island.js';

const $=id=>document.getElementById(id);
const ST={cabin:{},isl:{},items:{},crisis:false,started:false};
window.__T={G,ST};
const errBox=$('err');
addEventListener('error',e=>{errBox.textContent+=(e.message||e)+'\n'});
addEventListener('unhandledrejection',e=>{errBox.textContent+=(e.reason&&e.reason.stack||e.reason)+'\n'});

let intro,cabin,sea,island;

/* ---------------- 저장 / 이어하기 (브라우저에 보관, 지우지 않음) ---------------- */
const SAVE='seojun_island_save_v1';
const tryDo=fn=>{try{return fn()}catch(e){return null}};
function readSave(key=SAVE){return tryDo(()=>JSON.parse(localStorage.getItem(key)||'null'))}
function saveGame(){
  if(!ST.started||!ST.ch)return;
  const d={v:1,t:Date.now(),pid:ST.pid,ch:ST.ch,cabin:ST.cabin,isl:ST.isl,items:ST.items,hp:G.hp,
    album:G.album.slice(-12),sea:ST.seaSave||null,islPos:ST.islPos||null,cp:island.cp||0};
  tryDo(()=>{
    // 새 게임을 시작한 뒤 첫 저장 때, 이전 기록은 지우지 않고 별도 칸에 보관한다
    if(ST.newGame&&!ST.archived){const old=localStorage.getItem(SAVE);if(old)localStorage.setItem(SAVE+'_prev',old);ST.archived=true}
    localStorage.setItem(SAVE,JSON.stringify(d));
  });
}
ST.save=saveGame;
const CHNAME={cabin:'1장 기내',sea:'2장 표류',island:'3장 섬',done:'엔딩 본 뒤'};


/* ---------------- 목표 UI ---------------- */
ST.refreshObj=()=>{
  const C=ST.cabin;
  G.setObjectives('1장 · 구름 위의 기내',[
    {t:'Q로 카메라를 들어 창밖 일출을 촬영한다 (클릭)',done:C.sunrise},
    {t:'옆자리 할머니와 이야기한다',done:C.grandma},
    {t:'앞쪽 갤리에서 승무원에게 차를 받는다',done:C.tea},
    {t:'뒤쪽의 연구원과 이야기한다',done:C.nam},
    {t:'(선택) 신혼부부·지수와 대화 / 케이스·해치 촬영',done:C.newlyShot&&C.jisu&&C.hatchShot&&C.caseShot},
  ]);
  saveGame();
  if(C.sunrise&&C.grandma&&C.tea&&C.nam&&!ST.crisisQueued){ST.crisisQueued=true;queueCrisis()}
};
ST.refreshObjSea=()=>{
  G.setObjectives('2장 · 표류',[
    {t:`섬을 향해 노를 젓는다 — W 전진 · A/D 방향 (남은 거리 ${Math.max(0,Math.round(sea.dist()-sea.ARRIVE))}m)`,done:false},
    {t:`표류물을 건진다 (${sea.found}/3)`,done:sea.found>=3},
  ]);
};
ST.refreshObjIsl=()=>{
  const C=ST.isl;
  saveGame();
  G.setObjectives('3장 · 섬',[
    {t:'해안의 KAMP-7 보급 상자를 살펴본다',done:C.crate},
    {t:'마을에서 누나의 오두막을 찾는다',done:C.diary},
    {t:'숲 속 연구 캠프의 단서를 찾는다',done:C.recorder},
    {t:'연구소 정문의 출입 단말을 조작한다',done:C.gateOpen},
    {t:'연구소 안에서 누나의 기록을 확인한다',done:C.video},
    {t:'(선택) 감염자를 카메라로 기록한다 — 플래시로 잠시 멈출 수 있다',done:C.infShot},
  ]);
  let tg=null;
  if(!C.crate)tg=V3(-9,2,104);else if(!C.diary)tg=V3(-60,6,-14);else if(!C.recorder)tg=V3(island.CAMP.x+2.8,island.H(island.CAMP.x,island.CAMP.z)+1.4,island.CAMP.z+1);
  else if(!C.gateOpen)tg=V3(island.LX+1.6,island.LY+2,island.zS+1);else if(!C.video)tg=V3(island.LX+island.LX+10,island.LY+2,island.zS-9).setX(island.LX+10);else tg=V3(island.LX,island.LY+2,island.zMid+1);
  island.setWaypoint(tg);
};

/* ---------------- 공통 ---------------- */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function titleCard(small,title,sec){G.audio.silence(1.2);await G.fade(1,.8);await G.card(small,title,sec)}

/* ---------------- 오프닝 ---------------- */
async function playIntro(){
  G.setWorld(intro);G.grade.uniforms.fade.value=1;
  G.fade(0,2);
  await intro.play();
  await G.fade(1,.8);
}

/* ---------------- 1장: 기내 ---------------- */
async function chapter1(resume){
  ST.ch='cabin';
  G.setWorld(cabin);cabin.spawn();
  G.audio.silence(.1);G.audio.set('engine',.55,.5);G.audio.set('pad',.22,2);
  G.grade.uniforms.fade.value=1;
  const sj=cabin.sj,zs=rowZ(cabin.SJ);
  cabin.photo.visible=true;
  G.fade(0,resume?1.2:2.4);
  if(!resume)await G.cine([
    G.shot(7,{p:[sj+.08,1.14,zs+.1],t:[-3,1.12,zs-1.2],fov:52},{p:[sj+.14,1.16,zs],t:[-3,1.2,zs-.6],fov:46},{text:'이른 아침의 기내. 창밖으로 구름 바다가 끝없이 펼쳐져 있었다.',who:'한서준'}),
    G.shot(6.5,{p:[sj+.25,1.0,zs-.15],t:[sj+.38,.78,zs-.42],fov:44},{p:[sj+.3,.95,zs-.3],t:[sj+.38,.8,zs-.44],fov:36},{text:'낡은 사진 한 장. 노을 앞에 선 두 아이.\n이 사진 한 장을 들고, 십 년 만에 누나를 만나러 간다.',who:'한서준'}),
    G.shot(5,{p:[sj+.1,1.15,zs],t:[-3,1.35,zs-1],fov:50},{p:[sj-.25,1.2,zs+.05],t:[-3,1.5,zs-.8],fov:50},{text:'…누나는, 나를 기억할까.',who:'한서준'}),
  ]);
  cabin.photo.visible=false;
  cabin.spawn();G.setHp(resume&&ST.hp?ST.hp:3);saveGame();
  G.setObjectives('1장 · 구름 위의 기내',[]);ST.refreshObj();
  G.toast('Q — 카메라를 들어 창밖을 찍어 보자\n(WASD 이동 · E 상호작용)',5);
}
let crisisRunning=false;
function queueCrisis(){
  const chk=setInterval(()=>{if(G.mode==='play'&&!crisisRunning){crisisRunning=true;clearInterval(chk);setTimeout(runCrisis,1800)}},500);
}
let crisisResolve;
const crisisDone=new Promise(r=>crisisResolve=r);
async function runCrisis(){
  ST.crisis=true;
  const zs=rowZ(cabin.SJ),sj=cabin.sj;
  G.audio.sfx('chime');
  let alarmT=null;
  await G.cine([
    G.shot(7.5,{p:[.05,1.55,zs+3.5],t:[0,1.4,zs-14],fov:56},{p:[.05,1.5,zs+1.2],t:[0,1.5,zs-14],fov:50},{text:'승객 여러분, 기장입니다. 잠시… 비행 경로를 변경하겠습니다.\n모두… 좌석에 앉아… 안전벨트를…',who:'기내 방송',onStart:()=>{cabin.flicker=.1}}),
    G.shot(6,{p:[-.2,1.3,zs-1.1],t:[-.95,1.2,zs],fov:44},{p:[-.45,1.28,zs-.55],t:[-.95,1.22,zs],fov:36},{text:'…서준 군, 이상하지 않아요? 엔진 소리가 꼭, 숨을 쉬는 것 같아.',who:'김순자 할머니',onStart:()=>{cabin.flicker=.35;G.audio.sfx('beep')},shake:.4}),
    G.shot(6.5,{p:[0,1.6,zs+1.5],t:[0,1.5,zs-12],fov:60,roll:0},{p:[0,1.6,zs+1.5],t:[0,1.4,zs-12],fov:70,roll:.32},{text:'비상 상황입니다! 산소마스크를 착용하십시오! 비상 상황입니다!',who:'기내 방송',shake:2.2,
      onStart:()=>{cabin.flicker=1;cabin.startMasks();G.audio.sfx('thud');alarmT=setInterval(()=>G.audio.sfx('alarm'),700);G.audio.set('engine',1.2,.5);G.audio.setPad('tense');G.grade.uniforms.tint.value.set(1.12,.82,.8)}}),
    G.shot(5.5,{p:[sj+.1,1.15,zs],t:[-4,.7,zs-.4],fov:60,roll:.35},{p:[sj-.05,1.15,zs],t:[-4,.2,zs-.1],fov:70,roll:.6},{text:'창밖에는 별이 없었다. 바다였다. 너무 가까운.',who:'한서준',shake:2.6,
      onStart:()=>{cabin.makeWindowsOcean()}}),
    G.shot(3,{p:[sj+.1,1.1,zs],t:[-4,.1,zs],fov:75,roll:.75},{p:[sj-.1,1.1,zs],t:[-4,.0,zs],fov:80,roll:.9},{shake:3.5,
      onStart:()=>{G.audio.sfx('crash');G.flash=2.2;G.audio.silence(.05)}}),
  ]);
  clearInterval(alarmT);G.grade.uniforms.tint.value.set(1,1,1);
  G.grade.uniforms.fade.value=1;G.cam=false;
  crisisResolve();
}

/* ---------------- 2장: 바다 ---------------- */
async function chapter2(resume){
  ST.ch='sea';
  if(!resume)await G.card('CHAPTER 2','표류',3.4);
  G.setWorld(sea);{const b=resume&&ST.seaSave?ST.seaSave:{x:0,z:0,yaw:0};sea.setBoat(b.x,b.z,b.yaw)}sea.world=sea;if(resume)sea.restore();
  G.grade.uniforms.fade.value=1;G.pos.set(0,.1,0);G.yaw=0;G.pitch=0;
  G.audio.set('ocean',.8,.5);G.audio.set('wind',.3,1);G.audio.set('pad',.3,3);G.audio.setPad('calm');
  G.fade(0,resume?1.2:3);
  if(!resume)await G.cine([
    G.shot(6.5,{p:[0,.45,.35],t:[0,7,-4],fov:64,roll:.2},{p:[0,.55,.35],t:[0,5,-5],fov:62,roll:.1},{text:'…서준 씨! 서준 씨! 정신 들어요?',who:'지수'}),
    G.shot(7.5,{p:[-.1,1.05,-.15],t:[.55,.65,.55],fov:50},{p:[.1,1.0,-.05],t:[.55,.7,.55],fov:44},{text:'우리 셋뿐이에요. 할머니는… 신혼부부분들도… 끝내 찾지 못했어요.',who:'지수'}),
    G.shot(6.5,{p:[0,.95,.15],t:[.05,.4,-.25],fov:46},{p:[0,.75,.05],t:[.05,.38,-.25],fov:34},{text:'손에는 할머니가 건넨 사탕이 쥐어져 있었다. 포장지가 흠뻑 젖어 있었다.',who:'한서준'}),
    G.shot(6,{p:[0,1.45,.3],t:[0,1.2,-12],fov:58},{p:[0,1.5,.3],t:[0,1.6,-40],fov:54},{text:'저 멀리, 붉은 불빛 하나가 깜빡이고 있었다.\n누나가 있는 섬이다.',who:'한서준'}),
  ]);
  G.yaw=resume&&ST.seaSave?ST.seaSave.yaw:0;G.pitch=0;saveGame();
  ST.refreshObjSea();
  G.toast('W — 노를 젓는다 · A/D — 방향\n노 근처의 표류물에 다가가 E로 건져 올리자',5);
  const iv=setInterval(()=>{if(G.world!==sea){clearInterval(iv);return}ST.refreshObjSea()},700);
  await new Promise(r=>{ST.onSeaArrive=r});
  clearInterval(iv);
  G.audio.setPad('warm');
  await G.cine([
    G.shot(7,{p:[0,1.5,.3],t:[0,2,-60],fov:56},{p:[0,1.5,.3],t:[0,3,-40],fov:48},{text:'해안선이 다가온다. 모래는 희고, 숲은 어둡다.\n그리고 그곳에는, 아무 소리도 나지 않았다.',who:'한서준',onStart:()=>G.audio.set('rain',0,1)}),
  ]);
  await G.fade(1,1.2);
}

/* ---------------- 3장: 섬 ---------------- */
async function chapter3(resume){
  ST.ch='island';
  if(!resume)await G.card('CHAPTER 3','섬',3.4);
  G.setWorld(island);G.setHp(resume&&ST.hp?ST.hp:3);G.stam=1;
  if(resume){island.cp=ST.cp||0;island.spawn(island.cp);if(ST.islPos){G.pos.set(ST.islPos.x,island.H(ST.islPos.x,ST.islPos.z),ST.islPos.z);G.yaw=ST.islPos.yaw}
    const go=ST.isl.gateOpen;ST.isl.gateOpen=false;if(go)island.openGate()}else island.spawn(0);
  G.grade.uniforms.fade.value=1;
  G.audio.set('ocean',.4,1);G.audio.set('wind',.2,1);G.audio.set('pad',.3,3);G.audio.setPad('calm');
  const gh=island.H;
  G.fade(0,resume?1.2:2.5);
  if(!resume)await G.cine([
    G.shot(8,{p:[12,gh(12,140)+1.3,140],t:[2,gh(2,126)+1.4,126],fov:50},{p:[9,gh(9,136)+1.3,136],t:[3,gh(3,126)+1.4,126],fov:44},{text:'섬의 모래는 차가웠다.\n사람의 소리도, 새소리도 들리지 않았다.',who:'한서준'}),
    G.shot(7.5,{p:[4.2,gh(4.2,129)+1.4,129],t:[5.8,gh(5.8,125)+1.3,125],fov:40},{p:[4.2,gh(4.2,129)+1.4,128.5],t:[5.8,gh(5.8,125)+1.4,125],fov:34},{text:'이 케이스를… 서윤 박사님께 전해 주세요. 저는 다리가 이래서… 여기서 기다리겠습니다.',who:'남도겸 박사'}),
    G.shot(6,{p:[0,gh(0,122)+1.65,122],t:[0,gh(0,100)+9,60],fov:60},{p:[0,gh(0,118)+1.65,118],t:[0,gh(0,100)+12,40],fov:56},{text:'누나. 지금 갈게.',who:'한서준'}),
  ]);
  if(!resume){island.spawn(0);G.yaw=0;G.pitch=0}
  saveGame();
  G.toast('📷 Q — 카메라 / 클릭 — 촬영 (플래시로 감염자를 잠시 멈출 수 있다)\nShift — 달리기 · F — 손전등',6);
  ST.refreshObjIsl();
  ST.onDeath=async()=>{
    G.mode='menu';G.setHint('');await G.fade(1,.8);
    island.spawn(island.cp);island.resetInfected();G.setHp(3);G.stam=1;await wait(500);
    G.toast('다시 일어선다…',2);await G.fade(0,.8);G.mode='play';
  };
  await new Promise(r=>{ST.onFinale=r});
  await finale();
}

async function finale(){
  const L=island,LX=L.LX,LZ=L.LZ,LY=L.LY,zMid=L.zMid,zN=L.zN;
  const sc=L.scene;
  // 저온실 인물
  const capt=makePerson({infected:true,shirt:0xe6e8ec,pants:0x1a2540,hair:0x555555,hairStyle:'short',scale:1.05});
  capt.position.set(LX+3,LY+.1,zN+2.8);capt.rotation.y=-.5;sc.add(capt);
  capt.userData.armL.rotation.x=capt.userData.armR.rotation.x=-2.7;capt.userData.armL.rotation.z=.4;capt.userData.armR.rotation.z=-.4;
  capt.userData.torso.rotation.x=.45;capt.userData.head.rotation.x=.5;
  for(const s of[-1,1]){const ch=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,2,6),new THREE.MeshStandardMaterial({color:0x888,metalness:.9,roughness:.3}));ch.position.set(LX+3+s*.45,LY+2.4,zN+2.8);sc.add(ch)}
  const seo=makePerson({shirt:0xf3f3f3,pants:0x2a2e3a,hairStyle:'long',hair:0x1a1410,skin:0xe6bd9e,scale:.98});
  seo.position.set(LX-.6,LY+.1,zMid-3.2);seo.rotation.y=Math.PI;sc.add(seo);
  const coldLight=new THREE.PointLight(0xa8c8ff,12,12,1.5);coldLight.position.set(LX,LY+3.6,zN+4.5);sc.add(coldLight);
  G.audio.setPad('tense');G.audio.set('pad',.4,2);
  await G.cine([
    G.shot(5.5,{p:[LX,LY+1.6,zMid+4],t:[LX,LY+1.4,zMid-6],fov:60},{p:[LX,LY+1.6,zMid+1.2],t:[LX,LY+1.4,zMid-6],fov:54},{text:'저온실의 문이 천천히 열린다.\n차가운 안개 너머로, 누군가 서 있었다.',who:'한서준',onStart:()=>G.audio.sfx('door')}),
    G.shot(6,{p:[LX-1.2,LY+1.5,zMid-1.4],t:[LX-.6,LY+1.5,zMid-3.2],fov:42},{p:[LX-1,LY+1.5,zMid-2.1],t:[LX-.6,LY+1.55,zMid-3.2],fov:34},{text:'…서준이니?\n많이 컸네. 사진기는 여전하고.',who:'한서윤',onStart:()=>{seo.rotation.y=.25}}),
    G.shot(5.5,{p:[LX-3,LY+1.4,zMid-1.5],t:[LX+3,LY+1.5,zN+2.8],fov:48},{p:[LX-1.5,LY+1.5,zMid-2.5],t:[LX+3,LY+1.4,zN+2.8],fov:40},{text:'저분이 윤 기장님이야.\n약이 떨어진 뒤로… 저 모습으로 버티고 있어.',who:'한서윤',onStart:()=>G.audio.sfx('growl')}),
  ]);
  await G.talk('한서윤',[
    {who:'한서준',text:'누나. 십 년 동안 한 번도 연락 안 하고… 난 그동안 계속 기다렸어.'},
    '미안해. 이 섬에서 시작된 일을 끝내고 싶었어. 네게 그 짐을 지우고 싶지 않았고.',
    '남 박사님이 케이스를 잘 지켜 주셨구나. 안에는 앰플이 두 가지 들어 있어. 하나는 감염을 되돌리는 약. 다른 하나는… 모든 걸 끝내는 약.',
    '기장님을 되돌리면 그분은 돌아와. 하지만 이 섬을 구하려면 약이 더 필요하고, 그건 몇 달을 더 여기 있어야 한다는 뜻이야.',
    '네가 정해 줘, 서준아. 카메라 너머에서 이 모든 걸 본 사람이니까.',
  ]);
  const pick=await G.choose('한서준','어떻게 할까?',[
    '기장님께 되돌리는 약을 투여한다. (사람을 먼저 구한다)',
    '샘플을 가지고 섬을 떠나 세상에 알린다. (더 많은 사람을 위해)',
    '모든 것을 끝내는 약을 쓰고, 연구소를 폐기한다. (이 비극을 닫는다)',
  ]);
  await ending(pick);
}

/* ---------------- 엔딩 ---------------- */
const ENDINGS=[
  {title:'엔딩 1 — 다시 켜진 등불',lines:['되돌리는 약이 기장의 핏줄을 타고 흘렀다.\n긴 숨 끝에, 그의 눈이 다시 사람의 색으로 돌아왔다.','"……비행기를… 착륙시켜야 하는데."\n윤재혁 기장은 눈을 뜨자마자 그렇게 말했다.','서윤과 서준은 섬에 남았다.\n더 많은 약을 만들 때까지. 그리고 사진 속의 노을을 다시 볼 때까지.']},
  {title:'엔딩 2 — 바다 너머의 증언',lines:['남 박사와 지수, 그리고 샘플을 안고 섬을 떠났다.\n등 뒤로 연구소의 붉은 불빛이 점점 작아졌다.','서준의 사진은 세상에 공개되었다.\n그 섬에서 있었던 일을, 사람들은 처음으로 알게 되었다.','그리고 누나는 약속했다.\n"이번에는 꼭 연락할게."']},
  {title:'엔딩 3 — 침묵의 끝',lines:['마지막 앰플이 비워졌다.\n섬을 떠돌던 흐린 눈들이 하나둘, 평온하게 감겼다.','연구소는 소리 없이 무너졌고\n아침이 되어서야 섬에는 새소리가 돌아왔다.','서준은 마지막으로 셔터를 눌렀다.\n사진 속에는, 누나의 웃음이 있었다.']},
];
async function ending(i){
  const E=ENDINGS[i];ST.ch='done';saveGame();
  G.audio.setPad('warm');G.audio.set('pad',.5,2);G.audio.set('ocean',.5,2);
  await G.fade(1,1.6);
  for(const ln of E.lines){await G.card(E.title,ln,5.2)}
  await credits(E.title);
}
async function credits(title){
  const el=document.createElement('div');
  el.style.cssText='position:fixed;inset:0;background:#000;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:24px;overflow:auto';
  const n=G.album.length;
  el.innerHTML=`<div style="color:#ffd9a0;letter-spacing:.4em;font-size:13px">THE END</div><div style="font-size:34px;font-weight:300;letter-spacing:.14em">하늘에서 섬까지</div><div style="color:#9fb3d1">${title}</div><div style="color:#cfd8e8">${ST.pid||'한서준'}이(가) 담은 사진 ${n}장</div><div id="gal" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:900px"></div><div style="margin-top:12px;color:#8195b6;font-size:13px">클릭하면 처음부터 다시 시작합니다</div>`;
  document.body.appendChild(el);
  const gal=el.querySelector('#gal');
  G.album.slice(-12).forEach(a=>{const f=document.createElement('div');f.style.cssText='background:#f4efe6;padding:5px 5px 16px;color:#222;font-size:11px;transform:rotate('+((Math.random()-.5)*6)+'deg);box-shadow:0 4px 14px #000';f.innerHTML=`<img src="${a.img}" style="width:150px;display:block"><div style="text-align:center;margin-top:3px">${a.title}</div>`;gal.appendChild(f)});
  await new Promise(r=>el.onclick=r);location.reload();
}

/* ---------------- 시작 ---------------- */
function applySave(d){
  ST.pid=d.pid;Object.assign(ST.cabin,d.cabin||{});Object.assign(ST.isl,d.isl||{});Object.assign(ST.items,d.items||{});
  ST.hp=d.hp;ST.seaSave=d.sea;ST.islPos=d.islPos;ST.cp=d.cp||0;
  G.album=(d.album||[]).slice();G.updateAlbum();
}
async function playGame(save){
  ST.started=true;
  G.audio.start();
  $('title').classList.remove('on');
  G.mode='cine';
  if(!save){
    ST.newGame=true;
    await playIntro();   // 비행기 외관 컷신 → 기내로
    await chapter1();
    await crisisDone;
    await G.fade(1,.05);
    await chapter2();
    await chapter3();
    return;
  }
  applySave(save);
  const ch=save.ch==='done'?'island':save.ch;
  if(ch==='cabin'){await chapter1(true);await crisisDone;await G.fade(1,.05);await chapter2();await chapter3()}
  else if(ch==='sea'){await chapter2(true);await chapter3()}
  else await chapter3(true);
}

function boot(){
  G.init();
  intro=createIntro();cabin=createCabin(ST);sea=createSea(ST);island=createIsland(ST);
  Object.assign(window.__T,{intro,cabin,sea,island});
  G.setWorld(intro);G.setHp(3);G.start();
  const q=new URLSearchParams(location.search).get('ch');
  const pin=$('pidin');pin.value=localStorage.pid||'';
  const sv=readSave();
  if(sv&&sv.ch){
    const cb=$('contbtn');cb.style.display='';
    const when=new Date(sv.t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    $('saveinfo').textContent=`${sv.pid||'플레이어'} · ${CHNAME[sv.ch]||''} · 사진 ${(sv.album||[]).length}장 · ${when}`;
    if(!pin.value)pin.value=sv.pid||'';
    cb.addEventListener('click',()=>{if(ST.started)return;$('pidtag').textContent='ID · '+(sv.pid||'');playGame(sv)});
  }
  const go=()=>{
    if(ST.started)return;
    const id=pin.value.trim();
    if(!id){pin.focus();pin.style.borderColor='#ff6a5a';return}
    localStorage.pid=id;ST.pid=id;$('pidtag').textContent='ID · '+id;playGame();
  };
  $('gobtn').addEventListener('click',go);
  setInterval(()=>{
    if(!ST.started||!ST.ch||(G.mode!=='play'&&G.mode!=='talk'))return;
    if(G.world===sea)ST.seaSave={x:sea.boatState.x,z:sea.boatState.z,yaw:sea.boatState.yaw};
    if(G.world===island)ST.islPos={x:G.pos.x,z:G.pos.z,yaw:G.yaw};
    saveGame();
  },4000);
  pin.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')go()});
  pin.addEventListener('keyup',e=>e.stopPropagation());
  if(q)debugJump(q);
}

// 개발용: ?ch=cabin|sea|island|lab|finale
async function debugJump(ch){
  ST.started=true;ST.pid=ST.pid||'테스트';$('pidtag').textContent='ID · '+ST.pid;$('title').classList.remove('on');G.fade(0,.01);G.mode='play';
  ST.items.flash=true;ST.items.aid=true;
  if(ch==='intro'){G.mode='cine';G.setWorld(intro);G.grade.uniforms.fade.value=0;intro.play()}
  if(ch==='cabin'){G.setWorld(cabin);cabin.spawn();ST.refreshObj()}
  if(ch==='cabin2'){G.setWorld(cabin);cabin.spawn();G.pos.set(.1,0,rowZ(18));G.yaw=0;}
  if(ch==='sea'){G.setWorld(sea);sea.setBoat(0,0,0);G.yaw=0;ST.refreshObjSea();}
  if(ch==='sea2'){G.setWorld(sea);sea.setBoat(0,-300,0);G.yaw=0;ST.refreshObjSea();}
  if(ch==='island'){G.setWorld(island);island.spawn(0);ST.refreshObjIsl()}
  if(ch==='village'){G.setWorld(island);G.pos.set(-48,island.H(-48,20),20);G.yaw=Math.PI*.05;ST.refreshObjIsl()}
  if(ch==='lab'){G.setWorld(island);const C=ST.isl;Object.assign(C,{crate:true,diary:true,recorder:true});G.pos.set(0,island.H(0,-64),-64);G.yaw=0;ST.refreshObjIsl()}
  if(ch==='labin'){G.setWorld(island);Object.assign(ST.isl,{crate:true,diary:true,recorder:true,log:true});island.openGate();G.pos.set(0,island.LY+.2,island.zS-4);G.yaw=0;ST.refreshObjIsl()}
  if(ch==='finale'){G.setWorld(island);Object.assign(ST.isl,{crate:true,diary:true,recorder:true,log:true,video:true});G.pos.set(0,island.LY+.2,island.zMid+3);G.yaw=0;G.mode='cine';finale();}
}
boot();
