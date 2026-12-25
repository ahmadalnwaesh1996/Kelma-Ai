"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");
const XLSX = require("xlsx");
const SERVER_VERSION = require("../package.json").version;

let nextPort = 24000 + (process.pid % 20000);

async function launchServer(withApiKey) {
  const port = nextPort++;
  const secret = "kelma-ci-placeholder-not-a-real-key";
  const authServer = http.createServer((req, res) => {
    if (req.url === "/auth/v1/user" &&
        req.headers.authorization === "Bearer valid-test-token") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ id: "kelma-test-user" }));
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
      NODE_ENV: "test"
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
  const configured = await launchServer(true);
  t.after(() => configured.stop());

  const root = await fetch(configured.baseUrl + "/");
  assert.equal(root.status, 200);
  assert.equal((await root.json()).version, SERVER_VERSION);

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
  const reportResponse = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: 42 })
  });
  assert.equal(invalidReportSummary.status, 400);

  const invalidReportAttachments = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: "ملخص صالح", attachmentsText: [] })
  });
  assert.equal(invalidReportAttachments.status, 400);

  const oversizedReport = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: "س".repeat(30001) })
  });
  assert.equal(oversizedReport.status, 413);

  const emptyReport = await fetch(configured.baseUrl + "/api/files/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
