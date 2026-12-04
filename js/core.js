import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {clamp,lerp,smooth,V3} from './util.js';

const $=id=>document.getElementById(id);
export const G={t:0,mode:'title',world:null,pos:V3(),yaw:0,pitch:0,eye:1.65,roll:0,
  keys:{},stam:1,hp:3,album:[],cam:false,flash:0,extra:{pos:V3(),roll:0,pitch:0,yaw:0,fov:0},
  axis:{x:0,y:0,active:false},runToggle:false,bobT:0,locked:false,drag:false,sens:.0022,hooks:{shot:[]},hintText:''};

/* ======================= 렌더러 / 후처리 ======================= */
G.init=function(){
  const canvas=$('gl');
  const r=G.renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  const pr=Math.min(devicePixelRatio||1,1.75);
  r.setPixelRatio(pr);r.setSize(innerWidth,innerHeight,false);
  r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.0;
  r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
  const cam=G.camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.05,4000);
  cam.rotation.order='YXZ';
  const rt=new THREE.WebGLRenderTarget(innerWidth*pr,innerHeight*pr,{type:THREE.HalfFloatType,samples:4});
  const comp=G.composer=new EffectComposer(r,rt);
  comp.setPixelRatio(pr);comp.setSize(innerWidth,innerHeight);
  G.renderPass=new RenderPass(new THREE.Scene(),cam);comp.addPass(G.renderPass);
  G.bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.18,.5,1.1);comp.addPass(G.bloom);
  G.grade=new ShaderPass({
    uniforms:{tDiffuse:{value:null},time:{value:0},fade:{value:1},flash:{value:0},vig:{value:.55},grain:{value:.045},aberr:{value:.5},tint:{value:new THREE.Vector3(1,1,1)},sat:{value:1.0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float time,fade,flash,vig,grain,aberr,sat;uniform vec3 tint;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 c=vUv-.5;float d=dot(c,c);vec2 off=c*aberr*d*.02;
        vec3 col=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
        float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,sat)*tint;
        col*=1.-vig*smoothstep(.08,.62,d*1.6);
        col+=(h(vUv*vec2(1731.,1093.)+fract(time))-.5)*grain;
        col=mix(col,vec3(0.),fade);col+=vec3(flash);
        gl_FragColor=vec4(max(col,0.),1.);}`
  });
  comp.addPass(G.grade);comp.addPass(new OutputPass());
  addEventListener('resize',()=>{
    r.setSize(innerWidth,innerHeight,false);comp.setSize(innerWidth,innerHeight);
    cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
  });
  G.grade.uniforms.fade.value=1;
  initInput();initTouch();
};

G.setWorld=function(w){
  if(G.world&&G.world.exit)G.world.exit();
  G.world=w;G.renderPass.scene=w.scene;
  G.extra.pos.set(0,0,0);G.extra.roll=0;G.extra.pitch=0;G.extra.yaw=0;G.extra.fov=0;
  G.cam=false;$('vf').classList.remove('on');
  G.setHint('');
  if(w.enter)w.enter();
};

/* ======================= 입력 ======================= */
function initInput(){
  const cv=$('gl');
  addEventListener('keydown',e=>{
    if(e.repeat&&e.code!=='Space')return;
    G.keys[e.code]=true;
    if(e.code==='KeyE'||e.code==='Enter'){if(G.mode==='play'&&G._tgt&&!G.cam)G.interact();else G.onAdvance()}
    if(e.code==='Space')G.onSkip();
    if(e.code==='KeyQ'&&G.mode==='play')G.toggleCam();
    if(e.code==='KeyF'&&G.mode==='play'&&G.world&&G.world.onFlashlight)G.world.onFlashlight();
    if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  });
  addEventListener('keyup',e=>G.keys[e.code]=false);
  document.addEventListener('pointerlockchange',()=>{G.locked=document.pointerLockElement===cv});
  document.addEventListener('mousemove',e=>{
    if(!(G.locked||G.drag)||G.mode!=='play')return;
    G.yaw-=e.movementX*G.sens*(G.cam?.55:1);G.pitch=clamp(G.pitch-e.movementY*G.sens*(G.cam?.55:1),-1.45,1.45);
  });
  cv.addEventListener('mousedown',e=>{
    if(G.mode==='talk'){G.onAdvance();return}
    if(G.mode!=='play')return;
    if(G.isTouch){}else if(!G.locked){try{cv.requestPointerLock()}catch(_){}G.drag=true}
    else if(e.button===0&&G.cam)G.shoot();
    else if(e.button===2)G.toggleCam();
  });
  addEventListener('mouseup',()=>G.drag=false);
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  $('dlg').addEventListener('click',e=>{if(e.target.tagName!=='BUTTON')G.onAdvance()});
  $('note').addEventListener('click',()=>G.onAdvance());
  // 모바일: 컷신 중 화면을 터치하면 다음 장면으로
  document.addEventListener('touchstart',e=>{if(G.mode==='cine'&&G._cine&&!e.target.closest('#skip'))G.onSkip()},{passive:true});
  $('skip').addEventListener('click',()=>{if(G._cine)G._cine.skipAll=true});
}
G.interact=function(){const t=G._tgt;if(!t||G.mode!=='play')return;G.setHint('');G.audio.sfx('click');if(t.use)t.use()};
function initTouch(){
  if(!(('ontouchstart' in window)||navigator.maxTouchPoints>0))return;
  const root=$('touch');root.style.display='block';G.isTouch=true;
  const st=$('stick'),knob=st.firstElementChild;let sid=null,cx=0,cy=0;
  const setKeys=(dx,dy)=>{const k=G.keys;k.KeyW=dy<-.35;k.KeyS=dy>.35;k.KeyA=dx<-.35;k.KeyD=dx>.35};
  const mv=t=>{let dx=(t.clientX-cx)/46,dy=(t.clientY-cy)/46;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}
    knob.style.transform=`translate(${dx*38}px,${dy*38}px)`;G.axis.x=dx;G.axis.y=-dy;G.axis.active=true;setKeys(dx,dy)};
  const end=()=>{sid=null;knob.style.transform='';G.axis.x=G.axis.y=0;G.axis.active=false;setKeys(0,0)};
  st.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];sid=t.identifier;const r=st.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;mv(t)},{passive:false});
  st.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches)if(t.identifier===sid)mv(t)},{passive:false});
  st.addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===sid)end()});
  st.addEventListener('touchcancel',end);
  // 시선: 컨트롤 밖 화면 드래그
  let lid=null,lx=0,ly=0;const cv=$('gl');
  cv.addEventListener('touchstart',e=>{if(G.mode!=='play')return;const t=e.changedTouches[0];if(lid===null){lid=t.identifier;lx=t.clientX;ly=t.clientY}},{passive:true});
  cv.addEventListener('touchmove',e=>{if(G.mode!=='play')return;for(const t of e.changedTouches)if(t.identifier===lid){
    G.yaw-=(t.clientX-lx)*.0042*(G.cam?.55:1);G.pitch=clamp(G.pitch-(t.clientY-ly)*.0042*(G.cam?.55:1),-1.45,1.45);lx=t.clientX;ly=t.clientY}e.preventDefault()},{passive:false});
  const endLook=e=>{for(const t of e.changedTouches)if(t.identifier===lid)lid=null};
  cv.addEventListener('touchend',endLook);cv.addEventListener('touchcancel',endLook);
  const tap=(id,fn)=>$(id).addEventListener('touchstart',e=>{e.preventDefault();e.stopPropagation();fn()},{passive:false});
  tap('tE',()=>{if(G.mode==='play'&&G._tgt&&!G.cam)G.interact();else G.onAdvance()});
  tap('tCam',()=>{if(G.mode==='play')G.toggleCam()});
  tap('tShot',()=>{if(G.mode==='play'){if(!G.cam)G.toggleCam();G.shoot()}});
  tap('tF',()=>{if(G.mode==='play'&&G.world&&G.world.onFlashlight)G.world.onFlashlight()});
  tap('tRun',()=>{G.runToggle=!G.runToggle;$('tRun').classList.toggle('on',G.runToggle)});
}
G.lock=()=>{try{$('gl').requestPointerLock()}catch(_){}};
G.unlock=()=>{if(document.exitPointerLock)document.exitPointerLock()};

/* ======================= HUD ======================= */
G.setHint=function(txt){
  if(G.hintText===txt)return;G.hintText=txt;
  const h=$('hint');h.innerHTML=txt?txt:'';h.classList.toggle('on',!!txt);$('cross').classList.toggle('on',!!txt);
};
let toastT=0;
G.toast=(txt,sec=3)=>{const t=$('toast');t.textContent=txt;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),sec*1000)};
G.setObjectives=(title,list)=>{
  $('obj').innerHTML=`<h4>${title}</h4>`+list.map(o=>`<div class="${o.done?'done':''}">${o.done?'✓':'·'} ${o.t}</div>`).join('');
};
G.showHud=(on)=>{for(const id of['obj','hp','album'])$(id).style.opacity=on?1:0};
G.setHp=n=>{G.hp=n;$('hp').textContent=n>0?'❤'.repeat(n)+'♡'.repeat(Math.max(0,3-n)):'♡♡♡'};
G.updateAlbum=()=>{$('album').innerHTML=G.album.length?`📷 ${G.album.length}장 기록됨`:''};
G.toggleCam=function(){
  G.cam=!G.cam;$('vf').classList.toggle('on',G.cam);G.audio.sfx('click');
};
G.hurtFlash=()=>{const h=$('hurt');h.style.opacity=1;setTimeout(()=>h.style.opacity=0,350)};
G.fade=(to,sec=1)=>new Promise(res=>{
  const u=G.grade.uniforms.fade;const from=u.value;let t=0;
  G._fade={from,to,sec:Math.max(.001,sec),t:0,res};
});
G.card=async(small,title,sec=3.2)=>{
  const c=$('card');c.querySelector('small').textContent=small;c.querySelector('h2').textContent=title;
  c.style.opacity=0;c.classList.add('on');c.style.transition='opacity 1s';
  await new Promise(r=>setTimeout(r,30));c.style.opacity=1;
  await G.sleep(sec*1000);c.style.opacity=0;await G.sleep(900);c.classList.remove('on');
};
G.sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ======================= 대화 / 메모 ======================= */
let adv=null,typer=null;
G.onAdvance=function(){
  if(typer&&typer.i<typer.n){typer.i=typer.n;typer.el.textContent=typer.txt;return}
  if(adv){const a=adv;adv=null;a()}
};
G.onSkip=function(){if(G._cine)G._cine.skip=true};
function typeInto(el,txt,speed=55){
  typer={el,txt,i:0,n:txt.length};
  return new Promise(res=>{
    const tick=()=>{
      if(!typer||typer.el!==el){res();return}
      typer.i=Math.min(typer.n,typer.i+speed/60*1.0);el.textContent=txt.slice(0,Math.floor(typer.i));
      if(typer.i<typer.n)setTimeout(tick,16);else res();
    };tick();
  });
}
G.talk=async function(who,lines){
  const prev=G.mode;G.mode='talk';G.setHint('');
  const d=$('dlg');d.classList.add('on');d.querySelector('.ch').innerHTML='';d.querySelector('.nx').style.display='';
  for(const ln of lines){
    const w=typeof ln==='string'?who:(ln.who||who),tx=typeof ln==='string'?ln:ln.text;
    d.querySelector('.who').textContent=w;
    await typeInto(d.querySelector('.txt'),tx);
    await new Promise(r=>adv=r);
    G.audio.sfx('click');
  }
  d.classList.remove('on');typer=null;G.mode=prev==='talk'?'play':prev;
};
G.choose=function(who,text,options){
  const prev=G.mode;G.mode='talk';G.setHint('');G.unlock();
  const d=$('dlg');d.classList.add('on');d.querySelector('.who').textContent=who;
  d.querySelector('.nx').style.display='none';
  return typeInto(d.querySelector('.txt'),text,90).then(()=>new Promise(res=>{
    const ch=d.querySelector('.ch');ch.innerHTML='';
    options.forEach((o,i)=>{const b=document.createElement('button');b.textContent=o;
      b.onclick=()=>{ch.innerHTML='';d.classList.remove('on');d.querySelector('.nx').style.display='';typer=null;G.mode=prev==='talk'?'play':prev;G.audio.sfx('click');G.lock();res(i)};ch.appendChild(b)});
  }));
};
G.note=async function(title,body){
  const n=$('note');n.querySelector('h3').textContent=title;n.querySelector('.body').textContent=body;
  const prev=G.mode;G.mode='talk';G.setHint('');n.classList.add('on');G.audio.sfx('paper');
  await new Promise(r=>adv=r);n.classList.remove('on');G.mode=prev==='talk'?'play':prev;
};

/* ======================= 상호작용 ======================= */
const _v=V3(),_f=V3();
G.checkInteract=function(){
  const w=G.world;if(!w||G.mode!=='play'||!w.interacts){G.setHint('');G._tgt=null;return}
  G.camera.getWorldDirection(_f);
  let best=null,bs=0;
  for(const it of w.interacts){
    if(it.when&&!it.when())continue;
    const p=typeof it.pos==='function'?it.pos():it.pos;
    _v.copy(p).sub(G.camera.position);const d=_v.length();if(d>it.r)continue;
    _v.normalize();const dot=_f.dot(_v);if(dot<(it.cone||.82))continue;
    const sc=dot/(1+d*.15);if(sc>bs){bs=sc;best=it}
  }
  G._tgt=best;
  if(best&&!G.cam)G.setHint(`<b>E</b> ${typeof best.label==='function'?best.label():best.label}`);
  else if(G.cam)G.setHint('');else G.setHint('');
};

/* ======================= 촬영 ======================= */
G.shoot=function(){
  if(G.shotCd>0)return;G.shotCd=.9;
  G.flash=1;G.audio.sfx('shutter');
  const w=G.world;let title='';let hit=null;
  G.camera.getWorldDirection(_f);
  if(w&&w.photos){
    const fovHalf=THREE.MathUtils.degToRad(G.camera.fov)/2;
    let bestA=9;
    for(const p of w.photos){
      if(p.done&&!p.repeat)continue;if(p.when&&!p.when())continue;
      const pos=typeof p.pos==='function'?p.pos():p.pos;
      _v.copy(pos).sub(G.camera.position);const d=_v.length();if(d>p.maxDist)continue;
      _v.normalize();const a=Math.acos(clamp(_f.dot(_v),-1,1));
      const tol=Math.max(.12,(p.tol||.55)*fovHalf);
      if(a<tol&&a<bestA){bestA=a;hit=p}
    }
  }
  if(hit){title=hit.title;if(!hit.repeat)hit.done=true}
  G.snapReq={title:title||'풍경',hit};
  for(const f of G.hooks.shot)f(hit);
};
function finishSnap(){
  const req=G.snapReq;G.snapReq=null;
  const th=$('thumb'),cv=th.querySelector('canvas'),g=cv.getContext('2d');
  g.drawImage(G.renderer.domElement,0,0,cv.width,cv.height);
  G.album.push({title:req.title,img:cv.toDataURL('image/jpeg',.7)});if(G.album.length>40)G.album.shift();
  th.querySelector('div').textContent=req.title;th.classList.add('on');setTimeout(()=>th.classList.remove('on'),2600);
  G.updateAlbum();
  if(req.hit&&req.hit.onShot)setTimeout(()=>req.hit.onShot(),700);
}

/* ======================= 이동 ======================= */
G.walk=function(dt,{speed=3,sprint=true,constrain}={}){
  const k=G.keys;
  const f=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0),s=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0);
  let ff=f,ss=s;if(G.axis.active){ff=G.axis.y;ss=G.axis.x}
  const moving=Math.abs(ff)>.05||Math.abs(ss)>.05;
  const wantsSprint=sprint&&(k.ShiftLeft||k.ShiftRight||G.runToggle)&&moving&&G.stam>.02&&!G.cam;
  if(wantsSprint)G.stam=Math.max(0,G.stam-dt/4.5);else G.stam=Math.min(1,G.stam+dt/3);
  G.sprinting=!!wantsSprint;
  const sp=speed*(wantsSprint?1.7:1)*(G.cam?.7:1);
  const dx=-Math.sin(G.yaw)*ff+Math.cos(G.yaw)*ss,dz=-Math.cos(G.yaw)*ff-Math.sin(G.yaw)*ss;
  const len=Math.max(1,Math.hypot(dx,dz));
  const old=G.pos.clone();
  G.pos.x+=dx/len*sp*dt*(moving?1:0);G.pos.z+=dz/len*sp*dt*(moving?1:0);
  if(constrain)constrain(G.pos,old);
  G.moving=!!moving;G.speedNow=moving?sp:0;
  const prevS=Math.sin(G.bobT);
  if(moving)G.bobT+=dt*sp*2.6;
  if(moving&&Math.sign(Math.sin(G.bobT))!==Math.sign(prevS)&&Math.sin(G.bobT)<0)G.audio.sfx('step',G.stepKind||'floor');
  const st=$('stam');st.style.opacity=G.stam<.98?1:0;st.firstElementChild.style.width=(G.stam*100)+'%';
};

/* ======================= 컷신 ======================= */
G.cine=function(shots){
  return new Promise(res=>{
    G.mode='cine';G.setHint('');G.showHud(false);
    G.cam=false;$('vf').classList.remove('on');$('cross').style.opacity=0;G.unlock&&0;
    $('bars').classList.add('on');$('skip').classList.add('on');
    G._cine={shots,i:-1,t:0,skip:false,res,lock:.4};
    nextShot();
  });
};
function nextShot(){
  const c=G._cine;
  if(c.i>=0){const p=c.shots[c.i];p.onEnd&&p.onEnd()}
  c.i++;c.t=0;c.skip=false;c.lock=.35;
  if(c.i>=c.shots.length){
    const sub=$('sub');sub.classList.remove('on');
    $('bars').classList.remove('on');$('skip').classList.remove('on');$('cross').style.opacity=1;
    G.mode='play';G.showHud(true);const r=c.res;G._cine=null;r();return;
  }
  const s=c.shots[c.i];s.onStart&&s.onStart();
  const sub=$('sub');sub.classList.toggle('top',!!s.top);
  if(s.text){sub.innerHTML=(s.who?`<span class="who">${s.who}</span>`:'')+s.text;sub.classList.add('on')}else sub.classList.remove('on');
}
const ease=u=>u*u*(3-2*u);
const _lp=V3(),_lt=V3();
function cineUpdate(dt){
  const c=G._cine;if(!c)return;
  c.lock-=dt;if(c.skipAll){c.skip=true;c.lock=0}
  const s=c.shots[c.i];c.t+=dt;
  if(c.skip&&c.lock<=0){c.t=s.dur}
  const u=clamp(c.t/s.dur,0,1);
  let cam;
  if(s.cam)cam=s.cam(u,c.t);
  else{const e=s.linear?u:ease(u);cam={p:_lp.copy(s.a.p).lerp(s.b?s.b.p:s.a.p,e),t:_lt.copy(s.a.t).lerp(s.b?s.b.t:s.a.t,e),
      fov:lerp(s.a.fov||60,(s.b?s.b.fov:s.a.fov)||60,e),roll:lerp(s.a.roll||0,(s.b?s.b.roll:s.a.roll)||0,e)}}
  G.camera.position.copy(cam.p);
  G.camera.up.set(0,1,0);G.camera.lookAt(cam.t);
  if(cam.roll)G.camera.rotateZ(cam.roll);
  if(G.camera.fov!==(cam.fov||60)){G.camera.fov=cam.fov||60;G.camera.updateProjectionMatrix()}
  if(s.shake){const k=s.shake*(s.shakeFade?1-u:1);G.camera.position.x+=Math.sin(G.t*47)*k*.02;G.camera.position.y+=Math.sin(G.t*53)*k*.02;G.camera.rotateZ(Math.sin(G.t*31)*k*.01)}
  s.onTick&&s.onTick(u,dt);
  if(c.t>=s.dur)nextShot();
}
// 도우미: 컷신 샷 만들기
G.shot=(dur,a,b,extra={})=>({dur,a:{p:V3(...a.p),t:V3(...a.t),fov:a.fov||60,roll:a.roll||0},b:b&&{p:V3(...b.p),t:V3(...b.t),fov:b.fov||a.fov||60,roll:b.roll||0},...extra});

/* ======================= 오디오 ======================= */
const A=G.audio={ctx:null,vol:{},mode:'calm',next:0,on:false};
A.start=function(){
  if(A.ctx)return;
  try{
    const ctx=A.ctx=new (window.AudioContext||window.webkitAudioContext)();
    const master=A.master=ctx.createGain();master.gain.value=.8;
    const comp=ctx.createDynamicsCompressor();master.connect(comp);comp.connect(ctx.destination);
    // 노이즈 버퍼
    const len=ctx.sampleRate*3,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);let last=0;
    for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.5}
    const wbuf=ctx.createBuffer(1,len,ctx.sampleRate),wd=wbuf.getChannelData(0);for(let i=0;i<len;i++)wd[i]=Math.random()*2-1;
    A.noise=buf;A.white=wbuf;
    const noiseSrc=(b)=>{const s=ctx.createBufferSource();s.buffer=b;s.loop=true;s.start();return s};
    const layer=(name,src,filt,mod)=>{
      const f=ctx.createBiquadFilter();f.type=filt.type;f.frequency.value=filt.f;f.Q.value=filt.q||.7;
      const m=ctx.createGain();m.gain.value=mod?mod.base:1;
      const v=ctx.createGain();v.gain.value=0;
      src.connect(f);f.connect(m);m.connect(v);v.connect(master);
      if(mod){const o=ctx.createOscillator();o.frequency.value=mod.rate;const og=ctx.createGain();og.gain.value=mod.depth;o.connect(og);og.connect(m.gain);o.start()}
      A.vol[name]=v;
    };
    layer('engine',noiseSrc(buf),{type:'lowpass',f:340});
    layer('ocean',noiseSrc(buf),{type:'lowpass',f:900},{base:.55,rate:.11,depth:.45});
    layer('wind',noiseSrc(wbuf),{type:'bandpass',f:700,q:.6},{base:.35,rate:.19,depth:.3});
    layer('rain',noiseSrc(wbuf),{type:'highpass',f:2400,q:.4});
    // 엔진 저음 윙
    const o1=ctx.createOscillator(),o2=ctx.createOscillator(),og=ctx.createGain();o1.type='sawtooth';o2.type='sawtooth';o1.frequency.value=52;o2.frequency.value=53.4;
    const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=170;og.gain.value=.22;
    o1.connect(lp);o2.connect(lp);lp.connect(og);og.connect(A.vol.engine);o1.start();o2.start();
    // 패드
    const pv=ctx.createGain();pv.gain.value=0;A.vol.pad=pv;
    const plp=ctx.createBiquadFilter();plp.type='lowpass';plp.frequency.value=900;pv.connect(master);plp.connect(pv);
    A.padOsc=[0,1,2,3].map(i=>{const o=ctx.createOscillator();o.type=i%2?'triangle':'sine';o.detune.value=(i-1.5)*6;const g=ctx.createGain();g.gain.value=.12;o.connect(g);g.connect(plp);o.start();return o});
    // 딜레이(리버브 대용)
    const dl=ctx.createDelay(1);dl.delayTime.value=.42;const fb=ctx.createGain();fb.gain.value=.45;const dlp=ctx.createBiquadFilter();dlp.type='lowpass';dlp.frequency.value=1800;
    dl.connect(dlp);dlp.connect(fb);fb.connect(dl);dlp.connect(master);A.delay=dl;
    A.setPad('calm');A.on=true;
  }catch(e){console.warn('audio',e)}
};
const MODES={
  calm:{pad:[130.81,196,261.63,329.63],notes:[523.25,587.33,659.25,783.99,880],bass:[65.41,98,87.31,98],bpm:92,vel:.1},
  warm:{pad:[174.61,261.63,329.63,392],notes:[523.25,587.33,698.46,783.99,880],bass:[87.31,130.81,98,130.81],bpm:100,vel:.1},
  tense:{pad:[146.83,174.61,220,261.63],notes:[293.66,349.23,392,440,523.25],bass:[73.42,73.42,87.31,98],bpm:124,vel:.11},
  dark:{pad:[110,164.81,220,261.63],notes:[220,261.63,329.63,392],bass:[55,55,65.41,73.42],bpm:84,vel:.09},
  none:{pad:[130.81,196,261.63,329.63],notes:[],bass:[],bpm:90,vel:0}
};
A.setPad=function(mode){
  A.mode=mode;if(!A.ctx)return;const m=MODES[mode]||MODES.calm;
  A.padOsc.forEach((o,i)=>o.frequency.setTargetAtTime(m.pad[i],A.ctx.currentTime,1.8));
};
A.set=(name,v,tc=1.2)=>{if(A.ctx&&A.vol[name])A.vol[name].gain.setTargetAtTime(v,A.ctx.currentTime,tc)};
A.silence=(tc=.6)=>{for(const k in A.vol)A.set(k,0,tc)};
A.pluck=function(freq,vel=.12){
  const c=A.ctx;const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=freq;
  g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(vel,c.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0005,c.currentTime+2.4);
  o.connect(g);g.connect(A.master);g.connect(A.delay);o.start();o.stop(c.currentTime+2.6);
};
A.bass=function(freq){
  const c=A.ctx;const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=freq;
  g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(.16,c.currentTime+.03);g.gain.exponentialRampToValueAtTime(.0005,c.currentTime+.9);
  o.connect(g);g.connect(A.master);o.start();o.stop(c.currentTime+1);
};
A.update=function(dt){
  if(!A.on||!A.vol.pad)return;const m=MODES[A.mode];
  if(!m||!m.notes.length||A.vol.pad.gain.value<.01)return;
  A.acc=(A.acc||0)+dt;const step=60/m.bpm/2;let guard=0;
  while(A.acc>=step&&guard++<4){A.acc-=step;A.i=(A.i||0)+1;const i=A.i,pat=[0,2,1,3,2,4,3,1];
    if(i%2===0||Math.random()<.3)A.pluck(m.notes[pat[i%8]%m.notes.length],m.vel*(i%4===0?1.35:1));
    if(i%8===0)A.bass(m.bass[Math.floor(i/8)%m.bass.length]);
    if(A.mode==='tense'&&i%2===1)A.sfx('tick')}
};
const burst=(dur,{buf='white',type='lowpass',f=2000,f2=null,gain=.3,att=.002,q=.7})=>{
  const c=A.ctx;const s=c.createBufferSource();s.buffer=buf==='white'?A.white:A.noise;
  const fl=c.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,c.currentTime);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,c.currentTime+dur);fl.Q.value=q;
  const g=c.createGain();g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(gain,c.currentTime+att);g.gain.exponentialRampToValueAtTime(.0005,c.currentTime+dur);
  s.connect(fl);fl.connect(g);g.connect(A.master);s.start(0,Math.random()*1.5);s.stop(c.currentTime+dur+.05);
};
const tone=(freq,dur,{type='sine',gain=.2,f2=null,att=.005}={})=>{
  const c=A.ctx;const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(freq,c.currentTime);if(f2)o.frequency.exponentialRampToValueAtTime(f2,c.currentTime+dur);
  g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(gain,c.currentTime+att);g.gain.exponentialRampToValueAtTime(.0005,c.currentTime+dur);
  o.connect(g);g.connect(A.master);o.start();o.stop(c.currentTime+dur+.05);
};
A.sfx=function(name,arg){
  if(!A.ctx)return;
  switch(name){
    case 'step': {const k=arg==='sand'?{f:900,gain:.05}:arg==='wood'?{f:1400,gain:.08}:arg==='grass'?{f:1100,gain:.04}:{f:700,gain:.045};burst(.09,{type:'lowpass',f:k.f,f2:300,gain:k.gain});break}
    case 'click': tone(1200,.05,{type:'square',gain:.03});break;
    case 'tick': burst(.04,{type:'highpass',f:6500,gain:.035});break;
    case 'paper': burst(.25,{type:'bandpass',f:3200,gain:.12,q:.4});break;
    case 'shutter': burst(.04,{type:'highpass',f:2500,gain:.35});setTimeout(()=>{if(A.ctx)burst(.05,{type:'highpass',f:1800,gain:.3});tone(150,.08,{gain:.18})},65);break;
    case 'chime': tone(784,1.2,{gain:.16});setTimeout(()=>tone(587,1.6,{gain:.16}),380);break;
    case 'beep': tone(1000,.18,{type:'square',gain:.05});break;
    case 'alarm': tone(880,.25,{type:'square',gain:.08});setTimeout(()=>tone(660,.25,{type:'square',gain:.08}),280);break;
    case 'thud': burst(.9,{buf:'brown',f:500,f2:60,gain:.9});tone(70,.7,{f2:28,gain:.6});break;
    case 'crash': burst(2.2,{buf:'brown',f:3000,f2:80,gain:1,att:.01});burst(1.2,{type:'highpass',f:900,f2:300,gain:.5});tone(55,1.8,{f2:20,gain:.7});break;
    case 'growl': tone(130+Math.random()*30,.5,{type:'triangle',f2:95,gain:.03});burst(.35,{buf:'brown',type:'bandpass',f:300,gain:.05});break;
    case 'hurt': burst(.35,{buf:'brown',f:700,f2:150,gain:.7});tone(120,.3,{f2:60,gain:.3});break;
    case 'pickup': tone(660,.12,{gain:.12});setTimeout(()=>tone(990,.2,{gain:.12}),90);break;
    case 'clue': tone(523,.5,{gain:.12});setTimeout(()=>tone(659,.5,{gain:.12}),120);setTimeout(()=>tone(784,.9,{gain:.12}),240);break;
    case 'splash': burst(.5,{type:'lowpass',f:2500,f2:400,gain:.25});break;
    case 'door': burst(.6,{buf:'brown',f:400,f2:80,gain:.6});tone(90,.4,{f2:50,gain:.2});break;
  }
};

/* ======================= 메인 루프 ======================= */
G.shotCd=0;
const clock=new THREE.Clock();
G.start=function(){
  const loop=()=>{
    requestAnimationFrame(loop);
    const dt=Math.min(clock.getDelta(),.05);G.t+=dt;
    G.shotCd=Math.max(0,G.shotCd-dt);
    if(G._fade){const f=G._fade;f.t+=dt;const u=clamp(f.t/f.sec,0,1);G.grade.uniforms.fade.value=lerp(f.from,f.to,smooth(u));if(u>=1){const r=f.res;G._fade=null;r()}}
    if(G.world)G.world.update(dt,G.t);
    if(G.mode==='cine')cineUpdate(dt);
    else if(G.mode!=='title')playCamera(dt);
    if(G.mode==='play')G.checkInteract();
    A.update(dt);
    if(G.isTouch)$('touch').style.visibility=(G.mode==='play')?'visible':'hidden';
    G.flash=Math.max(0,G.flash-dt*3.2);
    const u=G.grade.uniforms;u.time.value=G.t;u.flash.value=G.flash*.9;
    G.composer.render(dt);
    if(G.snapReq)finishSnap();
  };
  loop();
};
function playCamera(dt){
  const cam=G.camera;
  const bob=G.moving&&G.mode==='play'?Math.sin(G.bobT)*.03*(G.sprinting?1.6:1):0;
  const bx=G.moving&&G.mode==='play'?Math.cos(G.bobT*.5)*.012:0;
  cam.position.set(G.pos.x+G.extra.pos.x+bx,G.pos.y+G.eye+bob+G.extra.pos.y,G.pos.z+G.extra.pos.z);
  cam.up.set(0,1,0);
  cam.rotation.set(G.pitch+G.extra.pitch,G.yaw+G.extra.yaw,G.extra.roll+(G.roll||0));
  const targetFov=(G.cam?36:68)+G.extra.fov;
  if(Math.abs(cam.fov-targetFov)>.05){cam.fov=lerp(cam.fov,targetFov,1-Math.exp(-dt*10));cam.updateProjectionMatrix()}
}
