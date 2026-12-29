/**
 * Apify Actor Entry Point — AI-Ready Web-to-Markdown & Structured Table Extractor
 * Supports Apify Pay-Per-Event (PPE) monetization (80% creator share) & MCP tool invocation.
 */
import { Actor, log } from 'apify';
import { extractFromHtml } from './extractor.js';

const USER_AGENT =
  'Mozilla/5.0 (compatible; AIWebMarkdownExtractor/1.0; +https://apify.com)';

function normalizeStartUrls(rawList) {
  if (!Array.isArray(rawList)) return [];
  const urls = [];
  for (const item of rawList) {
    const u = typeof item === 'string' ? item : item?.url;
    if (!u) continue;
    try {
      const parsed = new URL(u.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        parsed.hash = '';
        urls.push(parsed.toString());
      }
    } catch {
      log.warning(`Skipping invalid URL: ${u}`);
    }
  }
  return urls;
}

async function fetchHtml(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return { statusCode: res.status, finalUrl: res.url || url, html: '', skipped: `Non-HTML content-type: ${contentType}` };
    }
    const html = await res.text();
    return { statusCode: res.status, finalUrl: res.url || url, html, skipped: null };
  } finally {
    clearTimeout(timer);
  }
}

await Actor.init();

try {
  const input = (await Actor.getInput()) || {};
  const startUrls = normalizeStartUrls(input.startUrls);

  if (startUrls.length === 0) {
    throw new Error('Please provide at least one valid public URL in `startUrls`.');
  }

  const maxPages = Math.max(1, Math.min(500, Number(input.maxPages ?? 10)));
  const sameDomainOnly = input.sameDomainOnly !== false;
  const includeTables = input.includeTables !== false;
  const includeChunks = input.includeChunks !== false;
  const chunkSizeTokens = Math.max(100, Math.min(4000, Number(input.chunkSizeTokens ?? 500)));
  const concurrency = Math.max(1, Math.min(20, Number(input.concurrency ?? 5)));

  // Charge once on actor start (safe no-op if run outside PPE)
  try {
    await Actor.charge({ eventName: 'actor-start', count: 1 });
  } catch (err) {
    log.debug(`PPE actor-start skipped: ${err?.message || err}`);
  }

  const queue = [...startUrls];
  const visited = new Set();
  let extractedCount = 0;

  async function processUrl(targetUrl) {
    if (extractedCount >= maxPages) return;
    try {
      const { statusCode, finalUrl, html, skipped } = await fetchHtml(targetUrl);
      if (skipped || !html) {
        log.info(`Skipped ${targetUrl}: ${skipped || 'Empty body'}`);
        return;
      }

      const result = extractFromHtml(html, finalUrl, {
        includeTables,
        includeChunks,
        chunkSizeTokens,
        sameDomainOnly,
      });

      if (extractedCount >= maxPages) return;
      extractedCount++;

      // Enqueue newly discovered same-domain links if we still need more pages
      if (extractedCount + queue.length < maxPages && Array.isArray(result.discoveredLinks)) {
        for (const nextUrl of result.discoveredLinks) {
          if (!visited.has(nextUrl) && queue.length + extractedCount < maxPages * 2) {
            queue.push(nextUrl);
          }
        }
      }

      const { discoveredLinks, ...datasetItem } = result;
      await Actor.pushData({
        statusCode,
        ...datasetItem,
        discoveredLinkCount: discoveredLinks.length,
      });

      try {
        await Actor.charge({ eventName: 'page-extracted', count: 1 });
      } catch (err) {
        log.debug(`PPE page-extracted skipped: ${err?.message || err}`);
      }

      log.info(
        `[${extractedCount}/${maxPages}] Extracted ${finalUrl} (${result.estimatedTokens} tokens, -${result.tokenSavingsPct}% vs HTML, ${result.tableCount} tables)`
      );
    } catch (err) {
      log.warning(`Failed ${targetUrl}: ${err?.message || err}`);
    }
  }

  // Lightweight bounded concurrency worker pool
  const workers = Array.from({ length: Math.min(concurrency, maxPages) }, async () => {
    while (extractedCount < maxPages) {
      let next = '';
      while (queue.length > 0) {
        const candidate = queue.shift();
        if (candidate && !visited.has(candidate)) {
          visited.add(candidate);
          next = candidate;
          break;
        }
      }
      if (!next) break;
      await processUrl(next);
    }
  });

  await Promise.all(workers);
  log.info(`Done! Extracted ${extractedCount} page(s) into AI-ready Markdown & structured JSON.`);
} finally {
  await Actor.exit();
}
