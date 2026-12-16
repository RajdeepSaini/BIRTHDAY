import { GOLDEN_BROWN as GB } from "../config";
import { smoothstep } from "../engine/rng";
import { MEADOW_HORIZON, MEADOW_SKY_PARALLAX, type WorldInfo } from "../compositions/world";
import type { Cam } from "../engine/types";
import type { MatchPoints } from "./contracts";

export function matchMeadow(out: MatchPoints, cam: Cam, world: WorldInfo, aspect: number): void {
  const f=MEADOW_SKY_PARALLAX;
  const s=cam.zoom*(1+cam.push*f);
  out.horizon=.5+(MEADOW_HORIZON-cam.y*f)*s;
  out.sunX=.5+(world.sun.x-cam.x*f)*s/aspect;
  out.sunY=.5+(world.sun.y-cam.y*f)*s;
  out.radius=.038*s;
}

/** Two light fronts leave the very same horizon. The lower front pulls the meadow into waves. */
export function meadowWash() {
  const ramp=document.createElement("canvas");
  ramp.width=2;ramp.height=256;
  const b=ramp.getContext("2d")!;
  const grad=b.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,"rgba(0,0,0,1)");grad.addColorStop(.44,"rgba(0,0,0,.86)");grad.addColorStop(1,"rgba(0,0,0,0)");
  b.fillStyle=grad;b.fillRect(0,0,2,256);
  const light=document.createElement("canvas");
  light.width=120;light.height=48;
  const l=light.getContext("2d")!;
  l.scale(1,.4);
  const glow=l.createRadialGradient(60,60,0,60,60,60);
  glow.addColorStop(0,GB.palette.sunCore);glow.addColorStop(.26,GB.palette.sunGlow);glow.addColorStop(1,"rgba(255,228,178,0)");
  l.fillStyle=glow;l.fillRect(0,0,120,120);
  return (g:CanvasRenderingContext2D,copy:CanvasRenderingContext2D,w:number,h:number,match:MatchPoints,u:number,t:number,reduced:boolean,detail:boolean)=>{
    if(u<=0)return;
    g.setTransform(1,0,0,1,0,0);
    if(u>=1){g.clearRect(0,0,w,h);return;}
    g.globalAlpha=1;
    if(reduced){
      g.globalCompositeOperation="destination-out";
      g.globalAlpha=smoothstep(0,1,u); g.fillRect(0,0,w,h);
      g.globalAlpha=1;g.globalCompositeOperation="source-over";
      return;
    }
    const base=match.horizon*h;
    const down=base+(h-base)*smoothstep(.075,.96,u);
    const up=base*(1-smoothstep(.19,1,u));
    const feather=h*(.033+.10*Math.sin(u*Math.PI));
    if(detail){
      copy.setTransform(1,0,0,1,0,0);copy.globalAlpha=1;
      copy.drawImage(g.canvas,0,0);
      const strip=Math.max(3,Math.round(h/99));
      // Sample the meadow back into shallow horizontal ribbons along the moving waterline.
      for(let y=Math.max(0,Math.floor(down-strip));y<h&&y<down+feather*1.6;y+=strip){
        const a=(1-smoothstep(0,feather*1.6,y-down))*u;
        const shift=w*.012*a*(Math.sin(y*.053-t*9)+.48*Math.cos(y*.041+t*14));
        const dx=Math.max(0,shift), sx=Math.max(0,-shift), width=w-Math.abs(shift);
        g.drawImage(copy.canvas,sx,y,width,Math.min(strip,h-y),dx,y,width,Math.min(strip,h-y));
      }
    }
    g.globalCompositeOperation="destination-out";
    g.globalAlpha=smoothstep(0,.16,u);
    g.fillRect(0,up,w,Math.max(0,down-up));
    g.drawImage(ramp,0,down,w,feather);
    g.save();g.translate(0,up);g.scale(1,-1);g.drawImage(ramp,0,0,w,feather);g.restore();
    g.globalCompositeOperation="lighter";
    g.globalAlpha=.52*Math.sin(u*Math.PI);
    g.drawImage(light,-w*.12,down-feather*.66,w*1.24,feather*1.49);
    g.globalAlpha=.32*Math.sin(u*Math.PI);
    g.drawImage(light,match.sunX*w-w*.23,down-feather*.43,w*.46,feather*.86);
    g.globalAlpha=1;g.globalCompositeOperation="source-over";
  };
}