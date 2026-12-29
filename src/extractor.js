/**
 * Core AI-Ready HTML -> Clean Markdown, Structured JSON Tables, JSON-LD & RAG Chunks Extractor.
 * Uses lightweight Cheerio (zero headless browser overhead, ~20ms/page).
 */
import * as cheerio from 'cheerio';

const NOISE_SELECTORS = [
  'script', 'style', 'noscript', 'iframe', 'svg', 'canvas', 'template',
  'nav', 'footer', 'aside', '[role="navigation"]', '[role="banner"]',
  '[role="contentinfo"]', '[aria-hidden="true"]',
  '.cookie-banner', '#cookie-banner', '.newsletter-popup', '.advertisement', '.ads'
];

export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 3.8);
}

export function chunkMarkdown(markdown, maxTokens = 500) {
  const targetChars = Math.max(300, Math.round(maxTokens * 3.8));
  const paragraphs = String(markdown || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];
  let current = '';
  let index = 0;

  for (const para of paragraphs) {
    if (current && current.length + para.length + 2 > targetChars) {
      chunks.push({
        chunkIndex: index++,
        estimatedTokens: estimateTokens(current),
        text: current,
      });
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current) {
    chunks.push({
      chunkIndex: index++,
      estimatedTokens: estimateTokens(current),
      text: current,
    });
  }
  return chunks;
}

function cleanText(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function resolveUrl(href, baseUrl) {
  try {
    const u = new URL(href, baseUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.hash = '';
    return u.toString();
  } catch {
    return '';
  }
}

function extractJsonLd($) {
  const items = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      items.push(JSON.parse(raw));
    } catch {
      // ignore malformed json-ld
    }
  });
  return items;
}

function extractTables($, $scope) {
  const tables = [];
  $scope.find('table').each((tIdx, tbl) => {
    const $tbl = $(tbl);
    const caption = cleanText($tbl.find('caption').first().text());
    const rows = [];
    $tbl.find('tr').each((_, tr) => {
      if ($(tr).closest('table')[0] !== tbl) return;
      const cells = [];
      $(tr)
        .children('th, td')
        .each((__, cell) => {
          cells.push(cleanText($(cell).text()));
        });
      if (cells.some(Boolean)) rows.push(cells);
    });
    if (rows.length < 2 || rows[0].length < 2) return;

    const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const normalized = rows.map((r) => {
      const copy = r.slice();
      while (copy.length < maxCols) copy.push('');
      return copy;
    });

    const headers = normalized[0].map((h, i) => h || `col_${i + 1}`);
    const records = normalized.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = r[i] ?? '';
      });
      return obj;
    });

    tables.push({
      tableIndex: tIdx,
      caption: caption || `Table ${tIdx + 1}`,
      rowCount: normalized.length - 1,
      colCount: headers.length,
      headers,
      records,
    });
  });
  return tables;
}

