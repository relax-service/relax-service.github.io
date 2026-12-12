const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/initial-checkout.js'), 'utf8');

function fixture() {
  let now = 100;
  let onMessage;
  let onSubmit;
  let onReady;
  let timerId = 0;
  const timers = new Map();
  const frames = [];
  const posts = [];
  const navigations = [];
  const controls = {
    '[data-initial-phone]': { value: '090-0000-0000', focus() {} },
    '[data-initial-submit]': { disabled: false },
    '[data-initial-status]': { textContent: '' }
  };
  const attributes = {
    'data-action-url': 'https://script.google.com/macros/s/test/exec',
    'data-consultant-no': '0001',
    'data-lp-id': 'test'
  };
  const form = {
    querySelector: selector => controls[selector],
    getAttribute: name => attributes[name],
    addEventListener: (_, listener) => { onSubmit = listener; }
  };
  const window = {
    location: { origin: 'https://example.test', assign: url => navigations.push(url) },
    addEventListener: (_, listener) => { onMessage = listener; }
  };
  window.parent = window;
  const document = {
    addEventListener: (_, listener) => { onReady = listener; },
    querySelectorAll: () => [form],
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === 'iframe') {
        const frame = {
          contentWindow: { parent: window },
          remove() { this.removed = true; }
        };
        frames.push(frame);
        return frame;
      }
      if (tag === 'form') {
        return {
          appendChild() {},
          submit() { posts.push(this.target); },
          remove() {}
        };
      }
      return {};
    }
  };
  vm.runInNewContext(source, {
    window, document, URL, Date: { now: () => now },
    setTimeout(run, delay) {
      timers.set(++timerId, { run, at: now + delay });
      return timerId;
    },
    clearTimeout(id) { timers.delete(id); }
  });
  onReady();
  return {
    frames, posts, navigations,
    button: controls['[data-initial-submit]'],
    submit() { onSubmit({ preventDefault() {} }); },
    reply(replyWindow, ok = true) {
      onMessage({
        origin: 'https://script.googleusercontent.com',
        source: replyWindow,
        data: {
          source: 'relax-stripe-gas', ok,
          checkoutUrl: 'https://checkout.stripe.com/test',
          message: '試験用の受付結果'
        }
      });
    },
    advance(ms, runTimers = true) {
      now += ms;
      if (!runTimers) return;
      for (const [id, timer] of timers) {
        if (timer.at > now) continue;
        timers.delete(id);
        timer.run();
      }
    }
  };
}

const retry = fixture();
retry.submit();
const first = retry.frames[0];
const firstWindow = first.contentWindow;
retry.advance(20000);
retry.reply(firstWindow);
assert.equal(retry.navigations.length, 0, 'late reply after timeout must not open Stripe');
assert.equal(first.removed, true);
assert.equal(retry.button.disabled, false);

retry.submit();
retry.submit();
assert.equal(retry.posts.length, 2, 'only one request per attempt');
assert.notEqual(retry.posts[0], retry.posts[1]);
retry.reply(firstWindow);
assert.equal(retry.navigations.length, 0, 'previous frame must not complete the retry');
assert.equal(retry.button.disabled, true);
const nested = { parent: retry.frames[1].contentWindow };
retry.reply(nested);
retry.reply(nested);
assert.equal(retry.navigations.length, 1, 'the current nested response can navigate once');

const delayedTimer = fixture();
delayedTimer.submit();
delayedTimer.advance(20000, false);
delayedTimer.reply(delayedTimer.frames[0].contentWindow);
assert.equal(delayedTimer.navigations.length, 0, 'elapsed deadline applies even before the timer runs');
assert.equal(delayedTimer.button.disabled, false);

const denied = fixture();
denied.submit();
denied.reply(denied.frames[0].contentWindow, false);
assert.equal(denied.navigations.length, 0);
assert.equal(denied.button.disabled, false);
console.log('initial checkout attempt: timeout, retry, nested reply, delayed timer and denial passed');
