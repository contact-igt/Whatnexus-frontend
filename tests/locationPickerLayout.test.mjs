import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../components/views/chats/LocationPicker.tsx", import.meta.url), "utf8");

assert.ok(source.includes("max-h-[calc(100dvh-3rem)]"), "picker dialog should fit within the dynamic viewport and overlay padding");
assert.ok(source.includes("overflow-hidden"), "picker dialog should keep its title and close control outside the scroll region");
assert.ok(source.includes("min-h-0 flex-1 space-y-4 overflow-y-auto"), "picker fields should scroll inside the dialog");
assert.ok(source.includes("flex shrink-0 flex-col-reverse"), "picker actions should remain visible outside the scrolling fields");
assert.ok(source.includes(">Cancel</Button>") && source.includes(">Send Location</Button>"), "both dialog actions should remain rendered");

console.log("Location picker viewport layout checks passed");
