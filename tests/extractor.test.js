import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFromHtml, chunkMarkdown, estimateTokens } from '../src/extractor.js';

const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Pricing &amp; Plans — Acme Cloud</title>
  <meta name="description" content="Transparent pricing for Acme Cloud API." />
  <link rel="canonical" href="https://acme.example.com/pricing" />
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Acme Cloud"}</script>
  <style>.nav { color: red; }</style>
</head>
<body>
  <nav><a href="/login">Sign In</a><a href="/docs">Docs</a></nav>
  <main>
    <h1>Acme Cloud Pricing</h1>
    <p>Fast serverless inference with <strong>zero cold starts</strong>.</p>
    <pre><code class="language-javascript">const res = await fetch('/api/run');</code></pre>
    <table>
      <caption>Plan Comparison</caption>
      <tr><th>Plan</th><th>Price</th><th>Requests</th></tr>
      <tr><td>Starter</td><td>$0</td><td>10,000</td></tr>
      <tr><td>Pro</td><td>$19</td><td>1,000,000</td></tr>
    </table>
    <p>Read the <a href="/docs/quickstart">Quickstart Guide</a> or visit <a href="https://external.org/ref">External</a>.</p>
  </main>
  <footer>Copyright 2026 Acme</footer>
</body>
</html>`;

test('extractFromHtml strips boilerplate, preserves code, extracts tables & JSON-LD', () => {
  const res = extractFromHtml(SAMPLE_HTML, 'https://acme.example.com/pricing', {
    includeTables: true,
    includeChunks: true,
    chunkSizeTokens: 120,
    sameDomainOnly: true,
  });

  assert.equal(res.title, 'Pricing & Plans — Acme Cloud');
  assert.equal(res.description, 'Transparent pricing for Acme Cloud API.');
  assert.equal(res.lang, 'en');
  assert.equal(res.jsonLd.length, 1);
  assert.equal(res.jsonLd[0]['@type'], 'Product');

  // Boilerplate removed
  assert.ok(!res.markdown.includes('Sign In'));
  assert.ok(!res.markdown.includes('Copyright 2026'));

  // Code language and content preserved
  assert.ok(res.markdown.includes('```javascript'));
  assert.ok(res.markdown.includes('# Acme Cloud Pricing'));
  assert.ok(res.tokenSavingsPct > 40);

  // Structured table extracted
  assert.equal(res.tableCount, 1);
  assert.equal(res.tables[0].caption, 'Plan Comparison');
  assert.deepEqual(res.tables[0].headers, ['Plan', 'Price', 'Requests']);
  assert.equal(res.tables[0].records.length, 2);
  assert.equal(res.tables[0].records[1].Price, '$19');

  // Same-domain link filter
  assert.ok(res.discoveredLinks.includes('https://acme.example.com/docs/quickstart'));
  assert.ok(!res.discoveredLinks.includes('https://external.org/ref'));

  // Chunks created
  assert.ok(res.chunkCount >= 1);
  assert.ok(estimateTokens(res.markdown) > 20);
});

test('chunkMarkdown splits long content into bounded chunks', () => {
  const longMd = Array.from({ length: 20 }, (_, i) => `## Section ${i + 1}\n\n` + 'word '.repeat(60)).join('\n\n');
  const chunks = chunkMarkdown(longMd, 150);
  assert.ok(chunks.length >= 4);
  assert.equal(chunks[0].chunkIndex, 0);
});
