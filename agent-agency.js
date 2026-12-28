"use strict";

const AGENT_CATALOG = Object.freeze([
  Object.freeze({ id: "researcher", name: "باحث المعلومات", specialty: "جمع المعلومات من المصادر المتاحة وتلخيصها", allowedWork: ["research", "source_summary"] }),
  Object.freeze({ id: "analyst", name: "محلل البيانات والأعمال", specialty: "تحليل البيانات والفرص والمقارنات", allowedWork: ["analysis", "comparison"] }),
  Object.freeze({ id: "developer", name: "مهندس البرمجيات", specialty: "تصميم الحلول البرمجية وشرح التنفيذ", allowedWork: ["software_design", "code_review"] }),
  Object.freeze({ id: "designer", name: "المصمم الإبداعي", specialty: "التصورات الإبداعية وتجربة المستخدم", allowedWork: ["creative_brief", "ux_review"] }),
  Object.freeze({ id: "writer", name: "كاتب المحتوى", specialty: "الكتابة والتحرير والترجمة", allowedWork: ["writing", "editing", "translation"] }),
  Object.freeze({ id: "finance", name: "المحلل المالي", specialty: "التقديرات والميزانيات والحسابات التوضيحية", allowedWork: ["budgeting", "financial_analysis"] }),
  Object.freeze({ id: "teacher", name: "المعلم الذكي", specialty: "الشرح والتدريب وبناء خطط التعلم", allowedWork: ["teaching", "learning_plan"] }),
  Object.freeze({ id: "security_reviewer", name: "مراجع الأمان", specialty: "مراجعة المخاطر والخصوصية والصلاحيات", allowedWork: ["security_review", "privacy_review"] }),
  Object.freeze({ id: "project_manager", name: "مدير المشاريع", specialty: "تنظيم المهام ودمج المخرجات", allowedWork: ["project_planning", "synthesis"] })
]);

const AGENTS_BY_ID = new Map(AGENT_CATALOG.map(agent => [agent.id, agent]));
const MAX_TASKS_HARD_LIMIT = 20;
const MAX_INSTRUCTION_LENGTH = 10000;
const MAX_OUTPUT_LENGTH = 30000;

function createAgencyError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function validatePlan(plan, maxTasks) {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.tasks)) {
    throw createAgencyError("خطة الوكالة غير صالحة.", "AGENCY_INVALID_PLAN");
  }
  if (plan.tasks.length === 0 || plan.tasks.length > maxTasks) {
    throw createAgencyError("عدد مهام الوكالة خارج الحدود المسموحة.", "AGENCY_TASK_LIMIT");
  }
  const ids = new Set();
  const normalized = plan.tasks.map(task => {
    if (!task || typeof task !== "object") throw createAgencyError("توجد مهمة غير صالحة.", "AGENCY_INVALID_TASK");
    const id = String(task.id || "").trim();
    const agentId = String(task.agentId || "").trim();
    const title = String(task.title || "").trim();
    const instructions = String(task.instructions || "").trim();
    const dependsOn = Array.isArray(task.dependsOn) ? task.dependsOn.map(value => String(value)) : [];
    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id) || ids.has(id)) throw createAgencyError("معرّف المهمة مفقود أو مكرر أو غير صالح.", "AGENCY_INVALID_TASK_ID");
    if (!AGENTS_BY_ID.has(agentId)) throw createAgencyError("تتضمن الخطة مساعداً غير معتمد.", "AGENCY_UNKNOWN_AGENT");
    if (!title || title.length > 160 || !instructions || instructions.length > MAX_INSTRUCTION_LENGTH) throw createAgencyError("عنوان المهمة أو تعليماتها غير صالحة.", "AGENCY_INVALID_INSTRUCTIONS");
    if (dependsOn.length > maxTasks || new Set(dependsOn).size !== dependsOn.length || dependsOn.includes(id)) throw createAgencyError("اعتماديات المهمة غير صالحة.", "AGENCY_INVALID_DEPENDENCY");
    ids.add(id);
    return Object.freeze({ id, agentId, title, instructions, dependsOn: Object.freeze(dependsOn) });
  });
  for (const task of normalized) for (const dependency of task.dependsOn) {
    if (!ids.has(dependency)) throw createAgencyError("تعتمد مهمة على معرّف غير موجود.", "AGENCY_UNKNOWN_DEPENDENCY");
  }
  const byId = new Map(normalized.map(task => [task.id, task]));
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw createAgencyError("خطة المهام تحتوي على حلقة اعتماد.", "AGENCY_DEPENDENCY_CYCLE");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).dependsOn) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const task of normalized) visit(task.id);
  return normalized;
}

