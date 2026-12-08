import assert from "node:assert/strict";
import test from "node:test";
import PizZip from "pizzip";

import { inspectZipContainer, ZipLimitError, type ZipLimitReason } from "./zip-limits";

const LIMITS = { maxBytes: 2 * 1024 * 1024, maxUncompressedBytes: 1024 * 1024, maxEntries: 10 };

function buildZip(files: Record<string, string>, compression: "DEFLATE" | "STORE" = "DEFLATE"): Buffer {
  const zip = new PizZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return zip.generate({ type: "nodebuffer", compression }) as Buffer;
}

/** Rewrites the uncompressed size every central directory entry (and local header) declares. */
function lieAboutSizes(buffer: Buffer, declared: number): Buffer {
  const copy = Buffer.from(buffer);
  for (let offset = 0; offset + 4 <= copy.length; offset++) {
    const signature = copy.readUInt32LE(offset);
    if (signature === 0x02014b50) copy.writeUInt32LE(declared, offset + 24);
    if (signature === 0x04034b50) copy.writeUInt32LE(declared, offset + 22);
  }
  return copy;
}

function rejectsWith(buffer: Buffer, reason: ZipLimitReason) {
  assert.throws(
    () => inspectZipContainer(buffer, LIMITS),
    (error: unknown) => error instanceof ZipLimitError && error.reason === reason
  );
}

test("lists entries with their real decompressed size", () => {
  const entries = inspectZipContainer(buildZip({ "a.xml": "hello", "dir/b.xml": "x".repeat(1000) }), LIMITS);
  assert.deepEqual(
    entries.map((entry) => [entry.name, entry.uncompressedBytes]),
    [["a.xml", 5], ["dir/b.xml", 1000]]
  );
});

test("accepts stored (uncompressed) entries", () => {
  const entries = inspectZipContainer(buildZip({ "a.xml": "hello" }, "STORE"), LIMITS);
  assert.equal(entries[0].uncompressedBytes, 5);
});

test("rejects empty, oversized and non-zip input", () => {
  rejectsWith(Buffer.alloc(0), "empty");
  rejectsWith(Buffer.alloc(LIMITS.maxBytes + 1, 1), "too_big");
  rejectsWith(Buffer.from("col1;col2\n1;2\n3;4\n5;6\n7;8"), "not_zip");
});

test("rejects too many entries", () => {
  const files = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}.xml`, "x"]));
  rejectsWith(buildZip(files), "too_many_entries");
});

test("rejects a zip bomb that declares its real size", () => {
  rejectsWith(buildZip({ "bomb.xml": "0".repeat(2 * 1024 * 1024) }), "too_large_uncompressed");
});

test("rejects a zip bomb that lies about its size (actually inflates the data)", () => {
  const bomb = lieAboutSizes(buildZip({ "bomb.xml": "0".repeat(2 * 1024 * 1024) }), 10);
  assert.ok(bomb.length < 64 * 1024, "compressed bomb is small");
  rejectsWith(bomb, "too_large_uncompressed");
});

test("counts the total across entries, not each entry alone", () => {
  const half = "0".repeat(600 * 1024);
  rejectsWith(lieAboutSizes(buildZip({ "a.xml": half, "b.xml": half }), 10), "too_large_uncompressed");
});

test("rejects a truncated file", () => {
  const zip = buildZip({ "a.xml": "x".repeat(5000) });
  rejectsWith(zip.subarray(0, zip.length - 30), "corrupt");
});
