import type { CombatSlot } from '../combat/index.ts';

type ClientPoint={ readonly x:number; readonly y:number };
interface CombatInputView {
  setSelection(slot:CombatSlot):void;
  setWheel(open:boolean):void;
  movePointer(x:number,y:number):void;
  confirmWheel():void;
  setReticle(visible:boolean,aiming:boolean,x:number,y:number,locked?:boolean):void;
}

export function createCombatInput(canvas:HTMLCanvasElement, view:CombatInputView,
  canUse:()=>boolean, select:(slot:CombatSlot)=>void, resetMovement:()=>void,
  reload:()=>void=()=>{}) {
  let slot:CombatSlot='hands', pointer:ClientPoint|null=null, wheel=false, fromKeyboard=false, aiming=false;
  let queued:{point:ClientPoint;aiming:boolean}|null=null;
  // Touch has no pointer: the reticle sits at screen centre, aim is a toggle
  // owned by the touch buttons and mirrored here for pace/spread/feedback.
  let touchVisible=false, touchAiming=false, touchLocked=false, priorKey='';
  const controller=new AbortController(), options={signal:controller.signal};
  function reticle(){
    const touch=touchVisible && !wheel && canUse() && slot!=='hands';
    const visible=touch || (pointer!==null && !wheel && canUse() && slot!=='hands');
    const tight=(touch?touchAiming:aiming) && slot==='pistol';
    const rect=touch?canvas.getBoundingClientRect():null;
    const x=rect?rect.left+rect.width/2:pointer?.x ?? 0;
    const y=rect?rect.top+rect.height/2:pointer?.y ?? 0;
    const locked=touch && touchLocked;
    const key=[visible,tight,locked,x,y].join('|');
    if(key===priorKey)return;
    priorKey=key;
    canvas.style.cursor=visible&&!touch?'none':'';
    view.setReticle(visible,tight,x,y,locked);
  }
  function shut(confirm=false){
    if(!wheel)return;
    if(confirm && canUse())view.confirmWheel();
    wheel=false;fromKeyboard=false;view.setWheel(false);reticle();
  }
  function clear(){
    pointer=null;aiming=false;queued=null;touchVisible=false;touchAiming=false;touchLocked=false;
    shut();reticle();
  }
  function blocked(target:EventTarget|null){
    return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"], button, a, summary'));
  }
  function choose(id:CombatSlot){
    if(!canUse())return;
    select(id);slot=id;queued=null;aiming=false;touchAiming=false;touchLocked=false;
    view.setSelection(id);shut();reticle();
  }
  function openWheel(keyboard = false){
    if(wheel || !canUse())return;
    resetMovement();
    if(!keyboard)pointer=null;
    aiming=false;touchAiming=false;queued=null;wheel=true;fromKeyboard=keyboard;
    view.setWheel(true);reticle();
  }
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape' && wheel){e.preventDefault();e.stopPropagation();shut();return;}
    if(e.code==='KeyR'&&!e.repeat&&!wheel&&!blocked(e.target)&&canUse()&&slot==='pistol'){
      e.preventDefault();reload();return;}
    if(e.code!=='KeyQ'||e.repeat||wheel||blocked(e.target)||!canUse())return;
    e.preventDefault();e.stopPropagation();
    openWheel(true);
  },{...options,capture:true});
  window.addEventListener('keyup',e=>{
    if(e.code==='KeyQ'&&fromKeyboard){e.preventDefault();shut(true);}
  },options);
  window.addEventListener('pointermove',e=>{
    if(wheel){view.movePointer(e.clientX,e.clientY);return;}
    if(e.target!==canvas||e.pointerType==='touch')return;
    pointer={x:e.clientX,y:e.clientY};reticle();
  },options);
  canvas.addEventListener('pointerleave',()=>{pointer=null;queued=null;aiming=false;reticle();},options);
  // Canvas taps never fire; touch uses the dedicated Aim/Fire buttons.
  canvas.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{...options,passive:false});
  canvas.addEventListener('mousedown',e=>{
    if(!canUse()||wheel||slot==='hands')return;
    if((e.button!==0&&e.button!==2))return;
    e.preventDefault();
    pointer={x:e.clientX,y:e.clientY};
    if(e.button===2&&slot==='pistol')aiming=true;
    else if(e.button===0)queued={point:pointer,aiming};
    reticle();
  },options);
  window.addEventListener('mouseup',e=>{if(e.button===2){aiming=false;reticle();}},options);
  window.addEventListener('pointercancel',clear,options);
  canvas.addEventListener('contextmenu',e=>{if(canUse()&&slot==='pistol')e.preventDefault();},options);
  window.addEventListener('blur',clear,options);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();},options);
  return {
    choose, clear, openWheel:()=>openWheel(), closeWheel:()=>shut(),
    aim:()=>(aiming||touchAiming) && slot==='pistol' && canUse() && !wheel,
    setTouchReticle(visible:boolean,aim:boolean,locked:boolean){
      touchVisible=visible;touchAiming=aim;touchLocked=locked;reticle();
    },
    point:()=>pointer,
    wheelOpen:()=>wheel,
    takeShot(){const request=queued;queued=null;return canUse()&&!wheel?request:null;},
    sync(){if(!canUse())clear();else reticle();},
    dispose(){controller.abort();clear();},
  };
}
