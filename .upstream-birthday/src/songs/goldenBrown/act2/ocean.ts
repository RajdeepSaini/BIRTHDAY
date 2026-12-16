import * as T from "three";
import { GOLDEN_BROWN as GB } from "../config";

const A = GB.act2;
const P = A.colors;
export const sunDirection = new T.Vector3(-Math.sin(A.staging.sunAngle), A.staging.sunElevation, -Math.cos(A.staging.sunAngle)).normalize();

export function waveHeight(x: number, z: number, t: number, swell: number): number {
  let y = 0;
  for (const w of A.sea.waves) y += w[3] * Math.sin((x * w[0] + z * w[1]) * w[2] - t * w[4]);
  return y * swell;
}

const terms = A.sea.waves.map(([x, z, k, a, v]) => `
  w=dot(p,vec2(${x},${z}))*${k}-time*${v};
  y+=sin(w)*${a};
  slope+=vec2(${x},${z})*cos(w)*${(a*k).toFixed(6)};
`).join("");

const noise = `
  float sq(float x) { return x*x; }
  float hash(vec2 x) {
    vec3 p=fract(vec3(x.xyx)*0.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`;

const quadVertex = `varying vec2 coords;
  void main() { coords=vec2(uv.x,1.-uv.y); gl_Position=vec4(position.xy, 0.,1.); }
`;

