import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BoxGeometry, Color, DirectionalLight, Line, BufferGeometry, Mesh, MeshBasicMaterial, Scene,
} from 'three/webgpu';
import { createWireframeView } from '../src/rendering/wireframe-view.ts';

test('wireframe view draws grey faces then lines and restores the scene', () => {
  const scene = new Scene();
  scene.background = new Color(0x268d9b);
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xff0000 }));
  const line = new Line(new BufferGeometry(), new MeshBasicMaterial({ color: 0x00ff00 }));
  const sun = new DirectionalLight(0xffd0a1, 2);
  scene.add(mesh, line, sun);
  const renderer = { autoClear: true, shadowMap: { autoUpdate: true } };
  const view = createWireframeView(scene, renderer);

  const passes = [];
  view.render(() => passes.push('normal'));
  assert.deepEqual(passes, ['normal']);
  assert.equal(scene.overrideMaterial, null);

  view.setEnabled(true);
  assert.equal(view.snapshot().enabled, true);
  view.render(() => {
    passes.push({
      material: scene.overrideMaterial?.type,
      wireframe: scene.overrideMaterial?.wireframe === true,
      grey: scene.overrideMaterial?.color?.getHexString(),
      background: scene.background?.getHexString(),
      lineVisible: line.visible,
      receiveShadow: mesh.receiveShadow,
      sun: sun.color.getHexString(),
      autoClear: renderer.autoClear,
      shadowAutoUpdate: renderer.shadowMap.autoUpdate,
    });
  });
  const [, faces, lines] = passes;
  assert.equal(faces.material, 'MeshStandardMaterial');
  assert.equal(faces.wireframe, false);
  assert.equal(faces.grey, 'b4b4b4');
  assert.equal(lines.wireframe, true);
  assert.equal(lines.grey, '161616');
  for (const pass of [faces, lines]) {
    assert.equal(pass.background, '8a8a8a');
    assert.equal(pass.lineVisible, false);
    assert.equal(pass.receiveShadow, true);
    assert.equal(pass.sun, 'ffffff');
  }
  assert.equal(faces.autoClear, true);
  assert.equal(lines.autoClear, false);
  assert.equal(lines.shadowAutoUpdate, false);

  // Everything returns to the authored state for the next normal frame.
  assert.equal(scene.overrideMaterial, null);
  assert.equal(scene.background.getHexString(), '268d9b');
  assert.equal(line.visible, true);
  assert.equal(mesh.receiveShadow, false);
  assert.equal(sun.color.getHexString(), 'ffd0a1');
  assert.equal(renderer.autoClear, true);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  view.dispose();
});
