# pi-research-agent

A [pi](https://github.com/badlogic/pi) skill that searches academic papers and synthesizes research findings to suggest implementations and solutions.

Searches **Semantic Scholar**, **arXiv**, and **OpenAlex** — all free, no API keys required.

## Install

```bash
pi install git:github.com/hinsencamp/pi-research-agent
```

## What It Does

Ask pi to research any topic. The skill will:

1. **Search** across 3 academic databases (250M+ papers)
2. **Fetch** paper details, abstracts, citations, and full-text (arXiv)
3. **Extract** key findings, methods, results, and limitations
4. **Synthesize** recommendations ranked by implementation effort vs. impact
5. **Log** findings to a knowledge base for future reference

## Usage

Just ask pi naturally:

```
"Research efficient inference methods for large language models"
"Find papers about graph neural networks for drug discovery"
"What does the literature say about vector database indexing?"
"Suggest advanced implementations for real-time anomaly detection"
```

Or use the skill command directly:

```
/skill:research-agent find papers on transformer attention mechanisms
```

## Paper Sources

| Source | Papers | API Key | Best For |
|--------|--------|---------|----------|
| [Semantic Scholar](https://www.semanticscholar.org/) | 200M+ | Not required | CS, biomedicine, TLDR summaries |
| [arXiv](https://arxiv.org/) | 2M+ | Not required | CS, ML, physics, math, full-text |
| [OpenAlex](https://openalex.org/) | 250M+ | Not required | Broad coverage, all disciplines |

## Scripts

The skill includes 3 standalone scripts you can also use directly:

### Search Papers

```bash
# Search a single source
node skills/research-agent/scripts/search-papers.mjs \
  --query "transformer attention" --source semantic-scholar --limit 10

# Search all sources (deduplicates)
node skills/research-agent/scripts/search-papers.mjs \
  --query "transformer attention" --source all --limit 10

# Filter by year, sort by citations, open-access only
node skills/research-agent/scripts/search-papers.mjs \
  --query "LLM agents" --source openalex --year 2023-2026 --sort citations --open-access
```

### Fetch Paper Details

```bash
# Semantic Scholar (includes TLDR)
node skills/research-agent/scripts/fetch-paper.mjs \
  --id <paper_id> --source semantic-scholar

# With citation chain
node skills/research-agent/scripts/fetch-paper.mjs \
  --id <paper_id> --source semantic-scholar --citations --references

# arXiv or OpenAlex
node skills/research-agent/scripts/fetch-paper.mjs --id <id> --source arxiv
node skills/research-agent/scripts/fetch-paper.mjs --id <id> --source openalex
```

### Fetch Full-Text (arXiv)

```bash
# List sections first
node skills/research-agent/scripts/fetch-fulltext.mjs --arxiv-id 2304.11065 --sections

# Fetch full text
node skills/research-agent/scripts/fetch-fulltext.mjs --arxiv-id 2304.11065

# With length limit
node skills/research-agent/scripts/fetch-fulltext.mjs --arxiv-id 2304.11065 --max-length 30000
```

## Output Format

The skill produces structured research reports:

- **📚 Literature Survey** — ranked paper table
- **🔬 Key Findings** — per-paper analysis
- **💡 Implementation Recommendations** — quick wins, medium effort, research-grade
- **🏗️ Suggested Architecture** — pseudocode, tech stack, risks

## API Rate Limits

| Source | Limit | Notes |
|--------|-------|-------|
| Semantic Scholar | 100 req / 5 min | Apply for API key for higher limits |
| arXiv | Be polite | 3s delay between requests |
| OpenAlex | Unlimited | Polite pool with User-Agent |

## Compatibility

- Works with any [Agent Skills](https://agentskills.io/specification)-compatible coding agent
- Requires Node.js 18+ (for `fetch`)
- No dependencies to install

## License

MIT
