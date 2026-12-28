"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");
const XLSX = require("xlsx");

let nextPort = 24000 + (process.pid % 20000);

// Build tiny standards-compliant fixtures so parser tests do not depend on
// binary files checked into the repository.
function makeValidPdf(text) {
  const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = "BT /F1 18 Tf 72 720 Td (" + escaped + ") Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index++) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += (index + 1) + " 0 obj\n" + objects[index] + "\nendobj\n";
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) {
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  }
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return Buffer.from(pdf, "binary");
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeStoredZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, value] of Object.entries(entries)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    localParts.push(local, nameBytes, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const localData = Buffer.concat(localParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localData.length, 16);
  return Buffer.concat([localData, centralDirectory, end]);
}

function makeValidDocx(text) {
  return makeStoredZip({
    "[Content_Types].xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" +
      "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">" +
      "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>" +
      "<Default Extension=\"xml\" ContentType=\"application/xml\"/>" +
      "<Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>" +
      "</Types>",
    "word/document.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" +
      "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">" +
      "<w:body><w:p><w:r><w:t>" + text + "</w:t></w:r></w:p><w:sectPr/></w:body></w:document>"
  });
}


async function launchServer(withApiKey, extraEnv = {}) {
  const port = nextPort++;
  const secret = "kelma-ci-placeholder-not-a-real-key";
  const authServer = http.createServer((req, res) => {
    if (req.url === "/auth/v1/user" &&
        req.headers.authorization === "Bearer valid-test-token") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ id: "kelma-test-user" }));
    }
    if (req.url === "/auth/v1/user" &&
        req.headers.authorization === "Bearer malformed-user-token") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ email: "missing-id@example.test" }));
    }
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Invalid token" }));
  });
  await new Promise((resolve, reject) => {
    authServer.once("error", reject);
    authServer.listen(0, "127.0.0.1", resolve);
  });
  const authPort = authServer.address().port;
  const child = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      GEMINI_API_KEY: withApiKey ? secret : "",
      SUPABASE_URL: `http://127.0.0.1:${authPort}`,
      SUPABASE_ANON_KEY: "kelma-test-anon-key",
      NODE_ENV: "test",
      ...extraEnv
    },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });

  const baseUrl = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited before startup: ${stderr}`);
    }
    try {
      const response = await fetch(baseUrl + "/health", {
        signal: AbortSignal.timeout(500)
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch (_) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  if (!ready) {
    child.kill("SIGTERM");
    throw new Error(`Server did not become healthy: ${stderr}`);
  }

  return {
    child,
    baseUrl,
    authHeaders: { Authorization: "Bearer valid-test-token" },
    stop() {
      if (child.exitCode === null) child.kill("SIGTERM");
      if (authServer.listening) authServer.close();
    }
  };
}

test("Kelma AI HTTP health, readiness and CORS contracts", async t => {
  const configured = await launchServer(true, { FREE_MODE: "false" });
  t.after(() => configured.stop());

  const root = await fetch(configured.baseUrl + "/");
  assert.equal(root.status, 200);
  const rootBody = await root.json();
  assert.deepEqual(rootBody, { name: "Kelma AI Server", status: "running" });
  assert.equal(Object.hasOwn(rootBody, "version"), false);

  const healthResponse = await fetch(configured.baseUrl + "/health");
  assert.equal(healthResponse.status, 200);
  const requestId = healthResponse.headers.get("x-request-id");
  assert.match(requestId || "", /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(healthResponse.headers.get("cache-control"), "no-store");
  assert.equal(healthResponse.headers.get("x-content-type-options"), "nosniff");
  assert.equal(healthResponse.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(healthResponse.headers.get("referrer-policy"), "no-referrer");
  assert.ok(healthResponse.headers.get("strict-transport-security"));
  const health = await healthResponse.json();
  assert.deepEqual(health, { status: "ok" });
  assert.equal(Object.keys(health).length, 1);

  const ready = await fetch(configured.baseUrl + "/ready");
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).status, "ready");

  const allowedOrigin = "https://auth-integration-kelma-ai.kelma-ai-app.workers.dev";
  const allowed = await fetch(configured.baseUrl + "/health", {
    headers: { Origin: allowedOrigin }
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get("access-control-allow-origin"), allowedOrigin);

  const preflight = await fetch(configured.baseUrl + "/health", {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST"
    }
  });
  assert.equal(preflight.status, 204);

  const denied = await fetch(configured.baseUrl + "/health", {
    headers: { Origin: "https://not-allowed.example" }
  });
  assert.equal(denied.status, 403);
  assert.ok(denied.headers.get("x-request-id"));

  const invalidSession = await fetch(configured.baseUrl + "/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer invalid"
    },
    body: JSON.stringify({ message: "لا يجب تنفيذ هذا الطلب", images: [] })
  });
  assert.equal(invalidSession.status, 401);
  assert.ok(invalidSession.headers.get("x-request-id"));

  const malformedIdentity = await fetch(configured.baseUrl + "/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer malformed-user-token"
    },
    body: JSON.stringify({ message: "يجب رفض هوية بلا معرّف", images: [] })
  });
  assert.equal(malformedIdentity.status, 401);
  assert.match((await malformedIdentity.json()).error, /هوية الحساب/);

  // Invalid bearer tokens must be rejected even though text-only guest chat is allowed.
  const malformedStreamIdentity = await fetch(configured.baseUrl + "/api/chat/stream", {
    method: "POST",
    headers: { ...{ Authorization: "Bearer malformed-user-token" }, "Content-Type": "application/json" },
    body: JSON.stringify({ message: "يجب رفض هوية بث بلا معرّف", images: [] })
  });
  assert.equal(malformedStreamIdentity.status, 401);
  assert.match((await malformedStreamIdentity.json()).error, /هوية الحساب/);

  // Streaming endpoint contract checks stop before any provider request.
  const emptyStreamRequest = await fetch(configured.baseUrl + "/api/chat/stream", {
    method: "POST",
    headers: { ...configured.authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ message: "   ", images: [] })
  });
  assert.equal(emptyStreamRequest.status, 400);
  assert.match((await emptyStreamRequest.json()).error, /اكتب رسالة أولاً/);
  assert.ok(emptyStreamRequest.headers.get("x-request-id"));

  const unsupportedStreamPayload = await fetch(configured.baseUrl + "/api/chat/stream", {
    method: "POST",
    headers: { ...configured.authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ message: "اختبار منع المرفقات في البث", images: [{ data: "not-used" }] })
  });
  assert.equal(unsupportedStreamPayload.status, 400);
  assert.match((await unsupportedStreamPayload.json()).error, /Streaming is available for text-only messages/);
  assert.ok(unsupportedStreamPayload.headers.get("x-request-id"));

  // Deterministic time answers exercise the complete SSE response contract
  // without contacting a live AI provider or consuming provider credits.
  const completedTimeStream = await fetch(configured.baseUrl + "/api/chat/stream", {
    method: "POST",
    headers: { ...configured.authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ message: "كم الساعة الآن؟", userPrompt: "كم الساعة الآن؟", history: [], images: [], attachmentsText: "" })
  });
  assert.equal(completedTimeStream.status, 200);
  assert.match(completedTimeStream.headers.get("content-type") || "", /text\/event-stream/i);
  const completedTimeEvents = await completedTimeStream.text();
  assert.match(completedTimeEvents, /"text":"الساعة الآن هي/);
  assert.match(completedTimeEvents, /"done":true/);

  // Search progress IDs are validated and unknown sessions do not leak state.
  const invalidSearchProgress = await fetch(
    configured.baseUrl + "/api/search/progress/invalid"
  );
  assert.equal(invalidSearchProgress.status, 400);
  assert.ok(invalidSearchProgress.headers.get("x-request-id"));
  assert.equal(invalidSearchProgress.headers.get("cache-control"), "no-store");

  const unknownSearchProgress = await fetch(
    configured.baseUrl + "/api/search/progress/search-test-12345678"
  );
  assert.equal(unknownSearchProgress.status, 404);
  assert.ok(unknownSearchProgress.headers.get("x-request-id"));
  assert.equal(unknownSearchProgress.headers.get("cache-control"), "no-store");

  const missingSearchId = await fetch(configured.baseUrl + "/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "اختبار معرّف البحث" })
  });
  assert.equal(missingSearchId.status, 400);
  assert.match((await missingSearchId.json()).error, /معرّف جلسة البحث/);

  const malformedSearchId = await fetch(configured.baseUrl + "/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ searchId: "bad id", message: "اختبار معرّف البحث" })
  });
  assert.equal(malformedSearchId.status, 400);
  assert.match((await malformedSearchId.json()).error, /معرّف جلسة البحث/);

  // Guests must not be able to upload files by calling the API directly.
  const guestUploadForm = new FormData();
  guestUploadForm.append("files", new Blob(["guest upload"], { type: "text/plain" }), "guest.txt");
  const guestExtraction = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    body: guestUploadForm
  });
  assert.equal(guestExtraction.status, 401);
  assert.match((await guestExtraction.json()).error, /تسجيل الدخول مطلوب/);

  // Exercise authenticated multi-file extraction with text and a generated XLSX workbook.
  const uploadForm = new FormData();
  uploadForm.append("files", new Blob(["اختبار ملف أول\nالقيمة: 42"], { type: "text/plain" }), "first-test.txt");
  uploadForm.append("files", new Blob(["Second file content"], { type: "text/plain" }), "second-test.txt");
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([["الصنف", "الكمية"], ["قلم", 12]]),
    "اختبار البيانات"
  );
  const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  uploadForm.append(
    "files",
    new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    "test-data.xlsx"
  );
  const extraction = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: uploadForm
  });
  assert.equal(extraction.status, 200);
  const extracted = await extraction.json();
  assert.equal(extracted.success, true);
  assert.equal(extracted.files.length, 3);
  assert.match(extracted.text, /القيمة: 42/);
  assert.match(extracted.text, /Second file content/);
  assert.match(extracted.text, /اختبار البيانات/);
  assert.match(extracted.text, /قلم/);

  // Valid PDF and DOCX extraction run on an isolated process so parser
  // coverage does not consume the other upload-rate-limit test budget.
  const parserServer = await launchServer(true);
  t.after(() => parserServer.stop());

  const validPdfForm = new FormData();
  validPdfForm.append(
    "files",
    new Blob([makeValidPdf("PDF-VALID-001 searchable document text")], { type: "application/pdf" }),
    "valid-text.pdf"
  );
  const validPdf = await fetch(parserServer.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: parserServer.authHeaders,
    body: validPdfForm
  });
  assert.equal(validPdf.status, 200);
  const validPdfResult = await validPdf.json();
  assert.equal(validPdfResult.success, true);
  assert.match(validPdfResult.text, /PDF-VALID-001/);

  const validDocxForm = new FormData();
  validDocxForm.append(
    "files",
    new Blob([makeValidDocx("DOCX-VALID-001 searchable document text")], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    }),
    "valid-document.docx"
  );
  const validDocx = await fetch(parserServer.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: parserServer.authHeaders,
    body: validDocxForm
  });
  assert.equal(validDocx.status, 200);
  const validDocxResult = await validDocx.json();
  assert.equal(validDocxResult.success, true);
  assert.match(validDocxResult.text, /DOCX-VALID-001/);

  // Abort a multipart upload after sending partial file bytes, then ensure
  // a fresh request from the same test client still extracts independently.
  const boundary = "kelma-abort-boundary";
  await new Promise(resolve => {
    const interrupted = http.request(
      configured.baseUrl + "/api/files/extract",
      {
        method: "POST",
        headers: {
          ...configured.authHeaders,
          "Content-Type": "multipart/form-data; boundary=" + boundary
        }
      }
    );
    interrupted.on("error", () => resolve());
    interrupted.on("close", () => resolve());
    interrupted.write(
      "--" + boundary + "\r\n" +
      'Content-Disposition: form-data; name="files"; filename="partial.txt"\r\n' +
      "Content-Type: text/plain\r\n\r\n"
    );
    interrupted.write("partial upload data ".repeat(16384));
    setTimeout(() => {
      interrupted.destroy();
      resolve();
    }, 100);
  });

  await new Promise(resolve => setTimeout(resolve, 50));
  const afterInterruptedUpload = new FormData();
  afterInterruptedUpload.append(
    "files",
    new Blob(["fresh request remains isolated"], { type: "text/plain" }),
    "fresh.txt"
  );
  const freshExtraction = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: afterInterruptedUpload
  });
  assert.equal(freshExtraction.status, 200);
  const freshResult = await freshExtraction.json();
  assert.equal(freshResult.success, true);
  assert.match(freshResult.text, /fresh request remains isolated/);

  const invalidPdfForm = new FormData();
  invalidPdfForm.append(
    "files",
    new Blob(["this is not a PDF"], { type: "application/pdf" }),
    "invalid-test.pdf"
  );
  const invalidPdf = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: invalidPdfForm
  });
  assert.equal(invalidPdf.status, 400);
  assert.match((await invalidPdf.json()).error, /لا يطابق نوعه المعلن/);

  // A PDF header alone must not make a malformed PDF acceptable.
  const corruptPdfForm = new FormData();
  corruptPdfForm.append(
    "files",
    new Blob(["%PDF-1.7\\nthis is not a valid PDF body"], { type: "application/pdf" }),
    "corrupt-body.pdf"
  );
  const corruptPdf = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: corruptPdfForm
  });
  assert.equal(corruptPdf.status, 400);
  assert.match((await corruptPdf.json()).error, /تعذر قراءة الملف/);

  // Reject a MIME type that does not match the file extension.
  const mismatchedMimeForm = new FormData();
  mismatchedMimeForm.append(
    "files",
    new Blob(["plain text"], { type: "application/pdf" }),
    "mismatched.txt"
  );
  const mismatchedMime = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: mismatchedMimeForm
  });
  assert.equal(mismatchedMime.status, 400);
  assert.match((await mismatchedMime.json()).error, /نوع الملف غير مدعوم/);

  // A ZIP signature alone must not make a corrupt DOCX archive acceptable.
  const corruptDocxForm = new FormData();
  corruptDocxForm.append(
    "files",
    new Blob([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00])], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    }),
    "corrupt.docx"
  );
  const corruptDocx = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: corruptDocxForm
  });
  assert.equal(corruptDocx.status, 400);
  assert.match((await corruptDocx.json()).error, /ملف Office المضغوط غير صالح/);

  // A ZIP signature alone must not make a corrupt XLSX archive acceptable.
  const corruptXlsxForm = new FormData();
  corruptXlsxForm.append(
    "files",
    new Blob([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00])], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }),
    "corrupt.xlsx"
  );
  const corruptXlsx = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: corruptXlsxForm
  });
  assert.equal(corruptXlsx.status, 400);
  assert.match((await corruptXlsx.json()).error, /ملف Office المضغوط غير صالح/);

  // Enforce the maximum of ten worksheets in a valid XLSX archive.
  const tooManySheetsWorkbook = XLSX.utils.book_new();
  for (let index = 1; index <= 11; index++) {
    XLSX.utils.book_append_sheet(
      tooManySheetsWorkbook,
      XLSX.utils.aoa_to_sheet([["value"], [index]]),
      "Sheet" + index
    );
  }
  const tooManySheetsBuffer = XLSX.write(tooManySheetsWorkbook, {
    type: "buffer",
    bookType: "xlsx"
  });
  const tooManySheetsForm = new FormData();
  tooManySheetsForm.append(
    "files",
    new Blob([tooManySheetsBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }),
    "eleven-sheets.xlsx"
  );
  const tooManySheets = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: tooManySheetsForm
  });
  assert.equal(tooManySheets.status, 413);
  assert.match((await tooManySheets.json()).error, /عدد أوراق يتجاوز الحد المسموح/);

  // Detect row truncation instead of silently analyzing only the first 5000 rows.
  const tooManyRowsWorkbook = XLSX.utils.book_new();
  const rowsOverLimit = Array.from({ length: 5001 }, (_, index) => [index + 1, "قيمة"]);
  XLSX.utils.book_append_sheet(
    tooManyRowsWorkbook,
    XLSX.utils.aoa_to_sheet([["رقم", "البيان"], ...rowsOverLimit]),
    "بيانات كبيرة"
  );
  const tooManyRowsBuffer = XLSX.write(tooManyRowsWorkbook, {
    type: "buffer",
    bookType: "xlsx"
  });
  const tooManyRowsForm = new FormData();
  tooManyRowsForm.append(
    "files",
    new Blob([tooManyRowsBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }),
    "over-5000-rows.xlsx"
  );
  const tooManyRows = await fetch(configured.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: configured.authHeaders,
    body: tooManyRowsForm
  });
  assert.equal(tooManyRows.status, 413);
  assert.match((await tooManyRows.json()).error, /أكثر من 5000 صف/);

  // Reject more than five files in one request.
  const tooManyFilesForm = new FormData();
  for (let index = 0; index < 6; index++) {
    tooManyFilesForm.append(
      "files",
      new Blob(["file " + index], { type: "text/plain" }),
      "file-" + index + ".txt"
    );
  }
  // Keep the Multer file-count boundary independent from the extraction
  // rate-limit budget consumed by the preceding parser cases.
  const fileCountServer = await launchServer(true);
  t.after(() => fileCountServer.stop());
  const tooManyFiles = await fetch(fileCountServer.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: fileCountServer.authHeaders,
    body: tooManyFilesForm
  });
  assert.equal(tooManyFiles.status, 400);

  // Enforce the 15 MB per-file limit before parsing the file.
  const oversizedForm = new FormData();
  oversizedForm.append(
    "files",
    new Blob([Buffer.alloc(15 * 1024 * 1024 + 1, 0x61)], { type: "text/plain" }),
    "oversized.txt"
  );
  // Run the large-file boundary on a fresh process so earlier extraction
  // cases do not consume the production-equivalent per-IP rate-limit budget.
  const sizeLimitServer = await launchServer(true);
  t.after(() => sizeLimitServer.stop());
  const oversized = await fetch(sizeLimitServer.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: sizeLimitServer.authHeaders,
    body: oversizedForm
  });
  assert.equal(oversized.status, 413);
  assert.match((await oversized.json()).error, /حجم الملفات|حجم الملف/);

  // Validate the generated Excel report as a real ZIP-based XLSX workbook.
  const unauthenticatedReport = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: "يجب رفض التقرير دون تسجيل الدخول." })
  });
  assert.equal(unauthenticatedReport.status, 401);

  const reportResponse = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...configured.authHeaders },
    body: JSON.stringify({
      summary: "ملخص اختبار التقرير\nتم تحليل ملفين بنجاح.",
      attachmentsText: "\n\n--- first-test.txt ---\nالقيمة: 42"
    })
  });
  assert.equal(reportResponse.status, 200);
  assert.ok(
    (reportResponse.headers.get("content-type") || "").includes(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
  );
  const reportBytes = Buffer.from(await reportResponse.arrayBuffer());
  assert.equal(reportBytes.subarray(0, 2).toString("ascii"), "PK");
  const reportWorkbook = XLSX.read(reportBytes, { type: "buffer" });
  assert.ok(reportWorkbook.SheetNames.includes("ملخص التحليل"));
  assert.ok(reportWorkbook.SheetNames.includes("النصوص المستخرجة"));
  const reportSummary = XLSX.utils.sheet_to_csv(reportWorkbook.Sheets["ملخص التحليل"]);
  assert.match(reportSummary, /ملخص اختبار التقرير/);
  assert.equal(reportResponse.headers.get("cache-control"), "no-store, no-cache, must-revalidate");

  const invalidReportSummary = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...configured.authHeaders },
    body: JSON.stringify({ summary: 42 })
  });
  assert.equal(invalidReportSummary.status, 400);

  const invalidReportAttachments = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...configured.authHeaders },
    body: JSON.stringify({ summary: "ملخص صالح", attachmentsText: [] })
  });
  assert.equal(invalidReportAttachments.status, 400);

  const oversizedReport = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...configured.authHeaders },
    body: JSON.stringify({ summary: "س".repeat(30001) })
  });
  assert.equal(oversizedReport.status, 413);

  const emptyReport = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...configured.authHeaders },
    body: JSON.stringify({ summary: "   " })
  });
  assert.equal(emptyReport.status, 400);

  configured.stop();
  const unconfigured = await launchServer(false);
  t.after(() => unconfigured.stop());

  const notReady = await fetch(unconfigured.baseUrl + "/ready");
  assert.equal(notReady.status, 503);
  assert.equal((await notReady.json()).status, "not_ready");
});


test("Kelma AI chat input validation and guest daily limit", async t => {
  const server = await launchServer(true);
  t.after(() => server.stop());

  const empty = await fetch(server.baseUrl + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "", history: [], images: [] })
  });
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).error, /اكتب رسالة/);

  // Empty user messages must be rejected even if a previous history is supplied.
  const emptyWithHistory = await fetch(server.baseUrl + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "   ",
      history: [{ role: "user", text: "سؤال سابق" }, { role: "model", text: "إجابة سابقة" }],
      images: []
    })
  });
  assert.equal(emptyWithHistory.status, 400);
  assert.match((await emptyWithHistory.json()).error, /اكتب رسالة/);

  // Streaming must reject empty input before opening an SSE response or contacting a provider.
  const emptyStream = await fetch(server.baseUrl + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "   ", history: [{ role: "user", text: "سؤال سابق" }] })
  });
  assert.equal(emptyStream.status, 400);
  assert.match((await emptyStream.json()).error, /اكتب رسالة/);

  for (let attempt = 1; attempt <= 9; attempt++) {
    const invalidImage = await fetch(server.baseUrl + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...server.authHeaders },
      body: JSON.stringify({
        message: "اختبار تحقق المدخلات",
        images: [{ mimeType: "image/gif", data: "aGVsbG8=" }]
      })
    });
    assert.equal(invalidImage.status, 400);
  }

  const overLimit = await fetch(server.baseUrl + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "رسالة الضيف الحادية عشرة", images: [] })
  });
  assert.equal(overLimit.status, 429);
  assert.match((await overLimit.json()).error, /حد رسائل الزائر/);
});

test("Guests cannot upload documents or send images directly to the API", async t => {
  const server = await launchServer(true);
  t.after(() => server.stop());

  const guestImage = await fetch(server.baseUrl + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "محاولة رفع صورة كضيف",
      images: [{ mimeType: "image/png", data: "aGVsbG8=" }]
    })
  });
  assert.equal(guestImage.status, 401);
  assert.match((await guestImage.json()).error, /تسجيل الدخول مطلوب/);

  const form = new FormData();
  form.append("files", new Blob(["guest upload"], { type: "text/plain" }), "guest.txt");
  const guestUpload = await fetch(server.baseUrl + "/api/files/extract", {
    method: "POST",
    body: form
  });
  assert.equal(guestUpload.status, 401);
  assert.match((await guestUpload.json()).error, /تسجيل الدخول مطلوب/);
});

test("Free mode rejects image and scanned-PDF OCR with explicit 503 messages", async t => {
  const server = await launchServer(true, { FREE_MODE: "true" });
  t.after(() => server.stop());

  const imageForm = new FormData();
  imageForm.append(
    "files",
    new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
      type: "image/png"
    }),
    "arabic-scan.png"
  );
  const imageResponse = await fetch(server.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: server.authHeaders,
    body: imageForm
  });
  assert.equal(imageResponse.status, 503);
  assert.match((await imageResponse.json()).error, /غير متاح حالياً في الوضع المجاني/);

  const scannedPdfForm = new FormData();
  scannedPdfForm.append(
    "files",
    new Blob([makeValidPdf("x")], { type: "application/pdf" }),
    "scanned-document.pdf"
  );
  const scannedPdfResponse = await fetch(server.baseUrl + "/api/files/extract", {
    method: "POST",
    headers: server.authHeaders,
    body: scannedPdfForm
  });
  assert.equal(scannedPdfResponse.status, 503);
  assert.match((await scannedPdfResponse.json()).error, /خدمة OCR للمستندات الممسوحة غير متاحة حالياً في الوضع المجاني/);
});


test("free-mode readiness requires the confirmed Cloudflare AI configuration", async t => {
  const unconfigured = await launchServer(true, { FREE_MODE: "true" });
  t.after(() => unconfigured.stop());

  const unavailable = await fetch(unconfigured.baseUrl + "/ready");
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { status: "not_ready" });

  const configured = await launchServer(false, {
    FREE_MODE: "true",
    CLOUDFLARE_FREE_PLAN_CONFIRMED: "true",
    CLOUDFLARE_ACCOUNT_ID: "test-account",
    CLOUDFLARE_API_TOKEN: "test-token"
  });
  t.after(() => configured.stop());

  const ready = await fetch(configured.baseUrl + "/ready");
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: "ready" });
});
