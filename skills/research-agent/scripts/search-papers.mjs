#!/usr/bin/env node

/**
 * Search academic papers from multiple sources.
 *
 * Usage:
 *   node search-papers.mjs --query "transformer attention" --source semantic-scholar --limit 10
 *   node search-papers.mjs --query "graph neural networks" --source arxiv --limit 15
 *   node search-papers.mjs --query "reinforcement learning" --source openalex --limit 10
 *   node search-papers.mjs --query "LLM agents" --source all --limit 5
 *
 * Sources: semantic-scholar, arxiv, openalex, all
 *
 * Optional flags:
 *   --year 2024-2026       Filter by year range (semantic-scholar, openalex)
 *   --sort citations        Sort by citations instead of relevance (semantic-scholar, openalex)
 *   --open-access           Only return papers with free PDF links
 */

import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    query: { type: "string", short: "q" },
    source: { type: "string", short: "s", default: "semantic-scholar" },
    limit: { type: "string", short: "l", default: "10" },
    year: { type: "string" },
    sort: { type: "string", default: "relevance" },
    "open-access": { type: "boolean", default: false },
  },
});

const query = values.query;
const source = values.source;
const limit = parseInt(values.limit, 10);
const yearRange = values.year || null;
const sortBy = values.sort;
const openAccessOnly = values["open-access"];

if (!query) {
  console.error("Usage: node search-papers.mjs --query <query> [--source semantic-scholar|arxiv|openalex|all] [--limit 10]");
  process.exit(1);
}

// --- Semantic Scholar ---
async function searchSemanticScholar(query, limit) {
  const params = new URLSearchParams({
    query,
    limit: String(limit),
    fields: "title,abstract,year,citationCount,authors,openAccessPdf,url,externalIds,venue,publicationTypes",
  });
  if (yearRange) params.set("year", yearRange);
  if (sortBy === "citations") params.set("sort", "citationCount:desc");

  const url = `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Semantic Scholar API error ${res.status}: ${text}`);
  }
  const data = await res.json();
  return (data.data || []).map((p) => ({
    source: "semantic-scholar",
    id: p.paperId,
    title: p.title,
    year: p.year,
    citations: p.citationCount,
    authors: p.authors?.map((a) => a.name).join(", ") || "",
    abstract: p.abstract || null,
    venue: p.venue || null,
    pdf: p.openAccessPdf?.url || null,
    url: p.url || `https://www.semanticscholar.org/paper/${p.paperId}`,
    doi: p.externalIds?.DOI || null,
    arxivId: p.externalIds?.ArXiv || null,
  }));
}

// --- arXiv ---
async function searchArxiv(query, limit) {
  const params = new URLSearchParams({
    search_query: `all:${query}`,
    max_results: String(limit),
    sortBy: sortBy === "citations" ? "relevance" : "relevance",
    sortOrder: "descending",
  });
  const url = `http://export.arxiv.org/api/query?${params}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`arXiv API error ${res.status}`);
  const xml = await res.text();

  // Simple XML parsing for arXiv Atom feed
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const get = (tag) => {
      const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return m ? m[1].trim() : null;
    };
    const getAll = (tag) => {
      const results = [];
      const r = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "g");
      let m2;
      while ((m2 = r.exec(entry)) !== null) results.push(m2[1].trim());
      return results;
    };

    const id = get("id") || "";
    const arxivId = id.replace("http://arxiv.org/abs/", "").replace(/v\d+$/, "");
    const title = (get("title") || "").replace(/\s+/g, " ");
    const abstract = (get("summary") || "").replace(/\s+/g, " ");
    const published = get("published") || "";
    const year = published ? parseInt(published.substring(0, 4), 10) : null;

    // Extract authors
    const authorRegex = /<author>\s*<name>([^<]+)<\/name>/g;
    const authors = [];
    let am;
    while ((am = authorRegex.exec(entry)) !== null) authors.push(am[1].trim());

    // Extract PDF link
    const pdfMatch = entry.match(/<link[^>]*title="pdf"[^>]*href="([^"]+)"/);
    const pdf = pdfMatch ? pdfMatch[1] : `https://arxiv.org/pdf/${arxivId}.pdf`;

    // Category
    const catMatch = entry.match(/<arxiv:primary_category[^>]*term="([^"]+)"/);
    const category = catMatch ? catMatch[1] : null;

    entries.push({
      source: "arxiv",
      id: arxivId,
      title,
      year,
      citations: null,
      authors: authors.join(", "),
      abstract,
      venue: category,
      pdf,
      url: `https://arxiv.org/abs/${arxivId}`,
      doi: null,
      arxivId,
    });
  }
  return entries;
}

