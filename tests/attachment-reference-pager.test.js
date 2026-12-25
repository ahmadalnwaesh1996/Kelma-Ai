"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { collectByCursor } = require("../attachment-reference-pager");

test("cursor pagination does not skip later rows when earlier rows are deleted", async () => {
  const rows = [
    { id: "001", value: "a" },
    { id: "002", value: "b" },
    { id: "003", value: "c" },
    { id: "004", value: "d" },
    { id: "005", value: "e" }
  ];
  let calls = 0;

  const result = await collectByCursor(async (cursor, limit) => {
    calls++;
    const page = rows.filter(row => !cursor || row.id > cursor).slice(0, limit);
    if (calls === 2) {
      // Simulate deletion of rows from the already-read portion.
      rows.splice(0, 1);
    }
    return page;
  }, 2);

  assert.deepEqual(result.map(row => row.id), ["001", "002", "003", "004", "005"]);
});

test("cursor pagination rejects a full page without a usable advancing id", async () => {
  await assert.rejects(
    collectByCursor(async () => [{ value: "missing-id" }], 1),
    /did not advance/
  );
});

test("cursor pagination stops after a short final page", async () => {
  let calls = 0;
  const result = await collectByCursor(async (cursor, limit) => {
    calls++;
    const rows = [{ id: "001" }, { id: "002" }, { id: "003" }];
    return rows.filter(row => !cursor || row.id > cursor).slice(0, limit);
  }, 2);
  assert.deepEqual(result.map(row => row.id), ["001", "002", "003"]);
  assert.equal(calls, 2);
});


test("Storage cursor pagination follows nextCursor until hasNext is false", async () => {
  const calls = [];
  const pages = [
    { objects: [{ name: "u/c/a", id: "a" }], hasNext: true, nextCursor: "cursor-1" },
    { objects: [{ name: "u/c/b", id: "b" }], hasNext: false, nextCursor: null }
  ];

  const result = await require("../attachment-reference-pager").collectStorageObjectsByCursor(
    async (cursor, limit) => {
      calls.push({ cursor, limit });
      return pages[calls.length - 1];
    },
    1
  );

  assert.deepEqual(result.map(item => item.name), ["u/c/a", "u/c/b"]);
  assert.deepEqual(calls, [
    { cursor: null, limit: 1 },
    { cursor: "cursor-1", limit: 1 }
  ]);
});

test("Storage cursor pagination rejects missing nextCursor instead of stopping early", async () => {
  await assert.rejects(
    require("../attachment-reference-pager").collectStorageObjectsByCursor(
      async () => ({ objects: [{ id: "a" }], hasNext: true, nextCursor: null }),
      1
    ),
    /did not advance/
  );
});

test("Storage cursor pagination rejects malformed page responses", async () => {
  await assert.rejects(
    require("../attachment-reference-pager").collectStorageObjectsByCursor(async () => ({
      objects: [],
      hasNext: "false"
    })),
    /invalid response shape/
  );
});


test("Storage object paths accept full keys and prefix relative names", () => {
  const { getStorageObjectPaths } = require("../attachment-reference-pager");
  assert.deepEqual(
    getStorageObjectPaths([
      { id: "1", name: "user/conversation/a.pdf" },
      { id: "2", name: "b.pdf" },
      { id: "4", name: "nested/c.pdf" },
      { id: "5", name: "../other/secret.pdf" },
      { id: "6", name: "/absolute.pdf" },
      { id: "7", name: "user/other/foreign.pdf" },
      { id: "8", name: "nested/../../escape.pdf" },
      { id: "9", name: "user/conversation/../other/escape.pdf" },
      { id: "10", name: "user/conversation/nested\\escape.pdf" },
      { id: "11", name: "nested\\escape.pdf" },
      { id: null, name: "folder" },
      { id: "3", name: "" }
    ], "user/conversation/"),
    ["user/conversation/a.pdf", "user/conversation/b.pdf", "user/conversation/nested/c.pdf"]
  );
});

test("Storage object path mapping rejects unsafe folder prefixes", () => {
  const { getStorageObjectPaths } = require("../attachment-reference-pager");
  assert.throws(() => getStorageObjectPaths([], "user/../other/"), /safe folder prefix/);
  assert.throws(() => getStorageObjectPaths([], "/user/conversation/"), /safe folder prefix/);
});

test("Storage object path mapping rejects an invalid prefix", () => {
  const { getStorageObjectPaths } = require("../attachment-reference-pager");
  assert.throws(() => getStorageObjectPaths([], ""), /safe folder prefix/);
});

test("Storage cursor pagination rejects a cursor cycle instead of looping", async () => {
  const pages = [
    { objects: [{ id: "a" }], hasNext: true, nextCursor: "cursor-a" },
    { objects: [{ id: "b" }], hasNext: true, nextCursor: "cursor-b" },
    { objects: [{ id: "c" }], hasNext: true, nextCursor: "cursor-a" }
  ];
  let calls = 0;

  await assert.rejects(
    require("../attachment-reference-pager").collectStorageObjectsByCursor(
      async () => pages[calls++],
      1
    ),
    /did not advance/
  );
  assert.equal(calls, 3);
});
