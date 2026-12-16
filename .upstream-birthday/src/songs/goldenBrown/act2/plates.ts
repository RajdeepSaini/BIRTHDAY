import * as T from "three";
import { publicMedia } from "../../../utils/publicMedia";
import { GOLDEN_BROWN as GB } from "../config";
import type { VoyageFrame } from "../director";

const A=GB.act2;
type PlateName="eyes"|"smile"|"hands";
type Plate = ReturnType<typeof meshFor>;

export function loadPlate(name: PlateName, signal: AbortSignal): Promise<HTMLImageElement> {
  const image=new Image();
  image.decoding="async";
  image.src=publicMedia(`/img/golden-brown/${name}.webp`);
  return image.decode().then(()=>{ signal.throwIfAborted();return image; });
}

function meshFor(image: HTMLImageElement, kind: number, source: readonly [number,number,number,number]) {
  const texture=new T.Texture(image);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=2;
  texture.needsUpdate=true;
  const pivot=kind===0?.65:kind===1?.40:.50;
  const h=source[3], w=h*image.naturalWidth/image.naturalHeight;
  const uniforms={
    plate:{value:texture}, type:{value:kind}, time:{value:0}, wind:{value:0}, gust:{value:0},
    reveal:{value:0}, reach:{value:0}, eyeLife:{value:0}, rim:{value:new T.Color(GB.palette.girlRim)},
    rimCore:{value:new T.Color(GB.palette.sunCore)}, cloth:{value:A.wind.cape}, hair:{value:A.wind.hair}, dress:{value:A.wind.dress},
  };
  const geometry=new T.PlaneGeometry(w,h,24,19).translate((.5-pivot)*w,0,0);
  const material=new T.ShaderMaterial({
    uniforms, transparent:true, depthTest:true, depthWrite:false, side:T.DoubleSide,
    vertexShader:`
      uniform float time,wind,gust,type,reach,cloth,hair,dress;
      varying vec2 vUv;
      float sq(float x){return x*x;}
      void main(){
        vUv=uv;
        vec3 p=position;
        float sine=sin(time*3.16+uv.y*5.4+uv.x*11.2);
        float flutter=sin(time*5.44-uv.y*9.6+uv.x*14.2);
        if(type<.5){
          float plume=smoothstep(.53,.96,uv.y)*(1.-smoothstep(.43,.66,uv.x));
          float cloak=(1.-smoothstep(.17,.45,uv.y))*(1.-smoothstep(.19,.56,uv.x));
          p.y+=cloth*(plume*1.45+cloak)*sine*wind;
          p.x-=plume*(.55+.45*flutter)*cloth*wind;
        }else if(type<1.5){
          float freehair=smoothstep(.54,.99,uv.x)*smoothstep(.13,.62,uv.y);
          p.x+=freehair*hair*wind*(1.+.72*sine);
          p.y+=freehair*hair*wind*(sine+.36*flutter);
        }else{
          float left=1.-smoothstep(.05,.42,uv.x);
          float right=smoothstep(.62,.98,uv.x);
          float scarf=(1.-smoothstep(.38,.71,uv.y))*left;
          float skirt=(1.-smoothstep(.15,.58,uv.y))*right;
          float strands=right*smoothstep(.52,.79,uv.y);
          p.x+=wind*(-left*cloth+skirt*dress+strands*hair)*(sine*.61+gust*.62);
          p.y+=wind*(scarf*cloth+.67*skirt*dress+strands*hair)*(sine*.50+flutter*.25+gust*.4);
          float hands=exp(-sq((uv.x-.52)*11.)-sq((uv.y-.56)*15.));
          p.y-=hands*(1.-reach)*.20;
          p.z+=hands*reach*.035;
        }
        p.y+=.008*sin(time*1.76)*(uv.y*.65+.35);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float type,time,reveal,eyeLife,reach;
      uniform vec3 rim,rimCore;
      varying vec2 vUv;
      float sq(float x){return x*x;}
      void main(){
        vec2 uv=vUv;
        float eyes=exp(-sq((uv.x-.693)*7.9)-sq((uv.y-.499)*46.));
        if(type<.5) uv.y-=(uv.y-.497)*eyeLife*.30*eyes;
        if(type>1.5){
          float gap=(1.-reach)*.023*exp(-sq((uv.y-.564)*29.));
          float join=.496+(.564-uv.y)*.42;
          if(abs(uv.x-join)<gap)discard;
          uv.x-=sign(uv.x-join)*gap*exp(-sq((uv.x-join)*11.));
        }
        vec4 c=texture2D(plate,uv);
        if(c.a<.018) discard;
        if(type<.5){
          float pin=exp(-sq((uv.x-.672)*248.)-sq((uv.y-.502)*353.));
          float wet=exp(-sq((uv.x-.688)*52.)-sq((uv.y-.487)*490.));
          c.rgb+=rimCore*(pin*.38+wet*.045)*(.54+.46*sin(time*2.2)*sin(time*2.2));
        }else if(type<1.5){
          float wrap=exp(-sq((uv.x-.38)*3.)-sq((uv.y-.736)*6.));
          c.rgb=mix(c.rgb,rimCore,wrap*.41);
        }else{
          float edge=exp(-sq((uv.x-.53)*3.3)-sq((uv.y-.72)*3.7));
          c.rgb=mix(c.rgb,rim,edge*.11);
        }
        gl_FragColor=vec4(c.rgb,c.a*reveal);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.renderOrder=kind===2?21:22;
  mesh.visible=false;
  return {mesh,texture,uniforms,position:new T.Vector3(source[0],source[1],source[2])};
}

export async function preparePlates(signal: AbortSignal) {
  const [eyes,smile,hands]=await Promise.all([loadPlate("eyes",signal),loadPlate("smile",signal),loadPlate("hands",signal)]);
  return [meshFor(eyes,0,A.staging.eyes),meshFor(smile,1,A.staging.smile),meshFor(hands,2,A.staging.couple)] as const;
}

function setPlate(plate: Plate, ship: T.Group, camera: T.Camera, f: VoyageFrame, alpha: number, t: number) {
  const {mesh,uniforms}=plate;
  mesh.visible=alpha>.002;
  if(!mesh.visible)return;
  mesh.position.copy(plate.position).applyMatrix4(ship.matrixWorld);
  mesh.quaternion.copy(camera.quaternion);
  uniforms.reveal.value=alpha;
  uniforms.time.value=t;
  uniforms.wind.value=f.wind;
  uniforms.gust.value=f.gust;
  uniforms.reach.value=f.reach;
  uniforms.eyeLife.value=.55+.45*Math.sin(f.t*A.timing.breathRate);
}

export function placePlates(plates: Awaited<ReturnType<typeof preparePlates>>, ship: T.Group, camera: T.Camera, f: VoyageFrame, t: number) {
  setPlate(plates[0],ship,camera,f,f.eyes,t);
  setPlate(plates[1],ship,camera,f,f.smile,t);
  setPlate(plates[2],ship,camera,f,f.pair,t);
}