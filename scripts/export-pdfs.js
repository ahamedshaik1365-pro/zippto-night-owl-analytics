/**
 * Zero-dependency headless PDF exporter for Zippto Night Owl reports.
 * Uses local Microsoft Edge or Google Chrome to print reports/*.html to reports/*.pdf.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const rootDir = path.join(__dirname, '..');
const reportDir = path.join(rootDir, 'reports');

const BROWSER_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Neither Microsoft Edge nor Google Chrome was found for headless PDF export.');
}

function exportPdf(browserPath, htmlName, pdfName) {
  const htmlPath = path.join(reportDir, htmlName);
  const pdfPath = path.join(reportDir, pdfName);
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Missing ${htmlPath}. Run 'node src/ingest.js' first.`);
  }
  const fileUrl = pathToFileURL(htmlPath).href;
  execFileSync(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      fileUrl,
    ],
    { stdio: 'pipe' }
  );
  if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 1024) {
    throw new Error(`Failed to generate valid PDF at ${pdfPath}`);
  }
  console.log(`Exported ${pdfName} (${fs.statSync(pdfPath).size.toLocaleString('en-IN')} bytes)`);
}

function main() {
  const browser = findBrowser();
  exportPdf(browser, 'cfo-decision-memo.html', 'cfo-decision-memo.pdf');
  exportPdf(browser, 'public-analytical-report.html', 'public-analytical-report.pdf');
}

main();
