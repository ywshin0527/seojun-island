import * as THREE from 'three';
import {G} from './core.js';
import {createOcean,createSky,addClouds} from './ocean.js';
import {makePerson,animateIdle,animateWalk,poseOf,makeNoise,speckTex,canvasTex,rng,V3,clamp,lerp,smooth,smoothstep} from './util.js';

const LAND=V3(0,0,118),VIL=V3(-48,0,-6),CAMP=V3(-18,0,-52),LAB=V3(0,0,-96);
const noise=makeNoise(5);
function radius(x,z){return Math.hypot(x*.9,(z-5)*.95)-(noise(x*.02+9,z*.02+4,3)-.5)*34}
function H(x,z){
  const r=radius(x,z);
  let h=(132-r)*.085+(noise(x*.025,z*.025,4)-.5)*15*smoothstep(125,65,r)+smoothstep(70,0,r)*10;
  h=Math.max(h,-3.2);
  const flat=(c,rad,blend,target)=>{const d=Math.hypot(x-c.x,z-c.z);if(d<rad+blend)h=lerp(h,target,smoothstep(rad+blend,rad,d))};
  flat(VIL,24,16,5.4);flat(LAB,26,14,9);flat(CAMP,9,10,6.2);
  return h;
}
const LABY=H(LAB.x,LAB.z);
// 길(경로) 폴리라인
const PATH=[[0,132],[0,118],[-14,92],[-36,48],[-48,16],[-48,-6],[-40,-26],[-26,-44],[-18,-52],[-10,-70],[0,-82],[0,-96+10]].map(a=>V3(a[0],0,a[1]));
function pathDist(x,z){let best=99;for(let i=0;i<PATH.length-1;i++){const a=PATH[i],b=PATH[i+1];const abx=b.x-a.x,abz=b.z-a.z;const t=clamp(((x-a.x)*abx+(z-a.z)*abz)/(abx*abx+abz*abz),0,1);best=Math.min(best,Math.hypot(x-(a.x+abx*t),z-(a.z+abz*t)))}return best}

