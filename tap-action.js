/* Tap handling shared by setup and the pixel-panel controls. */
const TapAction = (() => {
  function bind(el, action, strictBounds = false) {
    let start = null, lastTouch = - Infinity;
    const inside = (x, y) => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x < r.right && y >= r.top && y < r.bottom
    };
    el.addEventListener("touchstart", e => {
      let t = e.touches[0];
      if (strictBounds)lastTouch = Date.now();
      start = e.touches.length === 1 && (!strictBounds || inside(t.clientX, t.clientY)) ? {id: t.identifier, x: t.clientX, y: t.clientY}: null
    }, {passive: true});
    el.addEventListener("touchmove", e => {
      if (!start)return;
      let t = Array.from(e.touches).find(t => t.identifier === start.id);
      if (e.touches.length !== 1 || !t || Math.hypot(t.clientX - start.x, t.clientY - start.y)>12)start = null
    }, {passive: true});
    el.addEventListener("touchcancel", () => {
      if (strictBounds)lastTouch = Date.now();
      start = null
    }, {passive: true});
    el.addEventListener("touchend", e => {
      let s = start;
      start = null;
      // Suppress any compatibility click even when a nearby touch was rejected.
      if (strictBounds)lastTouch = Date.now();
      if (!s || el.disabled)return;
      let t = Array.from(e.changedTouches).find(t => t.identifier === s.id);
      if (!t || Math.hypot(t.clientX - s.x, t.clientY - s.y)>12)return;
      let r = el.getBoundingClientRect();
      if (strictBounds ? !inside(t.clientX, t.clientY) : (t.clientX<r.left || t.clientX>r.right || t.clientY<r.top || t.clientY>r.bottom))return;
      if (e.cancelable)e.preventDefault();
      lastTouch = Date.now();
      action();
    }, {passive: false});
    el.onclick = e => {
      if (el.disabled)return;
      if (e && e.detail !== 0 && (Date.now() - lastTouch<700 || (strictBounds && !inside(e.clientX, e.clientY))))return;
      action()
    };
  }
  return {bind};
})();
if (typeof module !== "undefined")module.exports = TapAction;
