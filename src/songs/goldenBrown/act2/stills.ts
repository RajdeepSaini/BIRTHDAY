import { GOLDEN_BROWN as GB, resolveCues } from "../config";
import { publicMedia } from "../../../utils/publicMedia";
import type { VoyageFrame } from "../director";
import { smoothstep } from "../engine/rng";
import type { MatchPoints, VoyageSurface } from "./contracts";

const A=GB.act2;
const names=["sail","eyes","smile","coast","hands"] as const;

async function imageOf(file: string): Promise<HTMLImageElement|null> {
  const im=new Image();
  im.src=publicMedia(`/img/golden-brown/${file}.webp`);
  try{await im.decode();return im;}catch{return null;}
}

export async function prepareStills(host: HTMLElement,signal: AbortSignal): Promise<VoyageSurface> {
  let portrait=host.clientWidth/Math.max(1,host.clientHeight)<.84;
  const stillSet=(vertical:boolean)=>Promise.all(names.map(n=>imageOf(`still-${n}${vertical?"-portrait":""}`)));
  let results=await stillSet(portrait);
  const cutouts=results.every(Boolean)?[]:await Promise.all([imageOf("eyes"),imageOf("smile"),imageOf("hands")]);
  signal.throwIfAborted();
  const canvas=document.createElement("canvas");
  canvas.className="gb-stills";
  canvas.setAttribute("aria-hidden","true");
  host.replaceChildren(canvas);
  const g=canvas.getContext("2d",{alpha:false})!;
  const cues=resolveCues(), c=cues.act2;
  let w=1,h=1,lastA=-1,lastB=-1,lastMix=-1;

  const cover=(im:HTMLImageElement)=>{
    const s=Math.max(w/im.naturalWidth,h/im.naturalHeight), dw=im.naturalWidth*s,dh=im.naturalHeight*s;
    g.drawImage(im,(w-dw)*.5,(h-dh)*.5,dw,dh);
  };
  const draw=(i:number,match:MatchPoints)=>{
    const im=results[i];
    if(im){cover(im);return;}
    const hz=match.horizon*h;
    const sky=g.createLinearGradient(0,0,0,hz);
    sky.addColorStop(0,GB.palette.skyZenith);sky.addColorStop(.64,GB.palette.skyPeach);sky.addColorStop(1,GB.palette.skyHorizon);
    g.fillStyle=sky;g.fillRect(0,0,w,hz);
    const water=g.createLinearGradient(0,hz,0,h);
    water.addColorStop(0,GB.palette.skyHorizon);water.addColorStop(.28,A.colors.waterGold);
    water.addColorStop(.57,A.colors.waterTeal);water.addColorStop(1,A.colors.waterDeep);
    g.fillStyle=water;g.fillRect(0,hz,w,h-hz);
    const x=w*match.sunX, y=h*(i===2?.29:match.sunY);
    const sun=g.createRadialGradient(x,y,h*.016,x,y,h*.28);
    sun.addColorStop(0,GB.palette.sunCore);sun.addColorStop(.19,GB.palette.sunGlow);sun.addColorStop(1,`${GB.palette.sunGlow}00`);
    g.fillStyle=sun;g.fillRect(0,0,w,h);
    g.save();g.translate(x,hz);g.scale(h/900,h/900);
    g.strokeStyle=`${A.colors.spray}5c`;g.lineWidth=1.4;
    for(let j=1;j<110;j++){
      const v=j/109, cx=Math.sin(j*27.14)*v*196, yy=v*v*405, len=2+v*41*((Math.sin(j*14.1)*.5)+.5);
      g.beginPath();g.moveTo(cx-len,yy);g.quadraticCurveTo(cx,yy-2,cx+len,yy);g.stroke();
    }
    g.restore();
    const plate=i===1?cutouts[0]:i===2?cutouts[1]:i>=3?cutouts[2]:null;
    if(plate){
      const s=(i<3?.89:i===3?.56:.68)*h/plate.naturalHeight;
      const width=plate.naturalWidth*s, height=plate.naturalHeight*s;
      g.drawImage(plate,(w-width)*.5,h*(i<3?.20:.32),width,height);
    }else if(i===0){
      const r=Math.min(h*.62,w*.79);
      g.save();g.translate(w*.54,h*.74);g.scale(r,r);
      g.fillStyle=A.colors.cedar;g.beginPath();g.moveTo(-.49,-.11);g.quadraticCurveTo(-.06,.015,.48,-.15);
      g.quadraticCurveTo(.39,.085,-.32,.042);g.quadraticCurveTo(-.42,.02,-.49,-.11);g.fill();
      g.strokeStyle=A.colors.bronze;g.lineWidth=.012;g.beginPath();g.moveTo(-.49,-.11);g.quadraticCurveTo(-.06,.015,.48,-.15);g.stroke();
      g.strokeStyle=A.colors.tar;g.lineWidth=.016;g.beginPath();g.moveTo(-.03,-.053);g.lineTo(-.05,-.62);g.moveTo(-.28,-.54);g.lineTo(.25,-.55);g.stroke();
      g.fillStyle=A.colors.canvas;g.beginPath();g.moveTo(-.27,-.54);g.quadraticCurveTo(-.32,-.34,-.23,-.20);
      g.quadraticCurveTo(.04,-.32,.25,-.21);g.quadraticCurveTo(.32,-.39,.24,-.55);g.closePath();g.fill();
      g.restore();
    }
  };

  return {
    quality:0,
    resize(width,height){
      const dpr=Math.min(window.devicePixelRatio||1,A.quality.dprCap);
      w=Math.round(width*dpr);h=Math.round(height*dpr);canvas.width=w;canvas.height=h;lastMix=-1;
      const vertical=w/Math.max(1,h)<.84;
      if(vertical!==portrait){
        portrait=vertical;
        void stillSet(vertical).then(plates=>{
          if(!signal.aborted&&portrait===vertical&&plates.every(Boolean)){results=plates;lastMix=-1;}
        });
      }
    },
    render(f:VoyageFrame,match:MatchPoints){
      const t=f.t+c.matchStart, fade=A.timing.crossfade;
      let a=0,b=0,mix=0;
      if(t>=c.handsStart){a=3;b=4;mix=smoothstep(c.handsStart,c.handsStart+fade,t);}
      else if(t>=c.coastStart){a=2;b=3;mix=smoothstep(c.coastStart,c.coastStart+fade,t);}
      else if(t>=c.turnStart){a=1;b=2;mix=smoothstep(c.turnStart,c.turnStart+fade,t);}
      else if(t>=c.eyesStart){a=0;b=1;mix=smoothstep(c.eyesStart,c.eyesStart+fade,t);}
      if(a===lastA&&b===lastB&&mix===lastMix)return;
      lastA=a;lastB=b;lastMix=mix;
      g.globalAlpha=1;draw(a,match);
      if(mix>0&&a!==b){g.globalAlpha=mix;draw(b,match);g.globalAlpha=1;}
    },
    tap(){},clearTaps(){},dispose(){canvas.remove();canvas.width=canvas.height=1;},
  };
}