"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanupUploadedBuffers } = require("../upload-buffer-cleanup");

test("cleanupUploadedBuffers overwrites and removes uploaded buffers", () => {
  const first = Buffer.from("private file contents");
  const second = Buffer.from("another private file");
  const request = {
    files: [{ buffer: first }, { buffer: second }, { filename: "no-buffer" }],
    uploadBytesReceived: first.length + second.length
  };

  const result = cleanupUploadedBuffers(request);

  assert.deepEqual(result, {
    files: 2,
    bytes: first.length + second.length
  });
  assert.ok(first.every(byte => byte === 0));
  assert.ok(second.every(byte => byte === 0));
  assert.deepEqual(request.files, []);
  assert.equal("uploadBytesReceived" in request, false);
});

test("cleanupUploadedBuffers safely handles missing files and repeated cleanup", () => {
  assert.deepEqual(cleanupUploadedBuffers({}), { files: 0, bytes: 0 });
  const buffer = Buffer.from("temporary");
  const request = { files: [{ buffer }] };

  cleanupUploadedBuffers(request);
  assert.deepEqual(cleanupUploadedBuffers(request), { files: 0, bytes: 0 });
  assert.ok(buffer.every(byte => byte === 0));
});
