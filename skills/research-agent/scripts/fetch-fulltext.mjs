#!/usr/bin/env node

/**
 * Fetch the HTML full-text of an arXiv paper via ar5iv.
 * Falls back to abstract if HTML version is unavailable.
 *
 * Usage:
 *   node fetch-fulltext.mjs --arxiv-id 2012.15723
 *   node fetch-fulltext.mjs --url https://ar5iv.labs.arxiv.org/html/2012.15723
 *   node fetch-fulltext.mjs --arxiv-id 2012.15723 --sections  # List section headings only
 *
 * Output: JSON with title, sections (heading + text), and references.
 */

import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    "arxiv-id": { type: "string" },
    url: { type: "string" },
    sections: { type: "boolean", default: false },
    "max-length": { type: "string", default: "50000" },
  },
});

const arxivId = values["arxiv-id"];
const directUrl = values.url;
const sectionsOnly = values.sections;
const maxLength = parseInt(values["max-length"], 10);

if (!arxivId && !directUrl) {
  console.error("Usage: node fetch-fulltext.mjs --arxiv-id <id> | --url <ar5iv_url>");
  process.exit(1);
}

function stripHtml(html) {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSections(html) {
  const sections = [];

  // Try to find article content
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const content = articleMatch ? articleMatch[1] : html;

  // Split by headings (h2, h3, h4)
  const parts = content.split(/(<h[2-4][^>]*>[\s\S]*?<\/h[2-4]>)/gi);

  let currentSection = { heading: "Introduction", text: "" };

  for (const part of parts) {
    const headingMatch = part.match(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/i);
    if (headingMatch) {
      if (currentSection.text.trim()) {
        sections.push(currentSection);
      }
      currentSection = {
        heading: stripHtml(headingMatch[1]),
        text: "",
      };
    } else {
      currentSection.text += stripHtml(part) + " ";
    }
  }

  if (currentSection.text.trim()) {
    sections.push(currentSection);
  }

  return sections;
}

async function main() {
  const url = directUrl || `https://ar5iv.labs.arxiv.org/html/${arxivId}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "research-agent/1.0 (academic research tool)",
      },
    });

    if (!res.ok) {
      // Fallback: fetch from arXiv API for abstract
      if (arxivId) {
        const apiUrl = `http://export.arxiv.org/api/query?id_list=${arxivId}`;
        const apiRes = await fetch(apiUrl);
        const xml = await apiRes.text();
        const summaryMatch = xml.match(/<summary>([\s\S]*?)<\/summary>/);
        const titleMatch = xml.match(/<title>([\s\S]*?)<\/title>/g);
        const title = titleMatch && titleMatch.length > 1
          ? titleMatch[1].replace(/<\/?title>/g, "").trim()
          : "Unknown";

        console.log(JSON.stringify({
          id: arxivId,
          title,
          fullTextAvailable: false,
          abstract: summaryMatch ? summaryMatch[1].trim().replace(/\s+/g, " ") : null,
          note: "HTML full-text not available. Use the PDF link for full content.",
          pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
        }, null, 2));
        return;
      }
      throw new Error(`Failed to fetch: ${res.status}`);
    }

    const html = await res.text();

    // Extract title
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripHtml(titleMatch[1]) : "Unknown";

    const sections = extractSections(html);

    if (sectionsOnly) {
      console.log(JSON.stringify({
        id: arxivId,
        title,
        fullTextAvailable: true,
        sections: sections.map((s) => s.heading),
      }, null, 2));
      return;
    }

    // Truncate if too long
    let totalLength = 0;
    const truncatedSections = [];
    for (const section of sections) {
      const sectionText = section.text.trim();
      if (totalLength + sectionText.length > maxLength) {
        const remaining = maxLength - totalLength;
        if (remaining > 200) {
          truncatedSections.push({
            heading: section.heading,
            text: sectionText.substring(0, remaining) + "... [truncated]",
          });
        }
        break;
      }
      truncatedSections.push({ heading: section.heading, text: sectionText });
      totalLength += sectionText.length;
    }

    console.log(JSON.stringify({
      id: arxivId,
      title,
      fullTextAvailable: true,
      totalSections: sections.length,
      returnedSections: truncatedSections.length,
      truncated: truncatedSections.length < sections.length,
      sections: truncatedSections,
    }, null, 2));

  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();
