"use strict";

const COMPANY_EVENT_PATTERN =
  /\b(announc(?:e|ed|ement)|launch(?:ed)?|release(?:d)?|introduc(?:e|ed)|unveil(?:ed)?|grant|fund|program|agreement|partnership|available)\b|اعلن|أعلن|إطلاق|اطلاق|كشف|طرح|منح|برنامج|اتفاقيه|اتفاقية|شراكه|شراكة|تمويل|صندوق/;

function hasCompanyAnnouncementEvent(titleAndLead, body) {
  return COMPANY_EVENT_PATTERN.test(String(titleAndLead || "") + " " + String(body || ""));
}

function isCompanyMonthlyRoundup(title, highlights, body) {
  const text = [title, highlights, body].map(value => String(value || "")).join(" ");
  return /\b(round[\s-]?up|monthly recap|month in review|year in review|look back at|recap of)\b/i.test(text) || /\brecap\b/i.test(String(title || "")) ||
    /\b(?:news|updates|announcements?)\b.{0,120}\b(?:from|in|during)\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(text) ||
    /ملخص(?:\s+أخبار)?\s+(?:شهر|نوفمبر|ديسمبر)|أبرز تحديثات شهر|اهم تحديثات شهر|أهم تحديثات شهر/i.test(text);
}

const OFFICIAL_COMPANY_DOMAINS = {
  google: ["blog.google", "deepmind.google", "ai.google"],
  openai: ["openai.com"],
  anthropic: ["anthropic.com"]
};

function buildCompanyOfficialSearchQuery(company, period) {
  const domains = Array.isArray(company && company.officialDomains)
    ? company.officialDomains.filter(domain => /^[a-z0-9.-]+$/i.test(String(domain)))
    : [];
  const label = String(company && company.label || "").trim();
  const dateRange = String(period || "").trim();
  if (!domains.length || !label || !dateRange) return "";
  const siteClauses = domains.map(domain => "site:" + domain).join(" OR ");
  const searchTerms = String(company && company.searchTerms || "AI model product research agent feature announcement launch release").trim();
  // Avoid requiring the corporate name as an exact phrase: official articles
  // often lead with a product, research project, or partner name instead.
  return "(" + siteClauses + ") " + searchTerms + " announcement launch release research " + dateRange + " published date";
}

function hasCompanyDatedUpdateHistory(body) {
  const text = String(body || "");
  // A rolling announcement page can carry a recent page-level date while its
  // actual launch announcement is older. Do not attribute that page date to
  // the original event when the page explicitly lists dated later updates.
  return /\bupdates?\s+on\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},\s+\d{4}\b/i.test(text) ||
    /تحديث\s+(?:بتاريخ|في)\s+\d{1,2}[\s/-]+(?:يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)\s+\d{4}/i.test(text);
}

function isCompanyModelCardPage(title, url) {
  const pageTitle = String(title || "").toLowerCase();
  let pathname = "";
  try { pathname = new URL(String(url || "")).pathname.toLowerCase(); } catch {}
  return /model[\s-]?cards?/i.test(pageTitle) || /(?:^|\/)model-cards?(?:\/|$)/i.test(pathname);
}

function isCompanyUpdatesIndex(title, url) {
  const pageTitle = String(title || "").toLowerCase();
  let pathname = "";
  try { pathname = new URL(String(url || "")).pathname.toLowerCase(); } catch {}
  return /\b(?:release notes?|changelog|product updates?)\b/i.test(pageTitle) ||
    /(?:^|[-/])(?:release-notes?|changelog|product-updates?)(?:[-/]|$)/i.test(pathname);
}


