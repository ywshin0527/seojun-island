import * as THREE from 'three';

export const V3 = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>t*t*(3-2*t);
export const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};

export function rng(seed){let s=seed>>>0;return()=>((s=(s*1664525+1013904223)>>>0)/4294967296)}

export function makeNoise(seed=1){
  const r=rng(seed),P=new Float32Array(65536);for(let i=0;i<65536;i++)P[i]=r();
  const f=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
    const g=(a,b)=>P[((b&255)<<8)|(a&255)];
    const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
    return g(xi,yi)*(1-u)*(1-v)+g(xi+1,yi)*u*(1-v)+g(xi,yi+1)*(1-u)*v+g(xi+1,yi+1)*u*v};
  return (x,y,o=4)=>{let a=0,amp=.5,fr=1;for(let i=0;i<o;i++){a+=f(x*fr,y*fr)*amp;amp*=.5;fr*=2}return a};
}

export function canvasTex(w,h,draw,{repeat=[1,1],srgb=true,aniso=8}={}){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(repeat[0],repeat[1]);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;return t;
}
// 잡음이 섞인 단색 텍스처
export function speckTex(base,spread=18,size=256,repeat=[4,4],stripes=0){
  const rn=rng(7);
  return canvasTex(size,size,(g,w,h)=>{
    g.fillStyle=base;g.fillRect(0,0,w,h);
    for(let i=0;i<w*h/6;i++){const v=Math.floor((rn()-.5)*spread*2);
      g.fillStyle=`rgba(${v>0?255:0},${v>0?255:0},${v>0?255:0},${Math.abs(v)/255})`;
      g.fillRect(rn()*w,rn()*h,2,2)}
    if(stripes){g.fillStyle='rgba(0,0,0,.18)';for(let x=0;x<w;x+=w/stripes)g.fillRect(x,0,2,h)}
  },{repeat});
}

