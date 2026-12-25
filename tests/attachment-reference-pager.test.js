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
