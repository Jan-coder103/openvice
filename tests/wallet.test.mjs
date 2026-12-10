import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet } from '../src/gameplay/wallet.ts';
const delivery = { id:'parcel:1',amount:150,label:'Delivery complete' };

test('F057 wallet starts empty, credits a completion once, and hides its notice without changing cash',()=>{
  const wallet = createWallet();
  assert.deepEqual(wallet.snapshot(),{balance:0,notice:null});
  assert.equal(wallet.credit(delivery),true);
  assert.equal(wallet.credit(delivery),false);
  assert.deepEqual(wallet.snapshot(),{balance:150,notice:delivery});
  wallet.step(3.49);
  assert.deepEqual(wallet.snapshot().notice,delivery);
  wallet.step(.02);
  assert.deepEqual(wallet.snapshot(),{balance:150,notice:null});
  assert.equal(wallet.credit({ ...delivery,id:'parcel:2' }),true);
  assert.equal(wallet.snapshot().balance,300);
  assert.equal(createWallet().snapshot().balance,0);
});

test('F057 invalid reward data or an unsafe sum never changes the balance',()=>{
  const wallet=createWallet();
  for(const amount of [0,-5,1.3,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
    assert.equal(wallet.credit({...delivery,amount}),false);
  assert.equal(wallet.credit({...delivery,id:' '}),false);
  assert.equal(wallet.credit({...delivery,label:' '}),false);
  assert.equal(wallet.credit({...delivery,amount:Number.MAX_SAFE_INTEGER}),true);
  assert.equal(wallet.credit({...delivery,id:'another'}),false);
  assert.equal(wallet.snapshot().balance,Number.MAX_SAFE_INTEGER);
});
