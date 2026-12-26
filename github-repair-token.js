const REPOSITORY = "ahmadalnwaesh1996/Kelma-Ai";
const BRANCH = "auth-integration";

function safeStatus(response) {
  return Number.isInteger(response?.status) ? response.status : 0;
}

async function validateGitHubRepairToken(options = {}) {
  const token = typeof options.token === "string" ? options.token.trim() : "";
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(1000, Math.min(20000, options.timeoutMs)) : 10000;

  if (!token || /[\\r\\n]/.test(token)) {
    return { ok: false, code: "TOKEN_MISSING", message: "رمز GitHub غير مضبوط في الخادم." };
  }
  if (typeof fetchImpl !== "function") {
    return { ok: false, code: "FETCH_UNAVAILABLE", message: "تعذر إجراء اتصال آمن بـ GitHub." };
  }

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: "Bearer " + token,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Kelma-AI-Repair-Token-Check"
  };

  const request = async path => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl("https://api.github.com/repos/" + REPOSITORY + path, {
        method: "GET",
        headers,
        signal: controller.signal,
        cache: "no-store"
      });
      if (!response.ok) return { ok: false, status: safeStatus(response) };
      return { ok: true, status: safeStatus(response), data: await response.json() };
    } catch (error) {
      return { ok: false, status: 0, networkError: true };
    } finally {
      clearTimeout(timer);
    }
  };

  const repository = await request("");
  if (!repository.ok) {
    const code = repository.status === 401 ? "TOKEN_INVALID"
      : repository.status === 403 ? "TOKEN_FORBIDDEN"
      : repository.status === 404 ? "REPOSITORY_NOT_ACCESSIBLE"
      : repository.networkError ? "GITHUB_UNREACHABLE" : "GITHUB_CHECK_FAILED";
    return { ok: false, code, message: "تعذر التحقق من وصول المفتاح إلى مستودع Kelma AI.", httpStatus: repository.status || null };
  }

  const pushAccess = repository.data?.permissions?.push === true;
  if (!pushAccess) {
    return { ok: false, code: "WRITE_PERMISSION_NOT_CONFIRMED", message: "المفتاح يصل إلى المستودع، لكن GitHub لم يؤكد صلاحية الدفع المطلوبة." };
  }

  const branch = await request("/branches/" + BRANCH);
  if (!branch.ok) {
    const code = branch.status === 401 ? "TOKEN_INVALID"
      : branch.status === 403 ? "TOKEN_FORBIDDEN"
      : branch.status === 404 ? "BRANCH_NOT_ACCESSIBLE"
      : branch.networkError ? "GITHUB_UNREACHABLE" : "BRANCH_CHECK_FAILED";
    return { ok: false, code, message: "تم الوصول إلى المستودع، لكن تعذر التحقق من فرع الاختبار.", httpStatus: branch.status || null };
  }

  const commitSha = String(branch.data?.commit?.sha || "");
  if (!/^[a-f0-9]{40}$/i.test(commitSha)) {
    return { ok: false, code: "INVALID_BRANCH_RESPONSE", message: "لم يُرجع GitHub معرفاً صالحاً لآخر إصدار من فرع الاختبار." };
  }

  return {
    ok: true,
    repository: REPOSITORY,
    branch: BRANCH,
    commitSha,
    repositoryPushAccess: true
  };
}

module.exports = { validateGitHubRepairToken, REPOSITORY, BRANCH };
