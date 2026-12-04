import * as THREE from 'three';
import {G} from './core.js';
import {makePerson,animateIdle,speckTex,canvasTex,photoTexture,rng,V3,clamp,smooth,lerp} from './util.js';

const R=1.65,WALLH=1.45,SY=.6,Z0=-30.2,Z1=10.2,ROW0=-21,DZ=.95,NR=26,SJ=11;
export const rowZ=r=>ROW0+r*DZ;
const seatX=(side,i)=>side*(1.37-.42*i);

function arch(R,sy,y0,za,zb,n=28){
  const pos=[],nor=[],uv=[],idx=[];
  for(let i=0;i<=n;i++){const a=i/n*Math.PI,c=Math.cos(a),s=Math.sin(a);
    for(const z of[za,zb]){pos.push(R*c,y0+R*sy*s,z);nor.push(-c,-s/ sy*.0-s,0);uv.push((z-za)/2,i/n*3)}}
  for(let i=0;i<n;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;
}
function roundedRect(w,h,r){
  const s=new THREE.Shape(),x=-w/2,y=-h/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  const g=new THREE.ShapeGeometry(s,6);const p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+w/2)/w,(p.getY(i)+h/2)/h);return g;
}
function skyWindowTexture(kind='dawn'){
  return canvasTex(256,256,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h);
    if(kind==='dawn'){gr.addColorStop(0,'#0c1838');gr.addColorStop(.35,'#27386a');gr.addColorStop(.52,'#d9774a');gr.addColorStop(.6,'#ffb26a');gr.addColorStop(.62,'#1a2a4a');gr.addColorStop(1,'#0a1428')}
    else{gr.addColorStop(0,'#1a3a66');gr.addColorStop(.4,'#2a6a9a');gr.addColorStop(1,'#07243e')}
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    const r=rng(kind==='dawn'?5:9);
    for(let i=0;i<22;i++){const x=r()*w,y=h*(.52+r()*.4),rr=30+r()*60;const rg=g.createRadialGradient(x,y,0,x,y,rr);
      rg.addColorStop(0,kind==='dawn'?'rgba(255,196,150,.45)':'rgba(200,230,255,.5)');rg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=rg;g.fillRect(0,0,w,h)}
    if(kind==='dawn'){for(let i=0;i<40;i++){g.fillStyle=`rgba(255,255,255,${.3+r()*.6})`;g.fillRect(r()*w,r()*h*.45,1.4,1.4)}}
  },{repeat:[1,1]});
}

