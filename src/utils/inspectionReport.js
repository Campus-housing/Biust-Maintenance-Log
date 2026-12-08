// Fills the department's own workbook (public/templates/26Block_InspectionSM1.xlsx) with an inspection and returns
// the finished .xlsx. The file is edited at XML level: ONLY data cells change, so every style, dropdown, colour
// rule, formula and the chart on REPORT stay exactly as they are. (The only structural touch-ups: ranges are
// stretched when a block has more rooms/issues than the template's rows, an empty merged cell is dropped if the
// issue list runs over it, and the workbook is flagged to recalculate when opened.)
import { INSPECTION_ITEMS, COND_LABEL, SIDE_NAME, blockSheetName, inspectedEntries, normalizeRoom, reportRows, roomIssues, roomList } from './inspection';

const NO_FOLDERS = { createFolders: false }; // keep the package's part list identical to the original
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const colNum = (L) => L.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

// ---------------------------------------------------------------- tiny sheet model (string based, lossless)
function parseSheet(xml) {
  const open = xml.indexOf('<sheetData');
  const close = xml.indexOf('</sheetData>');
  const head = xml.slice(0, xml.indexOf('>', open) + 1);
  const data = xml.slice(head.length, close);
  const tail = xml.slice(close);
  const rows = new Map();
  for (const m of data.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const attrs = m[1];
    const r = Number(/\br="(\d+)"/.exec(attrs)[1]);
    const cells = new Map();
    for (const c of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]);
      const s = /\bs="(\d+)"/.exec(c[1]);
      cells.set(ref[1], { col: ref[1], s: s ? s[1] : null, orig: c[0], override: null });
    }
    rows.set(r, { r, attrs, cells, touched: false });
  }
  return { head, tail, rows };
}
const cellXml = (r, c) => {
  const ref = c.col + r; const s = c.s != null ? ` s="${c.s}"` : '';
  const o = c.override;
  if (!o) return c.orig;
  if (o.type === 'blank') return `<c r="${ref}"${s}/>`;
  if (o.type === 'n') return `<c r="${ref}"${s}><v>${o.value}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(o.text)}</t></is></c>`;
};
function serialize(sheet) {
  const out = [];
  [...sheet.rows.keys()].sort((a, b) => a - b).forEach((r) => {
    const row = sheet.rows.get(r);
    const cells = [...row.cells.values()].sort((a, b) => colNum(a.col) - colNum(b.col)).map((c) => cellXml(r, c)).join('');
    const attrs = row.touched ? row.attrs.replace(/\sspans="[^"]*"/, '') : row.attrs;
    out.push(cells ? `<row${attrs}>${cells}</row>` : `<row${attrs}/>`);
  });
  return sheet.head + out.join('') + sheet.tail;
}
function ensureRow(sheet, r, like) {
  if (!sheet.rows.has(r)) {
    const proto = sheet.rows.get(like);
    sheet.rows.set(r, { r, attrs: proto ? proto.attrs.replace(/\br="\d+"/, `r="${r}"`) : ` r="${r}"`, cells: new Map(), touched: true });
  }
  const row = sheet.rows.get(r); row.touched = true; return row;
}
function put(sheet, r, col, value, defaultStyle, like) {
  const row = ensureRow(sheet, r, like);
  if (!row.cells.has(col)) row.cells.set(col, { col, s: defaultStyle != null ? String(defaultStyle) : null, orig: '', override: null });
  const cell = row.cells.get(col);
  cell.override = value === '' || value == null ? { type: 'blank' } : typeof value === 'number' ? { type: 'n', value } : { type: 'text', text: String(value) };
}
function blankValues(sheet, fromRow) {
  sheet.rows.forEach((row) => { if (row.r >= fromRow) { row.touched = true; row.cells.forEach((c) => { c.override = { type: 'blank' }; }); } });
}

