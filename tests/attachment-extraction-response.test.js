"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validate } = require("../attachment-extraction-response");

const documents = [{ name: "report.pdf" }, { name: "table.xlsx" }];

test("accepts a complete extraction response matching submitted files", () => {
  const result = validate({
    success: true,
    files: [
      { name: "report.pdf", text: "PDF content" },
      { name: "table.xlsx", text: "Excel content" }
    ],
    text: "Combined content"
  }, documents);

  assert.equal(result.text, "Combined content");
  assert.deepEqual(result.files, [
    { name: "report.pdf", text: "PDF content" },
    { name: "table.xlsx", text: "Excel content" }
  ]);
});

test("rejects unsuccessful, missing, or partial extraction responses", () => {
  for (const response of [
    { success: false, files: [] },
    { success: true },
    { success: true, files: [{ name: "report.pdf", text: "content" }] }
  ]) {
    assert.throws(
      () => validate(response, documents),
      error => error.isFileValidationError === true
    );
  }
});

test("rejects files returned in the wrong order or with unexpected names", () => {
  assert.throws(
    () => validate({
      success: true,
      files: [
        { name: "table.xlsx", text: "Excel content" },
        { name: "report.pdf", text: "PDF content" }
      ]
    }, documents),
    /report\.pdf/
  );
});

test("rejects empty and non-string extracted text", () => {
  for (const invalidText of ["  \n ", null, 42, {}]) {
    assert.throws(
      () => validate({
        success: true,
        files: [
          { name: "report.pdf", text: invalidText },
          { name: "table.xlsx", text: "Excel content" }
        ]
      }, documents),
      error => error.isFileValidationError === true
    );
  }
});

test("builds combined text when the server omits its optional combined field", () => {
  const result = validate({
    success: true,
    files: [
      { name: "report.pdf", text: "PDF content" },
      { name: "table.xlsx", text: "Excel content" }
    ]
  }, documents);

  assert.match(result.text, /report\.pdf/);
  assert.match(result.text, /Excel content/);
});

test("caps extracted text at 50000 characters", () => {
  const result = validate({
    success: true,
    files: [
      { name: "report.pdf", text: "x".repeat(51000) },
      { name: "table.xlsx", text: "ok" }
    ]
  }, documents);

  assert.equal(result.files[0].text.length, 50000);
});

test("rejects an empty combined extraction result", () => {
  assert.throws(
    () => validate({
      success: true,
      files: [
        { name: "report.pdf", text: "content" },
        { name: "table.xlsx", text: "content" }
      ],
      text: "  "
    }, documents),
    /نتيجة استخراج فارغة/
  );
});