export function createCabin(ST){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x04060b);
  scene.fog=new THREE.Fog(0x070b14,12,46);
  const world={scene,interacts:[],photos:[],lights:[],people:[],flicker:0,masks:null,maskT:-1};
  const cx=0;
  // -------- 재질 --------
  const wallMat=new THREE.MeshStandardMaterial({map:speckTex('#d9dce0',8,256,[6,1],0),roughness:.85});
  const ceilMat=new THREE.MeshStandardMaterial({color:0xe6e8ec,roughness:.9,side:THREE.DoubleSide});
  const floorMat=new THREE.MeshStandardMaterial({map:speckTex('#2c3446',22,256,[3,45]),roughness:1});
  const seatMat=new THREE.MeshStandardMaterial({map:speckTex('#24477e',16,128,[2,2]),roughness:.95});
  const headMat=new THREE.MeshStandardMaterial({color:0x9aa6bd,roughness:.95});
  const darkMat=new THREE.MeshStandardMaterial({color:0x22262e,roughness:.7});
  const binMat=new THREE.MeshStandardMaterial({color:0xe9ebef,roughness:.6});
  const metal=new THREE.MeshStandardMaterial({color:0xb9c0c8,roughness:.32,metalness:.85});
  const glow=(c,i=1)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i)});
  const B=(w,h,d,m,x,y,z,parent=scene)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);parent.add(o);return o};
  const Lz=Z1-Z0,Cz=(Z0+Z1)/2;

  // -------- 동체 --------
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(R*2,Lz),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(0,0,Cz);scene.add(floor);
  const aisle=B(.62,.012,Lz,new THREE.MeshStandardMaterial({color:0x1d3a63,roughness:1}),0,.007,Cz);
  for(const s of[-1,1])B(.06,WALLH,Lz,wallMat,s*R,WALLH/2,Cz);
  const ceil=new THREE.Mesh(arch(R,SY,WALLH,Z0,Z1),ceilMat);scene.add(ceil);
  B(R*2,2.6,.1,wallMat,0,1.3,Z0);B(R*2,2.6,.1,wallMat,0,1.3,Z1);
  // 천장 LED, 통로등
  const strip=B(.14,.015,Lz,glow(0xe8f0ff,.5),0,WALLH+SY*R*.985,Cz);
  for(const s of[-1,1])B(.06,.02,Lz,glow(0xaed0ff,.8),s*1.5,1.52,Cz);
  const aisleLights=new THREE.InstancedMesh(new THREE.BoxGeometry(.03,.012,.12),glow(0x66aaff,2.3),NR*2);
  const dm=new THREE.Object3D();
  for(let r=0;r<NR;r++)for(const s of[-1,1]){dm.position.set(s*.3,.02,rowZ(r)+.1);dm.updateMatrix();aisleLights.setMatrixAt(r*2+(s>0?1:0),dm.matrix)}
  scene.add(aisleLights);
  // 오버헤드 빈
  const binGeo=new THREE.BoxGeometry(.56,.34,DZ-.05);
  const bins=new THREE.InstancedMesh(binGeo,binMat,NR*2);
  for(let r=0;r<NR;r++)for(const s of[-1,1]){dm.position.set(s*1.16,1.72,rowZ(r));dm.rotation.z=-s*.1;dm.updateMatrix();bins.setMatrixAt(r*2+(s>0?1:0),dm.matrix)}
  dm.rotation.set(0,0,0);scene.add(bins);
  // -------- 창문 --------
  const winFrameG=roundedRect(.32,.44,.1),winGlassG=roundedRect(.26,.36,.08);
  const winTex=[0,1,2,3,4,5].map(i=>{const t=skyWindowTexture('dawn');t.offset.x=i*.17;t.repeat.set(.9,1);return t});
  const winMats=winTex.map(t=>new THREE.MeshBasicMaterial({map:t,color:new THREE.Color(.9,.9,.9)}));
  const frameMat=new THREE.MeshStandardMaterial({color:0xe3e3e0,roughness:.6});
  const wins=[];
  for(let r=0;r<NR;r++)for(const s of[-1,1]){
    const f=new THREE.Mesh(winFrameG,frameMat),gl=new THREE.Mesh(winGlassG,winMats[(r*2+(s>0?1:0))%6]);
    for(const m of[f,gl]){m.rotation.y=s>0?-Math.PI/2:Math.PI/2;m.position.set(s*(R-.025),1.18,rowZ(r)-.02)}
    gl.position.x=s*(R-.03);scene.add(f,gl);wins.push(gl);
  }
  // 하이라이트: 일출 빛줄기 (우측 창)
  const sunLight=new THREE.DirectionalLight(0xffb27a,.3);sunLight.position.set(6,2.2,-3);sunLight.target.position.set(-2,.5,0);scene.add(sunLight,sunLight.target);
  scene.add(new THREE.HemisphereLight(0x7088c0,0x14161e,.22));
  scene.add(new THREE.AmbientLight(0x6070a0,.16));
  for(let z=Z0+4;z<Z1;z+=5){const p=new THREE.PointLight(0xffe3b8,2.6,8,1.8);p.position.set(0,2.15,z);scene.add(p);world.lights.push(p)}

  // -------- 좌석 --------
  const parts={
    cushion:{g:new THREE.BoxGeometry(.4,.11,.46),m:seatMat,p:[0,.42,0]},
    back:{g:new THREE.BoxGeometry(.4,.62,.1),m:seatMat,p:[0,.82,.23],rx:.09},
    head:{g:new THREE.BoxGeometry(.28,.2,.09),m:headMat,p:[0,1.24,.25],rx:.09},
    base:{g:new THREE.BoxGeometry(.34,.28,.38),m:darkMat,p:[0,.18,0]},
  };
  const count=NR*6;const inst={};
  for(const k in parts)inst[k]=new THREE.InstancedMesh(parts[k].g,parts[k].m,count);
  let n=0;
  for(let r=0;r<NR;r++)for(const s of[-1,1])for(let i=0;i<3;i++){
    for(const k in parts){const P=parts[k];dm.position.set(seatX(s,i)+P.p[0],P.p[1],rowZ(r)+P.p[2]);dm.rotation.set(P.rx||0,0,0);dm.updateMatrix();inst[k].setMatrixAt(n,dm.matrix)}
    n++;
  }
  dm.rotation.set(0,0,0);for(const k in inst)scene.add(inst[k]);

  // -------- 승객 --------
  const rn=rng(21);
  const skins=[0xe3b896,0xd9a97f,0xc89570,0xf0c8a8],shirts=[0x4a5d7a,0x7a4a5a,0x56705e,0x8a7a5a,0x5a4a7a,0x2e3a4e,0xa86a5a],hairs=[0x16110d,0x2a1c12,0x0d0d0d,0x3a2a1e];
  const special=new Set([`${SJ},-1,0`,`${SJ},-1,1`,`6,1,0`,`6,1,1`,`16,-1,0`,`19,1,2`]);
  const peopleG=new THREE.Group();scene.add(peopleG);
  const seatPerson=(r,s,i,opts={},mode='sleep')=>{
    const p=makePerson({skin:skins[Math.floor(rn()*4)],shirt:shirts[Math.floor(rn()*7)],hair:hairs[Math.floor(rn()*4)],hairStyle:rn()>.7?'long':'short',scale:.97+rn()*.08,detail:'lo',...opts});
    p.rotation.y=Math.PI;p.position.set(seatX(s,i),0,rowZ(r)+.1);p.userData.setMode(mode);
    peopleG.add(p);world.people.push(p);return p;
  };
  for(let r=0;r<NR;r++)for(const s of[-1,1])for(let i=0;i<3;i++){
    if(special.has(`${r},${s},${i}`))continue;
    if(rn()<.58)seatPerson(r,s,i,{},rn()<.7?'sleep':'sit');
  }
  // 이야기 속 인물
  const sj=seatX(-1,0);
  const grandma=seatPerson(SJ,-1,1,{detail:'hi',skin:0xe2b896,shirt:0xb06a7a,hair:0xd8d8d8,hairStyle:'gray',scale:.93},'sit');grandma.userData.head.rotation.y=-.5;
  const newA=seatPerson(6,1,0,{detail:'hi',shirt:0xe8e0d0,hair:0x1a1410},'sit'),newB=seatPerson(6,1,1,{detail:'hi',shirt:0xd6879a,hairStyle:'long',hair:0x2a1a12},'sit');
  newA.userData.head.rotation.y=.4;newB.userData.head.rotation.y=-.4;
  const jisu=seatPerson(16,-1,0,{detail:'hi',shirt:0x7ab0a0,hairStyle:'long',hair:0x2a1a12,scale:.95},'sit');jisu.userData.head.rotation.x=.4;
  const nam=seatPerson(19,1,2,{detail:'hi',shirt:0xcfd4da,hair:0x1a1a1a,scale:1.02},'sit');
  // 승무원
  const crew=makePerson({detail:'hi',shirt:0x1c2f5a,pants:0x1c2f5a,hairStyle:'long',hair:0x1a1410,skin:0xe6bd9e});crew.position.set(-.15,0,-26.5);scene.add(crew);
  // 갤리
  B(.8,1.1,2.2,metal,-1.2,.55,-26.4);B(.8,1.1,2.2,metal,1.2,.55,-26.4);B(.6,.04,2.2,darkMat,-1.2,1.12,-26.4);B(.6,.04,2.2,darkMat,1.2,1.12,-26.4);
  B(.45,.9,.8,metal,.55,.5,-25.3);for(let i=0;i<4;i++)B(.07,.09,.07,new THREE.MeshStandardMaterial({color:[0xd04a3a,0xf0f0f0,0x3a7ad0,0xf0d040][i]}),.42+i*.07,1.0,-25.3);
  B(.3,.45,.3,darkMat,-1.15,1.37,-26.8);B(.08,.08,.02,glow(0x66ff88,2),-1.15,1.5,-26.64);
  const cockpit=B(1.1,2.05,.08,new THREE.MeshStandardMaterial({color:0x3a3f48,roughness:.5,metalness:.4}),0,1.02,Z0+.1);
  B(.08,.12,.02,glow(0xff3a2a,2),.4,1.1,Z0+.16);
  B(.6,.01,.01,glow(0xffffff,.6),0,2.25,Z0+.2);
  // 편지/사진 (서준의 좌석 앞 테이블)
  const photo=new THREE.Mesh(new THREE.PlaneGeometry(.14,.14),new THREE.MeshBasicMaterial({map:photoTexture()}));
  photo.position.set(sj+.35,.9,rowZ(SJ)-.4);photo.rotation.set(-1.0,.3,0);photo.visible=false;scene.add(photo);world.photo=photo;
  // 후미: 화장실 문, 화물 해치
  for(const s of[-1,1])B(.78,2.0,.06,new THREE.MeshStandardMaterial({color:0xcfd2d8,roughness:.5}),s*1.0,1.0,Z1-.1);
  B(.4,.1,.02,glow(0x9ad0ff,1.2),0,2.0,Z1-.12);
  const hatchTex=canvasTex(128,128,(g,w,h)=>{g.fillStyle='#d8b020';g.fillRect(0,0,w,h);g.fillStyle='#111';for(let i=-h;i<w+h;i+=32){g.beginPath();g.moveTo(i,0);g.lineTo(i+16,0);g.lineTo(i+16-h,h);g.lineTo(i-h,h);g.fill()}});
  const hatch=B(.95,.03,.95,new THREE.MeshStandardMaterial({map:hatchTex,roughness:.6}),0,.03,6.4);
  // 산소 마스크 (비상 시 떨어짐)
  const maskG=new THREE.InstancedMesh(new THREE.SphereGeometry(.07,10,8),new THREE.MeshStandardMaterial({color:0xe8c43a,roughness:.5}),NR*2);
  maskG.count=0;scene.add(maskG);world.masks=maskG;
  // 연구원의 케이스
  const caseObj=new THREE.Group();
  const cb=B(.5,.14,.34,new THREE.MeshStandardMaterial({color:0x9aa1ab,roughness:.35,metalness:.9}),0,.07,0,caseObj);
  B(.12,.07,.005,glow(0xff4a3a,1.4),.12,.12,.172,caseObj);
  caseObj.position.set(seatX(1,2)+.05,0,rowZ(19)-.5);caseObj.rotation.y=.4;scene.add(caseObj);

  // -------- 상호작용 --------
  const C=ST.cabin;
  const at=(p,dy=1.2)=>V3(p.position.x,dy,p.position.z);
  const ask=(label,pos,use,when,r=2.2)=>world.interacts.push({label,pos,use,when,r,cone:.78});
  ask('김순자 할머니와 이야기한다',()=>at(grandma,1.25),async()=>{
    await G.talk('김순자 할머니',[
      '어머, 카메라 든 청년이네. 우리 아들도 사진을 참 좋아했는데.',
      '십 년 만에 만나러 가는 길이에요. 섬에서 의사로 일한다는데, 연락이 편지로만 오더라고. 요즘 세상에 말이야.',
      {who:'한서준',text:'저도 비슷합니다. 십 년 만에 누나를 만나러 가요. 엽서 한 장 들고요.'},
      '그럼 우리 둘 다 늦지 않게 도착해야겠네. 자, 이거 받아요. 긴 비행엔 사탕이 제일이지.',
    ]);
    G.audio.sfx('pickup');G.toast('🍬 할머니의 사탕을 받았다');C.grandma=true;ST.items.candy=true;C.grandmaPhoto=true;ST.refreshObj();
  },()=>!C.grandma);
  ask('김순자 할머니 (사진을 찍어 달라고 했다)',()=>at(grandma,1.25),()=>G.talk('김순자 할머니',['예쁘게 나오게 찍어 줘요. 아들한테 자랑해야 하니까. 호호.']),()=>C.grandma&&!C.grandmaShot);
  ask('승무원 이정은에게서 차를 받는다',()=>at(crew,1.3),async()=>{
    await G.talk('이정은 승무원',[
      '따뜻한 차 드릴까요? 오늘은 기류가 좋아서 다행이에요.',
      '…다만 기장님이 오늘 좀 이상하세요. 이륙 전부터 손을 계속 떨고 계시고, 약 드시는 걸 두 번이나 놓치셨다고 들었어요.',
      '아, 승객분께 드릴 말씀은 아니네요. 편안한 비행 되세요.']);
    G.audio.sfx('pickup');G.toast('☕ 따뜻한 차를 받았다');C.tea=true;ST.refreshObj();
  },()=>!C.tea,3);
  ask('남 박사에게 말을 건다',()=>at(nam,1.25),async()=>{
    await G.talk('남도겸 박사',[
      '(주변을 살피며) 사진 찍으시는 건 좋은데, 제 쪽은 피해 주세요.',
      '…한서준. 가방 이름표를 봤습니다. 혹시 한서윤 박사님과 관계가 있으세요?',
      {who:'한서준',text:'제 누나입니다. 연락이 끊긴 지 십 년이에요. 누나를… 아세요?'},
      '서윤 박사님은 살아 계십니다. 적어도 한 달 전까지는요. 저는 이 케이스를 그분께 전해야 합니다.']);
    const i=await G.choose('한서준','어떻게 물어볼까?',['케이스 안에 뭐가 들어 있나요?','누나는 거기서 무슨 일을 하고 있죠?','알겠습니다. 방해하지 않겠습니다.']);
    if(i===0)await G.talk('남도겸 박사',['…섬에 도착하면 설명드리죠. 부탁입니다. 지금은 아무것에도 손대지 마세요.','(손끝이 하얗게 질려 있다)']);
    if(i===1)await G.talk('남도겸 박사',['백신을 만들었습니다. 그리고… 그 백신이 가장 위험한 일을 하게 될 거라는 것도 알았죠.','더는 말씀드릴 수 없어요.']);
    if(i===2)await G.talk('남도겸 박사',['…고맙습니다. 정말로요.']);
    C.nam=true;C.caseClue=true;ST.refreshObj();
  },()=>!C.nam,2.4);
  ask('신혼부부와 이야기한다',()=>at(newB,1.25),async()=>{
    await G.talk('신혼부부',['신혼여행이에요! 이 섬이 사진으로 보던 거랑 똑같으면 좋겠다.','사진 작가세요? 저희 한 장만 찍어 주실래요?']);
    C.newlyweds=true;ST.refreshObj();
  },()=>!C.newlyweds,2.4);
  ask('지수와 이야기한다',()=>at(jisu,1.15),async()=>{
    await G.talk('지수',['(헤드폰을 내리며) 처음 해외 가는 거예요. 무서운데 설레요.','스케치북에 비행기 창밖을 그리고 있었어요. 보여 드릴까요? …아직 부끄러워서 안 되겠다.']);
    C.jisu=true;ST.refreshObj();
  },()=>!C.jisu,2.4);

  world.photos.push(
    {id:'sunrise',title:'새벽의 구름 바다',pos:V3(-R+.1,1.18,rowZ(SJ)),maxDist:3.4,tol:1.6,onShot:()=>{C.sunrise=true;G.audio.sfx('clue');G.toast('📷 구름 위로 해가 오른다.\n누나에게도 보여 주고 싶다.');ST.refreshObj()}},
    {id:'grandma',title:'활짝 웃는 김순자 할머니',pos:()=>at(grandma,1.25),maxDist:3.2,tol:.9,when:()=>C.grandma,onShot:()=>{C.grandmaShot=true;G.audio.sfx('clue');G.toast('📷 할머니가 환하게 웃었다');ST.refreshObj()}},
    {id:'newly',title:'신혼부부의 첫 비행',pos:()=>at(newB,1.25),maxDist:3.6,tol:1.1,onShot:()=>{C.newlyShot=true;G.audio.sfx('clue');G.toast('📷 두 사람이 손을 꼭 잡고 있다');ST.refreshObj()}},
    {id:'case',title:'KAMP-7 봉인 케이스',pos:()=>caseObj.position.clone().setY(.2),maxDist:3,tol:.8,onShot:()=>{C.caseShot=true;G.audio.sfx('clue');G.toast('📷 케이스에 붉은 라벨: KAMP-7\n(어디선가 본 적 있는 글씨체다)');ST.refreshObj()}},
    {id:'hatch',title:'화물칸 해치',pos:V3(0,.1,6.4),maxDist:5.5,tol:1,onShot:()=>{C.hatchShot=true;G.audio.sfx('clue');G.toast('📷 발밑에서 낮은 진동이 올라온다.\n기분 탓일까?');ST.refreshObj()}},
  );

  // 시작 위치
  world.spawn=()=>{G.pos.set(-.22,0,rowZ(SJ)+.1);G.yaw=Math.PI/2;G.pitch=0};
  const SPAWN_EYE=V3(sj+.08,1.14,rowZ(SJ)+.12);
  world.seatEye=SPAWN_EYE;world.rowZ=rowZ;world.SJ=SJ;world.sj=sj;world.R=R;world.grandma=grandma;world.windows=wins;world.winMats=winMats;world.crew=crew;

  const constrain=(p,old)=>{
    p.x=clamp(p.x,-.27,.27);p.z=clamp(p.z,Z0+.8,Z1-.7);p.y=0;
  };
  world.enter=()=>{
    G.audio.set('engine',.55,1);G.audio.set('wind',.05,1);G.audio.set('ocean',0,1);G.audio.set('pad',.22,3);G.audio.setPad('calm');
    scene.fog.color.set(0x070b14);
  };
  world.update=(dt,t)=>{
    if(G.mode==='play'){G.stepKind='floor';G.walk(dt,{speed:2.7,constrain})}
    // 승객 호흡 (가까운 사람만)
    for(const p of world.people){const dz=Math.abs(p.position.z-G.pos.z);if(dz<10)animateIdle(p,t)}
    animateIdle(crew,t);
    // 창밖 구름이 천천히 흘러간다
    for(const tx of winTex)tx.offset.x+=dt*.012*(ST.crisis?18:1);
    // 비상 시 연출
    if(world.flicker>0){world.lights.forEach((l,i)=>{l.intensity=2.6*(Math.sin(t*37+i*5)>-.1+world.flicker*.9?1:.04)});strip.material.color.setScalar(Math.sin(t*41)>.3-world.flicker?.55:.06)}
    else world.lights.forEach(l=>l.intensity=2.6);
    if(world.maskT>=0){world.maskT+=dt;updateMasks(world.maskT,t)}
    // 해치 진동
    hatch.position.y=.03+Math.sin(t*50)*.002*(ST.crisis?4:1);
  };
  function updateMasks(mt,t){
    const m=world.masks;let i=0;
    for(let r=0;r<NR;r++)for(const s of[-1,1]){
      const k=clamp((mt-(r*.03))*1.6,0,1);const y=lerp(2.1,1.45,smooth(k))+Math.sin(t*3+r)*.02*k;
      dm.position.set(s*.75+Math.sin(t*2+r)*.03,y,rowZ(r)+.05);dm.scale.setScalar(1);dm.updateMatrix();m.setMatrixAt(i++,dm.matrix);
    }
    m.count=i;m.instanceMatrix.needsUpdate=true;
  }
  world.makeWindowsOcean=()=>{
    const ot=skyWindowTexture('ocean');ot.repeat.set(.9,1);
    winMats.forEach(m=>{m.map=ot;m.needsUpdate=true});winTex.length=0;winTex.push(ot);
  };
  world.startMasks=()=>{world.maskT=0};
  return world;
}
