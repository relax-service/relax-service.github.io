'use strict';
// Offline regression tests: artificial dates, no Calendar/Stripe/HTTP requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../assets/js/lp-counselor-catalog.js'), 'utf8');
const fn = source.match(/  function safeSlots\(person,now,windowEnd\)\{[\s\S]*?\n  \}/);
assert.ok(fn, 'safeSlots source');
const safeSlots = Function(fn[0] + ';return safeSlots')();
const dt=s=>Date.parse(s+'+09:00');
const slot=(start,end)=>({start:start+'+09:00',end:end+'+09:00'});
const one=slot('2027-02-01T21:00:00','2027-02-02T01:00:00');
const long=slot('2027-02-01T21:00:00','2027-02-05T01:00:00');
const evaluate=(id,slots,now,end)=>safeSlots({consultantNo:id,slots},dt(now),dt(end)).map(x=>[x.start.getTime(),x.end.getTime()]);
const a=(start,end)=>[dt(start),dt(end)];
const all=[a('2027-02-01T21:00:00','2027-02-02T01:00:00'),a('2027-02-02T21:00:00','2027-02-03T01:00:00'),a('2027-02-03T21:00:00','2027-02-04T01:00:00'),a('2027-02-04T21:00:00','2027-02-05T01:00:00')];
const cases=[
['start day + final day excluded',evaluate('0117',[long],'2027-02-01T10:00:00','2027-02-08T10:00:00'),all],
['exact ending boundary',evaluate('0117',[long],'2027-02-02T01:00:00','2027-02-09T01:00:00'),all.slice(1)],
['current night',evaluate('0117',[long],'2027-02-02T00:59:00','2027-02-09T00:59:00'),all],
['daytime gap',evaluate('0117',[long],'2027-02-02T12:00:00','2027-02-09T12:00:00'),all.slice(1)],
['7d cutoff',evaluate('0117',[long],'2027-01-26T20:59:00','2027-02-02T20:59:00'),all.slice(0,1)],
['exact 7d start cutoff',evaluate('0117',[long],'2027-01-26T21:00:00','2027-02-02T21:00:00'),all.slice(0,2)],
['other persons long intact',evaluate('0099',[long],'2027-02-02T12:00:00','2027-02-09T12:00:00'),[a('2027-02-01T21:00:00','2027-02-05T01:00:00')]],
['single night intact',evaluate('0117',[one],'2027-02-01T10:00:00','2027-02-08T10:00:00'),[all[0]]],
['duplicate night',evaluate('0117',[long,one],'2027-02-01T10:00:00','2027-02-08T10:00:00'),all],
['other duplicates preserved',evaluate('0099',[one,one],'2027-02-01T10:00:00','2027-02-08T10:00:00'),[all[0],all[0]]],
['bad data',evaluate('0117',[null,{start:'bad',end:'bad'}],'2027-02-01T10:00:00','2027-02-08T10:00:00'),[]],
['other hours intact',evaluate('0117',[slot('2027-02-01T10:00:00','2027-02-04T18:00:00')],'2027-02-02T10:00:00','2027-02-09T10:00:00'),[a('2027-02-01T10:00:00','2027-02-04T18:00:00')]],
['month/year turnover',evaluate('0117',[slot('2027-12-30T21:00:00','2028-01-02T01:00:00')],'2027-12-30T10:00:00','2028-01-06T10:00:00'),[a('2027-12-30T21:00:00','2027-12-31T01:00:00'),a('2027-12-31T21:00:00','2028-01-01T01:00:00'),a('2028-01-01T21:00:00','2028-01-02T01:00:00')]]
];
for(const [title,actual,expected] of cases) assert.deepEqual(actual,expected,title);
console.log(cases.length+' isolated nightly waiting display cases PASS');
