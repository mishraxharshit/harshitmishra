// ```viz3d  -> a 3D scene placeholder.  ```sim -> an interactive simulator placeholder. The browser upgrades both.
const walk = (n, f) => { f(n); (n.children || []).forEach(c => walk(c, f)); };
export default function remarkViz() {
  return tree => walk(tree, n => {
    if (n.type !== 'code' || (n.lang !== 'viz3d' && n.lang !== 'sim')) return;
    const name = String(n.value || '').trim().split(/\s+/)[0].replace(/[^a-z0-9-]/gi, '');
    n.value = n.lang === 'sim' ? `<div class="sim-src" data-sim="${name}"></div>` : `<div class="viz3d-src" data-viz="${name}"></div>`; n.type = 'html'; delete n.lang;
  });
}
