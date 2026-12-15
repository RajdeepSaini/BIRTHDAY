import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GOLDEN_BROWN as GB } from "../config";
import { sunDirection, waveHeight } from "./ocean";

const A = GB.act2;
const B = A.boat;
const P = A.colors;

const rnd = `float sq(float x){return x*x;}
  float h(float x){return fract(sin(x*43.73)*4375.17);}
  float nz(vec2 p){float i=floor(p.x)+floor(p.y)*127.; vec2 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+1.),f.x),mix(h(i+127.),h(i+128.),f.x),f.y);}`;

function finish(base: string, high: string, mode: number, side: T.Side = T.FrontSide) {
  return new T.ShaderMaterial({
    side, uniforms: {
      base: { value: new T.Color(base) }, high: { value: new T.Color(high) },
      wine: { value: new T.Color(GB.palette.wine) }, gilt: { value: new T.Color(P.bronze) },
      dark: { value: new T.Color(P.grain) }, sun: { value: sunDirection }, mode: { value: mode },
      strakes: { value: B.strakes },
    },
    vertexShader: `varying vec2 vUv; varying vec3 n,p,vP;
      void main(){vUv=uv; p=position; n=mat3(modelMatrix)*normal;
      vec4 world=modelMatrix*vec4(position,1.); vP=world.xyz; gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader: `varying vec2 vUv; varying vec3 n,p,vP;
      uniform vec3 base,high,wine,gilt,dark,sun; uniform float mode,strakes;
      ${rnd}
      void main(){
        vec3 N=normalize(gl_FrontFacing?n:-n), view=normalize(cameraPosition-vP);
        float light=smoothstep(-.40,.79,dot(N,sun));
        float rim=pow(max(0.,1.-abs(dot(view,N))),3.)*smoothstep(-.55,.64,dot(N,sun));
        vec3 c=mix(base*.72,high,light*.56+.15);
        if(mode<2.5){
          vec2 uv=vUv;
          vec2 board=mode<.5?vec2(uv.x*8.,uv.y*strakes):mode<1.5?vec2(uv.y*7.,uv.x*12.):vec2(uv.y*4.,uv.x*9.);
          float row=floor(board.y), longitudinal=board.x+h(row+2.)*.74;
          float timber=h(row*63.1+floor(longitudinal)*9.2);
          vec2 wood=vec2(board.x*6.,board.y*19.+sin(board.x*2.3+row)*.96);
          float knot=exp(-sq((fract(longitudinal)-.36)*7.)-sq((fract(board.y)-.61)*5.8))*h(row+9.);
          float grain=nz(wood+vec2(knot*4.,knot*6.))*.64+nz(wood*vec2(.7,3.5))*.36;
          c*=.81+grain*.25+timber*.21;
          float edge=min(fract(board.y),1.-fract(board.y));
          float lengthwise=smoothstep(.014,.052,edge);
          float cross=smoothstep(.01,.029,abs(fract(longitudinal)-.5));
          float seam=1.-lengthwise*mix(.68,1.,cross);
          c=mix(c,dark,seam*.65);
          c+=gilt*exp(-sq((edge-.065)*30.))*.055;
          if(mode<.5){
            c=mix(c,dark,(1.-smoothstep(-.52,.27,p.y))*.64);
            float belt=smoothstep(.832,.846,uv.y)*(1.-smoothstep(.942,.953,uv.y));
            c=mix(c,wine*(.64+light*.53+grain*.18),belt);
            float inlay=exp(-sq((uv.y-.835)*180.))+exp(-sq((uv.y-.947)*208.));
            c=mix(c,gilt*(.63+light*.64),clamp(inlay*.84,0.,1.));
          }
        }
        float metal=pow(max(0.,dot(N,normalize(view+sun))),28.);
        c+=gilt*(rim*.32+metal*(mode>2.5?.30:.10));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// The stem rakes forward above the water; the fuller aft sections carry the deck.
function sheer(s: number): number { return B.sheer+B.bowRise*s**6+B.sternRise*(1-s)**5; }
function beam(s: number): number {
  return B.halfBeam * Math.max(.024, Math.sin(Math.PI*s)**.69) * (1.12-.21*s);
}
function along(s: number, v: number): number {
  return (s-.5)*B.length+B.rake*v*v*(s**10-.50*(1-s)**11);
}
function section(s: number, side: number, v: number): T.Vector3 {
  const keel=B.keel+.44*s**6+.28*(1-s)**6;
  const width=beam(s)*Math.sin(.5*Math.PI*(.014+.986*v))**.71*(1+.12*Math.sin(v*Math.PI));
  return new T.Vector3(side*width, keel+(sheer(s)-keel)*v, along(s,v));
}

function surface(nx: number, ny: number, point: (u: number, v: number) => T.Vector3, flip = false) {
  const vertices: number[] = [], uvs: number[] = [], index: number[] = [];
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const u=i/nx,v=j/ny, p=point(u,v);
    vertices.push(p.x,p.y,p.z); uvs.push(u,v);
    if(i<nx&&j<ny){ const d=j*(nx+1)+i; const c=d+nx+1;
      if(flip) index.push(d,c,d+1,c,c+1,d+1); else index.push(d,d+1,c,c,d+1,c+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

function beamBetween(a: T.Vector3,b: T.Vector3,r1: number,r2=r1) {
  const d=b.clone().sub(a);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
  return new T.CylinderGeometry(r2,r1,d.length(),8).applyQuaternion(q).translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
}

function pipe(points: T.Vector3[], r: number, n=20) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points),n,r,6,false);
}

function batch(group: T.Group, parts: T.BufferGeometry[], material: T.Material) {
  const merged = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  const mesh = new T.Mesh(merged,material);
  group.add(mesh);
  return mesh;
}

function cloth(pennant: boolean) {
  const uniforms = {
    time:{ value:0 }, wind:{ value:1 }, sun:{ value:sunDirection }, belly:{ value:B.sailBelly }, panels:{ value:B.sailPanels },
    flax:{ value:new T.Color(pennant?GB.palette.wine:P.canvas) }, shade:{ value:new T.Color(pennant?GB.palette.maroon:P.canvasShadow) },
    ivory:{ value:new T.Color(GB.palette.sunCore) }, gold:{ value:new T.Color(P.bronze) },
    wine:{ value:new T.Color(GB.palette.wine) }, flag:{ value:pennant?1:0 },
  };
  return new T.ShaderMaterial({
    uniforms, side:T.DoubleSide,
    vertexShader: `uniform float time,wind,belly,flag;
      varying vec2 vUv; varying vec3 n,vP;
      float billow(vec2 uv){
        float b=sin(3.14159*uv.x)*sin(1.65*(1.-uv.y));
        float flutter=sin(9.8*uv.x+3.*uv.y-time*2.3)*(.15+.18*(1.-uv.y));
        return max(.08,b)*(belly*(.73+wind*.20)+flutter*wind)+sin(12.6*uv.x-time*3.4)*.043*wind*pow(1.-uv.y,2.);
      }
      void main(){
        vUv=uv; vec3 p=position; vec3 N=normal;
        if(flag>.5){
          float a=sin(uv.x*7.2-time*5.3), b=cos(uv.x*8.8-time*4.6);
          p.y+=(b*.19+a*.07)*uv.x*wind; p.z+=a*.20*uv.x*wind;
        }else{
          p.z+=billow(uv);
          float dx=(billow(uv+vec2(.004,0.))-billow(uv-vec2(.004,0.)))*24.;
          float dy=(billow(uv+vec2(0.,.004))-billow(uv-vec2(0.,.004)))*37.;
          N=normalize(vec3(-dx,-dy,1.));
        }
        n=mat3(modelMatrix)*N; vec4 world=modelMatrix*vec4(p,1.); vP=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `uniform vec3 flax,shade,ivory,gold,wine,sun; uniform float panels,flag;
      varying vec2 vUv; varying vec3 n,vP;
      ${rnd}
      void main(){
        vec3 N=normalize(gl_FrontFacing?n:-n), view=normalize(cameraPosition-vP);
        float lit=dot(N,sun);
        float transmitted=smoothstep(.03,.96,-lit);
        float nap=nz(vUv*vec2(134.,92.));
        float weave=nz(vUv*vec2(24.,130.));
        float fold=sin(vUv.x*28.5+vUv.y*5.);
        vec3 c=mix(shade,flax,smoothstep(-.52,.80,lit+transmitted*.81+fold*.085));
        c=mix(c,ivory,transmitted*(.23+nap*.16)*(1.-flag*.94));
        c*=.91+.11*nap+.08*weave;
        float across=fract(vUv.x*panels);
        float line=1.-smoothstep(.009,.027,min(across,1.-across));
        float running=smoothstep(.38,.55,fract(vUv.y*152.));
        float borders=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));
        c=mix(c,shade,line*(.36+.19*running));
        c=mix(c,gold,(1.-smoothstep(.006,.015,abs(borders-.023)))*(.45+.2*running));
        float hem=1.-smoothstep(.006,.012,abs(vUv.y-.052));
        c=mix(c,wine*(.59+lit*.23),hem*.64*(1.-flag));
        float rim=pow(max(0.,1.-abs(dot(N,view))),4.);
        c+=ivory*(rim*.19+transmitted*.08)*(1.-flag*.74);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createShip(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const gold=finish(P.bronze,GB.palette.lightWarm,3);
  const spars=finish(P.cedar,P.timber,2);
  const wine=finish(GB.palette.maroon,GB.palette.wine,3);
  const rope=finish(P.rope,GB.palette.sunGlow,3);
  const hull=finish(P.cedar,P.timber,0,T.DoubleSide);
  const deck=finish(P.cedar,P.timber,1,T.DoubleSide);
  const sail=cloth(false), flag=cloth(true);

  const jobs: (() => void)[] = [
    () => {
      batch(group,[-1,1].map(side => surface(B.stations,24,(u,v)=>section(u,side,v),side===1)),hull);
      group.add(new T.Mesh(surface(22,B.stations,(u,v)=>{
        const x=(2*u-1)*beam(v);
        return new T.Vector3(x,sheer(v)+.038*(1-(2*u-1)**2),along(v,1));
      },true),deck));
    },
    () => {
      const ribs:T.BufferGeometry[]=[], caps:T.BufferGeometry[]=[], posts:T.BufferGeometry[]=[];
      for(const side of [-1,1]){
        const path:T.Vector3[]=[], rail:T.Vector3[]=[], trim:T.Vector3[]=[];
        for(let i=0;i<=24;i++){
          const u=i/24, p=section(u,side,1), tip=.51+.49*Math.sin(Math.PI*u)**.24;
          path.push(p.clone()); rail.push(p.clone().setY(p.y+B.railHeight*tip));
          trim.push(section(u,side,.764));
        }
        ribs.push(pipe(path,B.railRadius*1.44,48),pipe(rail,B.railRadius,48));
        caps.push(pipe(rail.map(p=>p.clone().setY(p.y+.038)),B.railRadius*.31,48),pipe(trim,.021,48));
        for(let i=0;i<B.posts;i++){
          const u=.028+.944*i/(B.posts-1), p=section(u,side,1), top=p.clone().setY(p.y+B.railHeight*(.51+.49*Math.sin(Math.PI*u)**.24));
          posts.push(beamBetween(p,top,.044,.034));
        }
      }
      const stem=new T.Vector3(0,sheer(1),along(1,1));
      ribs.push(beamBetween(stem,new T.Vector3(0,stem.y+.31,stem.z+B.bowsprit),.10,.035));
      caps.push(beamBetween(stem.clone().setZ(stem.z+B.bowsprit*.85).setY(stem.y+.265),new T.Vector3(0,stem.y+.31,stem.z+B.bowsprit),.042,.037));
      batch(group,ribs,wine); batch(group,caps,gold); batch(group,posts,spars);
    },
    () => {
      const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
      const Y=B.yardY, half=B.yardSpan/2, mh=B.mastY;
      batch(group,[beamBetween(v(0,B.sheer,0),v(0,mh,0),B.mastRadius,B.mastRadius*.44),
        beamBetween(v(-half,Y+.07,.064),v(0,Y,0),.032,.092),beamBetween(v(0,Y,0),v(half,Y+.07,.064),.092,.032),
        new T.CylinderGeometry(B.mastRadius*1.55,B.mastRadius*1.72,.25,12).translate(0,B.sheer+.13,0),
      ],spars);
      batch(group,[new T.SphereGeometry(.098,12,8).translate(0,mh+.025,0),
        ...[Y-.17,Y+.21,1.39].map(y=>new T.CylinderGeometry(B.mastRadius*1.10,B.mastRadius*1.08,.071,14).translate(0,y,0)),
      ],gold);
      group.add(new T.Mesh(surface(48,28,(u,w)=>{
        const width=B.sailFoot+(B.sailTop-B.sailFoot)*w;
        const t=u-.5;
        return v(t*width+.11*(1-w),Y-(1-w)*B.sailHeight + .064*t*t+.22*(1-w)**9*Math.cos(t*Math.PI), .16+.063*t*t);
      }),sail));
      group.add(new T.Mesh(surface(24,8,(u,w)=>v(.075+u*B.pennantLength,mh-.10+(w-.5)*B.pennantHeight*(1-u*.94),.025)),flag));
    },
    () => {
      const ropes:T.BufferGeometry[]=[];
      const tie=(a:T.Vector3,b:T.Vector3,r:number,sag=B.ropeSag)=>{
        const m=a.clone().lerp(b,.5); m.y-=sag;
        ropes.push(pipe([a,m,b],r,14));
      };
      const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
      const Y=B.yardY, half=B.yardSpan/2;
      tie(v(0,B.mastY-.3,0),v(0,sheer(1)+.28,along(1,1)+B.bowsprit*.79),.023);
      tie(v(0,B.mastY-.35,0),v(0,sheer(0)+.19,along(0,1)),.018);
      for(const s of [-1,1]){
        tie(v(0,Y-.39,-.07),v(s*beam(.32),sheer(.32)+.18,along(.32,1)),.022);
        tie(v(0,Y-.58,-.12),v(s*beam(.58),sheer(.58)+.15,along(.58,1)),.017);
        tie(v(s*half,Y+.055,.06),v(s*beam(.43)*.91,sheer(.43)+.19,along(.43,1)),.016,.48);
        tie(v(0,B.mastY-.23,0),v(s*half*.72,Y+.04,.06),.013,.09);
        tie(v(s*B.sailFoot*.48,Y-B.sailHeight+.24,.22),v(s*beam(.64),sheer(.64)+.28,along(.64,1)),.013,.19);
      }
      for(let i=0;i<9;i++){
        const x=(i/8-.5)*B.sailTop*.94;
        ropes.push(new T.TorusGeometry(.080,.014,5,10).rotateY(Math.PI*.5).translate(x,Y,.082));
      }
      batch(group,ropes,rope);
    },
    () => {
      const wood:T.BufferGeometry[]=[], rings:T.BufferGeometry[]=[], bands:T.BufferGeometry[]=[], line:T.BufferGeometry[]=[];
      const y=sheer(.3)+B.barrelH*.50;
      const shape=[new T.Vector2(B.barrelR*.83,-B.barrelH/2),new T.Vector2(B.barrelR,-B.barrelH*.24),new T.Vector2(B.barrelR*1.04,0),new T.Vector2(B.barrelR,B.barrelH*.24),new T.Vector2(B.barrelR*.83,B.barrelH/2)];
      for(const [x,z,scale] of [[-.71,-2.48,1.15],[.61,-2.64,.82],[.87,1.63,.76]]){
        const h=y-(1-scale)*B.barrelH*.54;
        wood.push(new T.LatheGeometry(shape,18).scale(scale,scale,scale).translate(x,h,z));
        wood.push(new T.CylinderGeometry(B.barrelR*.84*scale,B.barrelR*.84*scale,B.barrelH*scale,16).translate(x,h,z));
        for(const dy of [-.205,.205]) bands.push(new T.CylinderGeometry(B.barrelR*.99*scale,B.barrelR*.99*scale,.046,18,1,true).translate(x,h+dy*scale,z));
      }
      wood.push(new T.BoxGeometry(.94,.16,.62).translate(.12,sheer(.77)+.06,2.40));
      for(let i=0;i<4;i++) line.push(new T.TorusGeometry(.27-i*.043,.021,6,26).rotateX(Math.PI*.5).translate(-.65,1.32+i*.013,1.94));
      const [lx,ly,lz]=B.lantern;
      for(const i of [-1,1]) rings.push(new T.CylinderGeometry(.133,.153,.066,8).translate(lx,ly+i*.17,lz));
      rings.push(new T.ConeGeometry(.149,.17,8).translate(lx,ly+.275,lz));
      for(let i=0;i<8;i++){
        const x=lx+Math.sin(i*Math.PI/4)*.112,z=lz+Math.cos(i*Math.PI/4)*.112;
        rings.push(new T.CylinderGeometry(.014,.015,.34,5).translate(x,ly,z));
      }
      group.add(new T.Mesh(new T.CylinderGeometry(.105,.115,.28,8).translate(lx,ly,lz),new T.MeshBasicMaterial({color:P.lantern})));
      batch(group,wood,spars); batch(group,rings,gold); batch(group,bands,wine); batch(group,line,rope);
    },
  ];

  return {
    group, jobs, materials: [gold,spars,wine,rope,hull,deck,sail,flag],
    update(t: number, z: number, wind: number, swell: number) {
      sail.uniforms.time.value=t; flag.uniforms.time.value=t;
      sail.uniforms.wind.value=wind; flag.uniforms.wind.value=wind;
      const d=B.length*.29, b=B.halfBeam*.73;
      const stern=waveHeight(0,z-d,t,swell), bow=waveHeight(0,z+d,t,swell);
      const port=waveHeight(-b,z,t,swell), star=waveHeight(b,z,t,swell);
      group.position.set(0,(bow+stern+port+star)*.25*A.swell.heave,z);
      group.rotation.set((stern-bow)/(2*d)*A.swell.pitch,0,(star-port)/(2*b)*A.swell.roll);
    },
  };
}