import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("the legacy patch refuses 0.3 before modifying any staged files", () => {
  const script = fileURLToPath(new URL("../scripts/patch-persistent-login.mjs", import.meta.url));
  const dir = mkdtempSync(join(process.cwd(), ".login-test-"));
  const archive = join(dir, "app.asar");
  const staged = join(dir, "app.next");
  // Minimal ASAR with only the package metadata needed to identify the version.
  const data = Buffer.from(JSON.stringify({ version: "0.3.0-rc.4" }));
  const index = Buffer.from(JSON.stringify({ files: { "package.json": { offset: "0", size: data.length } } }));
  const prefix = Buffer.alloc(16);
  prefix.writeUInt32LE(4);
  prefix.writeUInt32LE(index.length + 8, 4);
  prefix.writeUInt32LE(index.length, 12);
  writeFileSync(archive, Buffer.concat([prefix, index, data]));
  writeFileSync(staged, "untouched");
  const run = action => spawnSync(process.execPath, [script, action, "--resources=" + dir], { encoding: "utf8" });
  try {
    assert.equal(JSON.parse(run("status").stdout).shellVersion, "0.3.0-rc.4");
    for (const action of ["build", "apply"]) {
      const result = run(action);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /supports DSH 0\.2\.x only/);
      assert.equal(readFileSync(staged, "utf8"), "untouched");
    }
  } finally {
    unlinkSync(staged);
    unlinkSync(archive);
    rmdirSync(dir);
  }
});
