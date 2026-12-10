import { writeFile, mkdir } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as T from 'three';
import { createModel, specifications } from './original-models.mjs';
globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(b=>{this.result=b;this.onloadend?.();});}};
for(const [id,category] of specifications){const model=createModel(id,3);const data=await new GLTFExporter().parseAsync(model,{binary:true});const path=`public/models/${category}/codex-${id}.glb`;await mkdir(`public/models/${category}`,{recursive:true});await writeFile(path,Buffer.from(data));const b=new T.Box3().setFromObject(model),s=b.getSize(new T.Vector3());console.log(id,s.toArray().map(n=>n.toFixed(2)).join(' × '),data.byteLength);}
