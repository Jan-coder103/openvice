/** F143: original native-scale zoning art. One vertex-coloured primitive per
 * building; no textures, external models, extra material passes or scaling
 * of low-density sources. Reproduce the exact reviewed GLB bytes with r188. */
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHash } from 'node:crypto';
import { readFile,writeFile } from 'node:fs/promises';
const root=new URL('../../',import.meta.url),file=p=>new URL(p,root),write=process.argv.includes('--write');
if(T.REVISION!=='188')throw Error('Use reviewed Three.js r188.');
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(buffer=>{this.result=buffer;this.onloadend();});}};
const C={glass:'#34666d',glassBlue:'#437d8a',glassLight:'#82b5b8',shadow:'#283b42',frame:'#e2ded1',roof:'#667478',metal:'#88959a',white:'#f8eed8',dark:'#374b4e',red:'#a65e49',gold:'#c9ae73',teal:'#438a83',sand:'#d5b68c'};
function builder(id){
  const parts=[];
  function add(g,color){
    g.deleteAttribute('uv');if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    const c=new T.Color(color);const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  }
  const box=(x,y,z,w,h,d,c)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y+h/2,z);add(g,c);};
  function panel(x,y,z,w,h,c,side=0){const g=new T.PlaneGeometry(w,h);g.rotateY(side*Math.PI/2);g.translate(x,y,z);add(g,c);}
  function front(x,y,z,w,h,c){panel(x,y,z,w,h,c);}
  function win(x,y,z,w,h,side=0,accent=0){
    const n=[0,1,0,-1][side],m=[1,0,-1,0][side];
    panel(x,y,z,w,h,C.shadow,side);
    panel(x+n*.012,y,z+m*.012,w-.13,h-.13,[C.glass,C.glassBlue,C.glass,C.glassLight][accent%4],side);
    if(w>1.3)panel(x+n*.027,y,z+m*.027,.06,h-.12,C.frame,side);
  }
  function floors({w,d,y=0,stories,storey=3.1,wall=C.white,trim=C.teal,frontCols=6,sideCols=4,balcony=false,skipGround=false}){
    const height=stories*storey;box(0,y,0,w,height,d,wall);
    for(let k=0;k<stories;k++){
      const sy=y+k*storey+storey*.54;
      if(k||!skipGround){
        for(let i=0;i<frontCols;i++){
          const x=(i+.5-frontCols/2)*(w-.8)/frontCols,ww=Math.min(2.4,(w-.8)/frontCols-.40);
          win(x,sy,d/2+.011,ww,storey*.58,0,k+i);win(x,sy,-d/2-.011,ww,storey*.58,2,k+i+1);
          if(balcony&&k>0&&i%2===0){
            box(x,sy-storey*.42,d/2+.18,ww+.35,.17,.65,trim);
            box(x,sy-storey*.42+.17,d/2+.43,ww+.35,.62,.12,C.glassLight);
          }
        }
        for(let i=0;i<sideCols;i++){
          const z=(i+.5-sideCols/2)*(d-.7)/sideCols,ww=Math.min(2.2,(d-.7)/sideCols-.36);
          win(w/2+.011,sy,z,ww,storey*.52,1,k+i);win(-w/2-.011,sy,z,ww,storey*.52,3,i+k+1);
        }
      }
      box(0,y+(k+1)*storey-.12,0,w+.12,.12,d+.12,trim);
    }
    return y+height;
  }
  function entry(z,width=3,h=2.7){
    front(0,h/2,z+.02,width+.25,h+.18,C.shadow);front(0,h/2,z+.035,width,h,C.glassLight);
    front(0,h/2,z+.05,.10,h,C.dark);
    box(0,h+.25,z+.14,width+1,.18,.52,C.teal);
  }
  function storefront(z,w,count,y=0){
    for(let i=0;i<count;i++){
      const x=(i+.5-count/2)*(w-.8)/count,width=(w-.8)/count-.32;
      win(x,y+1.55,z+.015,width,2.7,0,i+1);
      box(x,y+3.03,z+.15,width+.20,.27,.68,[C.teal,C.red,C.gold][i%3]);
      front(x,y+3.74,z+.025,width,.44,C.white);
      front(x,y+3.74,z+.04,width*.55,.11,C.dark);
    }
  }
  function roof(w,d,y,trim=C.roof,roofColor=C.roof){
    box(0,y,0,w,.26,d,roofColor);
    for(const sign of [-1,1]){
      box(sign*(w/2-.13),y+.26,0,.26,.38,d,trim);
      box(0,y+.26,sign*(d/2-.13),w-.52,.38,.26,trim);
    }
    // A compact rooftop mechanical cluster inside the visible footprint.
    box(-w*.24,y+.26,-d*.2,Math.min(3,w*.22),.7,1.8,C.metal);
    box(w*.22,y+.26,-d*.18,1.6,.65,1.42,C.metal);
    for(let i=0;i<4;i++)box(w*.22-.59+i*.39,y+.91,-d*.18,.12,.08,1.26,C.dark);
  }
  function dock(x,z,w,h=3.5){
    front(x,h/2,z+.016,w+.18,h+.15,C.shadow);front(x,h/2,z+.028,w,h,C.metal);
    for(let i=1;i<8;i++)front(x,h*i/8,z+.04,w,.048,C.dark);
    box(x,h+.22,z+.13,w+.55,.20,.56,C.dark);
    for(const side of [-1,1])box(x+side*(w/2+.12),0,z+.17,.12,h,.12,C.gold);
  }
  function wedge(x,y,z,w,h,d,color){
    // Sawtooth industrial roof with triangular end caps and a high clerestory.
    const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x-w/2,y,z+d/2],e=[x+w/2,y,z+d/2],f=[x-w/2,y+h,z+d/2],g=[x+w/2,y+h,z+d/2];
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([...a,...f,...g,...a,...g,...b,...c,...e,...g,...c,...g,...f,...a,...c,...f,...b,...g,...e],3));geo.computeVertexNormals();add(geo,color);
  }
  function finish(){
    const geo=mergeGeometries(parts,false);if(!geo)throw Error(id);
    const material=new T.MeshStandardMaterial({name:'Zoning facade palette',vertexColors:true,roughness:.86});
    const mesh=new T.Mesh(geo,material);mesh.name=id;const group=new T.Group();group.name=id;group.add(mesh);return group;
  }
  return {box,front,panel,win,floors,entry,storefront,roof,dock,wedge,finish};
}
function residential(b,high){
  const {box,floors,entry,roof}=b;
  if(!high){
    box(0,0,0,16.3,.28,13.7,C.sand);const y=floors({w:15.5,d:12.4,y:.28,stories:3,wall:'#e9d8bd',trim:'#91b4ae',frontCols:5,sideCols:4,balcony:true,skipGround:true});
    entry(6.2,2.5);for(const x of [-5.0,5.0])b.win(x,1.75,6.21,2.4,2.1,0,1);roof(15.7,12.7,y,C.white,'#b3a68c');
    box(-6.9,.28,0,.65,y-.28,12.6,'#ccb78e');box(6.9,.28,0,.65,y-.28,12.6,'#ccb78e');
  }else{
    box(0,0,0,20.5,3.8,18.5,'#c8d6cb');entry(9.25,4.2);
    for(let i=0;i<6;i++)b.win((i-2.5)*3,1.86,9.26,2.6,2.5,0,i);
    const y=floors({w:17.2,d:15.4,y:3.8,stories:8,storey:3.05,wall:'#edd8bc',trim:'#80a9ac',frontCols:6,sideCols:5,balcony:true});
    roof(17.5,15.7,y,C.white,'#a9b5b0');
    box(0,y+.26,-1,5,1.8,4,'#a4b8af');box(0,y+2.06,-1,5.4,.22,4.4,C.roof);
    for(const sign of [-1,1])box(sign*8.15,3.8,0,.55,y-3.8,15.4,'#cfb596');
  }
}
function residentialVariant(b,high){
  const {box,floors,entry,roof,win}=b;
  if(!high){
    box(0,0,0,14.4,3.0,12.4,'#e3bc9e');entry(6.2,2.4);
    for(const x of [-4.6,4.6])win(x,1.48,6.21,2.6,1.9,0,1);
    const y=floors({w:13.9,d:11.5,y:3,stories:3,storey:3.0,wall:'#e8b6a4',trim:'#f3e7d2',frontCols:4,sideCols:4,balcony:true});
    roof(14.1,11.8,y,C.white,'#bfa58e');box(-5.9,3,0,.62,y-3,11.6,C.white);
  }else{
    box(0,0,0,18.3,4.4,17.4,'#e2cbad');entry(8.7,3.8);
    for(let i=0;i<5;i++)win((i-2)*3.2,2.05,8.71,2.7,2.8,0,i);
    const y=floors({w:15.8,d:14.2,y:4.4,stories:7,storey:3.4,wall:'#c0d0d4',trim:'#f2e8d2',frontCols:5,sideCols:5,balcony:true});
    roof(16.1,14.5,y,C.teal,'#9badae');box(0,y+.26,-1.7,8,1.65,5,C.white);
    for(const sign of [-1,1])box(sign*7.7,4.4,0,.45,y-4.4,14.3,'#e7d1b3');
  }
}
function commercial(b,high){
  const {box,floors,storefront,roof,entry}=b;
  if(!high){
    box(0,0,0,20,3.9,14,'#dbc3a0');storefront(7,19.5,5);const y=floors({w:19.5,d:13.6,y:3.9,stories:2,storey:3.15,wall:'#d9cdb6',trim:'#8aa2a0',frontCols:6,sideCols:4});roof(19.8,13.9,y,C.teal,'#899898');
    box(0,3.6,7.15,20,.36,.32,C.teal);
  }else{
    box(0,0,0,27.2,4.6,19.4,'#d7c09d');storefront(9.7,26.8,6);
    box(0,4.6,0,26.7,3.8,19,'#e3cfb2');
    for(let i=0;i<9;i++)b.win((i-4)*2.8,6.55,9.51,2.45,2.6,0,i);
    box(0,8.4,0,27.0,.38,19.2,C.teal);
    const y=floors({w:22.0,d:16.5,y:8.78,stories:3,storey:3.7,wall:'#b9cccb',trim:'#647f87',frontCols:8,sideCols:6});
    roof(22.3,16.8,y,C.dark,'#718488');
    // Articulated glazed central entrance inside the broad podium.
    box(0,0,8.55,6.3,8.3,2.6,C.glassBlue);entry(9.85,4.6);
    for(const x of [-2.7,-.9,.9,2.7])box(x,.05,9.85,.10,8.2,.10,C.frame);
    box(0,4.3,9.86,6.3,.16,.12,C.frame);
  }
}
function industrial(b,tier){
  const {box,dock,wedge,win,front}=b;
  const w=tier===1?17:tier===2?25:32,d=tier===1?12.4:tier===2?18:22,h=tier===1?4.6:tier===2?7.2:11;
  box(0,0,0,w,h,d,tier===1?'#c2af91':tier===2?'#b7bcb3':'#a0b0b0');
  box(0,0,0,w+.08,.45,d+.08,C.dark);
  const bays=tier===1?2:tier===2?4:5;
  for(let i=0;i<bays;i++)dock((i+.5-bays/2)*(w-4)/bays,d/2,Math.min(3.4,(w-4)/bays-.6),tier===3?4.4:3.25);
  front(w/2-1.0,1.2,d/2+.025,1.1,2.4,C.glass);
  for(let i=0;i< Math.floor(w/1.5)-1;i++){
    const x=-w/2+1.2+i*1.5;box(x,.45,-d/2,.055,h-.45,.045,C.metal);
  }
  for(const sign of [-1,1])for(let i=0;i<Math.floor(d/2);i++)
    win(sign*(w/2+.01),h-.94,-d/2+1.1+i*2,1.3,.9,sign===1?1:3,i);
  box(0,h-1,0,w+.13,.20,d+.13,tier===1?C.red:C.teal);
  const rows=tier===1?2:tier===2?3:4;
  for(let i=0;i<rows;i++){
    const z=(i+.5-rows/2)*d/rows;const ridge=tier===3?2.45:1.55;wedge(0,h,z,w,ridge,d/rows,i%2===0?'#697c83':'#829398');box(0,h+ridge-.035,z+d/rows/2-.075,w,.11,.15,'#afbec1');
    for(let k=0;k<Math.floor(w/3);k++)win((k+.5-Math.floor(w/3)/2)*3,h+.62,z+d/rows/2+.012,2.5,.75,0,k);
  }
  if(tier===3){
    box(-w*.35,h+2.4,-d*.21,3.4,2.3,3,C.metal);box(w*.35,h+2.4,-d*.21,2.5,3.2,2.3,C.dark);
    box(w*.35,h+5.6,-d*.21,2.9,.3,2.7,C.metal);
  }
}
function office(b,tier){
  const {box,floors,entry,roof,win}=b;
  if(tier===1){
    const y=floors({w:12.4,d:8.4,stories:1,storey:4.15,wall:'#e2cead',trim:C.teal,frontCols:4,sideCols:3,skipGround:true});
    entry(4.2,2.4);win(-3.9,1.9,4.21,2.8,2.4,0,0);win(3.9,1.9,4.21,2.8,2.4,0,1);roof(12.6,8.6,y,C.teal,'#b0a896');
  }else if(tier===2){
    box(0,0,0,17.4,3.6,15.4,'#c9b9a2');entry(7.7,3.2);
    for(const x of [-5.5,5.5])win(x,1.9,7.71,4.1,2.5,0,2);
    const y=floors({w:16.4,d:14.5,y:3.6,stories:3,storey:3.4,wall:'#d0d3ca',trim:'#5a8d91',frontCols:6,sideCols:5});roof(16.6,14.7,y,C.dark,'#89918e');
    for(const x of [-8.0,8.0])box(x,3.6,0,.4,y-3.6,14.7,C.sand);
  }else{
    box(0,0,0,22.0,4.3,18.2,'#b3c5bf');entry(9.1,4.4);
    for(let i=0;i<8;i++)win((i-3.5)*2.65,2.05,9.11,2.4,3.2,0,i);
    const y=floors({w:18.8,d:15.8,y:4.3,stories:9,storey:3.4,wall:'#527581',trim:'#c6d6d4',frontCols:8,sideCols:6});
    for(let i=0;i<9;i++){
      const x=(i-4)*2.27;box(x,4.3,7.92,.17,y-4.3,.16,C.frame);box(x,4.3,-7.92,.17,y-4.3,.16,C.frame);
    }
    roof(19.2,16.2,y,C.dark,'#526c75');box(0,y+.26,0,13,2.3,10,'#92a7a5');box(0,y+2.56,0,13.4,.28,10.4,C.teal);
  }
}
const specs=[
  ['zoning-residential-medium-coral-apartments',b=>residential(b,false)],
  ['zoning-residential-high-bayfront-residences',b=>residential(b,true)],
  ['zoning-residential-medium-palm-terraces',b=>residentialVariant(b,false)],
  ['zoning-residential-high-oceanview-tower',b=>residentialVariant(b,true)],
  ['zoning-commercial-medium-palm-plaza',b=>commercial(b,false)],
  ['zoning-commercial-high-sunline-galleria',b=>commercial(b,true)],
  ['zoning-industrial-low-service-workshop',b=>industrial(b,1)],
  ['zoning-industrial-medium-assembly-plant',b=>industrial(b,2)],
  ['zoning-industrial-high-logistics-terminal',b=>industrial(b,3)],
  ['zoning-office-low-palm-court',b=>office(b,1)],
  ['zoning-office-medium-professional-center',b=>office(b,2)],
  ['zoning-office-high-mariner-exchange',b=>office(b,3)],
];
const manifest=JSON.parse(await readFile(file('public/models/manifest.json'),'utf8'));
const measured=JSON.parse(await readFile(file('src/assets/catalog-model-bounds.json'),'utf8'));
let attribution=await readFile(file('public/models/ATTRIBUTION.txt'),'utf8');
const inventory=[],license='https://creativecommons.org/licenses/by/4.0/',evidencePath='asset-licenses/2026-12-30-zoning-buildings.md';
for(const [id,create] of specs){
  const b=builder(id);create(b);const scene=b.finish();
  const bytes=Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true}));
  const sha256=createHash('sha256').update(bytes).digest('hex'),path='models/buildings/'+id+'.glb';
  const parsed=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const bounds=new T.Box3().setFromObject(parsed.scene,true),round=x=>Math.round(x*1e6)/1e6;
  const label=id.replace('zoning-','').split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');
  const credit=label+' by OpenVice contributors, CC BY 4.0 ('+license+')';
  const metadata={id,path,category:'buildings',originalPath:'scripts/models/export-zoning-buildings.mjs',bytes:bytes.length,sha256,creator:'OpenVice contributors',source:'https://github.com/Jan-coder103/openvice/blob/main/scripts/models/export-zoning-buildings.mjs',license:'CC-BY-4.0',licenseUrl:license,attribution:credit,licenseEvidence:'original-openvice-zoning-authored',modified:false,redistribution:{status:'approved',reviewedOn:'2026-12-30',decision:'D-198',evidencePath,sha256}};
  const dimensions={animations:[],materials:['Zoning facade palette'],sha256,min:bounds.min.toArray().map(round),max:bounds.max.toArray().map(round)};
  if(write){
    await writeFile(file('public/'+path),bytes);const i=manifest.models.findIndex(m=>m.id===id);if(i<0)manifest.models.push(metadata);else manifest.models[i]=metadata;measured[id]=dimensions;
    if(!attribution.includes(path+'\n'))attribution+='\n'+path+'\n'+credit+'\n';
  }else{
    if(!(await readFile(file('public/'+path))).equals(bytes)||JSON.stringify(manifest.models.find(m=>m.id===id))!==JSON.stringify(metadata)||JSON.stringify(measured[id])!==JSON.stringify(dimensions))throw Error('Stale zoning asset metadata: '+id);
  }
  inventory.push('| '+id+' | '+sha256+' | '+bytes.length+' | '+bounds.getSize(new T.Vector3()).toArray().map(x=>x.toFixed(2)).join(' × ')+' |');
  console.log(id,bytes.length,bounds.getSize(new T.Vector3()).toArray().map(x=>x.toFixed(2)).join(' × '));
}
if(write){
  await writeFile(file('public/models/manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await writeFile(file('src/assets/catalog-model-bounds.json'),JSON.stringify(measured,null,2)+'\n');
  await writeFile(file('public/models/ATTRIBUTION.txt'),attribution);
  await writeFile(file(evidencePath),'# F143 original zoning building review\n\nD-198 / R002 / R020 / R084: original native-metre building geometry generated for OpenVice with the explicitly assigned F143 scope, using the existing Three.js toolchain. No external model, image or trademark assets. Distributed under the same CC BY 4.0 art license and credited to OpenVice contributors. Technical review binds exact GLBs, dimensions and hashes; owner native visual acceptance remains open.\n\nRegenerate only intentionally: `node scripts/models/export-zoning-buildings.mjs --write`; without --write, verifies exact files and metadata.\n\n| ID | SHA-256 | Bytes | Native width × height × depth (m) |\n|---|---|---:|---|\n'+inventory.join('\n')+'\n');
}
