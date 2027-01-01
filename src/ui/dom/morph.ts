// [M-UI-PLAYBACK] バトル画面の差分による書き換え。再生中は毎フレーム画面を組み直すため、組み直した木を
// 表示中の DOM と突き合わせ、変わった属性・文字・子だけを書き換える。レイアウトと再計算の範囲を変わった部分に
// 限り、要素の作り直しによるガベージを減らす（[V-TEST-NONFUNC] D-01c）。
//
// - 組み立ての間に付けたイベントリスナーを記録し、残す側の要素へ付け替える（captureListeners）。
// - 組み立ての処理が後から書き換える要素は、残った側の要素を live() で引く。
// - 立ち絵の姿勢（.pose）と、経過時間で続きから動かす要素（インラインの animation 指定を持つもの）は、
//   毎回の組み立てで動きを付け直すため、差分を取らずに丸ごと置き換える。

type ListenerRecord = readonly [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined];

const listeners = new WeakMap<Element, ListenerRecord[]>();
// 前のフレームと同じ姿の要素の代わりに置く仮の要素 → 実際の要素を組み立てる手続き。
const deferred = new WeakMap<Element, () => Element>();
// 仮の要素 → 残した要素に行う、鍵に含めない値の書き換え。
const touches = new WeakMap<Element, (kept: Element) => void>();
// 組み直した木の要素 → 表示中に残した要素。直近の書き換えの分だけを引く。
let liveOf = new WeakMap<Node, Node>();

// build の間に要素へ付けたイベントリスナーを記録する。
export function captureListeners<T>(build: () => T): T {
  const original = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (listener !== null && this instanceof Element) {
      const list = listeners.get(this) ?? [];
      list.push([type, listener, options]);
      listeners.set(this, list);
    }
    original.call(this, type, listener, options);
  };
  try {
    return build();
  } finally {
    EventTarget.prototype.addEventListener = original;
  }
}

// 組み直した木の要素に対応する、表示中の要素。差分の書き換えの前、または置き換えた要素はそれ自身。
export function live<T extends Node>(node: T): T {
  return (liveOf.get(node) as T | undefined) ?? node;
}

// 前のフレームと同じ姿（key が等しい）と見込まれる要素の代わりに、仮の要素を置く。表示中の同じ位置の要素が
// 同じ key を持てば組み立ても突き合わせも省き、持たなければ build で組み立てる。build で組み立てた要素には
// key を data-mkey として付ける。毎歩替わるが姿の一部しか変えない値は key に含めず、残した要素へ touch で書き込む。
export function reuseOrBuild(key: string, previousKey: string | undefined, build: () => Element, touch?: (kept: Element) => void): Element {
  if (previousKey === key) {
    const placeholder = document.createElement('div');
    placeholder.setAttribute('data-mkeep', key);
    deferred.set(placeholder, () => captureListeners(build));
    if (touch !== undefined) {
      touches.set(placeholder, touch);
    }
    return placeholder;
  }
  const node = build();
  node.setAttribute('data-mkey', key);
  return node;
}

// 表示中へ入れる木の仮の要素を、組み立てた要素に置き換える。
export function materialize<T extends Node>(node: T): T {
  if (!(node instanceof Element)) {
    return node;
  }
  const build = deferred.get(node);
  if (build !== undefined) {
    const built = build();
    built.setAttribute('data-mkey', node.getAttribute('data-mkeep') ?? '');
    return built as unknown as T;
  }
  for (const placeholder of [...node.querySelectorAll('[data-mkeep]')]) {
    placeholder.replaceWith(materialize(placeholder));
  }
  return node;
}

function replacedWhole(node: Element): boolean {
  return (
    node.classList.contains('pose') ||
    (node.hasAttribute('style') && (node.getAttribute('style') ?? '').includes('animation')) ||
    node instanceof HTMLInputElement ||
    node instanceof HTMLSelectElement ||
    node instanceof HTMLTextAreaElement
  );
}

function syncAttributes(to: Element, from: Element): void {
  for (const name of to.getAttributeNames()) {
    if (!from.hasAttribute(name)) {
      to.removeAttribute(name);
    }
  }
  for (const name of from.getAttributeNames()) {
    const value = from.getAttribute(name) ?? '';
    if (to.getAttribute(name) !== value) {
      to.setAttribute(name, value);
    }
  }
}

function syncListeners(to: Element, from: Element): void {
  for (const [type, listener, options] of listeners.get(to) ?? []) {
    to.removeEventListener(type, listener, options);
  }
  const next = listeners.get(from) ?? [];
  for (const [type, listener, options] of next) {
    to.addEventListener(type, listener, options);
  }
  listeners.set(to, next);
}

function morphNode(to: Node, from: Node): void {
  if (from instanceof Element && deferred.has(from)) {
    if (to instanceof Element && to.getAttribute('data-mkey') === from.getAttribute('data-mkeep')) {
      touches.get(from)?.(to);
      liveOf.set(from, to); // 前のフレームと同じ姿：そのまま残す
      return;
    }
    (to as ChildNode).replaceWith(materialize(from));
    return;
  }
  if (to.nodeType !== from.nodeType || to.nodeName !== from.nodeName) {
    (to as ChildNode).replaceWith(materialize(from));
    return;
  }
  if (to.nodeType !== Node.ELEMENT_NODE) {
    if (to.nodeValue !== from.nodeValue) {
      to.nodeValue = from.nodeValue;
    }
    liveOf.set(from, to);
    return;
  }
  const toElement = to as Element;
  const fromElement = from as Element;
  if (replacedWhole(fromElement) || replacedWhole(toElement)) {
    toElement.replaceWith(materialize(fromElement));
    return;
  }
  syncAttributes(toElement, fromElement);
  syncListeners(toElement, fromElement);
  if (!fromElement.hasAttribute('data-mhold')) {
    morphChildren(toElement, fromElement); // data-mhold の子は組み立ての外の層が持つ（dom/ambient.ts の常置のキャンバス）
  }
  liveOf.set(from, to);
}

// 先頭から過ぎ去っていく並び（data-mshift。時間軸の目盛り）では、過ぎた子を先に外し、残りを同じ歩（data-mstep）の子に合わせる。
function dropPassed(to: Element, from: Element): void {
  const first = from.firstElementChild?.getAttribute('data-mstep') ?? null;
  const kept = first === null ? undefined : [...to.children].find((child) => child.getAttribute('data-mstep') === first);
  while (kept !== undefined && to.firstChild !== null && to.firstChild !== kept) {
    to.firstChild.remove();
  }
}

function morphChildren(to: Node, from: Node): void {
  if (to instanceof Element && from instanceof Element && from.hasAttribute('data-mshift')) {
    dropPassed(to, from);
  }
  const next = [...from.childNodes];
  let current = to.firstChild;
  for (const node of next) {
    if (current === null) {
      to.appendChild(materialize(node));
      continue;
    }
    const after = current.nextSibling;
    morphNode(current, node);
    current = after;
  }
  while (current !== null) {
    const after = current.nextSibling;
    current.remove();
    current = after;
  }
}

// 表示中の要素 to を、組み直した要素 from の姿に書き換える。
export function morph(to: Element, from: Element): void {
  liveOf = new WeakMap<Node, Node>();
  morphNode(to, from);
}
