'use strict';
// Offline fixture tests: no external requests, no real assignments or account data.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../assets/js/lp-counselor-catalog.js'),'utf8');
const fn=source.match(/  function safeSlots\(person,now,windowEnd\)\{[\s\S]*?\n  \}/);
assert.ok(fn);
const safeSlots=Function('cfg',fn[0]+';return safeSlots')({waitingScheduleOverrides:{'0117':{mode:'daily-window',startLocal:'21:00',endLocal:'01:00'}}});
const cases=[
  [
    "existing legacy override",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "new consultant explicit daily",
    {
      "consultantNo": "9999",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "daily-window",
        "startLocal": "21:00",
        "endLocal": "01:00"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "no policy true continuous",
    {
      "consultantNo": "9999",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801756800000
      ]
    ]
  ],
  [
    "authoritative continuous overrides fallback",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "continuous"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801756800000
      ]
    ]
  ],
  [
    "explicit day window",
    {
      "consultantNo": "9999",
      "slots": [
        {
          "start": "2027-02-01T10:30:00+09:00",
          "end": "2027-02-04T16:30:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "daily-window",
        "startLocal": "10:30",
        "endLocal": "16:30"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801445400000,
        1801467000000
      ],
      [
        1801531800000,
        1801553400000
      ],
      [
        1801618200000,
        1801639800000
      ],
      [
        1801704600000,
        1801726200000
      ]
    ]
  ],
  [
    "current nighttime",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-02-02T00:59:00",
    "2027-02-09T00:59:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "exact end boundary",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-02-02T01:00:00",
    "2027-02-09T01:00:00",
    [
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "daytime gap",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-02-02T12:00:00",
    "2027-02-09T12:00:00",
    [
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "7d cutoff",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-01-26T20:59:00",
    "2027-02-02T20:59:00",
    [
      [
        1801483200000,
        1801497600000
      ]
    ]
  ],
  [
    "inclusive 7d boundary",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ]
    },
    "2027-01-26T21:00:00",
    "2027-02-02T21:00:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801569600000,
        1801584000000
      ]
    ]
  ],
  [
    "single slot unchanged",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-02T01:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801497600000
      ]
    ]
  ],
  [
    "duplicate daily slots",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        },
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-02T01:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801569600000,
        1801584000000
      ],
      [
        1801656000000,
        1801670400000
      ],
      [
        1801742400000,
        1801756800000
      ]
    ]
  ],
  [
    "continuous duplicates unchanged",
    {
      "consultantNo": "9999",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-02T01:00:00+09:00"
        },
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-02T01:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801483200000,
        1801497600000
      ],
      [
        1801483200000,
        1801497600000
      ]
    ]
  ],
  [
    "unknown mode fail closed",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "unknown"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "invalid time fail closed",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "daily-window",
        "startLocal": "24:00",
        "endLocal": "01:00"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "same time invalid",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-05T01:00:00+09:00"
        }
      ],
      "waitingSchedule": {
        "mode": "daily-window",
        "startLocal": "01:00",
        "endLocal": "01:00"
      }
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "unmatched long envelope excluded",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T10:30:00+09:00",
          "end": "2027-02-04T16:30:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "exact 24 hours ambiguous excluded",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T21:00:00+09:00",
          "end": "2027-02-02T21:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "ordinary different short slot preserved",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-02-01T12:00:00+09:00",
          "end": "2027-02-01T15:00:00+09:00"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    [
      [
        1801450800000,
        1801461600000
      ]
    ]
  ],
  [
    "invalid input excluded",
    {
      "consultantNo": "0117",
      "slots": [
        null,
        {
          "start": "bad",
          "end": "bad"
        }
      ]
    },
    "2027-02-01T10:00:00",
    "2027-02-08T10:00:00",
    []
  ],
  [
    "year boundary",
    {
      "consultantNo": "0117",
      "slots": [
        {
          "start": "2027-12-30T21:00:00+09:00",
          "end": "2028-01-02T01:00:00+09:00"
        }
      ]
    },
    "2027-12-30T10:00:00",
    "2028-01-06T10:00:00",
    [
      [
        1830168000000,
        1830182400000
      ],
      [
        1830254400000,
        1830268800000
      ],
      [
        1830340800000,
        1830355200000
      ]
    ]
  ]
];
for(const [name,person,now,windowEnd,expected] of cases){
  const actual=safeSlots(person,Date.parse(now+'+09:00'),Date.parse(windowEnd+'+09:00')).map(x=>[x.start.getTime(),x.end.getTime()]);
  assert.deepEqual(actual,expected,name);
}
console.log(cases.length+' isolated waiting schedule policy cases PASS');
