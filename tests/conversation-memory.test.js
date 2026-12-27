"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildArchivedConversationMemory, scoreUserMessage } = require("../conversation-memory");

test("prioritizes older user-provided facts over generic conversation", () => {
  const history = [
    { role: "user", text: "اسم مشروعي النسر الأزرق ورقمه 731." },
    { role: "model", text: "اسم المشروع النسر الأزرق ورقمه 731." },
    { role: "user", text: "اشرح لي معنى الطاقة المتجددة." },
    { role: "model", text: "الطاقة المتجددة هي..." },
    { role: "user", text: "ما الفرق بين الطقس والمناخ؟" },
    { role: "model", text: "الطقس..." }
  ];
  const memory = buildArchivedConversationMemory(history);
  const joined = memory.map(item => item.parts[0].text).join(" ");
  assert.match(joined, /النسر الأزرق/);
  assert.match(joined, /731/);
});

test("keeps selected memory within a bounded character budget", () => {
  const history = [];
  for (let index = 0; index < 12; index++) {
    history.push({ role: "user", text: "اسم مشروعي رقم " + index + " هو المشروع التجريبي." });
    history.push({ role: "model", text: "تم حفظ معلومات المشروع رقم " + index + ". ".repeat(100) });
  }
  const memory = buildArchivedConversationMemory(history, { maxPairs: 3, maxChars: 700 });
  const size = memory.reduce((total, item) => total + item.parts[0].text.length, 0);
  assert.ok(size <= 900);
  assert.ok(memory.length <= 6);
});

test("does not retain messages that appear to contain credentials", () => {
  assert.equal(scoreUserMessage("مفتاح API الخاص بي هو abc123"), -100);
  assert.equal(scoreUserMessage("رمز الوصول الخاص بي هو abc123"), -100);
  assert.equal(scoreUserMessage("Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature"), -100);
  assert.equal(scoreUserMessage("My private_key is stored here"), -100);
  assert.equal(scoreUserMessage("اسم مشروعي النسر الأزرق ورقمه 731."), 11);
  const memory = buildArchivedConversationMemory([
    { role: "user", text: "كلمة المرور الخاصة بي هي example-secret." },
    { role: "model", text: "تم." }
  ]);
  assert.deepEqual(memory, []);
  const echoedSecret = buildArchivedConversationMemory([
    { role: "user", text: "احفظ هذا النص من فضلك لأنه مهم." },
    { role: "model", text: "تم استلام النص. Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature" }
  ]);
  assert.deepEqual(echoedSecret, []);
});

test("preserves chronological order among selected memory pairs", () => {
  const memory = buildArchivedConversationMemory([
    { role: "user", text: "اسم سيارتي الصقر ولونها أسود." },
    { role: "model", text: "سيارتك الصقر ولونها أسود." },
    { role: "user", text: "اسم مشروعي النسر الأزرق." },
    { role: "model", text: "مشروعك النسر الأزرق." }
  ]);
  assert.match(memory[0].parts[0].text, /سيارتي/);
  assert.match(memory[2].parts[0].text, /مشروعي/);
});

test("prioritizes memories related to the current question", () => {
  const history = [
    { role: "user", text: "اسم سيارتي الصقر ولونها أسود." },
    { role: "model", text: "سيارتك الصقر ولونها أسود." },
    { role: "user", text: "أفضل أن تكون الإجابات مختصرة." },
    { role: "model", text: "سأجعل الإجابات مختصرة." },
    { role: "user", text: "اسم مشروعي النسر الأزرق ورقمه 731." },
    { role: "model", text: "مشروعك النسر الأزرق ورقمه 731." }
  ];
  const memory = buildArchivedConversationMemory(history, {
    maxPairs: 1,
    currentMessage: "ما لون سيارتي؟"
  });
  const joined = memory.map(item => item.parts[0].text).join(" ");
  assert.match(joined, /سيارتي/);
  assert.match(joined, /أسود/);
  assert.doesNotMatch(joined, /النسر الأزرق/);
});

test("uses recent fact priority when query has no meaningful match", () => {
  const history = [
    { role: "user", text: "اسم سيارتي الصقر ولونها أسود." },
    { role: "model", text: "سيارتك الصقر ولونها أسود." },
    { role: "user", text: "اسم مشروعي النسر الأزرق ورقمه 731." },
    { role: "model", text: "مشروعك النسر الأزرق ورقمه 731." }
  ];
  const memory = buildArchivedConversationMemory(history, {
    maxPairs: 1,
    currentMessage: "اشرح لي هذه الفكرة"
  });
  const joined = memory.map(item => item.parts[0].text).join(" ");
  assert.match(joined, /النسر الأزرق/);
});

test("keeps archived user/assistant pairs inside their own conversation", () => {
  const rows = [
    { conversation_id: "a", role: "user", content: "اسم مشروعي ألف ورقمه 101.", created_at: "2026-12-01T10:00:00Z" },
    { conversation_id: "b", role: "user", content: "اسم مشروعي باء ورقمه 202.", created_at: "2026-12-01T10:01:00Z" },
    { conversation_id: "a", role: "assistant", content: "مشروع ألف رقمه 101.", created_at: "2026-12-01T10:02:00Z" },
    { conversation_id: "b", role: "assistant", content: "مشروع باء رقمه 202.", created_at: "2026-12-01T10:03:00Z" }
  ];
  const { buildArchivedConversationMemoryFromRows } = require("../conversation-memory");
  const memory = buildArchivedConversationMemoryFromRows(rows);
  assert.equal(memory.length, 4);
  const texts = memory.map(item => item.parts[0].text);
  assert.match(texts[0], /ألف/);
  assert.match(texts[1], /ألف/);
  assert.doesNotMatch(texts[0] + texts[1], /202/);
  assert.match(texts[2], /باء/);
  assert.match(texts[3], /باء/);
  assert.doesNotMatch(texts[2] + texts[3], /101/);
});

test("filters credential-like content when memory is built from database rows", () => {
  const { buildArchivedConversationMemoryFromRows } = require("../conversation-memory");
  const memory = buildArchivedConversationMemoryFromRows([
    { conversation_id: "secret", role: "user", content: "احفظ هذه المعلومة المهمة." , created_at: "2026-12-01T10:00:00Z" },
    { conversation_id: "secret", role: "assistant", content: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature", created_at: "2026-12-01T10:01:00Z" }
  ]);
  assert.deepEqual(memory, []);
});
