import test from 'node:test';
import assert from 'node:assert/strict';
import { fitDebugZoom } from '../src/debug/zoom.ts';

test('Diagnostic widening finds a safe five-point step without changing the camera default', () => {
  const tried = [];
  const sample = zoom => { tried.push(zoom); return { zoom }; };
  const fits = ({zoom}) => zoom >= 90;
  assert.deepEqual(fitDebugZoom(75, sample, fits), {percent:90,value:{zoom:90}});
  assert.deepEqual(tried, [75,80,85,90]);
  assert.deepEqual(fitDebugZoom(75, sample, () => false), {percent:100,value:{zoom:100}});
  assert.deepEqual(fitDebugZoom(115, sample, () => false), {percent:115,value:{zoom:115}});
});
