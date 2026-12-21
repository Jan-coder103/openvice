import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BoxGeometry, Color, DirectionalLight, HemisphereLight, InstancedMesh, Line, BufferGeometry, Mesh, MeshBasicMaterial, PointLight, Scene,
} from 'three/webgpu';
import { float } from 'three/tsl';
import { createWireframeView } from '../src/rendering/wireframe-view.ts';

test('wireframe view draws uniform grey faces then lines and restores the scene', () => {
  const scene = new Scene();
  scene.background = new Color(0x268d9b);
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xff0000 }));
  const line = new Line(new BufferGeometry(), new MeshBasicMaterial({ color: 0x00ff00 }));
  const sun = new DirectionalLight(0xffd0a1, .82);
  const fill = new HemisphereLight(0xe2edff, 0x72685a, 1.85);
  const lamp = new PointLight(0xffb45e, 90);
  const tinted = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 2);
  tinted.setColorAt(0, new Color(0xff0000));
  tinted.setColorAt(1, new Color(0x00ff00));
  scene.add(mesh, line, sun, fill, lamp, tinted);
  const renderer = { autoClear: true };
  const shadow = { autoUpdate: true, intensity: .46 };
  const received = [];
  const view = createWireframeView(scene, renderer, () => shadow,
    float(0), material => received.push(material));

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
      flatShading: scene.overrideMaterial?.flatShading === true,
      outputNode: Boolean(scene.overrideMaterial?.outputNode),
      grey: scene.overrideMaterial?.color?.getHexString(),
      background: scene.background?.getHexString(),
      lineVisible: line.visible,
      receiveShadow: mesh.receiveShadow,
      sun: sun.color.getHexString(),
      sunIntensity: sun.intensity,
      fillIntensity: fill.intensity,
      lampIntensity: lamp.intensity,
      instanceColor: tinted.instanceColor,
      shadowIntensity: shadow.intensity,
      autoClear: renderer.autoClear,
      shadowAutoUpdate: shadow.autoUpdate,
    });
  });
  const [, faces, lines] = passes;
  // Faces are unlit node material: uniform grey, darkened only by the
  // shadow-visibility term in the output node. No flat shading, so face
  // normals never tint one triangle differently from its neighbour.
  assert.equal(faces.material, 'MeshBasicNodeMaterial');
  assert.equal(faces.wireframe, false);
  assert.equal(faces.flatShading, false);
  assert.equal(faces.outputNode, true);
  assert.equal(faces.grey, 'c8c8c8');
  assert.equal(received.length, 1);
  assert.equal(lines.wireframe, true);
  assert.equal(lines.grey, '161616');
  for (const pass of [faces, lines]) {
    assert.equal(pass.background, '8a8a8a');
    assert.equal(pass.lineVisible, false);
    assert.equal(pass.receiveShadow, true);
    // Lights stay exactly as authored: the grey pass reads no light at all,
    // only shadow visibility at full strength; instance colours detached.
    assert.equal(pass.sun, 'ffd0a1');
    assert.equal(pass.sunIntensity, .82);
    assert.equal(pass.fillIntensity, 1.85);
    assert.equal(pass.lampIntensity, 90);
    assert.equal(pass.instanceColor, null);
    assert.equal(pass.shadowIntensity, 1);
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
  assert.equal(sun.intensity, .82);
  assert.equal(fill.intensity, 1.85);
  assert.equal(lamp.intensity, 90);
  assert.ok(tinted.instanceColor);
  assert.equal(shadow.intensity, .46);
  assert.equal(renderer.autoClear, true);
  assert.equal(shadow.autoUpdate, true);
  view.dispose();
});
