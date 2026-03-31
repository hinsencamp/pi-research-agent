#!/usr/bin/env node

/**
 * Fetch detailed paper information and full text when available.
 *
 * Usage:
 *   node fetch-paper.mjs --id <paper_id> --source semantic-scholar
 *   node fetch-paper.mjs --id 2012.15723 --source arxiv
 *   node fetch-paper.mjs --id W123456789 --source openalex
 *
 * For Semantic Scholar, also fetches references and citations.
 * For arXiv, fetches the abstract (full PDF text requires separate extraction).
 */

import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    id: { type: "string" },
    source: { type: "string", short: "s", default: "semantic-scholar" },
    citations: { type: "boolean", default: false },
    references: { type: "boolean", default: false },
    "citation-limit": { type: "string", default: "10" },
  },
});

const paperId = values.id;
const source = values.source;
const includeCitations = values.citations;
const includeReferences = values.references;
const citationLimit = parseInt(values["citation-limit"], 10);

if (!paperId) {
  console.error("Usage: node fetch-paper.mjs --id <paper_id> --source <source> [--citations] [--references]");
  process.exit(1);
}

// --- Semantic Scholar ---
async function fetchSemanticScholar(id) {
  const fields = [
    "title", "abstract", "year", "citationCount", "referenceCount",
    "authors", "openAccessPdf", "url", "externalIds", "venue",
    "publicationTypes", "tldr", "fieldsOfStudy",
  ];

  const url = `https://api.semanticscholar.org/graph/v1/paper/${id}?fields=${fields.join(",")}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Semantic Scholar API error ${res.status}: ${await res.text()}`);
  const p = await res.json();

  const result = {
    source: "semantic-scholar",
    id: p.paperId,
    title: p.title,
    year: p.year,
    citations: p.citationCount,
    referenceCount: p.referenceCount,
    authors: p.authors?.map((a) => ({ name: a.name, id: a.authorId })) || [],
    abstract: p.abstract || null,
    tldr: p.tldr?.text || null,
    venue: p.venue || null,
    fieldsOfStudy: p.fieldsOfStudy || [],
    publicationTypes: p.publicationTypes || [],
    pdf: p.openAccessPdf?.url || null,
    url: p.url,
    doi: p.externalIds?.DOI || null,
    arxivId: p.externalIds?.ArXiv || null,
  };

  // Fetch citations
  if (includeCitations) {
    const citUrl = `https://api.semanticscholar.org/graph/v1/paper/${id}/citations?fields=title,year,citationCount,authors,url&limit=${citationLimit}`;
    const citRes = await fetch(citUrl);
    if (citRes.ok) {
      const citData = await citRes.json();
      result.citedBy = (citData.data || []).map((c) => ({
        title: c.citingPaper?.title,
        year: c.citingPaper?.year,
        citations: c.citingPaper?.citationCount,
        url: c.citingPaper?.url,
      }));
    }
  }

  // Fetch references
  if (includeReferences) {
    const refUrl = `https://api.semanticscholar.org/graph/v1/paper/${id}/references?fields=title,year,citationCount,authors,url&limit=${citationLimit}`;
    const refRes = await fetch(refUrl);
    if (refRes.ok) {
      const refData = await refRes.json();
      result.references = (refData.data || []).map((r) => ({
        title: r.citedPaper?.title,
        year: r.citedPaper?.year,
        citations: r.citedPaper?.citationCount,
        url: r.citedPaper?.url,
      }));
    }
  }

  return result;
}

// --- arXiv ---
async function fetchArxiv(id) {
  const url = `http://export.arxiv.org/api/query?id_list=${id}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`arXiv API error ${res.status}`);
  const xml = await res.text();

  const get = (tag) => {
    const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
    return m ? m[1].trim() : null;
  };

  const title = (get("title") || "").replace(/\s+/g, " ");
  // Skip the feed-level title
  const titles = [...xml.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/g)].map((m) => m[1].trim());
  const paperTitle = titles.length > 1 ? titles[1].replace(/\s+/g, " ") : title;

  const abstract = (get("summary") || "").replace(/\s+/g, " ");
  const published = get("published") || "";
  const updated = get("updated") || "";

  const authorRegex = /<author>\s*<name>([^<]+)<\/name>/g;
  const authors = [];
  let am;
  while ((am = authorRegex.exec(xml)) !== null) authors.push(am[1].trim());

  const catMatch = xml.match(/<arxiv:primary_category[^>]*term="([^"]+)"/);
  const categories = [];
  const catRegex = /<category[^>]*term="([^"]+)"/g;
  let cm;
  while ((cm = catRegex.exec(xml)) !== null) categories.push(cm[1]);

  return {
    source: "arxiv",
    id,
    title: paperTitle,
    year: published ? parseInt(published.substring(0, 4), 10) : null,
    published,
    updated,
    authors: authors.map((name) => ({ name })),
    abstract,
    primaryCategory: catMatch ? catMatch[1] : null,
    categories,
    pdf: `https://arxiv.org/pdf/${id}.pdf`,
    url: `https://arxiv.org/abs/${id}`,
    htmlUrl: `https://ar5iv.labs.arxiv.org/html/${id}`,
  };
}

// --- OpenAlex ---
async function fetchOpenAlex(id) {
  // Accept full URL or just ID. Convert openalex.org URLs to API URLs.
  let url;
  if (id.startsWith("https://openalex.org/")) {
    url = `https://api.openalex.org/works/${id.replace("https://openalex.org/", "")}`;
  } else if (id.startsWith("http")) {
    url = id;
  } else {
    url = `https://api.openalex.org/works/${id}`;
  }
  const res = await fetch(url, {
    headers: { "User-Agent": "mailto:pi-research-agent@users.noreply.github.com" },
  });
  if (!res.ok) throw new Error(`OpenAlex API error ${res.status}`);
  const w = await res.json();

  let abstract = null;
  if (w.abstract_inverted_index) {
    const words = [];
    for (const [word, positions] of Object.entries(w.abstract_inverted_index)) {
      for (const pos of positions) words[pos] = word;
    }
    abstract = words.join(" ");
  }

  return {
    source: "openalex",
    id: w.id,
    title: w.title,
    year: w.publication_year,
    citations: w.cited_by_count,
    authors: (w.authorships || []).map((a) => ({
      name: a.author?.display_name,
      institution: a.institutions?.[0]?.display_name || null,
    })),
    abstract,
    venue: w.primary_location?.source?.display_name || null,
    concepts: (w.concepts || []).slice(0, 10).map((c) => ({
      name: c.display_name,
      score: c.score,
    })),
    pdf: w.open_access?.oa_url || null,
    url: w.doi ? `https://doi.org/${w.doi.replace("https://doi.org/", "")}` : w.id,
    doi: w.doi ? w.doi.replace("https://doi.org/", "") : null,
    isOpenAccess: w.open_access?.is_oa || false,
    type: w.type || null,
  };
}

// --- Main ---
async function main() {
  try {
    let result;
    if (source === "semantic-scholar") {
      result = await fetchSemanticScholar(paperId);
    } else if (source === "arxiv") {
      result = await fetchArxiv(paperId);
    } else if (source === "openalex") {
      result = await fetchOpenAlex(paperId);
    } else {
      console.error(`Unknown source: ${source}`);
      process.exit(1);
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(`Fetch error: ${err.message}`);
    process.exit(1);
  }
}

main();
