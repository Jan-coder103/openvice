// Original geometry created by Codex for OpenVice, CC BY 4.0. Generator code: MIT.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const palette={rubber:0x20272c,metal:0x87969b,glass:0x254751,white:0xf0e8ce,red:0xc85645,blue:0x427e96,teal:0x4ca998,yellow:0xe9b74d,wood:0x98704e,green:0x4c7550,dark:0x343e45};
export const specifications=[['sport-motorbike','vehicles/land'],['compact-sedan','vehicles/land'],['sports-coupe','vehicles/land'],['supercar','vehicles/land'],['motor-scooter','vehicles/land'],['jet-ski','vehicles/water'],['police-station','buildings'],['big-mall','buildings'],['supermarket','buildings'],['stilt-beach-house','buildings'],['mangrove-tree','vegetation']];
export function createModel(id,revision=3){
 const g=new T.Group();g.name=id;const mats=new Map();
 function add(geo,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){const color=palette[c]??c;if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.85,metalness:0,flatShading:true}));const m=new T.Mesh(geo,mats.get(color));m.position.set(x,y,z);m.rotation.set(rx,ry,rz);g.add(m);return m;}
 const box=(w,h,d,c,x,y,z,rx=0,ry=0,rz=0)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
 const cyl=(r,rt,h,c,x,y,z,rx=0,rz=0,n=8)=>add(new T.CylinderGeometry(rt,r,h,n),c,x,y,z,rx,0,rz);
 function beam(a,b,r,c){const av=new T.Vector3(...a),bv=new T.Vector3(...b),v=bv.clone().sub(av);const m=add(new T.CylinderGeometry(r,r,v.length(),6),c,...av.clone().add(bv).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());}
 // Loft rectangular cross-sections along Z; narrow shoulders give faceted bodywork.
 function loft(sections,c){const verts=[],idx=[];for(const [z,w,lo,hi] of sections)verts.push(-w/2,lo,z,w/2,lo,z,w/2,hi,z,-w/2,hi,z);for(let i=0;i<sections.length-1;i++)for(let j=0;j<4;j++){const a=i*4+j,b=i*4+(j+1)%4;idx.push(a,b,b+4,a,b+4,a+4);}idx.push(0,2,1,0,3,2);const k=(sections.length-1)*4;idx.push(k,k+1,k+2,k,k+2,k+3);const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();add(geo,c);}
 function wheel(x,z,r=.32,y=r){cyl(r,r,.21,'rubber',x,y,z,0,Math.PI/2,12);cyl(r*.57,r*.57,.225,'metal',x,y,z,0,Math.PI/2,8);cyl(r*.21,r*.21,.24,'dark',x,y,z,0,Math.PI/2);}
 if(['compact-sedan','sports-coupe','supercar'].includes(id)){
 const sedan=id==='compact-sedan',supercar=id==='supercar',L=sedan?4.25:supercar?4.65:4.5,W=sedan?1.76:supercar?2:1.88,H=sedan?1.44:supercar?1.12:1.25,c=sedan?'teal':supercar?'yellow':'red';
 loft([[-L/2,W*.83,.40,.65],[-L*.36,W,.35,.82],[L*.32,W,.35,.78],[L/2,W*.86,.43,.65]],c);
 loft([[-L*.28,W*.85,.77,.80],[-L*.12,W*.70,.79,H],[L*.16,W*.70,.79,H],[L*.32,W*.83,.77,.80]],'glass');
 box(W*.72,.055,L*.29,c,0,H+.015,L*.02);
 for(const x of [-W*.5,W*.5])for(const z of [-L*.31,L*.30])wheel(x,z,supercar?.35:.32);
 for(const side of [-1,1]){box(.065,.55,.09,c,side*W*.365,H-.24,L*.04);box(.18,.12,.24,c,side*(W*.55),1,-L*.15);box(.055,.035,.23,'metal',side*(W*.503),.84,L*.13);box(.06,.10,L*.55,'dark',side*W*.505,.39,0);}
 for(const x of [-W*.32,W*.32]){box(W*.22,.10,.045,'white',x,.65,-L/2-.012);box(W*.25,.085,.045,'red',x,.65,L/2+.012);}
 box(W*.43,.14,.045,'dark',0,.46,-L/2-.015);box(.32,.13,.045,'white',0,.49,L/2+.02);
 if(revision>1){for(const x of [-W*.32,W*.32])box(.26,.06,.025,'dark',x,.46,L/2+.045);if(!sedan){box(W*.88,.06,.26,'dark',0,.95,L*.40);for(const x of [-W*.30,W*.30])box(.06,.17,.08,'dark',x,.85,L*.40);}if(supercar){for(const x of [-.88,.88])box(.04,.22,.52,'dark',x,.64,.48);for(const x of [-.54,.54])box(.25,.055,.65,'dark',x,.81,-1.23);}}
 }else if(id==='sport-motorbike'||id==='motor-scooter'){
 const scooter=id==='motor-scooter',c=scooter?'teal':'red',r=scooter?.24:.32;wheel(0,-.73,r);wheel(0,.73,r);
 beam([0,r,-.73],[0,1.05,-.43],.055,'metal');beam([0,r,.73],[0,.66,0],.065,'dark');
 box(.40,.27,.68,'dark',0,.48,.12);box(.43,.11,.73,'rubber',0,.88,.25);
 if(scooter){box(.52,.65,.14,c,0,.68,-.46,-.17);box(.48,.08,.70,'dark',0,.32,0);box(.49,.34,.65,c,0,.57,.45);}else{loft([[-.60,.20,.63,.94],[-.30,.48,.48,.92],[.12,.34,.48,.78]],c);add(new T.IcosahedronGeometry(.27,0),c,0,.91,-.02).scale.set(.8,.65,1.3);loft([[.25,.36,.78,.85],[.78,.18,.88,.94]],c);box(.32,.30,.055,'glass',0,1.14,-.47,-.40);}
 beam([-.36,1.12,-.45],[.36,1.12,-.45],.04,'dark');box(.24,.12,.055,'white',0,.97,-.58);box(.22,.08,.04,'red',0,.83,.80);
 if(revision>1){for(const x of [-.30,.30]){beam([x,1.1,-.44],[x*1.35,1.33,-.43],.022,'metal');box(.16,.10,.07,'dark',x*1.35,1.33,-.43);}beam([.24,.39,.2],[.24,.40,.82],.07,'metal');}
 }else if(id==='jet-ski'){
 loft([[-1.55,.14,.23,.47],[-.95,1.10,.10,.64],[.50,1.18,.08,.55],[1.35,.80,.14,.42]],'teal');loft([[-1.15,.42,.49,.73],[-.35,.72,.48,.80],[.95,.58,.43,.65]],'white');box(.43,.15,1.2,'rubber',0,.75,.30);beam([0,.7,-.5],[0,1.02,-.58],.065,'dark');beam([-.32,1.02,-.58],[.32,1.02,-.58],.04,'dark');for(const x of [-.48,.48])box(.17,.045,1.48,'dark',x,.53,.30);if(revision>1){box(.35,.15,.06,'dark',0,.30,1.38);box(.31,.10,.34,'glass',0,.88,-.65,-.3);}
 }else if(id==='mangrove-tree'){
 cyl(.23,.14,2.7,'wood',0,2,0);for(let i=0;i<9;i++){const a=i*Math.PI*2/9,x=Math.cos(a),z=Math.sin(a);beam([x*1.5,0,z*1.5],[x*.65,1.1,z*.65],.085,'wood');beam([x*.65,1.1,z*.65],[0,2,0],.10,'wood');beam([0,2,0],[x*1.15,3.3,z*1.15],.085,'wood');add(new T.IcosahedronGeometry(1.05,0),i%2?'green':0x648451,x*1.12,3.4+(i%3)*.25,z*1.12).scale.set(1,.65,1);}add(new T.IcosahedronGeometry(1.25,0),'green',0,3.9,0).scale.set(1,.65,1);
 }else{
 const police=id==='police-station',mall=id==='big-mall',market=id==='supermarket',house=id==='stilt-beach-house';const w=mall?40:market?22:police?16:10,d=mall?26:market?15:police?12:8,h=mall?8:market?5:police?5.8:3.3,base=house?2.5:0,c=house?'teal':police?'white':market?0xe8c59b:0xe1b4a1;
 box(w,h,d,c,0,base+h/2,0);box(w+.4,.25,d+.4,'white',0,base+h,0);box(w+.15,.25,d+.15,police?'blue':'wood',0,base+.25,0);
 const front=-d/2-.055;
 function sign(word,y,width){const chars={P:['11110','10001','10001','11110','10000','10000','10000'],O:['01110','10001','10001','10001','10001','10001','01110'],L:['10000','10000','10000','10000','10000','10000','11111'],I:['111','010','010','010','010','010','111'],C:['01111','10000','10000','10000','10000','10000','01111'],E:['11111','10000','10000','11110','10000','10000','11111'],M:['10001','11011','10101','10101','10001','10001','10001'],A:['01110','10001','10001','11111','10001','10001','10001'],R:['11110','10001','10001','11110','10100','10010','10001'],K:['10001','10010','10100','11000','10100','10010','10001'],T:['11111','00100','00100','00100','00100','00100','00100']};const unit=width/(word.length*6);box(width+.5,unit*9,.12,police?'blue':'teal',0,y,front-.14);let cursor=-width/2;for(const letter of word){const rows=chars[letter];for(let row=0;row<7;row++)for(let col=0;col<rows[row].length;col++)if(rows[row][col]==='1')box(unit*.88,unit*.88,.04,'white',-(cursor+col*unit),y+(3-row)*unit,front-.23);cursor+=unit*6;}}
 if(revision>2&&!house)sign(police?'POLICE':mall?'MALL':'MARKET',mall?6.2:police?4.65:4.15,mall?9:police?4.2:4.8);
for(let x=-w/2+1.6;x<w/2-1;x+=2.6){box(1.8,house?1.35:2.1,.10,'white',x,base+2,front);box(1.60,house?1.15:1.9,.12,'glass',x,base+2,front-.02);box(.05,house?1.2:1.9,.14,'white',x,base+2,front-.03);}
 box(2.4,2.6,.15,'blue',0,base+1.3,front-.08);box(2.1,2.3,.16,'glass',0,base+1.25,front-.09);box(.06,2.4,.18,'white',0,base+1.25,front-.10);
 if(house){for(const x of [-4,0,4])for(const z of [-3.3,3.3])box(.27,base,.27,'wood',x,base/2,z);box(11,.20,2.3,'wood',0,base-.12,-5);for(const x of [-5.2,5.2]){box(.12,1.05,2.2,'white',x,base+.5,-5);box(.15,.12,2.3,'white',x,base+1.05,-5);}for(let x=-5;x<=5;x+=.5)if(Math.abs(x)>1.1)box(.055,1,.055,'white',x,base+.5,-6.05);for(let i=0;i<10;i++)box(1.8,.25,(10-i)*.30,'wood',0,(i+1)*.25,-6-(10-i)*.15);const roof=new T.CylinderGeometry(0,1,1,4,1);const m=add(roof,'red',0,base+h+.85,0,0,Math.PI/4);m.scale.set(w*.79,1.7,d*.80);}
 else{box(w*.55,.18,2.4,police?'blue':'teal',0,3.3,front-.95);for(const x of [-w*.25,w*.25])box(.18,3.2,.18,'white',x,1.6,front-1.8);box(w,.55,.18,police?'blue':market?'teal':'red',0,h-.6,front-.04);if(mall){box(10,2.1,5,'teal',0,h+1.1,-3);for(let x=-3;x<=3;x+=1.5)box(1.2,1.5,.1,'glass',x,h+1.1,-5.56);}
 if(revision>1){for(const x of [-w*.26,w*.26]){box(2.4,.7,1.8,'metal',x,h+.55,2);for(let j=0;j<4;j++)box(2.2,.04,.05,'dark',x,h+.92,1.4+j*.35);}for(const x of [-w/2+.3,w/2-.3])for(let z=-d/2+2;z<d/2;z+=3)box(.12,1.5,1.8,'glass',x,2.2,z);}
 if(police){beam([w/2-1,0,-d/2-2],[w/2-1,8,-d/2-2],.06,'metal');box(1.3,.75,.04,'blue',w/2-1.65,7.4,-d/2-2);const badge=add(new T.CylinderGeometry(.40,.40,.08,5),'yellow',3,4.6,front-.17,Math.PI/2);}
 }
 }
 g.updateMatrixWorld(true);
 // Merge by palette material: few draw calls while retaining flat normals.
 const merged=new T.Group();merged.name=id;for(const material of mats.values()){const parts=g.children.filter(m=>m.material===material).map(m=>{const a=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();a.deleteAttribute("uv");a.applyMatrix4(m.matrixWorld);return a;});if(parts.length)merged.add(new T.Mesh(mergeGeometries(parts),material));}
 const floor=new T.Box3().setFromObject(merged).min.y;if(id==='mangrove-tree')for(const mesh of merged.children)mesh.geometry.translate(0,-floor,0);
 merged.userData={creator:'Codex',license:'CC-BY-4.0',units:'meters',up:'+Y',front:'-Z',revision};return merged;
}
