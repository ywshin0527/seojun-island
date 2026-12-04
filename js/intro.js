import * as THREE from 'three';
import {G} from './core.js';
import {createSky,cloudTexture} from './ocean.js';
import {canvasTex,V3,clamp,lerp,smooth,rng,makeNoise} from './util.js';

// 오프닝: 새벽 구름 위를 나는 여객기를 밖에서 바라보는 컷신
export function createIntro(){
  const scene=new THREE.Scene();
  // --- 하늘 + 환경 반사(PBR용) ---
  const AZ=105,ELEV=26;
  const skyTex=canvasTex(2048,1024,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'#16398a');gr.addColorStop(.30,'#2c5cb0');gr.addColorStop(.46,'#5c8ccc');gr.addColorStop(.52,'#86b0e2');gr.addColorStop(1,'#a8c6ea');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    // 새털구름: 가로로 길게 번지는 가는 줄무늬
    const r2=rng(41);
    for(let i=0;i<230;i++){
      const x=r2()*w,y=h*(.05+r2()*.44),len=160+r2()*520,th=3+r2()*11,ang=-.16+r2()*.24,a=.10+r2()*.22;
      g.save();g.translate(x,y);g.rotate(ang);g.scale(len,th);
      const rg=g.createRadialGradient(0,0,0,0,0,1);rg.addColorStop(0,`rgba(255,255,255,${a})`);rg.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=rg;g.beginPath();g.arc(0,0,1,0,6.3);g.fill();g.restore();
    }
  },{repeat:[1,1]});
  skyTex.wrapS=THREE.MirroredRepeatWrapping;
  const domeSky=()=>{
    const g=new THREE.SphereGeometry(3600,48,24);
    return new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:skyTex,color:new THREE.Color(.85,.85,.9),side:THREE.BackSide,fog:false,depthWrite:false}));
  };
  const sky=domeSky();scene.add(sky);
  const sun=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-ELEV),THREE.MathUtils.degToRad(AZ));
  try{
    const pm=new THREE.PMREMGenerator(G.renderer);const es=new THREE.Scene();es.add(domeSky());
    scene.environment=pm.fromScene(es,0,.1,30000).texture;scene.environmentIntensity=.9;pm.dispose();
  }catch(e){console.warn('env',e)}
  scene.fog=new THREE.Fog(0xb4cdec,900,4100);
  const sunLight=new THREE.DirectionalLight(0xfff0dc,1.5);sunLight.position.copy(sun).multiplyScalar(500);scene.add(sunLight);
  scene.add(new THREE.HemisphereLight(0x8fb2ee,0x4a5a50,.5));

  // --- 구름 바다 ---
  const tex=canvasTex(256,256,(g,w,h)=>{
    const puffs=[];for(let i=0;i<46;i++){const x=50+Math.random()*156,y=108+Math.random()*40-Math.abs(x-128)*.25,r=18+Math.random()*34;puffs.push([x,y,r])}
    for(const [x,y,r] of puffs){const gr=g.createRadialGradient(x,y+r*.35,0,x,y+r*.35,r*1.05);gr.addColorStop(0,'rgba(120,140,185,.7)');gr.addColorStop(1,'rgba(120,140,185,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)}
    for(const [x,y,r] of puffs){const gr=g.createRadialGradient(x-r*.25,y-r*.3,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.98)');gr.addColorStop(.55,'rgba(238,244,255,.85)');gr.addColorStop(1,'rgba(200,216,245,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)}
  });
  const clouds=new THREE.Group();scene.add(clouds);
  const rn=rng(5);
  const warm=new THREE.Color(0xffffff),cool=new THREE.Color(0xb4c6e6);
  for(let i=0;i<105;i++){
    const layer=rn();
    const x=(rn()-.5)*5200,z=(rn()-.5)*3400,y=-170-layer*130-rn()*30;
    const c=cool.clone().lerp(warm,clamp((x/2600)+.55+(rn()-.5)*.35,0,1));
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:c,transparent:true,opacity:.8+rn()*.2,depthWrite:false,fog:false}));
    sp.position.set(x,y,z);const s=300+rn()*480;sp.scale.set(s,s*.5,1);clouds.add(sp);
  }
  // 먼 하단 어두운 바다/구름 바닥
  const tn=makeNoise(3);
  const groundTex=canvasTex(512,512,(g,w,h)=>{for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){const v=tn(x*.011,y*.011,5);
      g.fillStyle=v<.40?'rgb(44,108,140)':v<.45?'rgb(120,160,140)':v<.62?`rgb(${70+Math.floor((v-.45)*150)},${118+Math.floor((v-.45)*100)},72)`:`rgb(${132+Math.floor((v-.62)*80)},${122+Math.floor((v-.62)*60)},92)`;g.fillRect(x,y,4,4)}},{repeat:[5,5]});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(40000,40000),new THREE.MeshBasicMaterial({map:groundTex,color:0xe0e8f0,fog:true}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-380;scene.add(floor);
  // 높은 층운 (비행기와 같은 고도, 멀리)
  for(let i=0;i<26;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:cool,transparent:true,opacity:.35,depthWrite:false,fog:false}));
    sp.position.set((rn()-.5)*7000,rn()*220-20,-1400-rn()*2200);sp.scale.set(1200+rn()*900,260,1);clouds.add(sp)}
  // 태양 광륜
  const glowTex=canvasTex(256,256,(g,w,h)=>{const r=g.createRadialGradient(128,128,0,128,128,128);r.addColorStop(0,'rgba(255,240,200,1)');r.addColorStop(.18,'rgba(255,190,120,.55)');r.addColorStop(1,'rgba(255,140,80,0)');g.fillStyle=r;g.fillRect(0,0,256,256)});
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,opacity:.45}));
  glow.position.copy(sun).multiplyScalar(5500);glow.scale.setScalar(1800);scene.add(glow);

  /* ================= 여객기 ================= */
  const plane=new THREE.Group();scene.add(plane);
  const body=new THREE.MeshPhysicalMaterial({color:0xf3f5f8,metalness:.28,roughness:.32,clearcoat:1,clearcoatRoughness:.18});
  const belly=new THREE.MeshPhysicalMaterial({color:0xaeb6c2,metalness:.5,roughness:.4,clearcoat:.6});
  const blue=new THREE.MeshPhysicalMaterial({color:0x1b3f86,metalness:.3,roughness:.35,clearcoat:1});
  const dark=new THREE.MeshStandardMaterial({color:0x14171d,roughness:.5,metalness:.6});
  const winM=new THREE.MeshBasicMaterial({color:new THREE.Color(1.5,1.12,.62)});
  const glassM=new THREE.MeshPhysicalMaterial({color:0x0a1220,metalness:.9,roughness:.08,clearcoat:1});
  // 동체(선반 회전체): 꼬리(-)에서 기수(+) 방향 y, 이후 -z가 앞으로 가도록 회전
  const prof=[[0.04,-30],[.35,-28.6],[.9,-25.4],[1.7,-20.5],[2.45,-15],[2.9,-9],[3.05,-4],[3.05,16],[2.95,20.5],[2.65,23.6],[2.1,26.2],[1.4,28.2],[.6,29.4],[0,29.9]].map(([r,y])=>new THREE.Vector2(r,y));
  const fus=new THREE.Mesh(new THREE.LatheGeometry(prof,56),body);fus.rotation.x=-Math.PI/2;plane.add(fus);
  // 하부 회색 벨리 (아랫면 절반을 덮는 얇은 쉘)
  const bellyG=new THREE.LatheGeometry(prof.map(p=>new THREE.Vector2(p.x*1.004,p.y)),56,Math.PI*.72,Math.PI*.56);bellyG.rotateX(-Math.PI/2);
  const bm=new THREE.Mesh(bellyG,belly);plane.add(bm);
  // 창문 줄 (양쪽 현창 + 조명 느낌)
  const winG=new THREE.BoxGeometry(.04,.34,.24);
  const wins=new THREE.InstancedMesh(winG,winM,2*62);let wi=0;const dm=new THREE.Object3D();
  for(let k=0;k<62;k++){const z=-17+k*.58;for(const s of[-1,1]){const r=3.07;dm.position.set(s*r*.995,.95,z);dm.rotation.set(0,0,0);dm.updateMatrix();wins.setMatrixAt(wi++,dm.matrix)}}
  plane.add(wins);
  // 조종석 창
  for(const s of[-1,1]){const c=new THREE.Mesh(new THREE.BoxGeometry(.02,.35,.9),glassM);c.position.set(s*2.15,1.0,-26.2);c.rotation.y=-s*.45;plane.add(c)}
  const front=new THREE.Mesh(new THREE.BoxGeometry(1.6,.32,.02),glassM);front.position.set(0,1.1,-27.6);plane.add(front);
  // 도어/장식 띠
  for(const z of[-23,-3,12]){for(const s of[-1,1]){const d=new THREE.Mesh(new THREE.BoxGeometry(.03,1.6,.9),new THREE.MeshStandardMaterial({color:0xdfe2e7,roughness:.6}));d.position.set(s*3.06,.3,z);plane.add(d)}}
  // 황금색 도장 줄무늬
  for(const s2 of[-1,1]){const st=new THREE.Mesh(new THREE.BoxGeometry(.02,.14,40),new THREE.MeshStandardMaterial({color:0xd98a1e,metalness:.4,roughness:.4}));st.position.set(s2*3.065,-.1,-2);plane.add(st);
    const nv=new THREE.Mesh(new THREE.BoxGeometry(.02,.5,40),new THREE.MeshStandardMaterial({color:0x1b3f86,metalness:.4,roughness:.4}));nv.position.set(s2*3.062,-.5,-2);plane.add(nv)}
  // 동체 청색 라인 + 도장
  const band=new THREE.Mesh(new THREE.CylinderGeometry(3.07,3.07,34,48,1,true,0,Math.PI*2),new THREE.MeshPhysicalMaterial({color:0x1b3f86,metalness:.3,roughness:.4,clearcoat:1,transparent:true,opacity:.0}));
  // 날개 (뒤로 젖힌 형태)
  function wingShape(s){
    const sh=new THREE.Shape();
    sh.moveTo(0,-3);sh.lineTo(s*27,10);sh.lineTo(s*27.6,10.2);sh.lineTo(s*27.4,13);sh.lineTo(s*2.8,7.2);sh.lineTo(0,7.4);sh.lineTo(0,-3);
    const g=new THREE.ExtrudeGeometry(sh,{depth:.28,bevelEnabled:true,bevelSize:.08,bevelThickness:.06,bevelSegments:2});
    g.rotateX(Math.PI/2);g.translate(0,.12,0);return g;
  }
  for(const s of[1,-1]){
    const w=new THREE.Mesh(wingShape(s),body);w.position.set(s*2.9,-.9,-3);plane.add(w);
    // 윙렛
    const wl=new THREE.Mesh(new THREE.BoxGeometry(.12,2.4,1.5),body);wl.position.set(s*30.1,1.1,7.6);wl.rotation.set(0,0,-s*.18);plane.add(wl);
    // 엔진
    const eng=new THREE.Group();eng.position.set(s*10.2,-2.5,-1.6);plane.add(eng);
    const nac=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.35,5.2,28,1,true),new THREE.MeshPhysicalMaterial({color:0xe6e9ee,metalness:.5,roughness:.3,clearcoat:1,side:THREE.DoubleSide}));nac.rotation.x=Math.PI/2;eng.add(nac);
    const inl=new THREE.Mesh(new THREE.TorusGeometry(1.46,.14,10,28),new THREE.MeshStandardMaterial({color:0xcfd3d9,metalness:.8,roughness:.25}));inl.position.z=-2.6;eng.add(inl);
    const fan=new THREE.Mesh(new THREE.CircleGeometry(1.34,24),dark);fan.position.z=-2.2;fan.rotation.y=Math.PI;eng.add(fan);
    const exh=new THREE.Mesh(new THREE.ConeGeometry(.7,1.8,18),new THREE.MeshStandardMaterial({color:0x4a4f58,metalness:.9,roughness:.35}));exh.rotation.x=-Math.PI/2;exh.position.z=3.1;eng.add(exh);
    const pyl=new THREE.Mesh(new THREE.BoxGeometry(.5,1.6,4.6),body);pyl.position.set(0,1.5,.2);eng.add(pyl);
    // 비행운
    const ct=new THREE.Mesh(new THREE.CylinderGeometry(.35,2.4,1400,16,1,true),new THREE.MeshBasicMaterial({color:0xfff2e6,transparent:true,opacity:.045,depthWrite:false,side:THREE.DoubleSide,fog:false}));
    ct.rotation.x=Math.PI/2;ct.position.set(s*10.2,-2.5,3.8+700);// 비행운은 사진처럼 생략
    // 수평 안정판
    const st=new THREE.Shape();st.moveTo(0,0);st.lineTo(s*10.5,5.2);st.lineTo(s*10.6,6.3);st.lineTo(s*1.2,5.4);st.lineTo(0,5.6);st.lineTo(0,0);
    const sg=new THREE.ExtrudeGeometry(st,{depth:.18,bevelEnabled:false});sg.rotateX(Math.PI/2);
    const hs=new THREE.Mesh(sg,body);hs.position.set(s*.9,.7,23.4-27);hs.position.z=18.6;plane.add(hs);
  }
  // 수직 꼬리날개
  const fs=new THREE.Shape();fs.moveTo(0,0);fs.lineTo(8.4,8.2);fs.lineTo(10.1,8.2);fs.lineTo(9.2,0);fs.lineTo(0,0);
  const fg=new THREE.ExtrudeGeometry(fs,{depth:.24,bevelEnabled:true,bevelSize:.05,bevelThickness:.04,bevelSegments:2});
  fg.translate(0,0,-.12);fg.rotateY(-Math.PI/2);
  const fin=new THREE.Mesh(fg,blue);fin.position.set(0,2.3,10.5);plane.add(fin);
  fin.rotation.y=0;
  // 항법등
  const lights=[];
  const lamp=(x,y,z,c,i,strobe)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i)}));m.position.set(x,y,z);plane.add(m);
    const pl=new THREE.PointLight(c,0,60,1.6);pl.position.set(x,y,z);plane.add(pl);lights.push({m,pl,strobe,base:i});return m};
  lamp(-29.7,.2,9.6,0xff1a10,5,false);lamp(29.7,.2,9.6,0x20ff40,5,false);
  lamp(-29.8,.4,12.6,0xffffff,12,'s1');lamp(29.8,.4,12.6,0xffffff,12,'s1');lamp(0,6.2,21.5,0xffffff,10,'s2');
  lamp(0,3.15,-4,0xff2010,7,'b');lamp(0,-3.15,-4,0xff2010,7,'b');
  plane.rotation.y=0;

  const world={scene,interacts:[],photos:[],plane,clouds,
    enter(){G.audio.silence(.1);G.audio.set('wind',.38,1.5);G.audio.set('pad',.5,3);G.audio.setPad('calm');G.audio.set('engine',.12,2)},
    exit(){},
    update(dt,t){
      plane.position.y=Math.sin(t*.55)*.35;plane.rotation.z=Math.sin(t*.37)*.014;plane.rotation.x=Math.sin(t*.43)*.007;
      for(const c of clouds.children){if(c.position.y<-100){c.position.z+=90*dt;if(c.position.z>1700)c.position.z-=3400}}
      for(const l of lights){let k=1;
        if(l.strobe==='s1')k=((t*1.15)%1<.07||((t*1.15)%1>.14&&(t*1.15)%1<.21))?1:0;
        if(l.strobe==='s2')k=((t*.85+.3)%1<.08)?1:0;
        if(l.strobe==='b')k=Math.sin(t*2.6)>.55?1:0;
        l.m.visible=k>0;l.pl.intensity=k*(l.strobe?18:8)}
    }
  };
  world.play=async()=>{
    const P=(x,y,z)=>[x,y,z];
    await G.cine([
      // ① 정면 전방에서 다가오는 기체, 해가 뜨는 방향
      {dur:9,top:true,text:'이른 아침, 태평양 상공 3만 5천 피트.\n인천을 떠난 비행은 이제 절반을 넘기고 있었다.',who:'',
        cam:u=>({p:V3(lerp(58,40,u),lerp(30,22,u),lerp(-120,-92,u)),t:V3(0,lerp(7,3,u),lerp(-14,-6,u)),fov:lerp(44,48,u)})},
      // ② 우측 면을 따라 흐르는 트래킹
      {dur:8,top:true,text:'승객 대부분은 아직 잠들어 있었다.\n저마다의 이유로, 저마다의 목적지를 향해.',who:'',
        cam:u=>({p:V3(lerp(58,46,u),lerp(16,22,u),lerp(-44,34,u)),t:V3(0,lerp(-1,0,u),lerp(-12,10,u)),fov:34})},
      // ③ 꼬리 뒤 위에서 앞쪽 일출을 향해
      {dur:8,top:true,text:'사진가 한서준은 십 년 만에 누나를 만나러 가는 중이었다.',who:'',
        cam:u=>({p:V3(lerp(-10,6,u),lerp(15,10.5,u),lerp(62,42,u)),t:V3(lerp(8,2,u),lerp(-1,3,u),-80),fov:lerp(44,52,u)})},
      // ④ 창문으로 파고들기
      {dur:6.5,text:'',
        cam:u=>{const e=u*u*(3-2*u);return {p:V3(lerp(-30,-4.4,e),lerp(5,1.0,e),lerp(-1,-12.7+lerp(0,0,e),e)),t:V3(-3.1,.95,lerp(-13,-12.7,e)),fov:lerp(42,24,e)}},
        onEnd:()=>G.fade(1,.6)}
    ]);
  };
  return world;
}