function cleanCompanyAnnouncementExcerpt(value, title) {
  const titleKey = String(title || "").replace(/^#+\s*/, "").trim().toLowerCase();
  const cleaned = String(value || "")
    .replace(/\r/g, "")
    .split(/\n+/)
    .map(line => line.replace(/^\s*[-*#>]+\s*/, "").trim())
    .filter(line => {
      if (!line) return false;
      if (titleKey && line.toLowerCase() === titleKey) return false;
      if (/^(?:view more|read more|keep reading|related articles?|more stories)$/i.test(line)) return false;
      if (/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) \d{1,2},?\s*20\d{2}\s+.{8,}$/i.test(line)) return false;
      return true;
    })
    .join(" ")
    .replace(/\s*\[\d{1,2}\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= 420) return cleaned;
  const preview = cleaned.slice(0, 420);
  const sentenceEnd = Math.max(
    preview.lastIndexOf(". "), preview.lastIndexOf("! "), preview.lastIndexOf("? "),
    preview.lastIndexOf("؟ "), preview.lastIndexOf("؛ "), preview.lastIndexOf("۔")
  );
  if (sentenceEnd >= 220) return cleaned.slice(0, sentenceEnd + 1).trim();
  const wordEnd = preview.lastIndexOf(" ");
  return cleaned.slice(0, wordEnd > 0 ? wordEnd : 420).trimEnd() + "…";
}
const COMPANY_MONTH_NUMBERS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

function parseCompanyDate(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let match = raw.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (match) {
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.toISOString().slice(0, 10) : "";
  }
  const monthPattern = Object.keys(COMPANY_MONTH_NUMBERS).sort((a, b) => b.length - a.length).join("|");
  match = raw.match(new RegExp("\\b(" + monthPattern + ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s+(20\\d{2})\\b", "i"));
  if (!match) {
    match = raw.match(new RegExp("\\b(\\d{1,2})\\s+(" + monthPattern + ")\\.?[,]?\\s+(20\\d{2})\\b", "i"));
    if (match) match = [match[0], match[2], match[1], match[3]];
  }
  if (!match) return "";
  const month = COMPANY_MONTH_NUMBERS[match[1].toLowerCase().replace(/\.$/, "")];
  const day = Number(match[2]), year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10) : "";
}

function extractCompanyPublicationDate(item, pageText) {
  const metadata = item && item.metadata || {};
  const metadataValue = metadata.publishedTime || metadata.datePublished ||
    metadata.publishedAt || metadata.date || item?.publishedTime || item?.datePublished || "";
  const lines = String(pageText || item?.markdown || item?.content || "")
    .replace(/\r/g, "").slice(0, 1800).split(/\n+/).slice(0, 14);
  for (const rawLine of lines) {
    const line = rawLine.replace(/^\s{0,3}#{1,6}\s*/, "").replace(/[*_]/g, "").trim();
    if (!line || line.length > 160 || /\bupdated?\s+(?:on|at)\b|تحديث\s+(?:بتاريخ|في)/i.test(line)) continue;
    const date = parseCompanyDate(line);
    if (!date) continue;
    const isLabeled = /\b(?:published|publication date|date published|posted|date)\b/i.test(line);
    const isDateLikeLine = line.length <= 42;
    if (isLabeled || isDateLikeLine) return date;
  }
  const metadataDate = String(metadataValue || "").match(/^\s*(20\d{2}[-/]\d{1,2}[-/]\d{1,2})/);
  return parseCompanyDate(metadataDate ? metadataDate[1] : metadataValue) || "";
}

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
    .replace(/^\s*\d+\s*[().:-]\s*/, "")
    .replace(/^شركة\s+/i, "")
    .replace(/:$/, "")
    .trim()
    .toLowerCase();
}

function getMissingCompanyCoverage(answer, companies) {
  const lines = String(answer || "").split(/\r?\n/);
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
        if (/^\s*#{1,6}\s+/.test(lines[index])) {
          end = index;
          break;
        }
      }
      const section = lines.slice(headingIndex + 1, end).join("\n");
      const unsupportedAbsence = /لم تتوفر|لا توجد|لا تتوفر|لم يظهر|لم يعثر|غير متاح(?:ة)? أي مصادر|no sources|no evidence|could not find/i.test(section);
      return !unsupportedAbsence && /\[\d{1,2}\]/.test(section);
    });
    if (!hasSupportedCompanySection) missing.push(company.key || label);
  }
  return missing;
}

module.exports = { hasCompanyAnnouncementEvent, isCompanyMonthlyRoundup, hasCompanyDatedUpdateHistory, isCompanyUpdatesIndex, isCompanyModelCardPage, cleanCompanyAnnouncementExcerpt, buildCompanyOfficialSearchQuery, isOfficialCompanyDomain, getMissingCompanyCoverage, parseCompanyDate, extractCompanyPublicationDate };
