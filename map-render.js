/* Classic C64-style raster map rendering, independent of game rules. */
const ClassicMap = (() => {
  const colors = ["#7FD3DE", "#DE8B87", "#E6E78A", "#94E089", "#B478CE", "#D28A48", "#EEEEEE", "#8C583A"];
  function background(ctx, grid, w, h, s) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w * s, h * s);
    // The original reference uses a regular, aligned grid of tiny pale water dots.
    ctx.fillStyle = "#D8D8D8";
    for (let y = 4; y<h * s; y += 9)for (let x = 4; x<w * s; x += 8) {
      if (grid[Math.floor(y / s) * w + Math.floor(x / s)] === - 1)ctx.fillRect(x, y, 1, 1);
    }
  }
  function borders(ctx, grid, w, h, s, selected = - 1, landColor = null) {
    const pass = (highlight) => {
      ctx.fillStyle = highlight ? "#FFFFFF": "#000000";
      for (let p = 0; p<grid.length; p++) {
        let id = grid[p];
        if (id<0 || (highlight && id !== selected))continue;
        let x = p % w, y = Math.floor(p / w), px = x * s, py = y * s;
        // One pixel on EACH side of a shared boundary makes a two-pixel black seam.
        // One pixel on coasts preserves narrow four-pixel-wide land connections.
        if (x === 0 || grid[p - 1] !== id)ctx.fillRect(px, py, 1, s);
        if (x === w - 1 || grid[p + 1] !== id)ctx.fillRect(px + s - 1, py, 1, s);
        if (y === 0 || grid[p - w] !== id)ctx.fillRect(px, py, s, 1);
        if (y === h - 1 || grid[p + w] !== id)ctx.fillRect(px, py + s - 1, s, 1);
      }
    };
    pass(false);
    if (selected>=0)pass(true);
    // Pixel chamfers at coastline turns only. The logical grid, land/water
    // links, resource locations and territory-to-territory seams are untouched.
    if (s<4)return;
    for (let y = 1; y<h; y++)for (let x = 1; x<w; x++) {
      const p = y * w + x, ids = [grid[p - w - 1], grid[p - w], grid[p - 1], grid[p]];
      const land = ids.filter(id => id>=0);
      if (land.length !== 1 && land.length !== 3)continue;
      const convex = land.length === 1, id = land[0];
      // At a three-land corner, avoid painting over shared territory borders.
      if (!convex && (!landColor || land.some(v => v !== id) || id === selected))continue;
      const j = ids.findIndex(v => convex ? v>=0: v<0), dx = (j & 1) ? 1: - 1, dy = (j & 2) ? 1: - 1;
      const px = x * s + (dx === 1 ? 0: - 1), py = y * s + (dy === 1 ? 0: - 1);
      if (convex) {
        ctx.fillStyle = "#000000";
        if (id === selected) {
          // Keep the highlight aligned to the chamfer rather than showing
          // the old square corner during selection.
          ctx.fillRect(px, py, 1, 1);
          ctx.fillRect(px + dx, py, 1, 1);
          ctx.fillRect(px, py + dy, 1, 1);
          ctx.fillStyle = "#FFFFFF";
        }
        ctx.fillRect(px + dx, py + dy, 1, 1);
      } else {
        // Fill the two inward corner pixels using the current territory color.
        ctx.fillStyle = landColor(id);
        ctx.fillRect(px - dx, py, 1, 1);
        ctx.fillRect(px, py - dy, 1, 1);
      }
    }
  }
  return {colors, background, borders};
})();
if (typeof module !== "undefined")module.exports = ClassicMap;
