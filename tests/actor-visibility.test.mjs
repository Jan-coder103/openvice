import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Box3, BufferGeometry, DetachedBindMode, Float32BufferAttribute, Group,
  MeshStandardMaterial, PerspectiveCamera, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three/webgpu';
import { ActorVisibilityPipeline, buildJointBoxes, updateActorBounds } from '../src/rendering/actor-visibility.ts';

function rig() {
  const root = new Group();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-.3,0,0,.4,1,.2,0,1.3,-.24],3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute([0,1,0,0,0,1,0,0,1,0,0,0],4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute([.75,.25,0,0,.35,.65,0,0,1,0,0,0],4));
  const joint = new Bone(), limb = new Bone();
  limb.position.y = .6;
  joint.add(limb);
  const mesh = new SkinnedMesh(geometry,new MeshStandardMaterial());
  root.add(mesh); mesh.add(joint);
  root.updateMatrixWorld(true);
  mesh.bind(new Skeleton([joint,limb]));
  mesh.frustumCulled = false;
  return { root, mesh, joint, limb };
}

test('F056 blend bounds enclose the posed vertices across transforms and large world coordinates', () => {
  const {root,mesh,joint,limb}=rig();
  const joints=buildJointBoxes(mesh).map(({index,box})=>({bone:mesh.skeleton.bones[index],
    center:box.getCenter(new Vector3()), half:box.getSize(new Vector3()).multiplyScalar(.5)}));
  const actual=new Vector3(), bounds=new Box3();
  for(let n=0;n<36;n++){
    root.position.set(1195+n,-.9+n*.1,-203);
    root.rotation.set(n/12,n/7,n/29);
    root.scale.set(.7,1.1,1.3);
    joint.rotation.set(n/9,0,n/4);
    limb.position.set(n/33,.6,-.3);
    limb.rotation.set(n/3,n/2,n/5);
    limb.scale.set(.8,1.25,1.1);
    root.updateMatrixWorld(true);
    assert.ok(updateActorBounds(joints,bounds));
    for(let i=0;i<3;i++){
      mesh.getVertexPosition(i,actual).applyMatrix4(mesh.matrixWorld);
      assert.ok(bounds.containsPoint(actual),JSON.stringify({n,i,actual,bounds}));
    }
  }
});

test('F056 right-edge limb, re-entry and independent shadow camera preserve visibility', () => {
  const {root,mesh,limb}=rig(), source=rig();
  const camera = new PerspectiveCamera(60,1,.1,100), sun = new PerspectiveCamera(85,1,.1,100);
  camera.updateMatrixWorld();sun.updateMatrixWorld();
  const pipeline = new ActorVisibilityPipeline(camera);
  pipeline.register(root, source.root);
  const testView=()=>{root.updateMatrixWorld(true);pipeline.begin(camera,{});return pipeline.isCulled(mesh,camera);};
  root.position.set(10,0,-5);
  assert.equal(testView(),true);
  pipeline.begin(sun,{});
  assert.equal(pipeline.isCulled(mesh,sun),false);
  assert.equal(mesh.frustumCulled,false);
  assert.equal(mesh.visible,true);
  root.position.x=4;
  assert.equal(testView(),true);
  limb.position.x=-3; // A live animation reaches into the screen before the root does.
  assert.equal(testView(),false);
  limb.position.x=0;root.position.x=0;
  assert.equal(testView(),false);
});

test('F056 unsupported displacement, morphing and abnormal weights keep original visibility', () => {
  const {root,mesh}=rig();
  mesh.geometry.getAttribute('skinWeight').setX(0,-1);
  assert.equal(buildJointBoxes(mesh),undefined);
  mesh.geometry.getAttribute('skinWeight').setX(0,.75);
  mesh.geometry.morphAttributes.position=[mesh.geometry.getAttribute('position')];
  assert.equal(buildJointBoxes(mesh),undefined);
  mesh.geometry.morphAttributes.position=[];
  mesh.material.displacementMap={};
  assert.equal(buildJointBoxes(mesh),undefined);
  mesh.material.displacementMap=null;
  mesh.bindMode=DetachedBindMode;
  assert.equal(buildJointBoxes(mesh),undefined);
  const camera=new PerspectiveCamera(60,1,.1,100);
  const pipeline=new ActorVisibilityPipeline(camera);
  pipeline.register(root,root);
  root.position.set(50,0,-5);root.updateMatrixWorld(true);
  camera.updateMatrixWorld();pipeline.begin(camera,{});
  assert.equal(pipeline.isCulled(mesh,camera),false);
});
