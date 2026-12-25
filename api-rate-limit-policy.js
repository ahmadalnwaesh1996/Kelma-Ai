function shouldSkipGeneralApiRateLimit(req) {
  const authenticatedChatRequest = Boolean(req.authenticatedUser?.id) &&
    req.method === "POST" &&
    (req.path === "/chat" || req.path === "/chat/stream");
  const searchProgressRequest = req.method === "GET" &&
    /^\/search\/progress\/[a-zA-Z0-9_-]{8,100}$/.test(req.path);
  return authenticatedChatRequest || searchProgressRequest;
}

module.exports = { shouldSkipGeneralApiRateLimit };