// ---------- 사람 모델 ----------
let _fab=null;const FABRIC=()=>_fab||(_fab=canvasTex(64,64,(g,w,h)=>{g.fillStyle='#ffffff';g.fillRect(0,0,w,h);for(let i=0;i<w;i+=2){g.fillStyle='rgba(0,0,0,.09)';g.fillRect(i,0,1,h);g.fillRect(0,i,w,1)}for(let i=0;i<300;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.08})`;g.fillRect(Math.random()*w,Math.random()*h,1,1)}},{repeat:[2,2]}));
const gCap=(r,l)=>new THREE.CapsuleGeometry(r,l,4,10);
const G_HEAD=new THREE.SphereGeometry(.105,20,16);
const G_EYE=new THREE.SphereGeometry(.014,8,6);
export function makePerson({skin=0xe0b394,shirt=0x4a5d7a,pants=0x2a2e3a,hair=0x1a1410,hairStyle='short',scale=1,infected=false,shoes=0x181818,detail='hi'}={}){
  const hi=detail==='hi';
  const g=new THREE.Group();
  const mSkin=new THREE.MeshStandardMaterial({color:infected?0x8ea58c:skin,roughness:.75});
  const mShirt=new THREE.MeshStandardMaterial({color:infected?0x4a3f38:shirt,roughness:.9,...(hi?{map:FABRIC()}:{})});
  const mPants=new THREE.MeshStandardMaterial({color:infected?0x2b2926:pants,roughness:.9,...(hi?{map:FABRIC()}:{})});
  const mHair=new THREE.MeshStandardMaterial({color:hair,roughness:.6});
  const mShoe=new THREE.MeshStandardMaterial({color:shoes,roughness:.5});
  const mEye=new THREE.MeshStandardMaterial({color:infected?0xff2a1a:0x120c08,emissive:infected?0xff1a0a:0x000000,emissiveIntensity:infected?2.2:0});
  const root=new THREE.Group();g.add(root);          // 골반 기준
  root.position.y=.95;
  const torso=new THREE.Mesh(gCap(.16,.34),mShirt);torso.position.y=.3;torso.castShadow=true;root.add(torso);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.045,.05,.08,10),mSkin);neck.position.y=.58;root.add(neck);
  const head=new THREE.Group();head.position.y=.68;root.add(head);
  const hm=new THREE.Mesh(G_HEAD,mSkin);hm.scale.set(.92,1.08,1);hm.castShadow=true;head.add(hm);
  const hr=new THREE.Mesh(new THREE.SphereGeometry(.112,20,14,0,Math.PI*2,0,hairStyle==='long'?Math.PI*.75:Math.PI*.52),mHair);
  hr.scale.set(.96,1.1,1.04);hr.position.y=.01;head.add(hr);
  if(hairStyle==='long'){const back=new THREE.Mesh(gCap(.1,.16),mHair);back.position.set(0,-.1,-.05);head.add(back)}
  if(hairStyle==='bald'||hairStyle==='gray'){hr.material=new THREE.MeshStandardMaterial({color:hairStyle==='gray'?0xcfcfcf:skin,roughness:.7})}
  for(const s of[-1,1]){const e=new THREE.Mesh(G_EYE,mEye);e.position.set(s*.036,.01,.098);head.add(e)}
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.014,8,6),mSkin);nose.position.set(0,-.012,.108);head.add(nose);
  if(hi){
    const mWhite=new THREE.MeshStandardMaterial({color:0xf4f4f0,roughness:.3});
    const mBrow=new THREE.MeshStandardMaterial({color:hairStyle==='gray'?0xb8b8b8:hair,roughness:.8});
    const mLip=new THREE.MeshStandardMaterial({color:infected?0x4a2a28:0xa85a54,roughness:.5});
    for(const sd of[-1,1]){
      const sc=new THREE.Mesh(new THREE.SphereGeometry(.0175,12,10),mWhite);sc.position.set(sd*.036,.012,.092);sc.scale.set(1,.8,.6);head.add(sc);
      const ir=new THREE.Mesh(new THREE.SphereGeometry(.0105,10,8),mEye);ir.position.set(sd*.036,.012,.1);head.add(ir);
      const br=new THREE.Mesh(new THREE.BoxGeometry(.04,.0075,.012),mBrow);br.position.set(sd*.037,.04,.097);br.rotation.z=sd*-.12;head.add(br);
      const ear=new THREE.Mesh(new THREE.SphereGeometry(.02,10,8),mSkin);ear.position.set(sd*.098,-.005,.0);ear.scale.set(.5,1,.8);head.add(ear);
      const chk=new THREE.Mesh(new THREE.SphereGeometry(.03,10,8),mSkin);chk.position.set(sd*.05,-.035,.078);chk.scale.set(1,.7,.6);head.add(chk);
    }
    const mouth=new THREE.Mesh(new THREE.BoxGeometry(.04,.0075,.01),mLip);mouth.position.set(0,-.05,.099);head.add(mouth);
    const chin=new THREE.Mesh(new THREE.SphereGeometry(.03,10,8),mSkin);chin.position.set(0,-.085,.07);chin.scale.set(1,.7,.8);head.add(chin);
    if(hairStyle==='short'){const fr=new THREE.Mesh(new THREE.BoxGeometry(.19,.035,.06),mHair);fr.position.set(0,.082,.07);fr.rotation.x=.25;head.add(fr)}
    if(hairStyle==='long'){for(const sd of[-1,1]){const lk=new THREE.Mesh(gCap(.03,.22),mHair);lk.position.set(sd*.098,-.07,-.01);head.add(lk)}
      const fr=new THREE.Mesh(new THREE.BoxGeometry(.2,.03,.05),mHair);fr.position.set(0,.088,.07);fr.rotation.x=.3;head.add(fr)}
    // 옷깃 / 벨트 / 손가락 / 신발 굽
    const collar=new THREE.Mesh(new THREE.TorusGeometry(.07,.016,8,18),new THREE.MeshStandardMaterial({color:infected?0x5a4a40:new THREE.Color(shirt).multiplyScalar(1.18),roughness:.8}));collar.rotation.x=Math.PI/2;collar.position.y=.56;root.add(collar);
    const belt=new THREE.Mesh(new THREE.CylinderGeometry(.168,.168,.035,18),new THREE.MeshStandardMaterial({color:0x2a2018,roughness:.5}));belt.position.y=.03;root.add(belt);
    const buckle=new THREE.Mesh(new THREE.BoxGeometry(.03,.025,.01),new THREE.MeshStandardMaterial({color:0xc8b070,metalness:.8,roughness:.3}));buckle.position.set(0,.03,.17);root.add(buckle);
    for(const sd of[-1,1]){const sh=new THREE.Mesh(new THREE.SphereGeometry(.058,12,10),mShirt);sh.position.set(sd*.2,.5,0);root.add(sh)}
  }
  const mkArm=s=>{const a=new THREE.Group();a.position.set(s*.2,.5,0);
    const up=new THREE.Mesh(gCap(.045,.22),mShirt);up.position.y=-.16;up.castShadow=true;a.add(up);
    const el=new THREE.Group();el.position.y=-.32;a.add(el);
    const lo=new THREE.Mesh(gCap(.04,.2),infected?mSkin:mShirt);lo.position.y=-.15;lo.castShadow=true;el.add(lo);
    const hand=new THREE.Mesh(new THREE.SphereGeometry(.04,10,8),mSkin);hand.position.y=-.3;el.add(hand);
    if(hi){const fg=new THREE.Mesh(new THREE.BoxGeometry(.05,.065,.024),mSkin);fg.position.set(0,-.34,.004);el.add(fg);const th=new THREE.Mesh(gCap(.012,.03),mSkin);th.position.set(s*-.03,-.31,.015);el.add(th)}
    a.userData.elbow=el;root.add(a);return a};
  const mkLeg=s=>{const l=new THREE.Group();l.position.set(s*.085,.0,0);
    const th=new THREE.Mesh(gCap(.07,.32),mPants);th.position.y=-.24;th.castShadow=true;l.add(th);
    const kn=new THREE.Group();kn.position.y=-.46;l.add(kn);
    const sh=new THREE.Mesh(gCap(.06,.32),mPants);sh.position.y=-.24;sh.castShadow=true;kn.add(sh);
    const ft=new THREE.Mesh(hi?new THREE.CapsuleGeometry(.042,.15,4,8):new THREE.BoxGeometry(.09,.06,.22),mShoe);ft.position.set(0,-.5,.05);if(hi){ft.rotation.x=Math.PI/2;ft.scale.set(1.1,1,.7)}kn.add(ft);
    l.userData.knee=kn;root.add(l);return l};
  const armL=mkArm(-1),armR=mkArm(1),legL=mkLeg(-1),legR=mkLeg(1);
  g.scale.setScalar(scale);
  g.userData={root,torso,head,armL,armR,legL,legR,infected,phase:Math.random()*6,mode:'stand'};
  g.userData.setMode=m=>poseOf(g,m);
  poseOf(g,'stand');
  return g;
}
export function poseOf(g,mode){
  const u=g.userData;u.mode=mode;
  const {root,torso,head,armL,armR,legL,legR}=u;
  root.position.set(0,.95,0);root.rotation.set(0,0,0);torso.rotation.set(0,0,0);head.rotation.set(0,0,0);
  for(const a of[armL,armR]){a.rotation.set(0,0,0);a.userData.elbow.rotation.set(0,0,0)}
  for(const l of[legL,legR]){l.rotation.set(0,0,0);l.userData.knee.rotation.set(0,0,0)}
  if(mode==='sit'||mode==='sleep'){
    root.position.y=.52;
    legL.rotation.x=legR.rotation.x=-Math.PI/2;legL.userData.knee.rotation.x=legR.userData.knee.rotation.x=Math.PI/2;
    armL.rotation.x=armR.rotation.x=-.5;armL.userData.elbow.rotation.x=armR.userData.elbow.rotation.x=-.9;
    if(mode==='sleep'){head.rotation.set(.35,0,.25);torso.rotation.x=-.05}
  }
  if(u.infected&&mode==='stand'){torso.rotation.x=.28;head.rotation.x=.2;armL.rotation.x=armR.rotation.x=-1.1;armL.userData.elbow.rotation.x=armR.userData.elbow.rotation.x=-.3}
}
export function animateWalk(g,t,speed=1){
  const u=g.userData;const p=t*5.2*speed+u.phase,s=Math.sin(p),a=.55*Math.min(1,speed);
  u.legL.rotation.x=s*a;u.legR.rotation.x=-s*a;
  u.legL.userData.knee.rotation.x=Math.max(0,-s)*.7*a*1.4;u.legR.userData.knee.rotation.x=Math.max(0,s)*.7*a*1.4;
  if(u.infected){u.armL.rotation.x=-1.15+s*.12;u.armR.rotation.x=-1.05-s*.12;u.torso.rotation.z=s*.06}
  else{u.armL.rotation.x=-s*a*.8;u.armR.rotation.x=s*a*.8}
  u.root.position.y=.95+Math.abs(Math.cos(p))*.025*speed;
}
export function animateIdle(g,t){
  const u=g.userData;const b=Math.sin(t*1.6+u.phase)*.012;
  u.torso.rotation.x=(u.mode==='sleep'?-.05:(u.infected?.28:0))+b;
  if(u.mode==='sleep')u.head.rotation.z=.25+Math.sin(t*.8+u.phase)*.02;
  else u.head.rotation.y=Math.sin(t*.5+u.phase)*.25;
}

// ---------- 오래된 사진 ----------
export function photoTexture(){
  return canvasTex(256,256,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#f2b37a');gr.addColorStop(.55,'#f7d6a0');gr.addColorStop(.56,'#3d6a86');gr.addColorStop(1,'#1c3a52');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.fillStyle='#ffe9b8';g.beginPath();g.arc(180,98,22,0,7);g.fill();
    g.fillStyle='#d9b27a';g.fillRect(0,170,w,86);
    g.fillStyle='#2a2018';
    for(const [x,s,c] of[[96,1,'#c0392b'],[136,.75,'#2e6da4']]){
      g.fillStyle=c;g.fillRect(x-10*s,150-10*s,20*s,44*s);
      g.fillStyle='#e0b394';g.beginPath();g.arc(x,134-10*s+6,11*s,0,7);g.fill();
      g.fillStyle='#1a1410';g.beginPath();g.arc(x,134-10*s+2,11*s,Math.PI,0);g.fill();
    }
    g.fillStyle='rgba(120,90,50,.28)';g.fillRect(0,0,w,h);
  });
}
