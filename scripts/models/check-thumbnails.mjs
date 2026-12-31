import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createEditorCatalog } from '../../src/assets/catalog.ts';
import { LEGACY_OBJECT_ASSETS, objectSourceScale } from '../../src/editor/city-objects.ts';

/** Thumbnails are derivatives of the existing reviewed GLBs, not new source art. */
export async function checkThumbnails({publicDir,evidenceRoot,registry,allowed}){
  const manifest=JSON.parse(await readFile(join(evidenceRoot,'src/assets/catalog-thumbnails.json'),'utf8'));
  const catalog=createEditorCatalog(registry);
  const expected=[...catalog.entries.map(e=>e.id),...Object.keys(LEGACY_OBJECT_ASSETS)];
  const {sheets,entries}=manifest;
  if(manifest.version!==1||manifest.width!==128||manifest.height!==96||manifest.columns!==4||manifest.rows!==4
    ||!Array.isArray(sheets)||sheets.length!==Math.ceil(expected.length/16)||Object.keys(entries).length!==expected.length)
    throw Error('Invalid editor thumbnail inventory.');
  const slots=new Set(),models=new Map(registry.models.map(m=>[m.id,m]));
  for(const id of expected){
    const modelId=LEGACY_OBJECT_ASSETS[id]?.modelId??id,e=entries[id],model=models.get(modelId);
    if(!e||!model||e.modelId!==modelId||e.sha256!==model.sha256||e.frontYaw!==catalog.get(modelId)?.frontYaw
      ||JSON.stringify(e.scale)!==JSON.stringify(objectSourceScale(id))
      ||!Number.isInteger(e.sheet)||e.sheet<0||e.sheet>=sheets.length||!Number.isInteger(e.slot)||e.slot<0||e.slot>=16
      ||slots.has(e.sheet+':'+e.slot))throw Error('Missing or stale thumbnail source: '+id);
    slots.add(e.sheet+':'+e.slot);
  }
  for(const [index,s] of sheets.entries()){
    if(!/^editor-thumbnails\/[a-f0-9]{20}\.webp$/.test(s.path)||!s.sha256.startsWith(s.path.split('/')[1].slice(0,20))
      ||allowed.has(s.path)||!Number.isInteger(s.bytes)||s.bytes<=0||s.bytes>160000
      ||!Array.from(slots).some(slot=>slot.startsWith(index+':')))throw Error('Invalid thumbnail sheet: '+s.path);
    const bytes=await readFile(join(publicDir,s.path));
    if(bytes.length!==s.bytes||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'
      ||createHash('sha256').update(bytes).digest('hex')!==s.sha256)throw Error('Thumbnail sheet bytes differ: '+s.path);
    allowed.add(s.path);
  }
  return sheets.length;
}
