import { GOLDEN_BROWN as GB } from "../config";
import type { VoyageFrame } from "../director";
import { hash01, smoothstep } from "../engine/rng";

const A=GB.act2;
const E=A.effects;
const P=A.colors;
const TAU=Math.PI*2;
const petals=[GB.palette.petalPink,GB.palette.petalCream,GB.palette.petalWine,GB.palette.petalBlush,GB.palette.petalGold];
const mod=(n:number,m:number)=>n-Math.floor(n/m)*m;

export class Atmosphere {
  readonly canvas=document.createElement("canvas");
  private readonly g=this.canvas.getContext("2d")!;
  private readonly events=new Float32Array(E.tapPool*6);
  private readonly seeds=new Float32Array(Math.max(E.birds,E.spray,E.petals)*5);
  private head=0;
  private w=1;
  private h=1;
  private dpr=1;

  constructor(host: HTMLElement) {
    this.canvas.className="gb-sea-fx";
    this.canvas.setAttribute("aria-hidden","true");
    host.append(this.canvas);
    for(let i=0;i<this.seeds.length;i++) this.seeds[i]=hash01(i+E.seed);
    this.clear();
  }

  resize(w:number,h:number,dpr:number){
    this.w=w; this.h=h; this.dpr=dpr;
    this.canvas.width=Math.round(w*dpr); this.canvas.height=Math.round(h*dpr);
  }

  clear(){ this.events.fill(-1000); this.head=0; }

  tap(x: number, y: number, t: number) {
    for(let i=0;i<E.tapCount;i++){
      const j=(this.head++%E.tapPool)*6, seed=Math.floor(t*10000)+i*17;
      const angle=(hash01(seed)-.5)*2.68;
      const v=.047+hash01(seed+3)*.245;
      this.events[j]=t; this.events[j+1]=x; this.events[j+2]=y;
      this.events[j+3]=Math.sin(angle)*v;
      this.events[j+4]=Math.cos(angle)*v;
      this.events[j+5]=hash01(seed+11);
    }
  }

  render(f: VoyageFrame,horizon: number,sunX:number,sunY:number,quality:number) {
    const g=this.g, w=this.w,h=this.h,t=f.t,d=this.dpr, s=this.seeds;
    g.setTransform(d,0,0,d,0,0);
    g.clearRect(0,0,w,h);
    const exterior=f.shot==="match"||f.shot==="sailing";
    const birdMix=exterior?f.boat*.64:f.gust;
    if(birdMix>.002){
      const count=Math.ceil(E.birds*quality*(exterior?.50:1));
      g.fillStyle=P.bird;
      for(let i=0;i<count;i++){
        const j=i*5;
        const progress=exterior ? mod(t*.066+s[j]*.73,1.15) : mod(.89+f.t*.085+(i>12?.31:0),1.48);
        const spread=1-Math.abs(progress-.56)*1.08;
        const x=w*(exterior?progress-.08:1.22-progress)+(s[j+1]-.5)*w*(exterior?.16:.37);
        const y=exterior?(horizon-.11-s[j+2]*.24)*h:
          (sunY-.007+.13*Math.sin(progress*4.3))*h+(s[j+2]-.5)*(.24-.11*spread)*h;
        const r=(2.3+s[j+3]*5.6)*h/720*(exterior?.86:1.14);
        const flap=Math.sin(t*(4.1+s[j+2]*2.2)+j*1.4);
        g.globalAlpha=birdMix*(.43+.39*s[j+4]);
        g.beginPath();
        g.moveTo(x-r,y-r*(.33+flap*.53));
        g.quadraticCurveTo(x-r*.40,y-r*(.63+flap*.35),x,y+r*.055);
        g.quadraticCurveTo(x+r*.50,y-r*(.54+flap*.40),x+r*1.17,y-r*(.25+flap*.72));
        g.quadraticCurveTo(x+r*.54,y-r*.19,x+r*.11,y+r*.27);
        g.quadraticCurveTo(x-r*.23,y+r*.35,x-r*.43,y-r*.10);
        g.closePath(); g.fill();
      }
    }

    if(f.gust>.001){
      const count=Math.ceil(E.petals*quality);
      for(let i=0;i<count;i++){
        const j=i*5, x=mod(s[j]+t*(.12+s[j+1]*.09),1.24)-.12;
        const y=.21+s[j+2]*.73+Math.sin(t*2.08+j)*.058+Math.sin(x*4+j)*.12;
        const a=s[j+3]*TAU+t*(1+s[j+2]*2), r=(1.7+s[j+4]**3*11)*h/800;
        g.fillStyle=petals[i%petals.length];
        g.globalAlpha=f.gust*(.22+.61*s[j+3])*smoothstep(-.1,.06,x)*(1-smoothstep(.88,1.09,x));
        g.beginPath();g.ellipse(w*x,h*y,r,r*(.26+.30*Math.abs(Math.sin(a))),a,0,TAU);g.fill();
      }
    }

    g.strokeStyle=P.spray;
    g.beginPath();
    const sprayAlpha=(exterior?.10:.17)+f.gust*.34;
    for(let i=0,n=Math.ceil(E.spray*quality);i<n;i++){
      const j=i*5, u=mod(t*(.75+s[j]*.90)+s[j+1]*6,1);
      const x=exterior?w*(.33+s[j+2]*.47+(u-.4)*.15):w*(mod(s[j+2]+u*.32,1.13)-.055);
      const rise=Math.sin(u*Math.PI)*(.024+.12*s[j+3]*(.4+f.gust));
      const y=h*(horizon+(1-horizon)*(.29+.69*s[j+4])-rise);
      const r=(.28+s[j]**2*2.5)*h/680;
      const lit=Math.exp(-Math.abs(x/w-sunX)*4)*.55+.45;
      g.moveTo(x,y);g.lineTo(x+r*(1.1+u)*lit,y-r*.92);
    }
    g.globalAlpha=sprayAlpha*f.boat;g.lineWidth=Math.max(.58,h/950);g.stroke();

    g.fillStyle=P.spray;
    for(let j=0;j<this.events.length;j+=6){
      const life=t-this.events[j];
      if(life<0||life>1.12)continue;
      const spark=this.events[j+5];
      const x=this.events[j+1]*w+this.events[j+3]*life*h;
      const y=this.events[j+2]*h-this.events[j+4]*life*h+.20*life*life*h;
      const r=(.82+spark*1.85)*h/720;
      g.globalAlpha=(1-life/1.12)*(.56+spark*.27);
      g.fillStyle=spark>.61?GB.palette.lightWarm:P.spray;
      if(spark>.61)g.fillRect(x-r*.4,y-r,r*.8,r*2);
      else {g.beginPath();g.ellipse(x,y,r*.65,r*1.19,-this.events[j+3]*5,0,TAU);g.fill();}
    }
    g.globalAlpha=1;
  }
}