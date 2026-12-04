import * as THREE from 'three';
import {G} from './core.js';
import {createOcean,createSky,addClouds,waveH} from './ocean.js';
import {makePerson,animateIdle,makeNoise,speckTex,V3,clamp,lerp,smooth,smoothstep} from './util.js';

const ISLAND=V3(0,0,-560);
const ARRIVE=300;   // 섬 중심에서 이 거리(=해안선)에 닿으면 도착
export function createSea(ST){
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0xa88a78,.0011);
  const sky=createSky({elev:4,az:180,turbidity:7,rayleigh:2,mie:.008,mieG:.85});scene.add(sky);
  const sunV=sky.userData.sun;
  const ocean=createOcean({amp:1,fog:.0011,sunDir:sunV,fogCol:[.66,.5,.42]});scene.add(ocean);
  const clouds=addClouds(scene,{count:34,y:[140,300],tint:0xffd9bd,opacity:.8});
  const sunLight=new THREE.DirectionalLight(0xffa868,3.2);scene.add(sunLight);
  const hemi=new THREE.HemisphereLight(0xb8c8ee,0x3a4a5a,.75);scene.add(hemi);
  const world={scene,interacts:[],photos:[],p:0,found:0,sq:0,flags:{}};

  /* ---- 먼 섬 ---- */
  const noise=makeNoise(11);
  const ig=new THREE.PlaneGeometry(760,760,110,110);ig.rotateX(-Math.PI/2);
  const pa=ig.attributes.position;const cols=[];
  for(let i=0;i<pa.count;i++){
    const x=pa.getX(i),z=pa.getZ(i),r=Math.hypot(x,z);
    const fall=smoothstep(330,60,r);
    const h=fall*(34+noise(x*.012,z*.012,4)*60)-4+Math.max(0,60-r)*.5;
    pa.setY(i,h);
    const c=new THREE.Color();
    if(h<1.5)c.set(0xd8c08e);else if(h<9)c.set(0x3f6b3a).lerp(new THREE.Color(0x2d5030),noise(x*.05,z*.05));else if(h<50)c.set(0x2a4a2c);else c.set(0x5a5a52);
    cols.push(c.r,c.g,c.b);
  }
  ig.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));ig.computeVertexNormals();
  const island=new THREE.Mesh(ig,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  island.position.copy(ISLAND);scene.add(island);
  const beacon=new THREE.PointLight(0xff2a1a,0,260,1.2);beacon.position.set(0,54,-560+10);scene.add(beacon);
  const beaconMesh=new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),new THREE.MeshBasicMaterial({color:0xff3322}));beaconMesh.position.copy(beacon.position);scene.add(beaconMesh);
  const smoke=new THREE.Mesh(new THREE.CylinderGeometry(2,9,120,10,1,true),new THREE.MeshBasicMaterial({color:0x3a3633,transparent:true,opacity:.35,depthWrite:false}));
  smoke.position.set(-30,90,-540);scene.add(smoke);

  /* ---- 구명보트 ---- */
  const boat=new THREE.Group();scene.add(boat);
  const orange=new THREE.MeshStandardMaterial({color:0xe3541c,roughness:.6});
  const tube=new THREE.Mesh(new THREE.TorusGeometry(1.35,.3,14,40),orange);tube.rotation.x=Math.PI/2;tube.scale.set(1,1.25,1);tube.position.y=.28;boat.add(tube);
  const bfloor=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.3,.06,32),new THREE.MeshStandardMaterial({color:0x2a2e36,roughness:.9}));bfloor.scale.set(1,1,1.25);bfloor.position.y=.12;boat.add(bfloor);
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(1.35,24,12,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xd9501a,roughness:.7,side:THREE.DoubleSide}));
  canopy.scale.set(1,.7,.9);canopy.position.set(0,.5,.75);canopy.rotation.x=-.1;boat.add(canopy);
  const oars=[-1,1].map(s=>{const g=new THREE.Group();g.position.set(s*1.4,.7,0);
    const sh=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,2.4,8),new THREE.MeshStandardMaterial({color:0x8a6a44,roughness:.8}));sh.rotation.x=Math.PI/2;g.add(sh);
    const bl=new THREE.Mesh(new THREE.BoxGeometry(.05,.22,.7),new THREE.MeshStandardMaterial({color:0xc8c0a8}));bl.position.z=1.3;g.add(bl);boat.add(g);return g});
  const jisu=makePerson({shirt:0x7ab0a0,hairStyle:'long',hair:0x2a1a12,scale:.95});jisu.position.set(.55,.1,.55);jisu.rotation.y=-Math.PI*.8;jisu.userData.setMode('sit');boat.add(jisu);
  const nam=makePerson({shirt:0xcfd4da,hair:0x1a1a1a,scale:1.02});nam.position.set(-.55,.1,.5);nam.rotation.y=Math.PI*.7;nam.userData.setMode('sit');nam.userData.torso.rotation.x=.25;boat.add(nam);
  const metalCase=new THREE.Mesh(new THREE.BoxGeometry(.5,.14,.34),new THREE.MeshStandardMaterial({color:0x9aa1ab,roughness:.35,metalness:.9}));metalCase.position.set(-.3,.22,.05);boat.add(metalCase);
  const bs={x:0,z:0,yaw:0,v:0};

  /* ---- 표류물 ---- */
  const itemsDef=[
    {k:'water',dx:-14,dz:-55,name:'생수 병이 담긴 비닐백',msg:'💧 생수 병을 건졌다',lines:['(구명 조끼에 묶인 비닐백. 물병이 세 개나 들어 있다.)']},
    {k:'flash',dx:22,dz:-120,name:'승무원용 손전등',msg:'🔦 손전등을 건졌다 (F 키로 켜고 끈다)',lines:['(방수 손전등. 불이 들어온다.)','{who:지수} 서준 씨, 그거 정말 큰 도움이 되겠어요!']},
    {k:'aid',dx:-18,dz:-190,name:'구급상자',msg:'⛑ 구급상자를 건졌다 (체크포인트에서 체력 회복)',lines:['(조금 젖었지만 붕대와 소독약은 멀쩡하다.)']},
  ];
  const floaters=itemsDef.map((d,i)=>{
    const g=new THREE.Group();
    const box=new THREE.Mesh(new THREE.BoxGeometry(.9,.35,.6),new THREE.MeshStandardMaterial({color:[0x2a5a8a,0xaaaaaa,0xd04a3a][i],roughness:.6,metalness:.2}));g.add(box);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,2.2,6),new THREE.MeshBasicMaterial({color:0xffcc66}));pole.position.y=1.1;g.add(pole);
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(.1,8,6),new THREE.MeshBasicMaterial({color:new THREE.Color(2.2,1.6,.5)}));lamp.position.y=2.2;g.add(lamp);
    // 파편 몇 개
    for(let j=0;j<4;j++){const p=new THREE.Mesh(new THREE.BoxGeometry(.5+Math.random()*1.2,.12,.4+Math.random()*.8),new THREE.MeshStandardMaterial({color:0xcfd3d8,roughness:.5,metalness:.7}));p.position.set((Math.random()-.5)*8,0,(Math.random()-.5)*8);p.rotation.y=Math.random()*3;g.add(p)}
    g.position.set(d.dx,0,d.dz);g.userData.def=d;scene.add(g);d.g=g;d.done=false;
    world.interacts.push({label:'표류물을 건진다 — '+d.name,pos:()=>V3(g.position.x,g.position.y+.3,g.position.z),r:8,cone:.35,when:()=>!d.done,use:async()=>{
      d.done=true;g.visible=false;world.found++;G.audio.sfx('pickup');G.toast(d.msg);ST.items[d.k]=true;
      ST.refreshObjSea();
      await G.talk('',d.lines.map(l=>l.startsWith('{who:지수}')?{who:'지수',text:l.slice(10).trim()}:{who:'',text:l}));
    }});
    return g;
  });
  // 비행기 잔해 (장식)
  const wreck=new THREE.Group();
  const fus=new THREE.Mesh(new THREE.CylinderGeometry(2.1,2.1,11,20,1,true,0,Math.PI*1.3),new THREE.MeshStandardMaterial({color:0xdadde2,roughness:.4,metalness:.7,side:THREE.DoubleSide}));fus.rotation.z=Math.PI/2;fus.rotation.x=.4;wreck.add(fus);
  const tail=new THREE.Mesh(new THREE.BoxGeometry(.2,5.5,3.4),new THREE.MeshStandardMaterial({color:0x2a4f8a,roughness:.5,metalness:.4}));tail.position.set(5.5,3.2,0);tail.rotation.z=-.25;wreck.add(tail);
  wreck.position.set(26,0,24);scene.add(wreck);
  const fire=new THREE.PointLight(0xff7a30,6,40,1.6);fire.position.set(26,3,24);scene.add(fire);

  /* ---- 비 ---- */
  const N=1400,rp=new Float32Array(N*6),rs=[];
  for(let i=0;i<N;i++)rs.push([(Math.random()-.5)*34,Math.random()*18,(Math.random()-.5)*34]);
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));
  const rain=new THREE.LineSegments(rg,new THREE.LineBasicMaterial({color:0xaab8d0,transparent:true,opacity:0,depthWrite:false}));rain.frustumCulled=false;scene.add(rain);

  /* ---- 목표 ---- */
  const DIST=()=>Math.hypot(bs.x-ISLAND.x,bs.z-ISLAND.z);
  world.total=Math.hypot(ISLAND.x,ISLAND.z);
  world.dist=DIST;
  let ended=false;

  world.enter=()=>{
    G.audio.set('engine',0,.5);G.audio.set('ocean',.7,2);G.audio.set('wind',.3,2);G.audio.set('pad',.35,3);G.audio.setPad('calm');
    bs.x=0;bs.z=0;bs.yaw=0;bs.v=0;G.eye=1.35;
  };
  world.exit=()=>{G.eye=1.65};
  world.setHeading=()=>{G.yaw=bs.yaw;G.pitch=0};

  let lightningT=6,thunderT=-1;
  const tmpC=new THREE.Color();
  world.update=(dt,t)=>{
    const p=clamp((world.total-DIST())/(world.total-ARRIVE),0,1);world.p=p;
    const sq=smoothstep(.42,.5,p)*(1-smoothstep(.72,.8,p));world.sq=sq;
    const AMP=1+sq*1.3;
    ocean.userData.update(t,G.camera.position);ocean.material.uniforms.uAmp.value=AMP;
    // 조종 (노 젓기)
    if(G.mode==='play'&&!ended){
      const k=G.keys,f=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0),s=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0);
      const target=f>0?(k.ShiftLeft||G.runToggle?11:8):f<0?-1.5:0;bs.v+=(target-bs.v)*(1-Math.exp(-dt*(f?.9:.4)));
      bs.yaw-=s*dt*.55*clamp(Math.abs(bs.v)/2.5+.3,0,1);
      G.stepKind='';G.moving=false;
      // 노 젓기 애니메이션
      const ph=t*(f?3.2:0);oars.forEach((o,i)=>{o.rotation.y=(i?-1:1)*(.1+Math.sin(ph)*.45*(f?1:0));o.rotation.z=Math.cos(ph)*.2*(f?1:0)*(i?1:-1)});
      if(f>0&&Math.sin(ph)>.97&&Math.random()<.5)G.audio.sfx('splash');
    }
    bs.x+=-Math.sin(bs.yaw)*bs.v*dt;bs.z+=-Math.cos(bs.yaw)*bs.v*dt;
    // 보트 자세
    const h=waveH(bs.x,bs.z,t,AMP),hf=waveH(bs.x-Math.sin(bs.yaw)*1.5,bs.z-Math.cos(bs.yaw)*1.5,t,AMP),hb=waveH(bs.x+Math.sin(bs.yaw)*1.5,bs.z+Math.cos(bs.yaw)*1.5,t,AMP);
    const hr=waveH(bs.x+Math.cos(bs.yaw)*1.4,bs.z-Math.sin(bs.yaw)*1.4,t,AMP),hl=waveH(bs.x-Math.cos(bs.yaw)*1.4,bs.z+Math.sin(bs.yaw)*1.4,t,AMP);
    const pitch=Math.atan((hf-hb)/3),roll=Math.atan((hr-hl)/2.8);
    boat.position.set(bs.x,h-.05,bs.z);boat.rotation.set(pitch,bs.yaw,-roll,'YXZ');
    G.pos.set(bs.x,h+.1,bs.z);G.extra.roll=-roll*.55;G.extra.pitch=pitch*.35;
    G.extra.pos.set(0,Math.sin(t*1.1)*.02,0);
    animateIdle(jisu,t);animateIdle(nam,t);
    // 표류물
    for(const d of itemsDef){const g=d.g;if(!g.visible)continue;g.position.y=waveH(g.position.x,g.position.z,t,AMP)-.05;g.rotation.z=Math.sin(t*.7+d.dx)*.08;g.rotation.x=Math.cos(t*.6+d.dz)*.08}
    wreck.position.y=waveH(wreck.position.x,wreck.position.z,t,AMP)-1.2;wreck.rotation.z=Math.sin(t*.4)*.05;
    fire.intensity=5+Math.sin(t*13)*1.6+Math.sin(t*7.3)*1.2;
    // 하늘 / 빛
    const elev=lerp(3.6,16,smoothstep(0,.95,p));
    sky.userData.setSun(elev,180);
    sunLight.position.copy(sky.userData.sun).multiplyScalar(200);
    const calm=1-sq;
    sunLight.intensity=lerp(.7,3.4,calm);hemi.intensity=lerp(.55,.8,calm);
    sky.material.uniforms.turbidity.value=lerp(7,24,sq);sky.material.uniforms.rayleigh.value=lerp(2,.6,sq);
    // 안개색 / 바다색 (일출 → 푸른 낮, 스콜 시 회색)
    const dayK=smoothstep(.1,.9,p);
    const fogA=tmpC.setRGB(.66,.5,.42).lerp(new THREE.Color(.55,.68,.8),dayK).lerp(new THREE.Color(.25,.28,.32),sq);
    scene.fog.color.copy(fogA);scene.fog.density=lerp(.0011,.0042,sq);
    const u=ocean.material.uniforms;u.uFogCol.value.set(fogA.r,fogA.g,fogA.b);u.uFog.value=scene.fog.density;
    u.uSunDir.value.copy(sky.userData.sun);
    u.uSkyB.value.set(lerp(.9,.55,dayK),lerp(.55,.75,dayK),lerp(.4,.95,dayK)).lerp(new THREE.Vector3(.18,.2,.24),sq);
    u.uSkyA.value.set(lerp(.12,.15,dayK),lerp(.2,.32,dayK),lerp(.38,.6,dayK)).lerp(new THREE.Vector3(.1,.12,.16),sq);
    clouds.children.forEach(c=>c.material.opacity=lerp(.5,.95,sq)*.8);
    // 섬의 불빛
    const bk=Math.sin(t*2.2)>.4?1:0;beacon.intensity=bk*40*(1-dayK*.6);beaconMesh.visible=!!bk;
    smoke.rotation.y=t*.05;
    // 비
    rain.material.opacity=sq*.5;G.audio.set('rain',sq*.35,1.2);G.audio.set('wind',.3+sq*.35,1.5);
    if(sq>.02){
      const a=rg.attributes.position.array,cx=G.camera.position.x,cy=G.camera.position.y,cz=G.camera.position.z;
      for(let i=0;i<N;i++){const r=rs[i];r[1]-=dt*26;if(r[1]<-2)r[1]+=20;
        const x=cx+r[0],y=cy+r[1]-2,z=cz+r[2];a[i*6]=x;a[i*6+1]=y;a[i*6+2]=z;a[i*6+3]=x+.12;a[i*6+4]=y+.65;a[i*6+5]=z}
      rg.attributes.position.needsUpdate=true;rain.visible=true;
    }else rain.visible=false;
    // 번개
    if(sq>.5&&G.mode==='play'){lightningT-=dt;if(lightningT<=0){lightningT=3+Math.random()*5;G.flash=.55;thunderT=.8+Math.random()*1.2}}
    if(thunderT>=0){thunderT-=dt;if(thunderT<0){G.audio.sfx('thud')}}
    G.grade.uniforms.tint.value.set(1,1,lerp(1,1.06,sq));
    G.grade.uniforms.sat.value=lerp(1,.55,sq);
    // 사건
    if(G.mode==='play'&&!ended)events(p);
  };

  const sent={};
  function events(p){
    if(p>.12&&!sent.a){sent.a=true;G.talk('지수',['저… 서준 씨. 저 사실 계속 떨고 있었어요. 갑자기 하늘이 꺼지듯이…','근데 저 섬, 정말 우리를 구해 줄까요? 연기가 나고 있어요.',{who:'한서준',text:'가 보는 수밖에 없어요. 같이 저어 봐요.'}])}
    if(p>.36&&!sent.b){sent.b=true;G.talk('남도겸 박사',[
      '(힘겹게 몸을 일으키며) 서준 씨… 이제 말씀드려야겠군요.','기장은 미친 게 아니었습니다. KAMP-7은 감염을 멈추는 백신이지만, 아직 완성이 아니에요. 사람에게 쓰면…',
      '…기장은 우리 연구팀의 첫 번째 피험자였습니다. 약이 떨어지면 증상이 시작되죠. 그래서 그는 시제품을 주사한 겁니다. 도착하기 전에 무너지지 않으려고.',
      {who:'한서준',text:'그럼 누나는… 그 섬에 남아서 뭘 하고 있는 거죠?'},'서윤 박사님은 그 아이들을… 아니, 감염된 사람들을 치료하려고 남았습니다. 마지막까지요.']);
      ST.items.knowCaptain=true}
    if(p>.5&&!sent.c){sent.c=true;G.toast('폭풍이 몰려온다!\n노를 계속 저어라',4)}
    if(p>.8&&!sent.d){sent.d=true;G.talk('지수',['…폭풍이 지나갔어요. 저기, 섬이 보여요. 해안선이 선명해요.',{who:'한서준',text:'(카메라를 들어 해안을 담는다. 손이 떨린다.)'}])}
    if(p>=1&&!ended){ended=true;ST.onSeaArrive&&ST.onSeaArrive()}
  }
  world.ARRIVE=ARRIVE;
  // 이어하기: 이미 지난 이벤트·건진 표류물 복원
  world.restore=()=>{
    world.found=0;for(const d of itemsDef){if(ST.items[d.k]){d.done=true;d.g.visible=false;world.found++}}
    const p=clamp((world.total-DIST())/(world.total-ARRIVE),0,1);
    if(p>.12)sent.a=true;if(p>.36)sent.b=true;if(p>.5)sent.c=true;if(p>.8)sent.d=true;
  };
  world.sentReset=()=>{};
  world.boatState=bs;world.boat=boat;world.jisu=jisu;world.nam=nam;
  world.setBoat=(x,z,yaw)=>{bs.x=x;bs.z=z;bs.yaw=yaw;bs.v=0};
  return world;
}
