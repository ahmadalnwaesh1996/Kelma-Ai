"use strict";

const COMPANY_EVENT_PATTERN =
  /\b(announc(?:e|ed|ement)|launch(?:ed)?|release(?:d)?|introduc(?:e|ed)|unveil(?:ed)?|grant|fund|program|agreement|partnership|available)\b|اعلن|أعلن|إطلاق|اطلاق|كشف|طرح|منح|برنامج|اتفاقيه|اتفاقية|شراكه|شراكة|تمويل|صندوق/;

function hasCompanyAnnouncementEvent(titleAndLead, body) {
  return COMPANY_EVENT_PATTERN.test(String(titleAndLead || "") + " " + String(body || ""));
}

const OFFICIAL_COMPANY_DOMAINS = {
  google: ["blog.google", "deepmind.google", "ai.google"],
  openai: ["openai.com"],
  anthropic: ["anthropic.com"]
};

function isOfficialCompanyDomain(companyKey, url) {
  const allowedDomains = OFFICIAL_COMPANY_DOMAINS[companyKey] || [];
  let hostname = "";
  try {
    hostname = new URL(String(url || "")).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  return allowedDomains.some(domain => hostname === domain || hostname.endsWith("." + domain));
}

function normalizeCompanyHeading(line) {
  return String(line || "")
    .trim()
    .replace(/^#{1,6}\s*/, "")
    .replace(/^\*\*|\*\*$/g, "")
    .replace(/^\s*\d+\s*[.)-:]\s*/, "")
    .replace(/^شركة\s+/i, "")
    .replace(/:$/, "")
    .trim()
    .toLowerCase();
}

function getMissingCompanyCoverage(answer, companies) {
  const lines = String(answer || "").split(/\\r?\\n/);
  const missing = [];
  for (const company of Array.isArray(companies) ? companies : []) {
    const label = String(company.label || company.key || "").trim().toLowerCase();
    if (!label) continue;
    const headingIndexes = lines
      .map((line, index) => normalizeCompanyHeading(line) === label ? index : -1)
      .filter(index => index >= 0);
    if (!headingIndexes.length) {
      missing.push(company.key || label);
      continue;
    }
    const hasSupportedCompanySection = headingIndexes.some(headingIndex => {
      let end = lines.length;
      for (let index = headingIndex + 1; index < lines.length; index++) {
        if (/^\\s*#{1,6}\\s+/.test(lines[index])) {
          end = index;
          break;
        }
      }
      const section = lines.slice(headingIndex + 1, end).join("\\n");
      const unsupportedAbsence = /لم تتوفر|لا توجد|لا تتوفر|لم يظهر|لم يعثر|غير متاح(?:ة)? أي مصادر|no sources|no evidence|could not find/i.test(section);
      return !unsupportedAbsence && /\\[\\d{1,2}\\]/.test(section);
    });
    if (!hasSupportedCompanySection) missing.push(company.key || label);
  }
  return missing;
}

module.exports = { hasCompanyAnnouncementEvent, isOfficialCompanyDomain, getMissingCompanyCoverage };
