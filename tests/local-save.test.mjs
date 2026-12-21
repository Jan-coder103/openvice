import { DEFAULT_CHANNEL_VOLUMES } from '../src/audio/settings.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSave, decodeProgress, SAVE_KEY, SAVE_VERSION, readAudioSettings, writeAudioSettings } from '../src/gameplay/local-save.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { createDeliveries } from '../src/gameplay/deliveries.ts';
import { createVehicleJobs } from '../src/gameplay/vehicle-jobs.ts';

const sample = {version:SAVE_VERSION, place:{worldRevision:6,x:227,z:18}, balance:150,
  completedDeliveries:['harbor-parcel'], vehicleDeliveries:1,
  garage:{source:'parked:6',definition:'delivery-van',scale:.84,integrity:.63,paint:'teal'}};
function memory() {
  const values = new Map(), writes = [];
  return {values,writes,getItem:key=>values.get(key)??null,
    setItem(key,value){values.set(key,value);writes.push(key);},
    removeItem(key){values.delete(key);}};
}

test('F074 serializes one versioned origin-local checkpoint and de-duplicates identical writes', () => {
  const store = memory(), first = createLocalSave(()=>store);
  assert.equal(first.load(),null);
  assert.equal(first.write(sample),true);
  assert.equal(first.write(sample),true);
  assert.equal(store.writes.length,1);
  assert.deepEqual(createLocalSave(()=>store).load(),sample);
  writeAudioSettings(()=>store,{volume:.4,muted:true});
  assert.equal(first.reset(),true);
  assert.equal(first.load(),null);
  assert.deepEqual(readAudioSettings(()=>store),{volume:.4,muted:true,channels:DEFAULT_CHANNEL_VOLUMES});
  const noPlace = decodeProgress(JSON.stringify({...sample,place:{x:'water',z:1,worldRevision:6}}));
  assert.equal(noPlace.place,null);
  assert.equal(noPlace.balance,150);
});

test('F074 malformed or future saves are never overwritten without reset', () => {
  for (const raw of ['{broken',JSON.stringify({...sample,version:99}),JSON.stringify({...sample,balance:-20}),
    JSON.stringify({...sample,garage:{...sample.garage,paint:'unknown'}})]) {
    const store = memory();
    store.setItem(SAVE_KEY,raw);
    const save = createLocalSave(()=>store);
    assert.equal(save.load(),null);
    assert.equal(save.status(),'unreadable');
    assert.equal(save.write(sample),false);
    assert.equal(store.getItem(SAVE_KEY),raw);
    assert.equal(save.reset(),true);
    assert.equal(save.write(sample),true);
  }
  const store = createLocalSave(()=>{throw Error('Storage disabled');});
  assert.equal(store.load(),null);
  assert.equal(store.write(sample),false);
  assert.equal(store.reset(),false);
  assert.equal(store.status(),'unavailable');
});

test('F074/F087 hydrated balance keeps completed routes and repeatable payouts credit once each', () => {
  const wallet = createWallet(sample.balance);
  const a={name:'Market',x:0,z:0}, b={name:'Marina',x:10,z:0};
  const parcel = createDeliveries([{id:'harbor-parcel',title:'Parcel',reward:150,pickup:a,dropoff:b}],
    wallet.credit,sample.completedDeliveries);
  // F087 jobs repeat after a reload; the restored completion only resumes
  // the rotation, and each handover credits exactly once.
  assert.equal(parcel.interact(a),true);
  assert.equal(parcel.interact(b),true);
  assert.equal(parcel.interact(b),false);
  assert.deepEqual(parcel.snapshot().completed,['harbor-parcel']);
  assert.equal(wallet.snapshot().balance,150+150+75);
  const def={id:'van',title:'Van',siteId:'parked:6',offer:a,dropoff:b,reward:200};
  const jobs=createVehicleJobs([def],wallet.credit,sample.vehicleDeliveries);
  assert.equal(jobs.active(),null);
  assert.equal(jobs.accept(def,a),true);
  jobs.boarded('parked:6',1);
  assert.equal(jobs.handover(1,b),true);
  assert.equal(jobs.handover(1,b),false);
  assert.equal(wallet.snapshot().balance,150+225+200);
  assert.equal(jobs.snapshot().completed,2);
});

test('F074 authored solid footprints reject a saved position entirely inside a triangle shell', async () => {
  const { isInsideBuildingSolid } = await import('../src/world/island.ts');
  assert.equal(isInsideBuildingSolid({x:197,z:-125},.35),true);
  assert.equal(isInsideBuildingSolid({x:216,z:10.02},.35),false);
});

test('F096 audio preferences preserve old master settings and default invalid categories individually', () => {
  const store = memory();
  store.setItem('openvice.audio', JSON.stringify({ volume: .4, muted: true,
    channels: { footsteps: .2, engines: 0, siren: 'loud', shots: 9 } }));
  assert.deepEqual(readAudioSettings(() => store), { volume: .4, muted: true,
    channels: { footsteps: .2, engines: 0, siren: 1, shots: 1 } });
  const next = { volume: .6, muted: false, channels: { footsteps: 0, engines: .2, siren: .3, shots: .4 } };
  writeAudioSettings(() => store, next);
  assert.deepEqual(readAudioSettings(() => store), next);
});

test('F119/F120 golden palm IDs and world day round-trip, invalid rejected', () => {
  const base = { version: 1, place: null, balance: 10, completedDeliveries: [],
    vehicleDeliveries: 0, garage: null };
  assert.equal(decodeProgress(JSON.stringify(base)).goldenPalms, undefined);
  const saved = decodeProgress(JSON.stringify({ ...base,
    goldenPalms: ['lifeguard', 'civic-square', 'lifeguard'], worldDay: 9 }));
  assert.deepEqual(saved.goldenPalms, ['lifeguard', 'civic-square']);
  assert.equal(saved.worldDay, 9);
  assert.throws(() => decodeProgress(JSON.stringify({ ...base, goldenPalms: ['nope'] })));
  assert.throws(() => decodeProgress(JSON.stringify({ ...base, goldenPalms: 'lifeguard' })));
  assert.throws(() => decodeProgress(JSON.stringify({ ...base, worldDay: -1 })));
});