function createAgentAgency({ runAgent, maxParallel = 3, maxTasks = 12 } = {}) {
  if (typeof runAgent !== "function") throw createAgencyError("يلزم ربط منفّذ المساعد قبل تشغيل الوكالة.", "AGENCY_RUNNER_REQUIRED");
  if (!Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 5) throw createAgencyError("حد التوازي غير صالح.", "AGENCY_INVALID_CONCURRENCY");
  if (!Number.isInteger(maxTasks) || maxTasks < 1 || maxTasks > MAX_TASKS_HARD_LIMIT) throw createAgencyError("حد المهام غير صالح.", "AGENCY_INVALID_TASK_LIMIT");

  return Object.freeze({
    listAgents() { return AGENT_CATALOG.map(agent => ({ ...agent, allowedWork: [...agent.allowedWork] })); },
    async execute(plan, { signal } = {}) {
      if (signal?.aborted) throw createAgencyError("تم إلغاء مهمة الوكالة.", "AGENCY_ABORTED");
      const tasks = validatePlan(plan, maxTasks);
      const states = new Map(tasks.map(task => [task.id, { status: "pending", output: null, errorCode: null }]));
      const byId = new Map(tasks.map(task => [task.id, task]));
      const pending = new Set(tasks.map(task => task.id));

      while (pending.size) {
        if (signal?.aborted) throw createAgencyError("تم إلغاء مهمة الوكالة.", "AGENCY_ABORTED");
        for (const id of [...pending]) {
          const task = byId.get(id);
          if (task.dependsOn.some(dep => ["failed", "blocked"].includes(states.get(dep).status))) {
            states.set(id, { status: "blocked", output: null, errorCode: "AGENCY_DEPENDENCY_FAILED" });
            pending.delete(id);
          }
        }
        if (!pending.size) break;
        const ready = [...pending].filter(id => byId.get(id).dependsOn.every(dep => states.get(dep).status === "completed")).slice(0, maxParallel);
        if (!ready.length) {
          for (const id of pending) states.set(id, { status: "blocked", output: null, errorCode: "AGENCY_DEPENDENCY_UNRESOLVED" });
          pending.clear();
          break;
        }
        await Promise.all(ready.map(async id => {
          const task = byId.get(id), agent = AGENTS_BY_ID.get(task.agentId);
          const dependencyOutputs = Object.fromEntries(task.dependsOn.map(dep => [dep, states.get(dep).output]));
          states.set(id, { status: "running", output: null, errorCode: null });
          try {
            const output = await runAgent({
              agent: { ...agent, allowedWork: [...agent.allowedWork] },
              task: { ...task, dependsOn: [...task.dependsOn] },
              dependencyOutputs,
              signal
            });
            if (typeof output !== "string" || !output.trim() || output.length > MAX_OUTPUT_LENGTH) throw createAgencyError("مخرج المساعد غير صالح أو يتجاوز الحد.", "AGENCY_INVALID_OUTPUT");
            states.set(id, { status: "completed", output, errorCode: null });
          } catch (error) {
            states.set(id, { status: "failed", output: null, errorCode: error?.code && /^AGENCY_[A-Z_]+$/.test(error.code) ? error.code : "AGENCY_AGENT_FAILED" });
          } finally { pending.delete(id); }
        }));
      }
      const results = tasks.map(task => ({ taskId: task.id, agentId: task.agentId, title: task.title, ...states.get(task.id) }));
      const completed = results.filter(item => item.status === "completed").length;
      const failed = results.filter(item => item.status === "failed").length;
      const blocked = results.filter(item => item.status === "blocked").length;
      return Object.freeze({
        status: failed || blocked ? (completed ? "partial" : "failed") : "completed",
        summary: Object.freeze({ total: tasks.length, completed, failed, blocked }),
        results: Object.freeze(results.map(item => Object.freeze(item)))
      });
    }
  });
}

module.exports = { AGENT_CATALOG, createAgentAgency, validatePlan };
