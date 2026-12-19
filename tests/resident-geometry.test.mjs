import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { combineResidentGeometry } from '../src/rendering/resident-geometry.ts';

const asset = new URL('../public/models/characters/suburban-resident-a9db9c.glb', import.meta.url);
const load = async () => new GLTFLoader().parseAsync(Uint8Array.from(await readFile(asset)).buffer, '');
function meshes(root) {
  const skins = [];
  root.traverse(node => { if (node.isSkinnedMesh) skins.push(node); });
  return skins;
}

test('F056 consolidates the shipped resident without changing indexed attributes, animated vertices or held-item bones', async () => {
  const original = await load(), candidate = await load();
  const before = meshes(original.scene);
  assert.equal(before.length, 5);
  assert.equal(combineResidentGeometry(candidate.scene, candidate.animations), true);
  assert.equal(meshes(candidate.scene).length, 1);
  assert.equal(meshes(candidate.scene)[0].geometry.index.count, 3047 * 3);
  assert.equal(meshes(candidate.scene)[0].geometry.groups.length, 0);
  const merged = meshes(candidate.scene)[0].geometry;
  let indexOffset = 0, vertexOffset = 0;
  for (const {geometry} of before) {
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const actual = merged.getAttribute(name);
      const data = (a) => Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength);
      const expected = data(attr);
      assert.deepEqual(data(actual).subarray(vertexOffset * attr.itemSize * attr.array.BYTES_PER_ELEMENT,
        vertexOffset * attr.itemSize * attr.array.BYTES_PER_ELEMENT + expected.length), expected, name);
    }
    for (let i = 0; i < geometry.index.count; i++) {
      assert.equal(merged.index.getX(indexOffset++), vertexOffset + geometry.index.getX(i));
    }
    vertexOffset += geometry.getAttribute('position').count;
  }

  for (let clip = 0; clip < original.animations.length; clip++) {
    const rigs = [clone(original.scene), clone(candidate.scene)];
    for (const [i, rig] of rigs.entries()) {
      rig.rotation.y = .3;
      rig.position.set(1184, .024, -154);
      rig.scale.setScalar(.91);
      const mixer = new AnimationMixer(rig);
      mixer.clipAction([original, candidate][i].animations[clip]).play();
      mixer.setTime([.143, .467, .689][clip]);
      // Exercise shared skeleton overlays and bone attachments beyond the authored gait clips.
      rig.getObjectByName('RightArm').rotateX(-.37);
      rig.updateMatrixWorld(true);
    }
    const skin = meshes(rigs[1])[0];
    const a = new Vector3(), b = new Vector3();
    assert.deepEqual(rigs[0].getObjectByName('RightHand').getWorldPosition(a).toArray(),
      rigs[1].getObjectByName('RightHand').getWorldPosition(b).toArray());
    let offset = 0;
    for (const mesh of meshes(rigs[0])) {
      for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
        mesh.getVertexPosition(i, a).applyMatrix4(mesh.matrixWorld);
        skin.getVertexPosition(offset++, b).applyMatrix4(skin.matrixWorld);
        assert.ok(a.equals(b), `clip ${clip}, vertex ${offset}`);
      }
    }
  }
});

test('F056 keeps the original meshes atomically if bind data, transform or tracks differ', async () => {
  for (const edit of [
    (source, pieces) => { pieces[1].skeleton.boneInverses[0].elements[12] = 2; },
    (source, pieces) => { pieces[1].parent.position.x = .001; },
    (source) => { source.animations[0].tracks[0].name = 'attach-hair.position'; },
  ]) {
    const source = await load();
    const before = meshes(source.scene);
    const originalGeometry = before[0].geometry;
    edit(source, before);
    assert.equal(combineResidentGeometry(source.scene, source.animations), false);
    assert.deepEqual(meshes(source.scene), before);
    assert.equal(before[0].geometry, originalGeometry);
  }
});
