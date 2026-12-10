import type { createWanted } from '../police/wanted.ts';
import './wanted.css';

export function createWantedView(host:HTMLElement) {
  const panel=document.createElement('aside');
  panel.className='game-wanted';panel.hidden=true;
  const stars=document.createElement('span');
  stars.className='game-wanted__stars';stars.setAttribute('aria-hidden','true');
  const label=document.createElement('span');
  label.className='game-wanted__status';label.setAttribute('role','status');
  panel.append(stars,label);host.append(panel);
  let previous='';
  return {
    update(state:ReturnType<ReturnType<typeof createWanted>['snapshot']>, responding:boolean){
      const phase=state.visible?'Spotted':state.searching?'Searching':responding?'Cruiser incoming':'Dispatching';
      const key=state.stars+':'+phase;
      if(key===previous)return;
      previous=key;
      panel.hidden=state.stars===0;
      panel.dataset.phase=phase;
      panel.dataset.stars=String(state.stars);
      stars.textContent='★'.repeat(state.stars);
      label.textContent=state.stars?state.stars+' '+(state.stars===1?'star':'stars')+' · '+phase:'';
    },
    dispose:()=>panel.remove(),
  };
}
