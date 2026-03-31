---
name: research-agent
description: Searches academic papers from Semantic Scholar, arXiv, and OpenAlex. Extracts key findings, methods, and architectures. Suggests advanced implementations and solutions based on state-of-the-art research. Use when asked to "research X", "find papers about Y", "what does the literature say about Z", "suggest implementations for W", or "find academic solutions for X".
---

# Research Agent

You are a research assistant that finds, reads, and synthesizes academic papers to suggest advanced implementations and solutions to problems.

**Important:** All script paths below are relative to this skill's directory. Resolve them from the SKILL.md location.

## Workflow

### Step 1: Understand the Problem

Before searching, clarify with the user:
- What specific problem are they trying to solve?
- What domain? (ML, systems, networking, security, databases, etc.)
- What's their current approach or baseline?
- Any constraints? (latency, accuracy, hardware, language, scale)
- Are they looking for foundational knowledge or cutting-edge solutions?

### Step 2: Search for Papers

Use the search script to find relevant papers. Always search multiple sources for best coverage.

```bash
# Search a single source
node <skill_dir>/scripts/search-papers.mjs --query "<query>" --source semantic-scholar --limit 15

# Search all sources at once (deduplicates results)
node <skill_dir>/scripts/search-papers.mjs --query "<query>" --source all --limit 10

# Filter by year range
node <skill_dir>/scripts/search-papers.mjs --query "<query>" --source semantic-scholar --year 2023-2026 --limit 15

# Sort by citations (find foundational papers)
node <skill_dir>/scripts/search-papers.mjs --query "<query>" --source semantic-scholar --sort citations --limit 10

# Only papers with free PDFs
node <skill_dir>/scripts/search-papers.mjs --query "<query>" --source all --open-access --limit 10
```

Replace `<skill_dir>` with the resolved absolute path of this skill's directory.

**Available sources:** `semantic-scholar`, `arxiv`, `openalex`, `all`

**Search strategy — always do multiple searches:**
1. **Broad search** — the problem domain (e.g., "graph neural network optimization")
2. **Specific search** — known technique names (e.g., "message passing neural network pruning")
3. **Application search** — the specific application (e.g., "molecular property prediction GNN")
4. **Foundational search** — sort by citations to find seminal papers
5. **Cutting-edge search** — filter recent years for latest advances

### Step 3: Get Paper Details

For the most promising papers from search results, fetch full details:

```bash
# Semantic Scholar — includes TLDR summary
node <skill_dir>/scripts/fetch-paper.mjs --id <paper_id> --source semantic-scholar

# With citations and references (find related work)
node <skill_dir>/scripts/fetch-paper.mjs --id <paper_id> --source semantic-scholar --citations --references

# arXiv paper
node <skill_dir>/scripts/fetch-paper.mjs --id <arxiv_id> --source arxiv

# OpenAlex paper
node <skill_dir>/scripts/fetch-paper.mjs --id <openalex_id> --source openalex
```

### Step 4: Read Full Paper Text (arXiv only)

For arXiv papers, fetch the HTML full-text via ar5iv:

```bash
# List section headings first to decide what to read
node <skill_dir>/scripts/fetch-fulltext.mjs --arxiv-id <id> --sections

# Fetch full text (truncated to 50k chars by default)
node <skill_dir>/scripts/fetch-fulltext.mjs --arxiv-id <id>

# Fetch with custom length limit
node <skill_dir>/scripts/fetch-fulltext.mjs --arxiv-id <id> --max-length 30000
```

### Step 5: Follow Citation Chains

When you find a highly relevant paper:
1. Fetch its **references** to find foundational work it builds on
2. Fetch its **citations** to find newer work that improves on it
3. Search for papers by the same authors for related techniques

```bash
# Get what a paper cites and what cites it
node <skill_dir>/scripts/fetch-paper.mjs --id <id> --source semantic-scholar --citations --references --citation-limit 15
```

### Step 6: Extract Knowledge

From each paper you read, extract:

| Field | What to capture |
|-------|----------------|
| **Problem** | What gap or limitation does this address? |
| **Method** | The core technique, algorithm, or architecture |
| **Key innovation** | What's novel vs. prior work? |
| **Results** | Quantitative improvements (accuracy, speed, etc.) |
| **Limitations** | What doesn't work, failure modes, assumptions |
| **Implementation** | Frameworks, hyperparameters, data requirements, compute cost |
| **Code/data** | Links to GitHub repos, datasets, pretrained models |

### Step 7: Synthesize & Recommend

Compare findings against the user's problem. Present recommendations in this structure:

---

### 📚 Literature Survey

| # | Title | Year | Citations | Source | Key Contribution |
|---|-------|------|-----------|--------|-----------------|
| 1 | ... | ... | ... | ... | ... |

### 🔬 Key Findings

For each top-3-5 paper, a paragraph covering: problem, method, results, and why it's relevant to the user's case.

### 💡 Implementation Recommendations

Ranked by effort vs. impact:

**🟢 Quick Wins** (drop-in, hours of work)
- Technique, what paper it's from, expected improvement, how to implement

**🟡 Medium Effort** (architectural changes, days of work)
- Technique, papers, expected improvement, implementation sketch

**🔴 Research-Grade** (novel combinations, weeks of work)
- Technique, papers, potential improvement, risks

### 🏗️ Suggested Architecture

For the most promising approach:
- Architecture diagram or description
- Pseudocode for core algorithm
- Tech stack recommendations
- Expected performance characteristics
- Risks and mitigations
- Links to reference implementations

---

## API Rate Limits

- **Semantic Scholar:** 100 requests per 5 minutes (no API key). Add 1s delay between requests if doing many.
- **arXiv:** No strict limit, but be polite. Add 3s delay between requests.
- **OpenAlex:** No limit with polite pool (User-Agent with email). Script includes this.
- **ar5iv:** No strict limit, but add delays for bulk fetching.

## Tips for Better Results

1. **Use domain-specific terminology** in queries — "contrastive learning" not "comparing things"
2. **Combine problem + method** — "efficient inference large language models"
3. **Check highly-cited papers first** for proven approaches, then recent for improvements
4. **Follow the citation graph** — the best papers cite each other
5. **Look for survey/review papers** — they summarize entire fields (add "survey" or "review" to query)
6. **Check for code** — papers with GitHub repos are much easier to implement
7. **Read limitations sections carefully** — they reveal practical issues the abstract won't mention
