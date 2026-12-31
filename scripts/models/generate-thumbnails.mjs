import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile,writeFile,mkdir,readdir,unlink } from 'node:fs/promises';
import { createAssetRegistry } from '../../src/assets/index.ts';
import { createEditorCatalog } from '../../src/assets/catalog.ts';
import { LEGACY_OBJECT_ASSETS, objectSourceScale } from '../../src/editor/city-objects.ts';
const registry=createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json','utf8')));
const catalog=createEditorCatalog(registry);
const sources=new Map(registry.models.map(m=>[m.id,m]));
const ids=[...catalog.entries.map(e=>e.id),...Object.keys(LEGACY_OBJECT_ASSETS)];
const items=ids.map(id=>{
  const modelId=LEGACY_OBJECT_ASSETS[id]?.modelId??id;
  const entry=catalog.get(modelId),model=sources.get(modelId);
  if(!entry||!model||entry.source.kind!=='model')throw Error('Missing reviewed GLB '+id);
  return {id,modelId,path:model.path,sha256:model.sha256,scale:objectSourceScale(id),frontYaw:entry.frontYaw,category:entry.category,label:entry.label};
}).sort((a,b)=>a.category.localeCompare(b.category,'en')||a.label.localeCompare(b.label,'en')||a.id.localeCompare(b.id,'en'));
const dir='public/editor-thumbnails';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{channel:'chrome',headless:true});
const manifest={version:1,width:128,height:96,columns:4,rows:4,sheets:[],entries:{}};
try{
  const page=await browser.newPage();page.on('pageerror',e=>console.error(e));
  await page.goto((process.env.THUMBNAIL_SERVER??'http://127.0.0.1:5173')+'/scripts/models/thumbnail-render.html');
  await page.waitForFunction(()=>window.renderThumbnailSheet);
  for(let i=0;i<items.length;i+=16){
    const group=items.slice(i,i+16);
    const bytes=Buffer.from(await page.evaluate(items=>window.renderThumbnailSheet(items),group),'base64');
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const path='editor-thumbnails/'+sha256.slice(0,20)+'.webp';
    await writeFile('public/'+path,bytes);manifest.sheets.push({path,sha256,bytes:bytes.length});
    for(const [slot,item] of group.entries())manifest.entries[item.id]={sheet:manifest.sheets.length-1,slot,modelId:item.modelId,sha256:item.sha256,scale:item.scale,frontYaw:item.frontYaw};
    console.log(i+group.length,'/',items.length,bytes.length);
  }
  const head=JSON.stringify({...manifest,entries:undefined},null,2).slice(0,-2);
  const rows=Object.entries(manifest.entries).map(([id,value])=>'    '+JSON.stringify(id)+': '+JSON.stringify(value));
  await writeFile('src/assets/catalog-thumbnails.json',head+',\n  "entries": {\n'+rows.join(',\n')+'\n  }\n}\n');
  const keep=new Set(manifest.sheets.map(s=>s.path.split('/').pop()));
  for(const name of await readdir(dir))if(/^[a-f0-9]{20}\.webp$/.test(name)&&!keep.has(name))await unlink(dir+'/'+name);
}finally{await browser.close();}
