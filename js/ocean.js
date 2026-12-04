import * as THREE from 'three';
import {Sky} from 'three/addons/objects/Sky.js';

const WAVES=[[1,.2,.55,.16],[.6,.8,.36,.27],[-.4,.9,.2,.48],[.9,-.5,.11,.9],[.2,-1,.05,1.7]];
export const waveH=(x,z,t,amp=1)=>{
  let h=0;
  for(const [dx,dz,a,k] of WAVES){const l=Math.hypot(dx,dz);h+=a*amp*Math.sin(k*((dx*x+dz*z)/l)+Math.sqrt(9.8*k)*t)}
  return h;
};

export function createOcean({amp=1,size=3000,seg=240,deep=[.02,.07,.11],shallow=[.05,.22,.27],fogCol=[.62,.5,.45],fog=.0011,sunDir=new THREE.Vector3(.2,.1,-1).normalize(),sunCol=[1.6,.9,.55],skyA=[.12,.2,.38],skyB=[.9,.55,.4]}={}){
  const g=new THREE.PlaneGeometry(size,size,seg,seg);g.rotateX(-Math.PI/2);
  const mat=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uAmp:{value:amp},
      uW:{value:WAVES.map(w=>{const l=Math.hypot(w[0],w[1]);return new THREE.Vector4(w[0]/l,w[1]/l,w[2],w[3])})},
      uSunDir:{value:sunDir.clone()},uSunCol:{value:new THREE.Vector3(...sunCol)},
      uDeep:{value:new THREE.Vector3(...deep)},uShallow:{value:new THREE.Vector3(...shallow)},
      uSkyA:{value:new THREE.Vector3(...skyA)},uSkyB:{value:new THREE.Vector3(...skyB)},
      uFogCol:{value:new THREE.Vector3(...fogCol)},uFog:{value:fog}},
    vertexShader:`uniform float uTime,uAmp;uniform vec4 uW[5];varying vec3 vW;varying vec3 vN;varying float vH;
      void main(){vec4 wp=modelMatrix*vec4(position,1.);float h=0.,dx=0.,dz=0.;
        for(int i=0;i<5;i++){float k=uW[i].w;float ph=k*dot(uW[i].xy,wp.xz)+sqrt(9.8*k)*uTime;float a=uW[i].z*uAmp;h+=a*sin(ph);float c=a*k*cos(ph);dx+=c*uW[i].x;dz+=c*uW[i].y;}
        wp.y+=h;vW=wp.xyz;vN=normalize(vec3(-dx,1.,-dz));vH=h;gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader:`uniform float uTime,uAmp,uFog;uniform vec3 uSunDir,uSunCol,uDeep,uShallow,uSkyA,uSkyB,uFogCol;varying vec3 vW;varying vec3 vN;varying float vH;
      void main(){vec3 V=normalize(cameraPosition-vW);vec3 N=normalize(vN);
        N=normalize(N+vec3(sin(vW.x*1.7+uTime*1.3)+sin(vW.z*3.1-uTime),0.,cos(vW.z*1.9+uTime*1.1)+cos(vW.x*2.7+uTime*.7))*.022);
        float nv=max(dot(N,V),0.);float fres=pow(1.-nv,4.)*.92+.03;
        vec3 R=reflect(-V,N);R.y=abs(R.y);
        vec3 sky=mix(uSkyB,uSkyA,clamp(pow(R.y,.55)*1.5,0.,1.));
        float sd=max(dot(R,uSunDir),0.);float sun=pow(sd,500.)*9.+pow(sd,28.)*.45;
        vec3 body=mix(uDeep,uShallow,clamp(vH/(uAmp*.8+.001)*.5+.45,0.,1.)*pow(nv,1.5));
        vec3 col=mix(body,sky,fres)+uSunCol*sun;
        float foam=smoothstep(.62,1.,vH/(uAmp*.85+.001));col=mix(col,vec3(.85,.88,.9),foam*.28);
        float d=length(cameraPosition-vW);float f=1.-exp(-d*uFog);f=pow(f,1.2);col=mix(col,uFogCol,f);
        gl_FragColor=vec4(col,1.);}`
  });
  const m=new THREE.Mesh(g,mat);m.frustumCulled=false;
  m.userData.update=(t,camPos)=>{mat.uniforms.uTime.value=t;
    if(camPos){m.position.x=Math.round(camPos.x/12)*12;m.position.z=Math.round(camPos.z/12)*12}};
  return m;
}

export function createSky({elev=4,az=180,turbidity=6,rayleigh=2.2,mie=.006,mieG=.82,exposure=.5}={}){
  const sky=new Sky();sky.scale.setScalar(8000);
  sky.material.fragmentShader=sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );','gl_FragColor = vec4( texColor * 0.3, 1.0 );');
  const u=sky.material.uniforms;u.turbidity.value=turbidity;u.rayleigh.value=rayleigh;u.mieCoefficient.value=mie;u.mieDirectionalG.value=mieG;
  const sun=new THREE.Vector3();
  sky.userData.setSun=(e,a)=>{
    const phi=THREE.MathUtils.degToRad(90-e),theta=THREE.MathUtils.degToRad(a);
    sun.setFromSphericalCoords(1,phi,theta);u.sunPosition.value.copy(sun);sky.userData.sun=sun;return sun};
  sky.userData.setSun(elev,az);
  return sky;
}

// 크고 부드러운 구름 스프라이트
export function cloudTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  for(let i=0;i<26;i++){const x=70+Math.random()*116,y=90+Math.random()*80,r=40+Math.random()*50;
    const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.34)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,256,256)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
export function addClouds(scene,{count=26,y=[120,260],range=1800,tint=0xffe0c8,opacity=.85}={}){
  const tex=cloudTexture(),g=new THREE.Group();
  for(let i=0;i<count;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:tint,transparent:true,opacity:opacity*(.5+Math.random()*.5),depthWrite:false,fog:false}));
    const a=Math.random()*Math.PI*2,r=300+Math.random()*range;
    sp.position.set(Math.cos(a)*r,y[0]+Math.random()*(y[1]-y[0]),Math.sin(a)*r);sp.scale.set(300+Math.random()*400,90+Math.random()*80,1);g.add(sp);
  }
  scene.add(g);return g;
}
