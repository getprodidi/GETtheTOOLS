// A small DOM builder.
// el('div', { class: 'x', onClick: fn }, 'text', childNode, [nested, arrays])
const SVG_NS = 'http://www.w3.org/2000/svg';
// Properties that exist on nodes but must not be assigned from an attribute-like key.
const NEVER_ASSIGN = new Set(['list', 'form']);

function apply(node, key, value) {
  if (key === 'class') node.className = value;
  else if (key === 'text') node.textContent = value;
  else if (key === 'html') node.innerHTML = value;
  else if (key === 'for') node.htmlFor = value;
  else if (key === 'dataset') Object.assign(node.dataset, value);
  else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
  else if (key === 'style') node.style.cssText = value;
  else if (key.startsWith('on') && typeof value === 'function') {
    node.addEventListener(key.slice(2).toLowerCase(), value);
  } else if (key in node && !NEVER_ASSIGN.has(key)) {
    node[key] = value;
  } else {
    node.setAttribute(key, value === true ? '' : value);
  }
}

export function el(tag, props, ...children) {
  const node = tag === 'svg'
    ? document.createElementNS(SVG_NS, 'svg')
    : document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    apply(node, key, value);
  }
  append(node, children);
  return node;
}

export function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    const element = child?.el instanceof Node ? child.el : child;
    node.append(element instanceof Node ? element : document.createTextNode(String(element)));
  }
  return node;
}

export const frag = (...children) => append(document.createDocumentFragment(), children);
export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];
