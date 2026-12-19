/* Run every regression suite in a fresh Node process. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {spawnSync} = require("node:child_process");
const root = path.join(__dirname, "..");
const files = fs.readdirSync(__dirname).filter(name => name.endsWith("-tests.js")).sort();
let failures = 0;
for (const name of files) {
  console.log("\n=== " + name + " ===");
  const result = spawnSync(process.execPath, [path.join(__dirname, name)], {
    cwd: root, stdio: "inherit", timeout: 120000
  });
  if (result.status !== 0 || result.error) {
    failures++;
    if (result.error) console.error(result.error.message);
    console.error("FAIL: " + name);
  }
}
console.log("\n" + (files.length - failures) + "/" + files.length + " suites passed.");
if (failures || !files.length) process.exitCode = 1;