// --- OpenAlex ---
async function searchOpenAlex(query, limit) {
  const params = new URLSearchParams({
    search: query,
    per_page: String(limit),
  });
  if (yearRange) {
    // OpenAlex uses filter for year range
    const [fromYear, toYear] = yearRange.split("-");
    if (toYear) {
      params.set("filter", `publication_year:${fromYear}-${toYear}`);
    } else {
      params.set("filter", `publication_year:${fromYear}`);
    }
  }
  if (sortBy === "citations") {
    params.set("sort", "cited_by_count:desc");
  } else {
    params.set("sort", "relevance_score:desc");
  }

  const url = `https://api.openalex.org/works?${params}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "mailto:pi-research-agent@users.noreply.github.com" },
  });
  if (!res.ok) throw new Error(`OpenAlex API error ${res.status}`);
  const data = await res.json();

  return (data.results || []).map((w) => {
    // Reconstruct abstract from inverted index
    let abstract = null;
    if (w.abstract_inverted_index) {
      const words = [];
      for (const [word, positions] of Object.entries(w.abstract_inverted_index)) {
        for (const pos of positions) {
          words[pos] = word;
        }
      }
      abstract = words.join(" ");
    }

    const authors = (w.authorships || [])
      .map((a) => a.author?.display_name)
      .filter(Boolean)
      .join(", ");

    return {
      source: "openalex",
      id: w.id,
      title: w.title,
      year: w.publication_year,
      citations: w.cited_by_count,
      authors,
      abstract,
      venue: w.primary_location?.source?.display_name || null,
      pdf: w.open_access?.oa_url || null,
      url: w.doi ? `https://doi.org/${w.doi.replace("https://doi.org/", "")}` : w.id,
      doi: w.doi ? w.doi.replace("https://doi.org/", "") : null,
      arxivId: null,
    };
  });
}

// --- Main ---
async function main() {
  let results = [];

  try {
    if (source === "all") {
      const [ss, ax, oa] = await Promise.allSettled([
        searchSemanticScholar(query, limit),
        searchArxiv(query, limit),
        searchOpenAlex(query, limit),
      ]);
      if (ss.status === "fulfilled") results.push(...ss.value);
      else console.error(`Semantic Scholar failed: ${ss.reason.message}`);
      if (ax.status === "fulfilled") results.push(...ax.value);
      else console.error(`arXiv failed: ${ax.reason.message}`);
      if (oa.status === "fulfilled") results.push(...oa.value);
      else console.error(`OpenAlex failed: ${oa.reason.message}`);

      // Deduplicate by title similarity
      const seen = new Map();
      results = results.filter((r) => {
        const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (seen.has(key)) return false;
        seen.set(key, true);
        return true;
      });
    } else if (source === "semantic-scholar") {
      results = await searchSemanticScholar(query, limit);
    } else if (source === "arxiv") {
      results = await searchArxiv(query, limit);
    } else if (source === "openalex") {
      results = await searchOpenAlex(query, limit);
    } else {
      console.error(`Unknown source: ${source}. Use: semantic-scholar, arxiv, openalex, all`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`Search error: ${err.message}`);
    process.exit(1);
  }

  // Filter open access if requested
  if (openAccessOnly) {
    results = results.filter((r) => r.pdf);
  }

  // Output
  console.log(JSON.stringify({ query, source, total: results.length, papers: results }, null, 2));
}

main();
