# AI-Ready Web-to-Markdown & Structured Table Extractor (RAG / MCP)

Convert any public webpage, technical documentation site, or pricing page into **clean, token-optimized Markdown**, **structured JSON tables**, **JSON-LD entity metadata**, and **RAG-ready chunks** — in milliseconds at a fraction of headless-browser cost.

Built specifically for **AI Agents, Model Context Protocol (MCP) tools, RAG pipelines, n8n workflows, and LangChain/LlamaIndex ingestion**.

---

## Why Use This Actor Instead of Heavy Playwright Crawlers?

- **10× Cheaper & Faster**: Runs on ultra-lightweight HTTP + Cheerio (~20ms/page, minimal RAM) instead of spinning up 1GB Chromium instances.
- **65%–85% LLM Token Savings**: Automatically strips navigation bars, footers, scripts, cookie banners, and CSS bloat — returning your exact `tokenSavingsPct` per page.
- **Structured Tables as Clean JSON**: Unlike generic HTML-to-Markdown tools that flatten pricing or spec tables into unreadable text, this Actor extracts every `<table>` into ready-to-query JSON `records[]` alongside a clean Markdown table.
- **RAG-Ready Chunking Out of the Box**: Automatically splits cleaned Markdown into configurable token-bounded `chunks[]` ready for vector databases (Pinecone, Qdrant, pgvector, Supabase).
- **Native MCP & AI Agent Compatible**: Structured input/output schemas work seamlessly via Apify's MCP Server with Claude, ChatGPT, Cursor, and n8n.

---

## Sample Output (JSON)

```json
{
  "statusCode": 200,
  "url": "https://acme.example.com/pricing",
  "title": "Pricing & Plans — Acme Cloud",
  "description": "Transparent pricing for Acme Cloud API.",
  "markdown": "# Acme Cloud Pricing\n\nFast serverless inference with **zero cold starts**...",
  "estimatedTokens": 118,
  "rawHtmlTokens": 640,
  "tokenSavingsPct": 82,
  "tableCount": 1,
  "tables": [
    {
      "tableIndex": 0,
      "caption": "Plan Comparison",
      "rowCount": 2,
      "colCount": 3,
      "headers": ["Plan", "Price", "Requests"],
      "records": [
        { "Plan": "Starter", "Price": "$0", "Requests": "10,000" },
        { "Plan": "Pro", "Price": "$19", "Requests": "1,000,000" }
      ]
    }
  ],
  "jsonLd": [{ "@type": "Product", "name": "Acme Cloud" }],
  "chunkCount": 1,
  "chunks": [
    { "chunkIndex": 0, "estimatedTokens": 118, "text": "# Acme Cloud Pricing..." }
  ]
}
```

## Pricing (Pay-Per-Event)

Transparent, usage-based pricing with zero monthly rental fees:
- **Actor Run Start**: `$0.0005` per run
- **Page Extracted**: `$0.002` per successfully extracted page ($2 per 1,000 clean AI-ready pages)
