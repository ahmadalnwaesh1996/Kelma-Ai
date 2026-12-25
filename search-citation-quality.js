"use strict";

function buildNewsCitationCoverageNotice({ availableDomains, citedDomains } = {}) {
  const available = Number.isFinite(Number(availableDomains))
    ? Math.max(0, Math.floor(Number(availableDomains))) : 0;
  const cited = Number.isFinite(Number(citedDomains))
    ? Math.max(0, Math.floor(Number(citedDomains))) : 0;
  const required = Math.min(3, available);

  if (available < 2 || cited >= required) return "";
  const safeCited = Math.min(cited, available);
  return "\n\n**تنبيه حول تنوع المصادر:** تستند الإحالات الظاهرة في هذه الإجابة إلى " +
    safeCited + " من الناشرين المستقلين، رغم توفر نتائج اجتازت التحقق من " +
    available + " ناشرين. لم تُستخدم بقية النتائج لإسناد هذه الإجابة؛ لذلك لا تعتبر " +
    "الأخبار المذكورة مؤكدة من مصادر متعددة.";
}

module.exports = { buildNewsCitationCoverageNotice };