export function createIsland(ST){
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0xb09580,.0048);
  const sky=createSky({elev:12,az:20,turbidity:10,rayleigh:1.8,mie:.01,mieG:.85});scene.add(sky);
  const sunLight=new THREE.DirectionalLight(0xffa766,3);scene.add(sunLight);
  const moon=new THREE.DirectionalLight(0x6f88c8,.0);moon.position.set(-60,90,40);scene.add(moon);
  const hemi=new THREE.HemisphereLight(0xaab7dd,0x3b3a30,.6);scene.add(hemi);
  const ocean=createOcean({amp:.35,fog:.0012,sunDir:sky.userData.sun,fogCol:[.6,.46,.38]});ocean.position.y=-.4;scene.add(ocean);
  const clouds=addClouds(scene,{count:28,y:[120,260],tint:0xffc9a0,opacity:.7});
  const world={scene,interacts:[],photos:[],infected:[],cols:[],rects:[],lights:[],prog:0,flashOn:false};
  const C=ST.isl;

  /* ============ 지형 ============ */
  const SZ=400,SEG=240;
  const tg=new THREE.PlaneGeometry(SZ,SZ,SEG,SEG);tg.rotateX(-Math.PI/2);
  const tp=tg.attributes.position,col=[];
  const cSand=new THREE.Color(0xd9c08e),cWet=new THREE.Color(0x8a7656),cG1=new THREE.Color(0x3f6e34),cG2=new THREE.Color(0x2c5428),cRock=new THREE.Color(0x76736a),cDirt=new THREE.Color(0x6d5a3e),cLab=new THREE.Color(0x8a8d8e);
  const tmp=new THREE.Color();
  for(let i=0;i<tp.count;i++){
    const x=tp.getX(i),z=tp.getZ(i),h=H(x,z);tp.setY(i,h);
    const hx=H(x+1.5,z)-h,hz=H(x,z+1.5)-h,slope=Math.hypot(hx,hz)/1.5;
    const n=noise(x*.07,z*.07,3);
    if(h<.5)tmp.copy(cWet).lerp(cSand,smoothstep(-.6,.5,h));
    else if(h<2.6)tmp.copy(cSand).lerp(cG1,smoothstep(1.8,2.8,h+(n-.5)*1.6));
    else tmp.copy(cG1).lerp(cG2,n);
    if(slope>.5)tmp.lerp(cRock,smoothstep(.5,.9,slope));
    const pd=pathDist(x,z);if(pd<2.4&&h>1)tmp.lerp(cDirt,smoothstep(2.4,1,pd)*.85);
    if(Math.hypot(x-LAB.x,z-LAB.z)<24)tmp.lerp(cLab,.85);
    if(Math.hypot(x-VIL.x,z-VIL.z)<10)tmp.lerp(cDirt,.55);
    col.push(tmp.r,tmp.g,tmp.b);
  }
  tg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));tg.computeVertexNormals();
  const detail=speckTex('#bbbbbb',30,256,[130,130]);
  const terrain=new THREE.Mesh(tg,new THREE.MeshStandardMaterial({vertexColors:true,map:detail,roughness:1}));scene.add(terrain);

  /* ============ 식생 ============ */
  const rn=rng(77);
  const near=(x,z,c,r)=>Math.hypot(x-c.x,z-c.z)<r;
  const okSpot=(x,z,minH=1.7)=>{const h=H(x,z);return h>minH&&!near(x,z,VIL,19)&&!near(x,z,LAB,30)&&!near(x,z,CAMP,8)&&pathDist(x,z)>3.2&&!near(x,z,LAND,16)};
  const dm=new THREE.Object3D();
  // 야자
  const fTex=canvasTex(128,256,(g,w,h)=>{g.clearRect(0,0,w,h);
    g.strokeStyle='#2c5a22';g.lineWidth=3;g.beginPath();g.moveTo(w/2,h);g.lineTo(w/2,0);g.stroke();
    for(let i=0;i<30;i++){const y=h-i*(h/31)-8,l=(w/2-4)*(1-i/38);
      g.strokeStyle=i%2?'#3a7a2a':'#2f6a24';g.lineWidth=4.5;g.beginPath();g.moveTo(w/2,y);g.lineTo(w/2-l,y-l*.62);g.moveTo(w/2,y);g.lineTo(w/2+l,y-l*.62);g.stroke()}
  });
  const fG=new THREE.PlaneGeometry(.95,3.7,1,9);fG.translate(0,1.85,0);fG.rotateX(-Math.PI/2);
  {const p=fG.attributes.position;for(let i=0;i<p.count;i++){const z=-p.getZ(i);p.setY(i,-(z*z)*.085)}fG.computeVertexNormals()}
  const fMat=new THREE.MeshStandardMaterial({map:fTex,alphaTest:.45,side:THREE.DoubleSide,roughness:.8,color:0xd0e8c0});
  const trunkTex=speckTex('#7d6648',30,128,[1,6],12);
  const trunkG=new THREE.CylinderGeometry(.09,.17,1,7,1);trunkG.translate(0,.5,0);
  const NP=300,palmPts=[];
  for(let tries=0;palmPts.length<NP&&tries<6000;tries++){
    const x=(rn()-.5)*320,z=(rn()-.5)*320,h=H(x,z);
    if(h<1.5||h>8.5||!okSpot(x,z,1.5))continue;
    if(rn()>.3+smoothstep(7,2,h)*.7)continue;
    palmPts.push([x,z,h]);
  }
  const trunks=new THREE.InstancedMesh(trunkG,new THREE.MeshStandardMaterial({map:trunkTex,roughness:.9}),palmPts.length);
  const fronds=new THREE.InstancedMesh(fG,fMat,palmPts.length*9);
  let fi=0;
  palmPts.forEach(([x,z,h],i)=>{
    const ht=4.5+rn()*4.5,lean=(rn()-.5)*.28,ly=rn()*6.28;
    dm.position.set(x,h-.1,z);dm.rotation.set(Math.sin(ly)*lean,0,Math.cos(ly)*lean);dm.scale.set(1,ht,1);dm.updateMatrix();trunks.setMatrixAt(i,dm.matrix);
    const topx=x-Math.cos(ly)*lean*ht*.5,topz=z+Math.sin(ly)*lean*ht*.5;
    for(let j=0;j<9;j++){dm.position.set(x+(-Math.cos(ly)*Math.sin(lean)*ht*.9),h+ht*.98,z+(Math.sin(ly)*Math.sin(lean)*ht*.9));
      dm.rotation.set(.35+rn()*.25,j/9*6.283+rn()*.4,0,'YXZ');dm.scale.setScalar(.9+rn()*.35);dm.updateMatrix();fronds.setMatrixAt(fi++,dm.matrix)}
    world.cols.push({x,z,r:.35});
  });
  scene.add(trunks,fronds);
  // 활엽수 (정글)
  const jungle=[];
  for(let tries=0;jungle.length<260&&tries<8000;tries++){
    const x=(rn()-.5)*300,z=(rn()-.5)*300,h=H(x,z);
    if(h<4||!okSpot(x,z,3.8))continue;jungle.push([x,z,h]);
  }
  const jt=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.28,1,7).translate(0,.5,0),new THREE.MeshStandardMaterial({color:0x4a3a28,roughness:1}),jungle.length);
  const jc=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,flatShading:true}),jungle.length*3);
  let ci=0;
  jungle.forEach(([x,z,h],i)=>{
    const ht=3.5+rn()*3;dm.position.set(x,h-.1,z);dm.rotation.set(0,0,0);dm.scale.set(1,ht,1);dm.updateMatrix();jt.setMatrixAt(i,dm.matrix);
    for(let j=0;j<3;j++){const s=1.6+rn()*1.3;dm.position.set(x+(rn()-.5)*1.6,h+ht+j*.5-.3,z+(rn()-.5)*1.6);dm.rotation.set(rn(),rn()*3,rn());dm.scale.set(s,s*.8,s);dm.updateMatrix();jc.setMatrixAt(ci,dm.matrix);
      jc.setColorAt(ci,new THREE.Color().setHSL(.27+rn()*.06,.5,.16+rn()*.12));ci++}
    world.cols.push({x,z,r:.5});
  });
  scene.add(jt,jc);
  // 양치식물/덤불
  const fern=new THREE.InstancedMesh(fG,new THREE.MeshStandardMaterial({map:fTex,alphaTest:.45,side:THREE.DoubleSide,roughness:.9,color:0x9ac888}),1400);
  let ni=0;for(let tries=0;ni<1400&&tries<9000;tries++){
    const x=(rn()-.5)*320,z=(rn()-.5)*320,h=H(x,z);if(h<2.4||!okSpot(x,z,2.4)&&rn()>.1)continue;if(near(x,z,VIL,15)||near(x,z,LAB,28))continue;
    for(let j=0;j<1&&ni<1400;j++){dm.position.set(x,h-.05,z);dm.rotation.set(.25,rn()*6.28,0,'YXZ');dm.scale.setScalar(.35+rn()*.4);dm.updateMatrix();fern.setMatrixAt(ni++,dm.matrix)}}
  fern.count=ni;scene.add(fern);
  // 바위
  const rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x7b7870,roughness:1,flatShading:true}),130);
  let ri=0;for(let tries=0;ri<130&&tries<6000;tries++){
    const x=(rn()-.5)*330,z=(rn()-.5)*330,h=H(x,z);if(h<-.2||near(x,z,LAB,26)||pathDist(x,z)<2||near(x,z,LAND,8))continue;
    const s=.5+rn()*1.8;dm.position.set(x,h+s*.25,z);dm.rotation.set(rn()*3,rn()*3,rn()*3);dm.scale.set(s,s*.7,s*.9);dm.updateMatrix();rocks.setMatrixAt(ri++,dm.matrix);if(s>.9)world.cols.push({x,z,r:s*.8});
  }
  rocks.count=ri;scene.add(rocks);

  /* ============ 공용 재질/빌더 ============ */
  const wood=speckTex('#6b5238',26,256,[2,2],10);
  const woodMat=new THREE.MeshStandardMaterial({map:wood,roughness:.95});
  const thatch=new THREE.MeshStandardMaterial({map:speckTex('#8f7c4a',34,256,[3,2],26),roughness:1,side:THREE.DoubleSide});
  const concrete=new THREE.MeshStandardMaterial({map:speckTex('#8b8e91',16,256,[4,2]),roughness:.95});
  const metalM=new THREE.MeshStandardMaterial({color:0x9ba2aa,roughness:.4,metalness:.85});
  const darkM=new THREE.MeshStandardMaterial({color:0x2a2d33,roughness:.7,metalness:.3});
  const glowM=(c,i=1)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i)});
  const B=(w,h,d,m,x,y,z,par=scene)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);par.add(o);return o};
  const rect=(x0,x1,z0,z1)=>world.rects.push({x0:Math.min(x0,x1),x1:Math.max(x0,x1),z0:Math.min(z0,z1),z1:Math.max(z0,z1)});
  const wall=(x0,z0,x1,z1,h,t,m,y0=0)=>{ // 축 정렬 벽 + 충돌
    const cx=(x0+x1)/2,cz=(z0+z1)/2,w=Math.abs(x1-x0)+t,d=Math.abs(z1-z0)+t;
    B(w,h,d,m,cx,y0+h/2,cz);rect(cx-w/2,cx+w/2,cz-d/2,cz+d/2)};
  const ground=H;
  const label=(text,w,h,{bg='#c9b27a',fg='#2a1e10',size=40}={})=>canvasTex(512,Math.round(512*h/w),(g,cw,ch)=>{
    g.fillStyle=bg;g.fillRect(0,0,cw,ch);g.fillStyle=fg;g.font=`bold ${size}px sans-serif`;g.textAlign='center';g.textBaseline='middle';
    const ls=text.split('\n');ls.forEach((l,i)=>g.fillText(l,cw/2,ch/2+(i-(ls.length-1)/2)*size*1.25))});

  /* ============ 해안: 구명보트 / 잔해 / 보급 상자 ============ */
  const gy=(x,z)=>H(x,z);
  const lifeboat=new THREE.Group();
  {const o=new THREE.MeshStandardMaterial({color:0xe3541c,roughness:.6});const t=new THREE.Mesh(new THREE.TorusGeometry(1.35,.3,12,32),o);t.rotation.x=Math.PI/2;t.scale.set(1,1.25,1);t.position.y=.35;lifeboat.add(t);
    const f=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.3,.06,24),darkM);f.scale.set(1,1,1.25);f.position.y=.15;lifeboat.add(f)}
  lifeboat.position.set(5,gy(5,128)+.1,128);lifeboat.rotation.set(.12,.5,.1);scene.add(lifeboat);
  const crate=new THREE.Group();
  B(1.1,.7,.8,new THREE.MeshStandardMaterial({color:0x4d5a3c,roughness:.8}),0,.35,0,crate);
  B(.5,.3,.01,new THREE.MeshBasicMaterial({map:label('KAMP-7\n안정화제',.5,.3,{bg:'#ddd',fg:'#c01818',size:56})}),0,.38,.41,crate);
  crate.position.set(-9,gy(-9,104)+.05,104);crate.rotation.y=.6;scene.add(crate);
  // 추락한 동체 파편 (연기)
  const debris=new THREE.Group();
  for(let i=0;i<7;i++){const m=B(1+Math.random()*2.6,.14,.8+Math.random()*1.6,new THREE.MeshStandardMaterial({color:0xcfd3d8,roughness:.4,metalness:.8}),(Math.random()-.5)*16,.3,(Math.random()-.5)*10,debris);m.rotation.set(Math.random()*.6,Math.random()*3,Math.random()*.6)}
  debris.position.set(14,gy(14,112),112);scene.add(debris);
  const fireL=new THREE.PointLight(0xff7a30,10,32,1.6);fireL.position.set(14,gy(14,112)+1.5,112);scene.add(fireL);world.lights.push(fireL);
  const smokes=[];
  const smokeTex=canvasTex(64,64,(g,w,h)=>{const r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(60,56,52,.8)');r.addColorStop(1,'rgba(60,56,52,0)');g.fillStyle=r;g.fillRect(0,0,w,h)});
  for(let i=0;i<26;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,opacity:.5,depthWrite:false,fog:true}));s.userData.t=Math.random();scene.add(s);smokes.push(s)}
  // 라이프보트 위의 사람들
  const nam=makePerson({shirt:0xcfd4da,hair:0x1a1a1a,scale:1.02});nam.position.set(6.4,gy(6.4,125)+.05,125);nam.rotation.y=-.9;nam.userData.setMode('sit');nam.userData.torso.rotation.x=.3;scene.add(nam);
  const jisu=makePerson({shirt:0x7ab0a0,hairStyle:'long',hair:0x2a1a12,scale:.95});jisu.position.set(3.8,gy(3.8,126)+.05,126);jisu.rotation.y=.6;scene.add(jisu);
  world.nam=nam;world.jisu=jisu;

  /* ============ 마을 ============ */
  const hutsDef=[[-62,-18,.3],[-58,8,-.4],[-36,-18,-.2],[-33,10,.5],[-48,-34,0],[-66,-4,1.3]];
  const SEOYUN_HUT=0;  // 서윤의 오두막 (진입 가능)
  const hutList=[];
  function hut(cx,cz,rot,enter){
    const g=new THREE.Group();g.position.set(cx,gy(cx,cz),cz);g.rotation.y=rot;scene.add(g);
    const w=4.6,d=3.8,h=2.5;
    if(!enter){B(w,h,d,woodMat,0,h/2,0,g);
      // 충돌 (회전 무시하고 원 근사)
      world.cols.push({x:cx,z:cz,r:2.6});world.cols.push({x:cx+Math.cos(rot)*1.6,z:cz-Math.sin(rot)*1.6,r:1.5});world.cols.push({x:cx-Math.cos(rot)*1.6,z:cz+Math.sin(rot)*1.6,r:1.5});
      B(.9,1.8,.05,darkM,0,.9,d/2+.01,g);
    }else{
      // 벽 4개 (문은 남쪽 +z)
      B(w,h,.18,woodMat,0,h/2,-d/2,g);B(.18,h,d,woodMat,-w/2,h/2,0,g);B(.18,h,d,woodMat,w/2,h/2,0,g);
      B(1.6,h,.18,woodMat,-w/2+.8,h/2,d/2,g);B(1.6,h,.18,woodMat,w/2-.8,h/2,d/2,g);B(w,.5,.18,woodMat,0,h-.25,d/2,g);
      B(w,.1,d,woodMat,0,.06,0,g);
    }
    // 지붕
    for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.BoxGeometry(w+.8,.14,d/2+.9),thatch);r.position.set(0,h+.75,s*(d/4+.1)*.9);r.rotation.x=-s*.55;g.add(r)}
    hutList.push(g);return g;
  }
  hutsDef.forEach(([x,z,r],i)=>hut(x,z,r,i===SEOYUN_HUT));
  const sh=hutList[SEOYUN_HUT],shp=sh.position;
  // 오두막 내부 소품 (회전 0.3rad 반영: 그룹 로컬에 추가)
  const inner=(w,h,d,m,x,y,z)=>B(w,h,d,m,x,y,z,sh);
  inner(1.4,.35,.9,new THREE.MeshStandardMaterial({color:0x9a8f7a,roughness:1}),-1.4,.3,-1.2);  // 침대
  inner(1.3,.08,.7,woodMat,1.3,.75,-1.3);inner(.08,.75,.7,woodMat,.7,.37,-1.3);inner(.08,.75,.7,woodMat,1.95,.37,-1.3); // 책상
  const diary=new THREE.Mesh(new THREE.BoxGeometry(.26,.03,.34),new THREE.MeshStandardMaterial({color:0x6a3a2a,roughness:.7}));diary.position.set(1.3,.82,-1.28);diary.rotation.y=.2;sh.add(diary);
  const pin=new THREE.Mesh(new THREE.PlaneGeometry(.3,.3),new THREE.MeshBasicMaterial({map:canvasTex(128,128,(g,w,h)=>{g.fillStyle='#f0b070';g.fillRect(0,0,w,h);g.fillStyle='#3d6a86';g.fillRect(0,76,w,52);g.fillStyle='#d6453d';g.fillRect(40,50,18,40);g.fillStyle='#f0d27a';g.fillRect(70,40,22,50)})}));pin.position.set(1.3,1.5,-1.89);sh.add(pin);
  const lamp=new THREE.PointLight(0xffb060,6,9,1.8);lamp.position.set(0,1.9,0);sh.add(lamp);world.lights.push(lamp);
  // 마을 소품
  const camp=B(.9,.3,.9,new THREE.MeshStandardMaterial({color:0x2a2420,roughness:1}),-47,gy(-47,-6)+.15,-6);
  for(let i=0;i<10;i++){const b=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,.9,10),new THREE.MeshStandardMaterial({color:[0x3a5a8a,0x7a3a3a,0x4a6a4a][i%3],roughness:.6,metalness:.4}));
    const bx=-50+Math.random()*16,bz=-26+Math.random()*30;b.position.set(bx,gy(bx,bz)+.45,bz);if(i%3===0)b.rotation.z=1.4;scene.add(b);world.cols.push({x:bx,z:bz,r:.4})}
  const warn=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.9),new THREE.MeshBasicMaterial({map:label('⚠ 격리 구역\n접근 금지',1.6,.9,{bg:'#c0392b',fg:'#fff',size:60})}));
  const warnPole=B(.08,2,.08,woodMat,-40,gy(-40,34)+1,34);warn.position.set(-40,gy(-40,34)+1.6,34.06);scene.add(warn);
  const fireVillage=new THREE.PointLight(0xff8a40,0,18,1.6);fireVillage.position.set(-47,gy(-47,-6)+1.2,-6);scene.add(fireVillage);

  /* ============ 숲 속 캠프 ============ */
  const tentG=new THREE.Group();tentG.position.set(CAMP.x,H(CAMP.x,CAMP.z),CAMP.z);tentG.rotation.y=.5;scene.add(tentG);
  const tent=new THREE.Mesh(new THREE.ConeGeometry(2.6,2.2,4,1,true),new THREE.MeshStandardMaterial({color:0x6a7a4a,roughness:.9,side:THREE.DoubleSide}));tent.position.y=1.1;tent.rotation.y=Math.PI/4;tentG.add(tent);
  world.cols.push({x:CAMP.x,z:CAMP.z,r:2.4});
  const recorder=B(.2,.06,.12,new THREE.MeshStandardMaterial({color:0x222,roughness:.5}),CAMP.x+2.8,H(CAMP.x+2.8,CAMP.z+1)+.55,CAMP.z+1);
  B(.7,.5,.7,woodMat,CAMP.x+2.8,H(CAMP.x+2.8,CAMP.z+1)+.25,CAMP.z+1);
  const recLight=B(.04,.04,.04,glowM(0xff3322,3),CAMP.x+2.85,H(CAMP.x+2.8,CAMP.z+1)+.6,CAMP.z+1.02);
  world.cols.push({x:CAMP.x+2.8,z:CAMP.z+1,r:.6});

  /* ============ 연구소 ============ */
  const LX=LAB.x,LZ=LAB.z,LY=LABY;
  // 외곽: 폭 22(x), 깊이 26(z) — 남쪽(+z)이 입구, 뒤쪽 저온실
  const BW=22,BD=26,BH=5.6,t=.5;
  const zS=LZ+BD/2,zN=LZ-BD/2,zMid=LZ-BD/2+9;   // zMid: 저온실 벽(안쪽)
  // 바닥 / 지붕
  B(BW,.3,BD,concrete,LX,LY+.05,LZ);B(BW+1,.5,BD+1,concrete,LX,LY+BH+.25,LZ);
  // 외벽
  wall(LX-BW/2,zS,LX-BW/2,zN,BH,t,concrete,LY);wall(LX+BW/2,zS,LX+BW/2,zN,BH,t,concrete,LY);wall(LX-BW/2,zN,LX+BW/2,zN,BH,t,concrete,LY);
  const DOORW=3.2;
  wall(LX-BW/2,zS,LX-DOORW/2,zS,BH,t,concrete,LY);wall(LX+DOORW/2,zS,LX+BW/2,zS,BH,t,concrete,LY);
  B(DOORW,BH-3.4,t,concrete,LX,LY+3.4+(BH-3.4)/2,zS);
  // 정문 (슬라이딩) — 잠김
  const gate=B(DOORW-.1,3.3,.25,darkM,LX,LY+1.65,zS);
  const gateRect={x0:LX-DOORW/2,x1:LX+DOORW/2,z0:zS-.3,z1:zS+.3};world.rects.push(gateRect);
  const gateLamp=B(.2,.12,.02,glowM(0xff2a1a,3),LX+DOORW/2+.4,LY+1.8,zS+.3);
  // 내부 간벽 (저온실 입구)
  const MIDW=BW/2-1.5;
  wall(LX-BW/2,zMid,LX-1.4,zMid,BH,t,concrete,LY);wall(LX+1.4,zMid,LX+BW/2,zMid,BH,t,concrete,LY);
  B(2.8,BH-3.2,t,concrete,LX,LY+3.2+(BH-3.2)/2,zMid);
  const cold=B(2.7,3.1,.3,metalM,LX,LY+1.6,zMid);
  const coldRect={x0:LX-1.4,x1:LX+1.4,z0:zMid-.4,z1:zMid+.4};world.rects.push(coldRect);
  const coldLamp=B(.22,.14,.02,glowM(0xff2a1a,3),LX+1.9,LY+1.8,zMid+.3);
  // 간판 / 경고
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.2,1.1),new THREE.MeshBasicMaterial({map:label('KAMP 기초 감염 연구소\nBIOHAZARD',4.2,1.1,{bg:'#e8e4da',fg:'#b01818',size:46})}));sign.position.set(LX,LY+BH-.8,zS+.3);scene.add(sign);
  // 내부 소품: 실험대, 모니터, 서버, 탱크
  const screenTex=txt=>canvasTex(256,128,(g,w,h)=>{g.fillStyle='#04180e';g.fillRect(0,0,w,h);g.fillStyle='#46ff9a';g.font='14px monospace';txt.split('\n').forEach((l,i)=>g.fillText(l,8,22+i*18))});
  for(let i=0;i<3;i++){const x=LX-6+i*6;B(4.2,.1,1.4,metalM,x,LY+1.0,zS-6);B(.12,1,1.2,metalM,x-1.9,LY+.5,zS-6);B(.12,1,1.2,metalM,x+1.9,LY+.5,zS-6);world.rects.push({x0:x-2.1,x1:x+2.1,z0:zS-6.8,z1:zS-5.2});
    for(let j=0;j<3;j++){const tube=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.3,8),new THREE.MeshStandardMaterial({color:[0x66ffcc,0xff6655,0xffe066][j],transparent:true,opacity:.8,emissive:[0x113,0x411,0x441][j]}));tube.position.set(x-1+j*1,LY+1.2,zS-6);scene.add(tube)}}
  const mon=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.8),new THREE.MeshBasicMaterial({map:screenTex('KAMP-7 STATUS\n> LOT 0714  OK\n> STABILITY: 41%\n> SUBJECT-01: ...\n> POWER: BACKUP')}));mon.position.set(LX+BW/2-.4,LY+2,zS-9);mon.rotation.y=-Math.PI/2;scene.add(mon);
  const monLog=mon;
  for(let i=0;i<4;i++){B(.8,2.2,.9,darkM,LX-BW/2+1,LY+1.1,zS-3-i*1.1);for(let j=0;j<8;j++)B(.04,.04,.01,glowM([0x33ff88,0xff4422,0x33aaff][j%3],2.6),LX-BW/2+1.4,LY+.5+j*.22,zS-3-i*1.1+.46)}
  world.rects.push({x0:LX-BW/2+.4,x1:LX-BW/2+1.6,z0:zS-7.8,z1:zS-2.6});
  const tank=new THREE.Mesh(new THREE.CylinderGeometry(1,1,3,20),new THREE.MeshStandardMaterial({color:0x66ffee,transparent:true,opacity:.35,emissive:0x0a5a55,emissiveIntensity:.7,roughness:.1}));tank.position.set(LX+7,LY+1.6,zS-14.2);scene.add(tank);world.cols.push({x:LX+7,z:zS-14.2,r:1.2});
  const tankL=new THREE.PointLight(0x55ffe6,6,12,1.6);tankL.position.set(LX+7,LY+2,zS-14.2);scene.add(tankL);world.lights.push(tankL);
  // 저온실 내부
  const coldFloor=B(BW-1,.12,BD-18.5,new THREE.MeshStandardMaterial({color:0x9bb0c0,roughness:.35}),LX,LY+.1,zN+(BD-18.5)/2-0);
  const coldLamp2=new THREE.PointLight(0x88b8ff,14,16,1.5);coldLamp2.position.set(LX,LY+4,zN+4);scene.add(coldLamp2);world.lights.push(coldLamp2);
  // 조명
  const labLights=[];
  for(const [x,z,c,i] of[[LX,zS-3,0xff3a2a,7],[LX,zS-8,0xfff0d0,6],[LX-5,zS-12,0xfff0d0,5],[LX+5,zS-12,0xff6a40,5]]){const l=new THREE.PointLight(c,i,14,1.6);l.position.set(x,LY+4.4,z);scene.add(l);labLights.push(l);world.lights.push(l)}
  // 울타리 + 투광등
  const fenceTex=canvasTex(128,128,(g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='rgba(170,176,180,.9)';g.lineWidth=2;for(let i=-w;i<w*2;i+=16){g.beginPath();g.moveTo(i,0);g.lineTo(i+h,h);g.moveTo(i,h);g.lineTo(i+h,0);g.stroke()}},{repeat:[6,1]});
  const fenceMat=new THREE.MeshBasicMaterial({map:fenceTex,transparent:true,alphaTest:.2,side:THREE.DoubleSide});
  const fz=[[-20,24],[20,24],[20,-22],[-20,-22]];
  for(let i=0;i<4;i++){const a=fz[i],b=fz[(i+1)%4];
    // 남쪽(입구) 변(i=3→0 이 아님) : [-20,24]→[20,24] 가 0번. 중앙 8m 개구부
    const segs=i===0?[[a,[-4,24]],[[4,24],b]]:[[a,b]];
    for(const [p,q] of segs){const len=Math.hypot(q[0]-p[0],q[1]-p[1]);const m=new THREE.Mesh(new THREE.PlaneGeometry(len,2.4),fenceMat);
      const cx=(p[0]+q[0])/2,cz=(p[1]+q[1])/2;m.position.set(LX+cx,LY+1.2,LZ+cz);m.rotation.y=Math.abs(q[0]-p[0])>1?0:Math.PI/2;m.material=fenceMat.clone();m.material.map=fenceTex.clone();m.material.map.needsUpdate=true;m.material.map.repeat.set(len/3,1);scene.add(m);
      if(Math.abs(q[0]-p[0])>1)rect(LX+Math.min(p[0],q[0]),LX+Math.max(p[0],q[0]),LZ+cz-.2,LZ+cz+.2);else rect(LX+cx-.2,LX+cx+.2,LZ+Math.min(p[1],q[1]),LZ+Math.max(p[1],q[1]))}
  }
  const flood=[];
  for(const [x,z] of[[-4,24],[4,24],[-20,-22],[20,-22]]){B(.14,5.5,.14,metalM,LX+x,LY+2.7,LZ+z);const l=new THREE.SpotLight(0xdfe8ff,0,38,.7,.6,1.4);l.position.set(LX+x,LY+5.5,LZ+z);l.target.position.set(LX+(x>0?-3:3),LY,LZ+z-14);scene.add(l,l.target);flood.push(l);
    const lm=B(.5,.25,.3,glowM(0xffffff,2.5),LX+x,LY+5.5,LZ+z)}
  // 버려진 지프/텐트/드럼
  const jeep=new THREE.Group();B(2.4,.9,4,new THREE.MeshStandardMaterial({color:0x4a5a3a,roughness:.7}),0,.9,0,jeep);B(2.2,.8,1.6,new THREE.MeshStandardMaterial({color:0x2a3a28,roughness:.7}),0,1.7,-.4,jeep);
  jeep.position.set(LX+10,LY,LZ+16);jeep.rotation.y=.4;scene.add(jeep);world.cols.push({x:LX+10,z:LZ+16,r:2.2});

  /* ============ 충돌 ============ */
  const hasWater=(x,z)=>H(x,z)<.15;
  world.blocked=(x,z,rad=.35)=>{
    if(hasWater(x,z))return true;
    for(const c of world.cols){const dx=x-c.x,dz=z-c.z;const rr=c.r+rad;if(dx*dx+dz*dz<rr*rr)return true}
    for(const r of world.rects)if(x>r.x0-rad&&x<r.x1+rad&&z>r.z0-rad&&z<r.z1+rad)return true;
    return false;
  };
  const constrain=(p,old)=>{
    if(world.blocked(p.x,p.z)){
      if(!world.blocked(p.x,old.z))p.z=old.z;else if(!world.blocked(old.x,p.z))p.x=old.x;else{p.x=old.x;p.z=old.z}
    }
    const gh=H(p.x,p.z);p.y=lerp(p.y,gh,.35);
    const inLab=Math.abs(p.x-LX)<BW/2&&Math.abs(p.z-LZ)<BD/2;if(inLab)p.y=LY+.2;
  };
  world.ground=(x,z)=>(Math.abs(x-LX)<BW/2&&Math.abs(z-LZ)<BD/2)?LY+.2:H(x,z);

  /* ============ 손전등 ============ */
  const flash=new THREE.SpotLight(0xfff0d0,0,55,.5,.55,1.2);flash.visible=true;
  const flashT=new THREE.Object3D();scene.add(flash,flashT);flash.target=flashT;
  world.onFlashlight=()=>{
    if(!ST.items.flash){G.toast('아직 손전등이 없다');return}
    world.flashOn=!world.flashOn;G.audio.sfx('click');
  };

  /* ============ 감염자 ============ */
  function spawnInfected(x,z,rad,seed){
    const p=makePerson({infected:true,shirt:[0x4a3a38,0x3a4a5a,0x5a4a3a][seed%3],scale:.95+rn()*.1,hair:0x1a1410});
    p.position.set(x,H(x,z),z);scene.add(p);
    const u=p.userData;Object.assign(u,{home:V3(x,0,z),rad,st:'patrol',wp:V3(x,0,z),wt:0,face:rn()*6.28,alert:0,stun:0,seen:0,hitCd:0,growl:Math.random()*8});
    world.infected.push(p);return p;
  }
  [[-52,-2,10],[-42,-14,8],[-56,12,9],[-40,6,8],[-60,-22,7],[-45,-30,8],[-30,38,9],[-20,60,10],[-10,-62,9],[-28,-48,8],[-6,-70,8],[10,-82,6],[-8,-84,7],[8,18-40,10]].forEach(([x,z,r],i)=>spawnInfected(x,z,r,i));
  // 안전 구역: 서윤의 오두막 안, 연구소 안 — 감염자는 들어오지도, 쫓아오지도 못한다
  function inSafe(x,z){
    const lx0=LX-BW/2,lx1=LX+BW/2;
    if(x>lx0-.3&&x<lx1+.3&&z>zN-.3&&z<zS+.6)return true;
    const g=hutList[SEOYUN_HUT],c=Math.cos(g.rotation.y),sn=Math.sin(g.rotation.y),dx=x-g.position.x,dz=z-g.position.z;
    const lx=dx*c-dz*sn,lz=dx*sn+dz*c;
    return Math.abs(lx)<2.7&&Math.abs(lz)<2.3;
  }
  world.inSafe=inSafe;
  const _d=V3(),_f=V3();
  function updateInfected(dt,t){
    const P=G.pos;
    for(const p of world.infected){
      const u=p.userData;u.hitCd=Math.max(0,u.hitCd-dt);
      const to=_d.set(P.x-p.position.x,0,P.z-p.position.z),dist=to.length();
      if(dist>70){continue}
      u.growl-=dt;
      if(u.stun>0){u.stun-=dt;poseOf(p,'stand');u.torso.rotation.x=.95;u.head.rotation.x=.6;u.armL.rotation.x=u.armR.rotation.x=-.2;if(u.stun<=0){u.st='alert';u.alert=4}
        p.position.y=H(p.position.x,p.position.z);continue}
      // 감지
      let sees=false;
      const hidden=inSafe(P.x,P.z);
      if(hidden&&(u.st==='chase'||u.st==='alert')){u.st='patrol';u.alert=0;u.wt=0}
      if(!hidden&&dist<26&&G.mode==='play'){
        _f.set(-Math.sin(u.face),0,-Math.cos(u.face)); // 얼굴 방향 (전방은 -z)
        const ang=Math.acos(clamp(_f.dot(to.clone().normalize()),-1,1));
        const sneak=G.moving?(G.sprinting?10:5.5):2.4;
        const lightRange=world.flashOn?24:0;
        if(dist<17&&ang<1.1&&dist<9+8*Math.max(0,world.nightK))sees=true;
        if(dist<sneak)sees=true;
        if(lightRange&&dist<lightRange&&ang<1.3)sees=true;
        if(dist<3)sees=true;
      }
      if(sees){if(u.st!=='chase'){u.st='chase';if(u.growl<=0&&dist<24){G.audio.sfx('growl');u.growl=6}}u.alert=7}
      else if(u.st==='chase'){u.alert-=dt;if(u.alert<=0||dist>38)u.st='patrol'}
      else if(u.st==='alert'){u.alert-=dt;if(u.alert<=0)u.st='patrol'}
      let sp=0;
      if(u.st==='chase'){
        u.face=Math.atan2(-to.x,-to.z);sp=2.5;
        if(dist<.95&&u.hitCd<=0&&G.mode==='play')damage(p);
      }else{
        u.wt-=dt;
        if(u.wt<=0||Math.hypot(u.wp.x-p.position.x,u.wp.z-p.position.z)<1){
          const a=Math.random()*6.28,r=Math.random()*u.rad;u.wp.set(u.home.x+Math.cos(a)*r,0,u.home.z+Math.sin(a)*r);u.wt=5+Math.random()*7;if(Math.random()<.35)u.wt=-1+(u.pause=3);}
        if(u.pause>0){u.pause-=dt;sp=0}else{
        const dx=u.wp.x-p.position.x,dz=u.wp.z-p.position.z;u.face=Math.atan2(-dx,-dz);sp=.85}
      }
      // 이동 (충돌 포함)
      p.rotation.y=Math.PI+(-0)+u.face*0; // 아래에서 설정
      const fx=-Math.sin(u.face),fz=-Math.cos(u.face);
      const nx=p.position.x+fx*sp*dt,nz=p.position.z+fz*sp*dt;
      if(sp>0&&inSafe(nx,nz)){u.wt=0;u.st='patrol'}   // 안전 구역에는 들어가지 않는다
      else if(sp>0&&!world.blocked(nx,nz,.3)){p.position.x=nx;p.position.z=nz}
      else if(sp>0){u.wt=0;if(u.st==='chase'){const a=u.face+(Math.random()<.5?1.2:-1.2);const sx=p.position.x-Math.sin(a)*sp*dt,sz=p.position.z-Math.cos(a)*sp*dt;if(!world.blocked(sx,sz,.3)){p.position.x=sx;p.position.z=sz}}}
      p.position.y=H(p.position.x,p.position.z);
      // makePerson은 +z가 전면: 전방(-z) 이동과 맞추려면 face에 π를 더한다
      p.rotation.y=u.face+Math.PI;
      if(sp>0)animateWalk(p,t,sp>1?1.1:.55);else animateIdle(p,t);
      if(dist<22&&u.st==='patrol'&&u.growl<=0){u.growl=14+Math.random()*10;if(dist<10)G.audio.sfx('growl')}
    }
  }
  function damage(p){
    const u=p.userData;u.hitCd=2.2;
    G.setHp(G.hp-1);G.hurtFlash();G.audio.sfx('hurt');
    // 밀쳐 내기
    const dx=G.pos.x-p.position.x,dz=G.pos.z-p.position.z,l=Math.hypot(dx,dz)||1;
    for(let k=0;k<3;k++){const nx=G.pos.x+dx/l*1.2,nz=G.pos.z+dz/l*1.2;if(!world.blocked(nx,nz)){G.pos.x=nx;G.pos.z=nz;break}}
    u.st='patrol';u.stun=1.2;
    if(G.hp<=0)ST.onDeath&&ST.onDeath();
  }
  // 카메라 플래시: 시야 안의 감염자는 기절, 뒤쪽은 경계
  G.hooks.shot.push(()=>{
    if(G.world!==world)return;
    G.camera.getWorldDirection(_f);
    for(const p of world.infected){
      const u=p.userData;const to=_d.set(p.position.x-G.pos.x,0,p.position.z-G.pos.z);const dist=to.length();
      if(dist>14)continue;to.normalize();
      const ang=Math.acos(clamp(_f.dot(to),-1,1));
      if(ang<.85&&dist<13){u.stun=4.5;u.st='stun'}else if(dist<10){u.st='chase';u.alert=7}
    }
  });
  world.nearestInfected=()=>{let b=null,bd=1e9;for(const p of world.infected){const d=p.position.distanceTo(G.camera.position);if(d<bd){bd=d;b=p}}return b};

  /* ============ 단서 / 상호작용 ============ */
  const wp=document.createElement('div');wp.style.cssText='position:fixed;pointer-events:none;color:#ffd9a0;font:13px sans-serif;text-shadow:0 0 6px #000;z-index:2;display:none;transform:translate(-50%,-100%);text-align:center';
  wp.innerHTML='◆<br><span></span>';document.body.appendChild(wp);
  world.wpTarget=null;
  const clueDone=k=>C[k];
  const at=(o,dx=0,dy=0,dz=0)=>V3(o.position.x+dx,o.position.y+dy,o.position.z+dz);
  const inter=(label,pos,use,when,r=3)=>world.interacts.push({label,pos,use,when,r,cone:.7});
  const gotClue=(k,title)=>{if(C[k])return;C[k]=true;G.audio.sfx('clue');G.toast(`🔎 단서: ${title}`,3.2);ST.refreshObjIsl()};

  inter('보급 상자를 살펴본다',()=>crate.position.clone().setY(crate.position.y+.5),async()=>{
    await G.note('보급 상자 라벨','[긴급 보급품 — KAMP-7 안정화 앰플 ×12]\n수신: 한서윤 박사 (섬 연구소)\n운송: 정기 화물편 · 기장 윤재혁 직접 호송\n\n※ 이 약물은 투여 후 12시간 내 재투여가 필요함.\n   재투여가 없으면 체내 바이러스가 다시 깨어난다.\n※ 비행 중 개봉 금지.\n\n(상자 안은 비어 있다. 기장이 가져간 것이다.)');
    gotClue('crate','기장은 이 약으로 버티고 있었다');
    await G.talk('한서준',['…12시간. 그럼 기장님은 약이 떨어져서, 비행 중에 그걸 직접…','일단 누나를 찾아야 해. 마을 쪽으로 길이 나 있다.']);
  },()=>!C.crate,4);
  inter('지수와 남 박사에게 말을 건다',()=>V3(5,gy(5,126)+1.2,126),async()=>{
    const hint=!C.crate?'먼저 근처 보급 상자를 살펴봐요. 단서가 있을 거예요.':!C.diary?'북쪽 길을 따라가면 마을이에요. 서윤 박사님의 오두막이 있을 거예요.':!C.recorder?'숲 속에 연구 캠프가 있을 겁니다. 암호가 필요해요.':!C.log?'연구소 정문 앞에 출입 단말이 있어요.':'…서준 씨, 부탁해요. 꼭 살아서 돌아와요.';
    await G.talk('남도겸 박사',[hint]);
    if(G.hp<3&&ST.items.aid){G.setHp(3);G.toast('⛑ 구급상자로 상처를 치료했다');G.audio.sfx('pickup')}
  },()=>true,6);

  inter('오두막 책상 위 일기를 읽는다',()=>V3(shp.x+Math.cos(.3)*1.3+Math.sin(.3)*1.28,shp.y+.9,shp.z-Math.sin(.3)*1.3+Math.cos(.3)*1.28),async()=>{
    await G.note('한서윤의 일기','3월 14일\n서준이가 보내 준 마지막 사진엔 노을이 찍혀 있었다. 나는 그 사진을 아직 책상 앞에 붙여 두고 있다.\n\n섬 사람들이 하나둘 쓰러졌다. 열이 나고, 눈이 붉어지고, 말을 하지 않게 된다. 나는 의사가 아니라 연구자인데… 그래도 내가 아니면 누가 하겠니.\n\n6월 2일\n약이 완성에 가까워졌다. 윤 기장님이 첫 번째로 맞았다. 12시간마다 한 번. 그게 조건이다.\n\n서준아, 이 일기를 네가 읽는다면 부탁이 하나 있어.\n나를 용서하려 하지 마. 대신 네 사진으로 이 섬에서 있었던 일을 남겨 줘.');
    gotClue('diary','누나는 사람들을 치료하려 남았다');
    await G.talk('한서준',['…용서라니. 난 그저, 한 번만이라도 다시 보고 싶었을 뿐인데.']);
  },()=>!C.diary,3.2);
  inter('캠프의 녹음기를 재생한다',()=>recorder.position.clone().setY(recorder.position.y+.2),async()=>{
    await G.note('녹음 파일 — 연구원 이하나','"…감염자는 빛과 소리에 반응한다. 특히 섬광.\n카메라 플래시를 터뜨리면 몇 초간 동작이 멈추는 걸 확인했다. 하지만 오래가진 않는다.\n\n그들은 완전히 의식을 잃은 게 아니다. 어쩌면 아직 안에 사람이 있다.\n\n본부 연락 두절 3일째. 서윤 박사님은 연구소에 남아 문을 잠그기로 하셨다. 암호는 약의 첫 로트 번호 — 0·7·1·4."');
    gotClue('recorder','연구소 암호: 0714');
    await G.talk('한서준',['빛과 소리에 반응한다…','내 카메라가 무기가 될 수도 있겠어. 하지만 그들 안에 아직 사람이 있다면…']);
  },()=>!C.recorder,3.2);
  inter(()=>C.recorder?'출입 단말에 암호 0714를 입력한다':'출입 단말을 살펴본다',()=>V3(LX+DOORW/2+.4,LY+1.6,zS+1),async()=>{
    if(!C.recorder){await G.talk('한서준',['암호를 요구한다. 어디선가 암호를 찾아야 해.']);return}
    if(!C.log){
      await G.note('출입 기록','03:12 — 윤재혁 기장 귀환 신호 수신 (항공 경유)\n03:40 — 지상 감염 구역 확대. 외곽 방벽 파손.\n04:05 — 한서윤 박사: "연구소를 봉쇄한다. 약이 올 때까지 버틴다."\n04:30 — 정전. 비상 발전기로 전환.\n\n> 코드 입력: 0 7 1 4\n> 인증 완료. 정문을 개방합니다.');
      gotClue('log','연구소 정문 개방');
    }
    openGate();
  },()=>!C.gateOpen,3);
  function openGate(){
    if(C.gateOpen)return;C.gateOpen=true;G.audio.sfx('door');ST.refreshObjIsl();
    const i=world.rects.indexOf(gateRect);if(i>=0)world.rects.splice(i,1);
    gateLamp.material.color.setRGB(.4,3,.6);world.gateAnim=0;
  }
  inter('모니터의 기록을 읽는다',()=>mon.position.clone(),async()=>{
    await G.note('서윤의 마지막 영상 기록','[비디오 메시지 · 서윤]\n\n서준아. 네가 이걸 본다면 약이 도착했다는 뜻이야.\n그리고 윤 기장님은… 약 없이 12시간을 넘기지 못했을 거야.\n\n그분은 지금 안쪽 저온실에 있어. 우리가 막지 못했어. 그를 해치지 마. 그는 마지막까지 사람이었어.\n\n약은 두 가지가 있어. 하나는 감염을 되돌리는 것. 하나는 이 모든 걸 끝내는 것.\n어느 쪽을 쓸지는, 이 섬에서 본 걸 기억하는 네가 정해.');
    gotClue('video','누나의 마지막 메시지');
  },()=>C.gateOpen&&!C.video,4);
  inter('저온실 문 — 열어 본다',()=>cold.position.clone().setY(LY+1.3),async()=>{
    if(!C.video){await G.talk('한서준',['저온실이다. 먼저 모니터의 기록을 확인해 보자.']);return}
    C.coldOpen=true;ST.onFinale&&ST.onFinale();
  },()=>!C.coldOpen,3.2);

  // 촬영 대상
  const P=(id,title,pos,maxDist,onShot,when,tol)=>world.photos.push({id,title,pos,maxDist,onShot,when,tol});
  P('crate','불타는 잔해와 KAMP-7 상자',()=>crate.position.clone().setY(crate.position.y+.4),16,()=>{G.audio.sfx('clue')});
  P('village','침묵한 마을',()=>V3(VIL.x,VIL.y+6,VIL.z),50,()=>{if(!C.villageShot){C.villageShot=true;G.toast('📷 아무도 없는 마을. 사람이 살던 흔적만 남아 있다.')}},null,.8);
  P('desk','서윤의 책상과 어린 시절 사진',()=>V3(shp.x+1.1,shp.y+1.4,shp.z-1.6),6,()=>{G.toast('📷 벽에 붙은 사진 속 아이들이 웃고 있다')});
  P('lab','연구소 전경',()=>V3(LX,LY+4,LZ),60,()=>{if(!C.labShot){C.labShot=true;G.toast('📷 붉은 경고등이 깜빡이는 연구소')}},null,.9);
  P('infected','감염자 기록',()=>{const n=world.nearestInfected();return n?V3(n.position.x,n.position.y+1.2,n.position.z):V3(0,-99,0)},14,()=>{if(!C.infShot){C.infShot=true;G.audio.sfx('clue');G.toast('📷 감염자를 기록했다.\n그들의 눈빛이 흐리다. 어딘가 슬퍼 보인다.');ST.refreshObjIsl()}},null,.7);

  /* ============ 체크포인트 ============ */
  const CP=[{pos:V3(0,0,126),yaw:0},{pos:V3(-46,0,30),yaw:Math.PI*.05},{pos:V3(-18,0,-44),yaw:Math.PI},{pos:V3(0,0,-76),yaw:0},{pos:V3(0,0,-92),yaw:0}];
  world.cp=0;world.CP=CP;
  const upCP=()=>{
    const z=G.pos.z;let k=0;
    if(z<100)k=1;if(z<-30)k=2;if(z<-60)k=3;if(Math.abs(G.pos.x-LX)<BW/2&&Math.abs(G.pos.z-LZ)<BD/2)k=4;
    if(k>world.cp){world.cp=k;G.toast('체크포인트',1.8)}
  };

  /* ============ 갱신 ============ */
  world.enter=()=>{
    G.audio.set('engine',0,.5);G.audio.set('ocean',.4,2);G.audio.set('wind',.25,2);G.audio.set('rain',0,1);G.audio.set('pad',.3,3);G.audio.setPad('calm');
    ocean.userData.update(0,V3());
  };
  world.spawn=(i=0)=>{const c=CP[i];G.pos.set(c.pos.x,H(c.pos.x,c.pos.z),c.pos.z);G.yaw=c.yaw;G.pitch=0};
  world.resetInfected=()=>{for(const p of world.infected){const u=p.userData;p.position.set(u.home.x,H(u.home.x,u.home.z),u.home.z);u.st='patrol';u.stun=0;u.alert=0;u.hitCd=2}};
  world.nightK=0;
  const fogC=new THREE.Color(),cA=new THREE.Color(0xb09580),cB=new THREE.Color(0x40455a),cC=new THREE.Color(0x0a0d16);
  world.update=(dt,t)=>{
    ocean.userData.update(t,G.camera.position);
    if(G.mode==='play'){G.stepKind=G.pos.y<2.4?'sand':(Math.abs(G.pos.x-LX)<BW/2&&Math.abs(G.pos.z-LZ)<BD/2?'floor':'grass');
      G.walk(dt,{speed:3.3,constrain});upCP()}
    // 진행도 → 해질녘/밤
    const prog=clamp((120-G.pos.z)/216,0,1);world.prog=prog;
    const elev=lerp(11,-4,smooth(prog));sky.userData.setSun(elev,20);
    const nk=smoothstep(.15,.9,prog);world.nightK=nk;
    sunLight.position.copy(sky.userData.sun).multiplyScalar(200);sunLight.intensity=lerp(3,.05,smoothstep(0,.85,prog));
    moon.intensity=lerp(0,.55,nk);hemi.intensity=lerp(.6,.3,nk);
    fogC.copy(cA).lerp(cB,smoothstep(.1,.6,prog)).lerp(cC,smoothstep(.6,1,prog)*.85);
    scene.fog.color.copy(fogC);scene.fog.density=lerp(.0045,.011,nk);
    const ou=ocean.material.uniforms;ou.uFogCol.value.set(fogC.r,fogC.g,fogC.b);ou.uFog.value=scene.fog.density*.28;ou.uSunDir.value.copy(sky.userData.sun);
    clouds.children.forEach(c=>c.material.opacity=lerp(.7,.15,nk));
    if(world.gateAnim!==undefined&&world.gateAnim<1){world.gateAnim=Math.min(1,world.gateAnim+dt*.4);gate.position.y=LY+1.65+smooth(world.gateAnim)*3.3}
    if(C.coldOpen){const k=Math.min(1,(cold.userData.k=(cold.userData.k||0)+dt*.5));cold.position.y=LY+1.6+smooth(k)*3.2;if(k>=1)coldRect.x0=coldRect.x1=-999}
    // 손전등
    flash.intensity=world.flashOn?90:0;
    G.camera.getWorldDirection(_f);flash.position.copy(G.camera.position).addScaledVector(_f,.2);flash.position.y-=.1;flashT.position.copy(G.camera.position).addScaledVector(_f,10);
    // 불빛 깜빡임
    for(const l of world.lights){if(l===fireL){l.intensity=9+Math.sin(t*13)*2.4+Math.sin(t*7)*1.6}}
    labLights.forEach((l,i)=>{l.intensity=(i===0?7:5.5)*(Math.sin(t*(11+i*3))>-.2-.1*i?1:.15)});
    const nightFl=nk>.55?1:0;flood.forEach(f=>f.intensity=nightFl*70);
    recLight.visible=Math.sin(t*3)>0;
    // 연기
    smokes.forEach(s=>{const u=s.userData;u.t=(u.t+dt*.08)%1;s.position.set(14+Math.sin(u.t*9+s.id)*1.2+u.t*8,H(14,112)+1+u.t*24,112+u.t*4);s.scale.setScalar(3+u.t*10);s.material.opacity=.5*(1-u.t)});
    animateIdle(nam,t);animateIdle(jisu,t);
    updateInfected(dt,t);
    // 웨이포인트
    const tg=world.wpTarget;
    if(tg&&G.mode==='play'){const v=tg.clone().project(G.camera);if(v.z<1&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1){wp.style.display='block';wp.style.left=((v.x*.5+.5)*innerWidth)+'px';wp.style.top=((-v.y*.5+.5)*innerHeight)+'px';wp.querySelector('span').textContent=Math.round(G.pos.distanceTo(tg))+'m'}else wp.style.display='none'}
    else wp.style.display='none';
  };
  world.exit=()=>{wp.style.display='none'};
  world.LX=LX;world.LZ=LZ;world.LY=LY;world.zS=zS;world.zN=zN;world.zMid=zMid;world.H=H;world.openGate=openGate;
  world.setWaypoint=v=>{world.wpTarget=v};
  world.pathPts=PATH;world.VIL=VIL;world.CAMP=CAMP;world.LAB=LAB;world.LAND=LAND;
  return world;
}