// ---------------------------------------------------------------- the report
export async function buildInspectionReport(templateBytes, inspection, order) {
  const mod = await import('jszip');
  const JSZip = mod.default || mod;
  const zip = await JSZip.loadAsync(templateBytes);

  const wbXml = await zip.file('xl/workbook.xml').async('string');
  const relXml = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const sheetFile = (name) => {
    const rid = new RegExp(`<sheet\\b[^>]*name="${name}"[^>]*r:id="([^"]+)"`).exec(wbXml)[1];
    return 'xl/' + new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"|<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(relXml).slice(1).find(Boolean).replace(/^\/?(xl\/)?/, '');
  };
  const dataPath = sheetFile('DATA'); const reportPath = sheetFile('REPORT'); const summaryPath = sheetFile('SUMMARY');

  const list = order || roomList(inspection.block, inspection);
  const entries = inspectedEntries(inspection, list);

  // header names exactly as the workbook spells them (for the issue list)
  const sharedXml = await zip.file('xl/sharedStrings.xml').async('string');
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
  const dataXml0 = await zip.file(dataPath).async('string');
  const headerOf = {};
  for (const m of dataXml0.matchAll(/<c r="([A-Z]+)1"[^>]*t="s"[^>]*><v>(\d+)<\/v>/g)) headerOf[m[1]] = shared[Number(m[2])];

  // ---------------------------------------------- DATA
  const data = parseSheet(dataXml0);
  blankValues(data, 2);
  const rows = entries.flatMap(({ label, data: rd }) => reportRows(label, rd)); // one row per side
  const lastData = Math.max(133, rows.length + 1);
  const roomValue = (label) => (/^\d+$/.test(label) ? Number(label) : label);
  const counts = {}; INSPECTION_ITEMS.forEach((i) => { counts[i.col] = { Good: 0, 'Not Good': 0, Unavailable: 0 }; });
  let keysTotal = 0; let keyUsers = 0;
  rows.forEach((row, i) => {
    const r = 2 + i;
    put(data, r, 'B', roomValue(row.label), 2, 133);
    put(data, r, 'C', row.usesKey === null ? '' : row.usesKey ? 'Yes' : 'No', 3, 133);
    put(data, r, 'D', row.keys === null ? '' : row.keys, 3, 133);
    if (row.keys !== null) keysTotal += row.keys;
    if (row.usesKey) keyUsers++;
    INSPECTION_ITEMS.forEach((it) => {
      const cond = row.cells[it.col];
      if (cond) { put(data, r, it.col, cond, 3, 133); counts[it.col][cond]++; } else put(data, r, it.col, '', 3, 133);
    });
    put(data, r, 'P', row.comment, 3, 133);
  });
  // the issue list
  const issues = [];
  entries.forEach(({ label, data: rd }) => {
    const nr = normalizeRoom(rd); const list = roomIssues(nr);
    list.forEach((is) => {
      const it = INSPECTION_ITEMS.find((x) => x.id === is.id);
      const name = (headerOf[it.col] || it.label) + (nr.beds === 2 && is.bed ? ` (${SIDE_NAME[is.bed]})` : '');
      issues.push({ room: roomValue(label), item: name, cond: COND_LABEL[is.c], note: (is.n || '').trim() || (list.length === 1 ? (nr.comment || '').trim() : '') });
    });
  });
  put(data, 2, 'A', blockSheetName(inspection.block), 4, 133);
  let dataOut = serialize(data).replace(/(<dimension ref="A1:P)\d+"/, `$1${lastData}"`);
  if (lastData > 133) dataOut = dataOut.replace(/\b([A-Z]+2:[A-Z]+)133\b/g, `$1${lastData}`);
  zip.file(dataPath, dataOut, NO_FOLDERS);

  // ---------------------------------------------- SUMMARY (issue list)
  const summary = parseSheet(await zip.file(summaryPath).async('string'));
  blankValues(summary, 4);
  const lastIssueRow = Math.max(3, 3 + issues.length);
  issues.forEach((it, i) => {
    const r = 4 + i;
    if (r >= 22) { const row = ensureRow(summary, r, 21); ['E', 'F', 'G'].forEach((c) => row.cells.delete(c)); ['A', 'B', 'C', 'D'].forEach((c, k) => { if (row.cells.has(c)) row.cells.get(c).s = String([2, 3, 2, 3][k]); }); }
    put(summary, r, 'A', it.room, 2, 21); put(summary, r, 'B', it.item, 3, 21); put(summary, r, 'C', it.cond, 2, 21); put(summary, r, 'D', it.note, 3, 21);
  });
  let sumOut = serialize(summary);
  sumOut = sumOut.replace(/sqref="C4:C19"/, `sqref="C4:C${Math.max(19, lastIssueRow)}"`);
  sumOut = sumOut.replace(/<conditionalFormatting sqref="([^"]*)">/, (m, sq) => {
    const tokens = sq.split(' ');
    const kept = tokens.filter((t, i) => i === 0 || Number(/\d+/.exec(t)[0]) > lastIssueRow);
    kept[0] = kept[0].replace(/C4:C\d+/, `C4:C${Math.max(21, lastIssueRow)}`);
    return `<conditionalFormatting sqref="${kept.join(' ')}">`;
  });
  if (lastIssueRow >= 22) {
    sumOut = sumOut.replace('<mergeCell ref="B23:D23"/>', '').replace(/<mergeCells count="\d+">/, () => `<mergeCells count="${(sumOut.match(/<mergeCell /g) || []).length - 1}">`);
    sumOut = sumOut.replace(/(<dimension ref="A1:G)\d+"/, (m, a) => `${a}${Math.max(36, lastIssueRow)}"`);
  }
  zip.file(summaryPath, sumOut, NO_FOLDERS);

  // ---------------------------------------------- REPORT (formulas stay; refresh what a viewer shows before recalculating)
  let reportXml = await zip.file(reportPath).async('string');
  INSPECTION_ITEMS.forEach((it, i) => {
    const row = 2 + i;
    [['B', 'Good'], ['C', 'Not Good'], ['D', 'Unavailable']].forEach(([col, cond]) => {
      reportXml = reportXml.replace(new RegExp(`(<c r="${col}${row}"[^>]*>(?:<f>[^<]*</f>)?)<v>[^<]*</v>`), `$1<v>${counts[it.col][cond]}</v>`);
    });
  });
  reportXml = reportXml.replace(/(<c r="G2"[^>]*>(?:<f>[^<]*<\/f>)?)<v>[^<]*<\/v>/, `$1<v>${keyUsers}</v>`);
  reportXml = reportXml.replace(/(<c r="G3"[^>]*>)<v>[^<]*<\/v>/, `$1<v>${keysTotal}</v>`);
  zip.file(reportPath, reportXml, NO_FOLDERS);

  const chartPath = Object.keys(zip.files).find((n) => /^xl\/charts\/chart\d+\.xml$/.test(n));
  if (chartPath) {
    let chart = await zip.file(chartPath).async('string');
    [['B', 'Good'], ['C', 'Not Good'], ['D', 'Unavailable']].forEach(([col, cond]) => {
      chart = chart.replace(new RegExp(`(<c:numRef><c:f>[^<]*\\$${col}\\$2:\\$${col}\\$12</c:f><c:numCache>)[\\s\\S]*?(</c:numCache>)`), (m, a, b) => `${a}<c:formatCode>General</c:formatCode><c:ptCount val="11"/>${INSPECTION_ITEMS.map((it, i) => `<c:pt idx="${i}"><c:v>${counts[it.col][cond]}</c:v></c:pt>`).join('')}${b}`);
    });
    zip.file(chartPath, chart, NO_FOLDERS);
  }

  // recalculate on open so every figure is exact in Excel
  zip.file('xl/workbook.xml', wbXml.replace(/<calcPr\b([^>]*?)\/>/, (m, a) => (/fullCalcOnLoad/.test(a) ? m : `<calcPr${a} fullCalcOnLoad="1"/>`)), NO_FOLDERS);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
