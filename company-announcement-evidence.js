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

module.exports = { hasCompanyAnnouncementEvent, isOfficialCompanyDomain };
