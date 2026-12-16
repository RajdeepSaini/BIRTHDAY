import * as T from "three";
import { GOLDEN_BROWN as GB } from "../config";
import type { VoyageFrame } from "../director";
import { clamp, lerp, smoothstep } from "../engine/rng";
import { Atmosphere } from "./atmosphere";
import { createShip } from "./boat";
import type { MatchPoints, VoyageMount, VoyageSurface } from "./contracts";
import { idleJobs } from "./idle";
import { buildLens, buildOcean, buildSky, seaGrid, sunDirection } from "./ocean";
import { placePlates, preparePlates } from "./plates";

const A=GB.act2;
const O=A.optics;

export async function prepareVoyage({host, signal, onContextLost}: VoyageMount): Promise<VoyageSurface> {
  const canvas=document.createElement("canvas");
  canvas.className="gb-sea-webgl";
  canvas.setAttribute("aria-hidden","true");
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(A.cameras.match.fov,1,O.near,A.sea.extent*O.seaFarFactor);
  const grids:T.PlaneGeometry[]=[];
  let renderer:T.WebGLRenderer|undefined;
  let ship!: ReturnType<typeof createShip>;
  let sky!: ReturnType<typeof buildSky>;
  let lens!: ReturnType<typeof buildLens>;
  let ocean!: ReturnType<typeof buildOcean>;
  let plates:Awaited<ReturnType<typeof preparePlates>>|undefined;
  const loss=(event:Event)=>{ event.preventDefault(); onContextLost(); };
  const dispose=()=>{
    canvas.removeEventListener("webglcontextlost",loss);
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh){ obj.geometry.dispose(); if(obj.material instanceof T.Material)obj.material.dispose(); }
    });
    if(plates) for(const p of plates)p.texture.dispose();
    if(ship) for(const m of ship.materials)m.dispose();
    for(const g of grids)g.dispose();
    if(renderer){renderer.dispose();renderer.forceContextLoss();}
    host.replaceChildren();
  };

  try {
    await idleJobs([
      ()=>{
        const context=canvas.getContext("webgl2",{alpha:false,antialias:false,powerPreference:"high-performance"});
        if(!context)throw new Error("WebGL 2 is unavailable");
        renderer=new T.WebGLRenderer({canvas,context,alpha:false,antialias:false,powerPreference:"high-performance"});
        renderer.setSize(16,9,false);
        renderer.setClearColor(GB.palette.skyHorizon);
        renderer.outputColorSpace=T.SRGBColorSpace;
      },
      ()=>{sky=buildSky(scene);},
      ...A.quality.levels.map(({grid})=>()=>{grids.push(seaGrid(grid));}),
      ()=>{ocean=buildOcean(scene,grids[0]);},
      ()=>{ship=createShip(scene);},
    ],signal);
    const art=preparePlates(signal);
    // Attach a handler immediately; decoding and ship assembly run in parallel.
    void art.catch(()=>{});
    await idleJobs([...ship.jobs,()=>{lens=buildLens(scene);}],signal);
    plates=await art;
    const gl=renderer!;
    await idleJobs(plates.map(({mesh,texture})=>()=>{
      mesh.visible=true;scene.add(mesh);gl.initTexture(texture);
    }),signal);
    canvas.addEventListener("webglcontextlost",loss);
    const c=A.cameras.sail;
    camera.position.set(Math.sin(c.angle)*c.radius,c.height,Math.cos(c.angle)*c.radius);
    camera.lookAt(c.x,c.y,c.z);
    if(gl.extensions.has("KHR_parallel_shader_compile"))await gl.compileAsync(scene,camera);
    else await idleJobs(scene.children.flatMap(object=>object===ship.group?ship.group.children:[object]).map(object=>()=>{
      gl.compile(object,camera,scene);
    }),signal);
    signal.throwIfAborted();
    await idleJobs([()=>gl.render(scene,camera)],signal);
    if(gl.getContext().isContextLost())throw new Error("WebGL context unavailable");
    host.append(canvas);
  }catch(error){dispose();throw error;}

  const gl=renderer!;
  const people=plates!;
  const effects=new Atmosphere(host);
  const target=new T.Vector3(), direction=new T.Vector3(), horizontal=new T.Vector3(), projected=new T.Vector3();
  let w=1,h=1,aspect=1, level=0, sinceQuality=0, frames=0, sum=0;
  let lastTime=NaN,lastX=NaN,lastY=NaN,dirty=true;
  const resize=(width:number,height:number)=>{
    w=Math.max(1,width); h=Math.max(1,height);aspect=w/h;
    const density=Math.min(window.devicePixelRatio||1,A.quality.dprCap);
    const scale=A.quality.levels[level].scale;
    if(gl.getPixelRatio()!==density*scale)gl.setPixelRatio(density*scale);
    gl.setSize(w,h,false);
    effects.resize(w,h,Math.min(1,density*scale));
    dirty=true;
  };

  const render=(f:VoyageFrame,match:MatchPoints,lookX:number,lookY:number,ms:number)=>{
    if(!dirty&&lastTime===f.t&&lastX===lookX&&lastY===lookY)return;
    lastTime=f.t;lastX=lookX;lastY=lookY;dirty=false;
    if(ms<250 && f.wash>=1 && level<A.quality.levels.length-1){
      sum+=Math.min(ms,100); frames++;
      if(frames>=A.quality.sampleFrames){
        if(sum/frames>1000/A.quality.fps && f.t-sinceQuality>1.4){
          level++; sinceQuality=f.t; resize(w,h); ocean.mesh.geometry=grids[level];
        }
        frames=0; sum=0;
      }
    }
    const t=f.t, z=t*A.swell.travel;
    const c=f.camera;
    ship.update(t,z,f.wind,f.swell);
    ship.group.visible=f.boat>.25;
    ship.group.updateMatrixWorld(true);
    const theta=c.angle+lookX*A.staging.lookAngle*f.look;
    const radius=c.radius*lerp(1,c.portrait,1-smoothstep(O.portraitAt[0],O.portraitAt[1],aspect));
    const heave=ship.group.position.y*O.heaveFollow;
    camera.position.set(Math.sin(theta)*radius,c.height+heave,z+Math.cos(theta)*radius);
    target.set(c.x,c.y+heave+lookY*A.staging.lookPitch*f.look*radius,z+c.z);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.fov=c.fov;camera.aspect=aspect;camera.updateProjectionMatrix();
    const pl=camera.projectionMatrix.elements;
    pl[8]=-2*c.sx*smoothstep(O.shiftAt[0],O.shiftAt[1],aspect);
    pl[9]=2*c.sy;

    direction.copy(target).sub(camera.position).normalize();
    horizontal.set(direction.x,0,direction.z).normalize();
    projected.copy(camera.position).addScaledVector(horizontal,A.sea.extent).project(camera);
    let horizon=.5-.5*projected.y;
    if(f.align>0){pl[9]+=2*(match.horizon-horizon)*f.align;horizon=lerp(horizon,match.horizon,f.align);}
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    projected.copy(camera.position).addScaledVector(sunDirection,A.sea.extent).project(camera);
    const front=direction.dot(sunDirection);
    let sx=front>.12?.5+.5*projected.x:1.9;
    let sy=front>.12?.5-.5*projected.y:horizon-.22;
    // The close-up and the two-shot use a local bounce/flare in front of the shared directional key.
    const portrait=f.smile;
    const pair=f.pair*(1-f.smile);
    sx=lerp(sx,A.staging.haloX+c.sx*.69,portrait);
    sy=lerp(sy,A.staging.smileSunY,portrait);
    sx=lerp(sx,A.staging.haloX,pair);
    sy=lerp(sy,lerp(A.staging.coastSunY,A.staging.handsSunY,f.reach),pair);
    sx=lerp(sx,match.sunX,f.align);sy=lerp(sy,match.sunY,f.align);
    const u=sky;
    u.time.value=t;u.angle.value=theta;u.aspect.value=aspect;u.horizon.value=horizon;
    u.sun.value.set(sx,sy);u.radius.value=lerp(A.staging.sunRadius,match.radius,f.align);
    u.land.value=f.land;u.soft.value=f.soft;u.match.value=f.align;
    u.rays.value=A.effects.rays+f.gust*A.effects.gustRays+portrait*.46+f.pulse*A.effects.pulse*2;

    const water=ocean.uniforms;
    water.time.value=t;water.swell.value=f.swell;water.boatZ.value=z;water.wake.value=f.boat;
    water.soft.value=f.soft;water.detail.value=A.quality.levels[level].fx;
    // Match the glitter path to the composited sun, without changing the ship's key light.
    projected.set(clamp(sx,-1.7,2.7)*2-1,1-clamp(sy,-.7,horizon-.027)*2,.74).unproject(camera).sub(camera.position).normalize();
    water.direction.value.copy(sunDirection).lerp(projected,front>.12 ? .84 : portrait*.74+pair*.76).normalize();
    ocean.mesh.position.z=z;

    lens.mesh.visible=(portrait+pair+f.gust)>.015;
    lens.uniforms.sun.value.set(sx,sy);lens.uniforms.aspect.value=aspect;
    lens.uniforms.rays.value=(u.rays.value+f.pulse*.4)*(.42+.58*portrait);
    lens.uniforms.wrap.value=portrait*.83+pair*.46+f.gust*.20;
    lens.uniforms.time.value=t;
    placePlates(people,ship.group,camera,f,t);
    gl.render(scene,camera);
    effects.render(f,horizon,sx,sy,A.quality.levels[level].fx);
  };

  return {resize,render,dispose,get quality(){return level;},
    tap(x,y,t){effects.tap(x/w,y/h,t);dirty=true;}, clearTaps(){effects.clear();dirty=true;},
  };
}