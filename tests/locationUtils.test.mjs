import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourcePath = new URL("../components/views/chats/locationUtils.ts", import.meta.url);
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const locationModule = { exports: {} };
vm.runInNewContext(compiled, { module: locationModule, exports: locationModule.exports, URL });
const { googleMapsUrl, parseGoogleMapsCoordinates, validateCoordinates } = locationModule.exports;

test("parses explicit Google Maps query coordinates", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(parseGoogleMapsCoordinates("https://www.google.com/maps?q=13.0827%2C80.2707"))),
    { latitude: 13.0827, longitude: 80.2707 },
  );
});

test("parses explicit Google Maps @ coordinates including boundaries", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(parseGoogleMapsCoordinates("https://maps.google.com/maps/@-90,180,4z"))),
    { latitude: -90, longitude: 180 },
  );
});

test("rejects shortened, unrelated, deceptive, javascript, and place-only URLs", () => {
  for (const url of [
    "https://maps.app.goo.gl/abc",
    "https://google.com.evil.example/maps?q=1,2",
    "javascript:alert(1)",
    "https://www.google.com/maps/place/Chennai",
  ]) assert.equal(parseGoogleMapsCoordinates(url), null, url);
});

test("rejects malformed and out-of-range coordinate pairs", () => {
  assert.equal(validateCoordinates("", "0"), null);
  assert.equal(validateCoordinates("90.1", "0"), null);
  assert.equal(validateCoordinates("1x", "0"), null);
});

test("constructs a navigation URL only from numeric coordinates", () => {
  assert.equal(googleMapsUrl(13.0827, 80.2707), "https://www.google.com/maps/search/?api=1&query=13.0827%2C80.2707");
});
