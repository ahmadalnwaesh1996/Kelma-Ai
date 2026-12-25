"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { verifyDuplicateUpload } = require("../attachment-upload-recovery");

function fakeFile(value) {
  const bytes = Buffer.from(value);
  return {
    size: bytes.length,
    async arrayBuffer() {
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
  };
}

test("accepts a duplicate only when the stored bytes exactly match the upload", async () => {
  const file = fakeFile("same contents");
  const result = await verifyDuplicateUpload(file, async () => ({
    data: fakeFile("same contents"),
    error: null
  }));
  assert.equal(result, true);
});

test("rejects a duplicate when the stored object has different bytes", async () => {
  const result = await verifyDuplicateUpload(fakeFile("expected"), async () => ({
    data: fakeFile("different"),
    error: null
  }));
  assert.equal(result, false);
});

test("rejects a duplicate when the stored object has a different size", async () => {
  const result = await verifyDuplicateUpload(fakeFile("expected"), async () => ({
    data: fakeFile("short"),
    error: null
  }));
  assert.equal(result, false);
});

test("rejects missing objects and storage errors", async () => {
  const file = fakeFile("contents");
  assert.equal(await verifyDuplicateUpload(file, async () => ({ data: null, error: null })), false);
  assert.equal(await verifyDuplicateUpload(file, async () => ({ data: null, error: new Error("not found") })), false);
});

test("fails closed when verification cannot be performed", async () => {
  const file = { size: 3 };
  assert.equal(await verifyDuplicateUpload(file, async () => ({ data: fakeFile("abc") })), false);
  assert.equal(await verifyDuplicateUpload(fakeFile("abc"), async () => { throw new Error("offline"); }), false);
});
