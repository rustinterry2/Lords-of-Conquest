/* Node: node tests/calibration-render-tests.js */
"use strict";
const assert = require("node:assert/strict"), PG = require("../postgame.js");
function run() {
  const text = [], rotation = [], stack = [];
  let angle = 0, offset = [0, 0], old = globalThis.PixelPanel;
  globalThis.PixelPanel = {text(ctx, str, x, y, color, scale, center, max) {
    text.push({str: String(str), x, y, color, angle, offset: offset.slice(), max, scale})
  }};
  try {
    let ctx = {
      fillStyle: "",
      fillRect() {},
      save() {
        stack.push([angle, offset.slice()])
      },
      restore() {
        [angle, offset] = stack.pop()
      },
      translate(x, y) {
        offset = [x, y]
      },
      rotate(a) {
        angle += a;
        rotation.push(a)
      }
    };
    let g = {
      players: [{id: 0, name: "Blue", human: true}, {id: 1, name: "Red", human: false}, {id: 2, name: "Yellow", human: false}, {id: 3, name: "Green", human: false}],
      phase: "abandoned",
      economy: {
        events: [{type: "attack", player: 1, defender: 0, prob: 1, win: true}, {type: "attack", player: 0, defender: 1, prob: .10, win: false}, {type: "attack", player: 0, defender: 1, prob: .95, win: true}]
      }
    };
    let calibration = PG.calibration(g), state = {page: 7, filters: {}}, report = {calibration, calibrationByPlayer: g.players.map((_, i) => PG.calibration(g, i))}, actions = PG.render(ctx, g, state, null, report);
    const find = s => text.find(t => t.str === s);
    assert(find("BATTLE CALIBRATION"));
    assert(!find("HUMAN BATTLE CALIBRATION"));
    for (let i = 1; i<=10; i++) {
      assert(text.some(t => t.str === String(i) && t.y === 145));
      assert(!text.some(t => t.str === i + "/10" && t.y === 145))
    }
    let x = find("Chances of player winning out of 10");
    assert(x && x.y === 155);
    assert(x.str.length * 6 - 1<=x.max);
    let y = find("Actual Results");
    assert(y && y.angle === - Math.PI / 2 && y.offset[0] === 3);
    assert.equal(stack.length, 0);
    assert(find("COUNTS ABOVE BARS"));
    assert(!text.some(t => /0% ODDS IN BIN 1|0% IN 1\/10/.test(t.str)));
    assert.equal(calibration.bins[0].defend.count, 2);
    assert.equal(calibration.bins[0].defend.wins, 0);
    assert.equal(calibration.bins[0].attack.count, 1);
    assert(!find("ACTUAL RESULTS VS STATED ODDS"));
    const names = ["ALL", "BLUE", "RED", "YELLOW", "GREEN"], keys = ["all", "player:0", "player:1", "player:2", "player:3"];
    assert.deepEqual(actions.map(a => a.action), keys.map(k => "filter:" + k).concat(["back", "next"]));
    assert.equal(find("ALL").color, "#fff");
    for (let i = 0; i<keys.length; i++) {
      assert(PG.selectFilter(state, "filter:" + keys[i], g.players));
      text.length = 0;
      const a = PG.render(ctx, g, state, null, report);
      for (let j = 0; j<keys.length; j++) {
        assert.equal(find(names[j]).color, i === j ? "#fff": "#aaa");
        assert(a.some(x => x.action === "filter:" + keys[j] && x.selected === (i === j) && x.x>=0 && x.x + x.w<=304))
      }
      assert.equal(!!find("NO BATTLES"), i>=3)
    }
    assert(!PG.selectFilter(state, "filter:player:4", g.players));
    const two = {...g, players: g.players.slice(0, 2)};
    text.length = 0;
    state.filters = {};
    let twoActions = PG.render(ctx, two, state, null, {calibration: PG.calibration(two), calibrationByPlayer: two.players.map((_, i) => PG.calibration(two, i))});
    assert.deepEqual(twoActions.map(a => a.action), ["filter:all", "filter:player:0", "filter:player:1", "back", "next"]);
    assert(!PG.selectFilter(state, "filter:player:2", two.players));
    return {labels: text.length, ticks: 10, rotation: rotation[0], passed: true};
  } finally {
    if (old === undefined)delete globalThis.PixelPanel; else globalThis.PixelPanel = old
  }
}
module.exports = {run};
if (require.main === module)console.log(run());
