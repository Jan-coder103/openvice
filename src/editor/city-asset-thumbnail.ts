import data from '../assets/catalog-thumbnails.json' with {type:'json'};
import { publicAssetUrl } from '../assets/public-url.ts';

const entries:Readonly<Record<string,{sheet:number;slot:number}>>=data.entries;
/** Only the current bounded page holds image elements; no renderer or GLB load. */
export function assetThumbnail(id:string):HTMLElement{
  const thumb=document.createElement('span');thumb.className='city-editor__thumb';
  thumb.setAttribute('aria-hidden','true');
  const fallback=document.createElement('span');fallback.className='city-editor__thumb-fallback';fallback.textContent='Preview unavailable';thumb.append(fallback);
  const item=Object.hasOwn(entries,id)?entries[id]:undefined;
  const sheet=item&&data.sheets[item.sheet];if(!item||!sheet)return thumb;
  fallback.textContent='Loading preview…';
  const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.draggable=false;
  img.style.width=(data.columns*100)+'%';img.style.height=(data.rows*100)+'%';
  img.style.left=-(item.slot%data.columns)*100+'%';img.style.top=-Math.floor(item.slot/data.columns)*100+'%';
  img.addEventListener('load',()=>{fallback.hidden=true;thumb.dataset.loaded='true';},{once:true});
  img.addEventListener('error',()=>{img.remove();fallback.textContent='Preview unavailable';thumb.dataset.loaded='error';},{once:true});
  img.src=publicAssetUrl(sheet.path);thumb.append(img);return thumb;
}