function nodeToMarkdown($, node, baseUrl, depth = 0) {
  if (!node) return '';
  if (node.type === 'text') return node.data || '';
  if (node.type !== 'tag') return '';

  const tag = node.name.toLowerCase();
  const $el = $(node);

  if (tag === 'pre') {
    const $code = $el.find('code').first();
    const cls = ($code.attr('class') || $el.attr('class') || '');
    const m = cls.match(/language-([a-zA-Z0-9_+#-]+)/);
    const lang = m ? m[1] : '';
    const codeText = ($code.length ? $code.text() : $el.text()).replace(/\n$/, '');
    return `\n\n\`\`\`${lang}\n${codeText}\n\`\`\`\n\n`;
  }
  if (tag === 'code') {
    const txt = cleanText($el.text());
    return txt ? `\`${txt}\`` : '';
  }
  if (tag === 'br') return '\n';
  if (tag === 'hr') return '\n\n---\n\n';

  if (tag === 'table') {
    const rows = [];
    $el.find('tr').each((_, tr) => {
      if ($(tr).closest('table')[0] !== node) return;
      const cells = [];
      $(tr)
        .children('th, td')
        .each((__, c) => cells.push(cleanText($(c).text()).replace(/\|/g, '\\|')));
      if (cells.length) rows.push(cells);
    });
    if (!rows.length) return '';
    const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const pad = (r) => {
      const cp = r.slice();
      while (cp.length < cols) cp.push('');
      return cp;
    };
    const head = `| ${pad(rows[0]).join(' | ')} |`;
    const sep = `| ${Array(cols).fill('---').join(' | ')} |`;
    const body = rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`).join('\n');
    return `\n\n${head}\n${sep}\n${body}\n\n`;
  }

  const children = (node.children || [])
    .map((c) => nodeToMarkdown($, c, baseUrl, tag === 'ul' || tag === 'ol' ? depth + 1 : depth))
    .join('');

  switch (tag) {
    case 'h1': return `\n\n# ${cleanText(children)}\n\n`;
    case 'h2': return `\n\n## ${cleanText(children)}\n\n`;
    case 'h3': return `\n\n### ${cleanText(children)}\n\n`;
    case 'h4': return `\n\n#### ${cleanText(children)}\n\n`;
    case 'h5': return `\n\n##### ${cleanText(children)}\n\n`;
    case 'h6': return `\n\n###### ${cleanText(children)}\n\n`;
    case 'p': return `\n\n${children.trim()}\n\n`;
    case 'strong':
    case 'b': return children.trim() ? `**${children.trim()}**` : '';
    case 'em':
    case 'i': return children.trim() ? `*${children.trim()}*` : '';
    case 'a': {
      const href = resolveUrl($el.attr('href') || '', baseUrl);
      const label = cleanText(children) || href;
      return href ? `[${label}](${href})` : label;
    }
    case 'blockquote': {
      const q = children.trim().split('\n').map((l) => `> ${l}`).join('\n');
      return `\n\n${q}\n\n`;
    }
    case 'ul':
    case 'ol': return `\n${children}\n`;
    case 'li': {
      const indent = '  '.repeat(Math.max(0, depth - 1));
      const clean = children.trim().replace(/\n+/g, ' ');
      return clean ? `${indent}- ${clean}\n` : '';
    }
    default:
      return children;
  }
}

export function extractFromHtml(html, pageUrl, options = {}) {
  const {
    includeTables = true,
    includeChunks = true,
    chunkSizeTokens = 500,
    sameDomainOnly = true,
  } = options;

  const rawHtml = String(html || '');
  const $ = cheerio.load(rawHtml);

  const title = cleanText($('title').first().text() || $('h1').first().text() || pageUrl);
  const description = cleanText(
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    ''
  );
  const canonical = resolveUrl($('link[rel="canonical"]').attr('href') || '', pageUrl) || pageUrl;
  const lang = ($('html').attr('lang') || '').trim();
  const jsonLd = extractJsonLd($);

  // Collect discoverable links before stripping navigation
  const baseHost = new URL(pageUrl).hostname;
  const linkSet = new Set();
  $('a[href]').each((_, a) => {
    const abs = resolveUrl($(a).attr('href') || '', pageUrl);
    if (!abs) return;
    if (/\.(png|jpe?g|gif|webp|svg|pdf|zip|mp4|mp3|css|js|ico)(\?|$)/i.test(abs)) return;
    if (sameDomainOnly) {
      try {
        if (new URL(abs).hostname !== baseHost) return;
      } catch {
        return;
      }
    }
    linkSet.add(abs);
  });

  // Strip non-content boilerplate
  for (const sel of NOISE_SELECTORS) {
    $(sel).remove();
  }

  const $main = $('main, article, [role="main"]').first();
  const $scope = $main.length && cleanText($main.text()).length > 150 ? $main : $('body');

  const tables = includeTables ? extractTables($, $scope) : [];
  const markdown = nodeToMarkdown($, $scope[0], pageUrl)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const rawTokens = Math.max(1, estimateTokens(rawHtml));
  const cleanTokens = estimateTokens(markdown);
  const tokenSavingsPct = Math.max(0, Math.round((1 - cleanTokens / rawTokens) * 100));
  const chunks = includeChunks ? chunkMarkdown(markdown, chunkSizeTokens) : [];

  return {
    url: pageUrl,
    canonicalUrl: canonical,
    title,
    description,
    lang,
    markdown,
    estimatedTokens: cleanTokens,
    rawHtmlTokens: rawTokens,
    tokenSavingsPct,
    tableCount: tables.length,
    tables,
    jsonLd,
    chunkCount: chunks.length,
    chunks,
    discoveredLinks: Array.from(linkSet),
    extractedAt: new Date().toISOString(),
  };
}
