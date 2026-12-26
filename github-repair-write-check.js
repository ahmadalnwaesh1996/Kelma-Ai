const REPOSITORY = "ahmadalnwaesh1996/Kelma-Ai";
const BASE_BRANCH = "auth-integration";

async function runGitHubRepairWriteCheck(options = {}) {
  const token = typeof options.token === "string" ? options.token.trim() : "";
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const id = typeof options.id === "string" ? options.id.replace(/-/g, "") : "";
  if (!token || /[\r\n]/.test(token)) return { ok: false, code: "TOKEN_MISSING" };
  if (!/^[a-f0-9]{32}$/i.test(id)) return { ok: false, code: "INVALID_CHECK_ID" };
  if (typeof fetchImpl !== "function") return { ok: false, code: "FETCH_UNAVAILABLE" };

  const branch = "kelma-ai-repair-check-" + id.toLowerCase();
  const path = ".kelma-ai-repair-check/" + id.toLowerCase() + ".txt";
  const marker = "Kelma AI GitHub write permission check " + id.toLowerCase();
  const api = "https://api.github.com/repos/" + REPOSITORY;
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: "Bearer " + token,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Kelma-AI-Repair-Write-Check",
    "Content-Type": "application/json"
  };
  const request = async (url, method = "GET", body) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetchImpl(url, {
        method, headers, signal: controller.signal, cache: "no-store",
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      let data = null;
      if (response.status !== 204) {
        try { data = await response.json(); } catch { data = null; }
      }
      return { ok: response.ok, status: response.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  };

  const base = await request(api + "/branches/" + BASE_BRANCH);
  const baseSha = String(base.data?.commit?.sha || "");
  if (!base.ok || !/^[a-f0-9]{40}$/i.test(baseSha)) {
    return { ok: false, code: base.status === 401 ? "TOKEN_INVALID" : base.status === 403 ? "TOKEN_FORBIDDEN" : "BASE_BRANCH_UNAVAILABLE" };
  }

  const created = await request(api + "/git/refs", "POST", {
    ref: "refs/heads/" + branch, sha: baseSha
  });
  if (!created.ok) {
    return {
      ok: false,
      code: created.status === 401 ? "TOKEN_INVALID" : created.status === 403 ? "BRANCH_CREATE_PERMISSION_DENIED" : "TEMP_BRANCH_CREATE_FAILED",
      stage: "create_branch",
      httpStatus: created.status
    };
  }

  let writeVerified = false;
  let failureCode = null;
  let failureStage = null;
  let failureStatus = null;
  try {
    const content = Buffer.from(marker, "utf8").toString("base64");
    const written = await request(api + "/contents/" + path, "PUT", {
      message: "chore: verify Kelma AI repair token write access",
      content,
      branch
    });
    if (!written.ok) {
      failureCode = written.status === 401 ? "TOKEN_INVALID" : written.status === 403 ? "FILE_WRITE_PERMISSION_DENIED" : "TEST_FILE_WRITE_FAILED";
      failureStage = "write_test_file";
      failureStatus = written.status;
    } else {
      const verified = await request(api + "/contents/" + path + "?ref=" + encodeURIComponent(branch));
      const encoded = String(verified.data?.content || "").replace(/\s/g, "");
      const decoded = encoded ? Buffer.from(encoded, "base64").toString("utf8") : "";
      writeVerified = verified.ok && decoded === marker;
      if (!writeVerified) {
        failureCode = "WRITE_VERIFICATION_FAILED";
        failureStage = "verify_test_file";
        failureStatus = verified.status;
      }
    }
  } finally {
    // Deleting the temporary ref removes the test branch and its test file from active refs.
    const deleted = await request(api + "/git/refs/heads/" + encodeURIComponent(branch), "DELETE");
    const cleanupSucceeded = deleted.ok || deleted.status === 404;
    if (!cleanupSucceeded) {
      return {
        ok: writeVerified,
        code: writeVerified ? "CLEANUP_FAILED" : (failureCode || "CLEANUP_FAILED"),
        stage: writeVerified ? "cleanup_branch" : failureStage,
        httpStatus: deleted.status,
        writePermissionVerified: writeVerified,
        cleanupSucceeded: false,
        temporaryBranch: branch
      };
    }
    if (!writeVerified) return {
      ok: false,
      code: failureCode || "WRITE_CHECK_FAILED",
      stage: failureStage,
      httpStatus: failureStatus,
      writePermissionVerified: false,
      cleanupSucceeded: true
    };
    return { ok: true, code: "WRITE_AND_CLEANUP_VERIFIED", writePermissionVerified: true, cleanupSucceeded: true };
  }
}

module.exports = { runGitHubRepairWriteCheck, REPOSITORY, BASE_BRANCH };
