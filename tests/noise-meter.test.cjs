'use strict';
// Run: node tests/noise-meter.test.cjs. No browser, timers or dependencies.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const file = process.argv[2] || 'app/noise.js';
const source = fs.readFileSync(file, 'utf8');
const match = source.match(/^([ \t]*)function\s+makeGate\s*\(\s*\)\s*\{[\s\S]*?^\1\}\s*$/m);
assert.ok(match, 'Expected a self-contained makeGate() function');
const makeGate = vm.runInNewContext('(' + match[0] + ')', {}, {filename:file});
const HIGH = 70, THRESHOLD = 55, LOW = 30;
const checks = [];
const test = (name, check) => checks.push([name,check]);

function timeline(step=10) {
  const gate = makeGate(), rings = [];
  let now = 0;
  // A block [start, start+length) consists of samples every step milliseconds.
  function feed(value,length,limit=THRESHOLD) {
    assert.equal(length%step,0,'Use a whole number of samples');
    const end=now+length;
    for (;now<end;now+=step) {
      const result=gate.sample(value,limit,now);
      assert.equal(typeof result,'boolean','sample must return a boolean');
      if (result) {
        assert.ok(value>limit, 'A low sample must never ring');
        rings.push(now);
      }
    }
  }
  function expect(...windows) {
    assert.equal(rings.length, windows.length, 'Bell timestamps (ms): '+JSON.stringify(rings)+' expected '+JSON.stringify(windows));
    windows.forEach((range,i)=>{
      const [first,last]=Array.isArray(range) ? range : [range,range];
      assert.ok(rings[i]>=first && rings[i]<=last, 'Bell at '+rings[i]+' ms outside '+first+'–'+last+' ms');
    });
  }
  return {gate,feed,expect,jump(ms){now+=ms;}};
}

test('Two seconds exactly, continuous noise triggers only once',({feed,expect})=>{
  feed(HIGH,2000);expect();feed(HIGH,10);expect(2000);feed(HIGH,9000);expect(2000);
});
test('Silence, equality, isolated claps and far-apart peaks never ring',({feed,expect})=>{
  feed(LOW,10000);feed(THRESHOLD,4000);
  for(let n=0;n<20;n++){feed(100,120);feed(LOW,520);}
  feed(HIGH,1950);feed(LOW,4000);expect();
});
test('Threshold is supplied by the slider; one point over is enough',({feed,expect})=>{
  feed(40,3000,55);feed(40,3000,39);expect([4990,5010]);
});
for(const gap of [50,200,350]){
  test('A '+gap+' ms dip is tolerated, not added to loud time',({feed,expect})=>{
    feed(HIGH,1200);feed(LOW,gap);feed(HIGH,750);expect();
    feed(HIGH,1600);expect([2000+gap-10,2000+gap+10]);
  });
}
test('Several speech pauses do not become loud time',({feed,expect})=>{
  for(let n=0;n<4;n++){feed(HIGH,400);feed(LOW,200);}
  feed(HIGH,300);expect();feed(HIGH,400);expect([2790,2840]);
});
test('Normal animation cadence, no segment on its own lasts two seconds',()=>{
  const {feed,expect}=timeline(40);
  feed(HIGH,880);feed(LOW,200);feed(HIGH,800);feed(LOW,240);feed(HIGH,760);
  expect([2400,2520]);
});
test('A 360 ms dip discards the previous partial episode',({feed,expect})=>{
  feed(HIGH,1600);feed(LOW,360);feed(HIGH,1800);expect();
  feed(HIGH,600);expect([3950,3970]);
});
test('Brief lull cannot rearm; two seconds below threshold can',({feed,expect})=>{
  feed(HIGH,3000);feed(LOW,1900);feed(HIGH,5000);expect(2000);
  feed(LOW,2010);feed(HIGH,6000);expect(2000,[13900,13920]);
});
test('Repeated episodes give one bell each and no extras',({feed,expect})=>{
  for(let n=0;n<4;n++){feed(HIGH,3000);feed(LOW,2500);}
  expect(2000,[7490,7510],[12990,13010],[18490,18510]);
});
test('A long sampling gap restarts unfinished loud timing',({feed,expect,jump})=>{
  feed(HIGH,1800);jump(5000);feed(HIGH,1800);expect();feed(HIGH,600);expect(8800);
});
test('A long sampling gap does not rearm by itself',({feed,expect,jump})=>{
  feed(HIGH,2400);feed(LOW,1600);jump(8000);feed(LOW,500);feed(HIGH,4000);expect(2000);
});
test('clearTime discards a pending bell and preserves a disarmed gate',({feed,expect,gate})=>{
  feed(HIGH,1500);gate.clearTime();feed(HIGH,1900);expect();feed(HIGH,600);expect(3500);
  gate.clearTime();feed(HIGH,5000);expect(3500);
  feed(LOW,1500);gate.clearTime();feed(LOW,1500);feed(HIGH,3000);expect(3500);
});
test('reset starts a fresh session; no inherited timer or disarm',({feed,expect,gate})=>{
  feed(HIGH,1400);gate.reset();feed(HIGH,2500);expect(3400);
  gate.reset();feed(HIGH,2500);expect(3400,5900);
});

let failed=0;
for(const [name,check] of checks){
  try{check(timeline());console.log('PASS',name);}
  catch(err){failed++;console.error('FAIL',name,'—',err.message);}
}
console.log((checks.length-failed)+'/'+checks.length+' scenarios passed for '+file);
process.exitCode=failed?1:0;
