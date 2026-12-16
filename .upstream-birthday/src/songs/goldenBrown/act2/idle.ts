import { GOLDEN_BROWN as GB } from "../config";

export function idleJobs(jobs: readonly (() => void)[], signal: AbortSignal): Promise<void> {
  const cfg=GB.act2.quality;
  return new Promise((resolve,reject)=>{
    let index=0;
    const step=(deadline?:IdleDeadline)=>{
      if(signal.aborted){reject(new DOMException("Preparation cancelled","AbortError"));return;}
      const start=performance.now();
      try {
        do { jobs[index++]?.(); }
        while(index<jobs.length && performance.now()-start<cfg.warmBudgetMs && (deadline?.timeRemaining() ?? 0)>1);
      } catch(error){ reject(error);return; }
      if(index<jobs.length) schedule(); else resolve();
    };
    const schedule=()=>{
      if(typeof window.requestIdleCallback==="function") window.requestIdleCallback(step,{timeout:cfg.idleTimeout});
      else window.setTimeout(step,16);
    };
    schedule();
  });
}