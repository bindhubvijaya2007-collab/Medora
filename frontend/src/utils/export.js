const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function downloadBlob(content, filename, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadJson(data, filename = 'medora-export.json') {
  downloadBlob(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8');
}

export function downloadCsv(rows, filename = 'medora-export.csv') {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (cell) => {
    const value = cell === null || cell === undefined ? '' : String(cell);
    return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(',')),
  ].join('\r\n');
  // BOM keeps Kannada/Hindi/Telugu/Tamil readable in spreadsheet apps.
  downloadBlob(`\uFEFF${csv}`, filename, 'text/csv;charset=utf-8');
}

/**
 * Print a self-contained printable document. The browser print dialog is where
 * the user chooses "Save as PDF"; no server round trip or PDF library needed.
 */
export function printHtmlDocument({ title, bodyHtml, footer = '' }) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans", "Segoe UI", Arial, sans-serif; color: #0f1c2e; font-size: 12px; line-height: 1.55; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #14357e; }
  h2 { font-size: 14px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; color: #14357e; text-transform: uppercase; letter-spacing: .04em; }
  h3 { font-size: 12px; margin: 12px 0 4px; }
  p { margin: 4px 0; }
  .muted { color: #5b6b83; }
  .brand { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1b5ce8; padding-bottom: 10px; margin-bottom: 6px; }
  .brand-mark { font-size: 20px; font-weight: 800; letter-spacing: .08em; color: #1b5ce8; }
  .pill { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 7px; font-size: 10px; margin-left: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
  th, td { border: 1px solid #dbe3ee; padding: 5px 7px; text-align: left; vertical-align: top; font-size: 11px; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  .alert { border: 1px solid #fca5a5; background: #fff1f2; padding: 8px 10px; border-radius: 6px; }
  .note { border-left: 3px solid #1b5ce8; padding: 6px 10px; background: #eff6ff; }
  .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #64748b; }
  ul { margin: 4px 0 8px; padding-left: 18px; }
  li { margin: 2px 0; }
  .badge { font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: #475569; border: 1px solid #cbd5e1; border-radius: 4px; padding: 1px 4px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
${bodyHtml}
<div class="footer">${escapeHtml(footer || 'MEDORA health report — generated from records entered by the patient or their care team. This document is not a clinical assessment.')}</div>
</body>
</html>`);
  doc.close();

  const trigger = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  };
  // Give the renderer a moment to apply fonts before opening the dialog.
  setTimeout(trigger, 350);
}

export const reportHtml = {
  escape: escapeHtml,
};

/** Build simple table markup for the printable report. */
export function htmlTable(headers, rows) {
  if (!rows || rows.length === 0) return '<p class="muted">No entries recorded.</p>';
  return `<table><thead><tr>${headers
    .map((header) => `<th>${escapeHtml(header)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? '—')}</td>`).join('')}</tr>`
    )
    .join('')}</tbody></table>`;
}
