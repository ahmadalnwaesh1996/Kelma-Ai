"use strict";

const COMPANY_EVENT_PATTERN =
  /\b(announc(?:e|ed|ement)|launch(?:ed)?|release(?:d)?|introduc(?:e|ed)|unveil(?:ed)?|grant|fund|program|agreement|partnership|available)\b|اعلن|أعلن|إطلاق|اطلاق|كشف|طرح|منح|برنامج|اتفاقيه|اتفاقية|شراكه|شراكة|تمويل|صندوق/;

function hasCompanyAnnouncementEvent(titleAndLead, body) {
  return COMPANY_EVENT_PATTERN.test(String(titleAndLead || "") + " " + String(body || ""));
}

module.exports = { hasCompanyAnnouncementEvent };
