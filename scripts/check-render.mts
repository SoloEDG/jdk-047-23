// jsdom render smoke test: mount the real App, run a conservation check, and
// confirm the verdict and witness control appear in the DOM.
import { JSDOM } from 'jsdom';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { App } from '../src/app/App.tsx';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLCanvasElement = dom.window.HTMLCanvasElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.Event = dom.window.Event;
globalThis.PointerEvent = dom.window.PointerEvent;
globalThis.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0) as unknown as number;
globalThis.cancelAnimationFrame = id => clearTimeout(id);
// Canvas 2D context is not implemented in jsdom; provide a stub used only for
// rendering (the conservation logic does not depend on it).
dom.window.HTMLCanvasElement.prototype.getContext = function getContext() {
  return new Proxy({}, { get: (_t, prop) => {
    if (prop === 'roundRect' || prop === 'arc' || prop === 'fillRect' || prop === 'strokeRect' || prop === 'clearRect' || prop === 'beginPath' || prop === 'fill' || prop === 'stroke' || prop === 'moveTo' || prop === 'lineTo' || prop === 'setLineDash') return () => {};
    if (prop === 'canvas') return { width: 624, height: 624 };
    if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
    return undefined;
  } });
};

let failures = 0;
const assert = (cond: boolean, msg: string) => { if (!cond) { failures++; console.log('  FAIL:', msg); } else console.log('  ok:', msg); };

async function main() {
  const container = document.getElementById('root')!;
  const root = createRoot(container);
  await act(async () => { root.render(React.createElement(App)); });
  const heading = Array.from(document.querySelectorAll('h2')).map(n => n.textContent);
  assert(heading.includes('局部守恒量检查'), 'conservation panel renders with its heading');

  // The default rule is Life; running the automatic cell-window search must
  // produce a disproof with a witness and an actionable play button.
  const checkButton = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('寻找非平凡守恒权组')) as HTMLButtonElement | undefined;
  assert(!!checkButton, 'check button is present');
  await act(async () => { checkButton?.click(); await new Promise(r => setTimeout(r, 30)); });
  const bodyText = container.textContent ?? '';
  assert(bodyText.includes('已找到破坏见证'), 'Life cell-window check returns a disproof verdict');
  assert(bodyText.includes('送入网格实际演奏'), 'witness play control is rendered');
  assert(bodyText.includes('完备局部条件'), 'result explains the exhaustive complete local condition');

  // Switch to the cross window and confirm its pattern weight grid renders.
  const crossButton = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('十字邻域')) as HTMLButtonElement | undefined;
  assert(!!crossButton, 'cross window selector exists');
  await act(async () => { crossButton?.click(); await new Promise(r => setTimeout(r, 10)); });
  const weightInputs = container.querySelectorAll('.weight-grid input');
  assert(weightInputs.length === 32, 'cross window exposes 32 pattern weights');

  console.log(failures === 0 ? '\nRENDER SMOKE TEST PASSED' : `\n${failures} RENDER CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });
