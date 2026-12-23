import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');

const ENTRY_BUDGET_BYTES = 35 * 1024;
const TOTAL_JS_BUDGET_BYTES = 200 * 1024;
const FORBIDDEN_TEXTURE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ktx2']);

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function gzipSize(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    rawBytes: buf.length,
    gzipBytes: zlib.gzipSync(buf, { level: 9 }).length,
  };
}

function findEntryJsFilename(html) {
  const scriptTags = html.match(/<script\b[^>]*>/gi) ?? [];
  for (const tag of scriptTags) {
    const isModule = /\btype\s*=\s*["']module["']/i.test(tag);
    if (!isModule) continue;
    const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (srcMatch?.[1]) {
      const normalized = srcMatch[1].split('?')[0].split('#')[0];
      return path.basename(normalized);
    }
  }
  return null;
}

function findForbiddenTextures(dirPath) {
  const matches = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      matches.push(...findForbiddenTextures(fullPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (FORBIDDEN_TEXTURE_EXTS.has(ext)) {
        matches.push(path.relative(DIST_DIR, fullPath));
      }
    }
  }
  return matches;
}

function main() {
  if (!fs.existsSync(INDEX_HTML_PATH)) {
    console.error(`Budget check failed: missing build output at ${INDEX_HTML_PATH}. Run "npm run build" first.`);
    process.exit(1);
  }

  if (!fs.existsSync(ASSETS_DIR)) {
    console.error(`Budget check failed: missing assets directory at ${ASSETS_DIR}. Run "npm run build" first.`);
    process.exit(1);
  }

  const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const entryFilename = findEntryJsFilename(indexHtml);
  if (!entryFilename) {
    console.error(
      `Budget check failed: could not find <script type="module" ... src="..."> entry JS asset in ${INDEX_HTML_PATH}.`,
    );
    process.exit(1);
  }

  const assetFiles = fs.readdirSync(ASSETS_DIR).sort();
  const jsFiles = assetFiles.filter((file) => file.endsWith('.js'));
  const cssFiles = assetFiles.filter((file) => file.endsWith('.css'));

  if (jsFiles.length === 0) {
    console.error(`Budget check failed: no .js bundles found in ${ASSETS_DIR}.`);
    process.exit(1);
  }

  if (!jsFiles.includes(entryFilename)) {
    console.error(
      `Budget check failed: entry JS "${entryFilename}" referenced by dist/index.html was not found in ${ASSETS_DIR}.`,
    );
    process.exit(1);
  }

  const jsMeasurements = jsFiles.map((file) => ({
    file,
    role: file === entryFilename ? 'entry' : 'lazy',
    ...gzipSize(path.join(ASSETS_DIR, file)),
  }));

  const cssMeasurements = cssFiles.map((file) => ({
    file,
    role: 'css',
    ...gzipSize(path.join(ASSETS_DIR, file)),
  }));

  const entryChunk = jsMeasurements.find((item) => item.file === entryFilename);
  const lazyChunks = jsMeasurements.filter((item) => item.file !== entryFilename);
  const lazyGzipBytes = lazyChunks.reduce((sum, item) => sum + item.gzipBytes, 0);
  const totalJsGzipBytes = jsMeasurements.reduce((sum, item) => sum + item.gzipBytes, 0);
  const totalCssGzipBytes = cssMeasurements.reduce((sum, item) => sum + item.gzipBytes, 0);
  const textureFiles = findForbiddenTextures(DIST_DIR);

  const violations = [];
  if (entryChunk.gzipBytes > ENTRY_BUDGET_BYTES) {
    violations.push(
      `Entry shell JS (${entryChunk.file}) gzip size ${entryChunk.gzipBytes} B (${formatKB(entryChunk.gzipBytes)}) exceeds ${ENTRY_BUDGET_BYTES} B (${formatKB(ENTRY_BUDGET_BYTES)})`,
    );
  }
  if (totalJsGzipBytes > TOTAL_JS_BUDGET_BYTES) {
    violations.push(
      `Total JS gzip size ${totalJsGzipBytes} B (${formatKB(totalJsGzipBytes)}) exceeds ${TOTAL_JS_BUDGET_BYTES} B (${formatKB(TOTAL_JS_BUDGET_BYTES)})`,
    );
  }
  if (textureFiles.length > 0) {
    violations.push(
      `Found ${textureFiles.length} forbidden image texture(s) in dist/: ${textureFiles.join(', ')}`,
    );
  }

  const rows = [
    ...jsMeasurements.map((item) => ({
      asset: item.file,
      role: item.role === 'entry' ? 'Entry shell JS' : 'Lazy JS chunk',
      raw: formatKB(item.rawBytes),
      gzip: `${formatKB(item.gzipBytes)} (${item.gzipBytes} B)`,
    })),
    ...cssMeasurements.map((item) => ({
      asset: item.file,
      role: 'CSS (info)',
      raw: formatKB(item.rawBytes),
      gzip: `${formatKB(item.gzipBytes)} (${item.gzipBytes} B)`,
    })),
  ];

  const colWidths = {
    asset: Math.max('Asset'.length, ...rows.map((r) => r.asset.length)),
    role: Math.max('Role'.length, ...rows.map((r) => r.role.length)),
    raw: Math.max('Raw'.length, ...rows.map((r) => r.raw.length)),
    gzip: Math.max('Gzip (lvl 9)'.length, ...rows.map((r) => r.gzip.length)),
  };

  const pad = (value, width) => value.padEnd(width);
  const sep = `${'-'.repeat(colWidths.asset)}  ${'-'.repeat(colWidths.role)}  ${'-'.repeat(colWidths.raw)}  ${'-'.repeat(colWidths.gzip)}`;

  console.log('Performance Budget Breakdown');
  console.log(sep);
  console.log(
    `${pad('Asset', colWidths.asset)}  ${pad('Role', colWidths.role)}  ${pad('Raw', colWidths.raw)}  ${pad('Gzip (lvl 9)', colWidths.gzip)}`,
  );
  console.log(sep);
  for (const row of rows) {
    console.log(
      `${pad(row.asset, colWidths.asset)}  ${pad(row.role, colWidths.role)}  ${pad(row.raw, colWidths.raw)}  ${pad(row.gzip, colWidths.gzip)}`,
    );
  }
  console.log(sep);
  console.log(
    `Entry shell JS : ${formatKB(entryChunk.gzipBytes)} (${entryChunk.gzipBytes} B) / ${formatKB(ENTRY_BUDGET_BYTES)} (${ENTRY_BUDGET_BYTES} B) [${entryChunk.gzipBytes <= ENTRY_BUDGET_BYTES ? 'PASS' : 'FAIL'}]`,
  );
  console.log(
    `Lazy JS chunks : ${formatKB(lazyGzipBytes)} (${lazyGzipBytes} B) across ${lazyChunks.length} chunk(s)`,
  );
  console.log(
    `Total JS       : ${formatKB(totalJsGzipBytes)} (${totalJsGzipBytes} B) / ${formatKB(TOTAL_JS_BUDGET_BYTES)} (${TOTAL_JS_BUDGET_BYTES} B) [${totalJsGzipBytes <= TOTAL_JS_BUDGET_BYTES ? 'PASS' : 'FAIL'}]`,
  );
  if (cssMeasurements.length > 0) {
    console.log(`CSS (info)     : ${formatKB(totalCssGzipBytes)} (${totalCssGzipBytes} B)`);
  }
  console.log(
    `Image textures : ${textureFiles.length} / 0 [${textureFiles.length === 0 ? 'PASS' : 'FAIL'}]`,
  );
  console.log(`Verdict        : ${violations.length === 0 ? 'PASS' : 'FAIL'}`);

  if (violations.length > 0) {
    console.error('\nBudget violations:');
    for (const v of violations) {
      console.error(`- ${v}`);
    }
    process.exit(1);
  }
}

main();
