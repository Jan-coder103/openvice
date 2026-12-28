/** Portable, bounded original-site triangle snapshot. Signed centimetres
 * relative to the placement pivot, per-face linear RGB/finish bytes; LE.
 * No GLB, script, URL, or source-world pointer is accepted from JSON. */
export type OriginalDetail = { xyz:string; rgb:string; finish:string; collider:string; bounds:[number,number,number,number] };
export const DETAIL_TRIANGLE_LIMIT=80_000;
const to64=(bytes:Uint8Array)=>{let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);};
const from64=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
function cm64(points:readonly number[]){
  const bytes=new Uint8Array(points.length*2),view=new DataView(bytes.buffer);
  for(let i=0;i<points.length;i++){const n=Math.round(points[i]!*100);if(!Number.isFinite(n)||n< -32768||n>32767)throw Error('Original site exceeds detail coordinate range.');view.setInt16(i*2,n,true);}
  return to64(bytes);
}
function decodeCM(value:string){
  const bytes=from64(value),view=new DataView(bytes.buffer),out=new Float32Array(bytes.length/2);
  for(let i=0;i<out.length;i++)out[i]=view.getInt16(i*2,true)/100;
  return out;
}
function bounds(points:Float32Array):OriginalDetail['bounds']{
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
  for(let i=0;i<points.length;i+=3){a=Math.min(a,points[i]!);b=Math.max(b,points[i]!);c=Math.min(c,points[i+2]!);d=Math.max(d,points[i+2]!);}
  return [a,b,c,d].map(n=>Math.round(n*100)/100) as OriginalDetail['bounds'];
}
export function encodeOriginalDetail(positions:number[],colors:number[],finish:number[],collision:number[]):OriginalDetail{
  const xyz=cm64(positions);
  return {xyz,rgb:to64(Uint8Array.from(colors.map(x=>Math.max(0,Math.min(255,Math.round(x*255)))))),
    finish:to64(Uint8Array.from(finish)),collider:cm64(collision),bounds:bounds(decodeCM(xyz))};
}
/** Validate exact payload lengths before allocating decoded arrays. */
export function readOriginalDetail(value:unknown):{detail:OriginalDetail;triangles:number}{
  if(!value||typeof value!=='object')throw Error('Invalid original site detail.');
  const v=value as Record<string,unknown>;
  function payload(key:string,max:number){
    const s=v[key];if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Invalid original site payload.');
    return s;
  }
  const xyz=payload('xyz',DETAIL_TRIANGLE_LIMIT*18),rgb=payload('rgb',DETAIL_TRIANGLE_LIMIT*3),finish=payload('finish',DETAIL_TRIANGLE_LIMIT),collider=payload('collider',DETAIL_TRIANGLE_LIMIT*18);
  const bytes=from64(xyz),triangles=bytes.length/18;
  if(!Number.isInteger(triangles)||triangles<1||from64(rgb).length!==triangles*3||from64(finish).length!==triangles||from64(collider).length%18!==0)throw Error('Mismatched original site triangles.');
  if(!Array.isArray(v.bounds)||v.bounds.length!==4||v.bounds.some(x=>typeof x!=='number'||!Number.isFinite(x)))throw Error('Invalid original site bounds.');
  const measured=bounds(decodeCM(xyz));
  if(measured.some((x,i)=>x!== (v.bounds as number[])[i]))throw Error('Incorrect original site bounds.');
  return {detail:{xyz,rgb,finish,collider,bounds:measured},triangles:triangles+from64(collider).length/18};
}
export function decodeOriginalDetail(detail:OriginalDetail){
  const positions=decodeCM(detail.xyz),rgb=from64(detail.rgb),f=from64(detail.finish),colors=new Float32Array(positions.length),finish=new Float32Array(positions.length/3);
  for(let i=0;i<f.length;i++)for(let j=0;j<3;j++){
    colors.set([rgb[i*3]!/255,rgb[i*3+1]!/255,rgb[i*3+2]!/255],i*9+j*3);finish[i*3+j]=f[i]!;
  }
  const vertices=decodeCM(detail.collider);
  return {positions,colors,finish,waterDepth:0,collider:vertices.length?{vertices,indices:Uint32Array.from({length:vertices.length/3},(_,i)=>i)}:null};
}