export function buildSky(scene: T.Scene) {
  const uniforms = {
    sun: { value: new T.Vector2(0.5, 0.46) }, aspect: { value: 1 }, horizon: { value: 0.57 },
    radius: { value: A.staging.sunRadius }, time: { value: 0 }, angle: { value: 0 },
    haze: { value: new T.Color(GB.palette.haze) }, zenith: { value: new T.Color(GB.palette.skyZenith) },
    peach: { value: new T.Color(GB.palette.skyPeach) }, horizonColor: { value: new T.Color(GB.palette.skyHorizon) },
    glow: { value: new T.Color(GB.palette.sunGlow) }, ivory: { value: new T.Color(GB.palette.sunCore) },
    cloud: { value: new T.Color(P.cloud) }, cloudShade: { value: new T.Color(P.cloudShade) },
    land: { value: 0 }, green: { value: new T.Color(P.coast) }, cliffs: { value: new T.Color(P.cliffs) },
    rays: { value: 0 }, soft: { value: 0 }, match: { value: 1 },
  };
  const mat = new T.ShaderMaterial({
    uniforms, vertexShader: quadVertex, depthWrite: false, depthTest: false,
    fragmentShader: `
      varying vec2 coords;
      uniform vec2 sun;
      uniform float aspect,horizon,radius,time,angle,land,rays,soft,match;
      uniform vec3 haze,zenith,peach,horizonColor,glow,ivory,cloud,cloudShade,green,cliffs;
      ${noise}
      float vapor(vec2 p) { return noise(p)*.65+noise(p*2.17+4.6)*.25+noise(p*5.1)*.10; }
      void main(){
        vec2 p=coords, s=(p-sun)*vec2(aspect,1.);
        float alt=max(0.,horizon-p.y), r=length(s);
        vec3 c=mix(zenith,peach,.70*exp(-alt*3.2));
        c=mix(c,horizonColor,exp(-alt*14.)*.91);
        float x=p.x*aspect+angle*.30+time*.005;
        vec2 cc=vec2(x*3.6,(p.y-horizon)*13.);
        float f=vapor(cc+vec2(.45,-1.));
        float high=smoothstep(.50,.76,f)*smoothstep(.10,.23,alt)*(1.-smoothstep(.38,.72,alt));
        float low=smoothstep(.50,.76,vapor(vec2(x*5.4,alt*38.)+8.1))*(1.-smoothstep(.18,.29,alt))*smoothstep(.018,.055,alt);
        c=mix(c,cloudShade,high*.24*(.5+.5*smoothstep(.15,.43,alt)));
        c=mix(c,cloud,clamp((high+.23*low)*.63,0.,.64));
        c=mix(c,cloudShade,low*.21*(1.-soft*.35));
        float bank=pow(max(0.,sin(x*2.6+1.4)),.76)*(.031+vapor(vec2(x*26.,.27))*.043);
        float headland=pow(max(0.,cos(x*3.4-2.1)),3.)*.037;
        float coastMask=smoothstep(0.,.004,alt)*smoothstep(alt-.003,alt+.002,bank+headland)*land;
        c=mix(c,mix(cliffs,green,smoothstep(.012,.056,alt)*.57),coastMask*.72);
        c=mix(c,haze,exp(-abs(horizon-p.y)*50.)*.44);
        float a=atan(s.y,s.x);
        float fan=pow(.5+.5*cos(a*13.+sin(a*5.+time*.3)*1.36),4.);
        float phi=exp(-r*(5.+soft*2.));
        c=mix(c,glow,clamp(phi*.61 + fan*phi*rays*.35,0.,1.));
        c=mix(c,ivory,clamp(exp(-r*(17.-soft*9.))*(.83+soft*.1)+fan*phi*rays*.24,0.,.9));
        float disc=1.-smoothstep(radius*(.92-soft*.23),radius*(1.06+soft*.32),r);
        c=mix(c,ivory,disc*.96);
        c+=ivory*(phi*phi*.046+disc*.06);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false;
  m.renderOrder = -100;
  scene.add(m);
  return uniforms;
}

export function buildLens(scene: T.Scene) {
  const uniforms = { sun: { value: new T.Vector2() }, aspect: { value: 1 }, rays: { value: 0 }, wrap: { value: 0 }, tint: { value: new T.Color(P.lens) }, time: { value: 0 } };
  const mat = new T.ShaderMaterial({
    uniforms, vertexShader: quadVertex, transparent: true, blending: T.AdditiveBlending,
    depthTest: false, depthWrite: false,
    fragmentShader: `
      varying vec2 coords;
      uniform vec2 sun;
      uniform vec3 tint;
      uniform float aspect,rays,wrap,time;
      void main(){
        vec2 p=(coords-sun)*vec2(aspect,1.);
        vec2 a=(coords-mix(sun,vec2(.50,.57),1.9))*vec2(aspect,1.);
        float r=max(.0001,length(p));
        float fan=pow(.5+.5*cos(atan(p.y,p.x)*13.+sin(time*.31)*.20),5.);
        float streak=exp(-abs(p.y)*190.-abs(p.x)*2.6)*wrap*.20;
        float ghost=(exp(-length(a)*31.)*.18 + exp(-abs(length(a)-.077)*98.)*.045)*wrap;
        float edge=exp(-r*5.65)*(wrap*.25 + fan*rays*.28);
        gl_FragColor=vec4(tint,streak+ghost+edge);
        #include <colorspace_fragment>
      }`,
  });
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false;
  m.renderOrder = 80;
  scene.add(m);
  return { mesh: m, uniforms };
}

export function seaGrid(n: number): T.PlaneGeometry {
  const g = new T.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const extent = A.sea.extent;
  const stretch = (v: number) => { const x = Math.abs(v); return Math.sign(v) * extent * (x*.021 + x*x*x*.105 + x**7*.874); };
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, stretch(pos.getX(i)), 0, stretch(pos.getZ(i)));
  return g;
}

export function buildOcean(scene: T.Scene, geometry: T.PlaneGeometry) {
  const uniforms = {
    time: { value: 0 }, swell: { value: 1 }, boatZ: { value: 0 }, wake: { value: 1 }, halfLength: { value: A.boat.length / 2 },
    direction: { value: sunDirection.clone() }, light: { value: new T.Color(GB.palette.sunGlow) },
    foam: { value: new T.Color(P.foam) }, deep: { value: new T.Color(P.waterDeep) },
    cyan: { value: new T.Color(P.waterTeal) }, gold: { value: new T.Color(P.waterGold) },
    shade: { value: new T.Color(P.waterShade) }, horizon: { value: new T.Color(GB.palette.skyHorizon) },
    horizonFade: { value: A.swell.horizonFade }, soft: { value: 0 }, detail: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float time,swell,horizonFade;
      varying vec3 vWorld,vNormal;
      varying float vFade;
      void main(){
        vec2 p=(modelMatrix*vec4(position,1.)).xz;
        float w,y=0.; vec2 slope=vec2(0.);
        ${terms}
        vFade=exp(-length(p-cameraPosition.xz)/horizonFade);
        vWorld=vec3(p.x,y*swell*smoothstep(0.,.53,vFade),p.y);
        vNormal=normalize(vec3(-slope.x*swell,1.,-slope.y*swell));
        gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }`,
    fragmentShader: `
      varying vec3 vWorld,vNormal;
      varying float vFade;
      uniform float time,swell,boatZ,wake,halfLength,soft,detail;
      uniform vec3 direction,light,foam,deep,cyan,gold,shade,horizon;
      ${noise}
      void main(){
        vec2 p=vWorld.xz;
        vec3 v=normalize(cameraPosition-vWorld);
        float s=sin(dot(p,vec2(1.54,3.6))+vWorld.y*9.-time*2.1);
        float m=sin(dot(p,vec2(-5.02,2.84))-time*2.9);
        float close=smoothstep(.11,.85,vFade);
        vec3 n=normalize(mix(vec3(0.,1.,0.),vNormal,smoothstep(.02,.42,vFade))+
          vec3(s*.043,0.,m*.052)*close*detail*(1.-soft*.89));
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.8);
        float towards=max(0.,dot(normalize(vWorld.xz-cameraPosition.xz),normalize(direction.xz)));
        float reflection=pow(towards,6.);
        float path=pow(towards,41.);
        float lobe=pow(max(0.,dot(normalize(direction+v),n)),45.);
        float shimmer=noise(p*vec2(5.4,8.2)+time*.50);
        float brush=noise(p*vec2(1.08,2.1)+vec2(time*.12,-time*.28));
        vec3 c=mix(deep,cyan,smoothstep(-.23,.38,vWorld.y+.05*s+.10*brush)*.93);
        c=mix(c,shade,smoothstep(.57,.95,1.-n.z)*.37*close);
        c=mix(c,mix(cyan,gold,reflection*.72),fresnel*.85);
        c=mix(c,gold,path*.29*clamp(.70+vWorld.y,0.,1.));
        float glint=smoothstep(.50,.91,lobe)*(.35+.65*smoothstep(.32,.79,shimmer));
        c=mix(c,light,clamp(glint*.91 + path*pow(max(0.,.65+s*.27),8.)*.58,0.,.95));
        c+=light*path*glint*.15;
        float crest=smoothstep(.194*swell,.307*swell,vWorld.y);
        float contour=sin(p.y*5.7+p.x*2.2+brush*4.2-time*2.);
        float lace=smoothstep(.69,.95,brush)*(.33+.67*smoothstep(.36,.89, contour));
        float stern=-p.y+boatZ-halfLength*.72;
        float a=abs(p.x), bow=p.y-boatZ-halfLength*.83;
        float bowWave=exp(-sq((bow+.56*a*a)*2.1))*exp(-a*.55)*smoothstep(-1.65,-.32,bow);
        float wakeLine=exp(-abs(a-(.53+.29*max(stern,0.)+sin(stern*1.52-time*3.)*.18))*2.4);
        float fanLine=exp(-abs(a-(1.04+.43*max(stern,0.)+sin(stern*1.23-time*2.5)*.31))*4.2);
        float churn=exp(-a*a/(.74+max(0.,stern)*.43))*exp(-max(0.,stern)*.14);
        float froth=bowWave*1.06+smoothstep(-.42,.48,stern)*exp(-max(0.,stern)*.058)*(wakeLine*.74+fanLine*.43+churn*.69);
        float contact=exp(-sq(p.x*1.08)-pow(abs(p.y-boatZ)/(halfLength*.77),6.));
        c=mix(c,shade,contact*.50*wake);
        float white=(crest*lace*.68+froth*wake*(.28+.72*smoothstep(.28,.74,brush*.66+shimmer*.34)))*close;
        c=mix(c,foam,clamp(white*(1.-soft*.74),0.,.88));
        c=mix(horizon,c,smoothstep(0.,.63,vFade)*(.92-.22*soft));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, uniforms };
}