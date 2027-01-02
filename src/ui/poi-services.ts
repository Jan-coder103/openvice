import './poi-services.css';
export type PoiChoice = {label:string; disabled?:boolean; action:()=>string};
/** Accessible in-game transaction menu; no gameplay code or external purchases. */
export function createPoiServiceView(host:HTMLElement,reset:()=>void){
  const dialog=document.createElement('dialog');dialog.className='poi-service';dialog.setAttribute('aria-label','Point of interest services');
  const title=document.createElement('h2'),summary=document.createElement('p'),options=document.createElement('div'),notice=document.createElement('output'),close=document.createElement('button');
  notice.setAttribute('role','status');close.type='button';close.textContent='Close (Esc)';close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',reset);
  options.className='poi-service__choices';dialog.append(title,summary,options,notice,close);host.append(dialog);
  let choices:()=>readonly PoiChoice[]=()=>[];let description:()=>string=()=>'';
  function update(){summary.textContent=description();options.replaceChildren(...choices().map(choice=>{const b=document.createElement('button');b.type='button';b.textContent=choice.label;b.disabled=choice.disabled===true;b.addEventListener('click',()=>{notice.textContent=choice.action();if(dialog.open)update();});return b;}));}
  return {isOpen:()=>dialog.open,open(name:string,describe:()=>string,getChoices:()=>readonly PoiChoice[]){title.textContent=name;description=describe;choices=getChoices;notice.textContent='';update();if(!dialog.open){reset();dialog.showModal();}},close:()=>dialog.close(),dispose(){if(dialog.open)dialog.close();dialog.remove();}};
}
