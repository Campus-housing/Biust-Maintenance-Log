// Full backup to Excel. Builds a workbook that mirrors — and extends — the old SharePoint tracker:
//   Dashboard (KPIs + 5 native Excel charts), Calls (the tracker's columns plus ours, with live formulas,
//   dropdowns and colour rules), Summary (block / category / month / speed-band / SLA tables the charts use),
//   Hotspots, Notes, Submissions, Accounts, Audit log, Lists, About.
// Formulas stay live: edit a row in Calls and the Summary and charts update. No Firebase code in here, so it can
// be tested in Node (tools/backup-test).
import { BLOCKS, CATEGORIES, SLA_HOURS, DEFAULT_SLA_HOURS, URGENT_SLA_HOURS, SEMESTERS, ROLE_META } from './constants.js';
import { ROOMS_BY_BLOCK } from './rooms.js';

const DAY = 86400000;
const STATUS_LABEL = { pending: 'Pending', in_progress: 'In progress', no_access: 'No access', done: 'Done' };
const blockText = (b) => (/^(\d|[A-F])$/.test(String(b)) ? 'Block ' + b : String(b || ''));
const catText = (id) => (CATEGORIES.find((c) => c.id === id) || { label: id || '' }).label;
const semText = (t) => {
  const s = SEMESTERS.find((x) => x.id === t.semester);
  if (s) return s.label;
  let found = SEMESTERS[0];
  const at = new Date(t.reportedAt).getTime();
  for (const x of SEMESTERS) if (at >= new Date(x.start).getTime()) found = x;
  return found.label;
};
const slaHours = (t) => { const base = SLA_HOURS[t.category] || DEFAULT_SLA_HOURS; return t.urgent ? Math.min(URGENT_SLA_HOURS, base) : base; };
// Excel stores a date as a plain number with no time zone, so shift to local time to show what people saw in the app.
const local = (iso) => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() - d.getTimezoneOffset() * 60000); };
const monthKey = (iso) => String(iso || '').slice(0, 7);
const colLetter = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const bytesToBase64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const ONE_PX_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

// ------------------------------------------------------------------ native Excel chart XML
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strRef = (f, vals) => `<c:strRef><c:f>${esc(f)}</c:f><c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
const numRef = (f, vals) => `<c:numRef><c:f>${esc(f)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => (v === '' || v == null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('')}</c:numCache></c:numRef>`;
const fill = (hex) => `<a:solidFill><a:srgbClr val="${hex.replace('#', '')}"/></a:solidFill>`;
const titleXml = (t) => `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="en-US"/><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:layout/></c:title>`;

// spec: { type: 'column'|'stacked'|'pie'|'line', title, cats: {ref, values}, series: [{ name, nameRef, ref, values, color }], pointColors?, legend }
export function chartXml(spec, index) {
  const ax1 = 50010000 + index * 10 + 1;
  const ax2 = ax1 + 1;
  const cat = `<c:cat>${strRef(spec.cats.ref, spec.cats.values)}</c:cat>`;
  const sername = (s) => `<c:tx>${strRef(s.nameRef, [s.name])}</c:tx>`;
  let plot;
  let axes = '';
  if (spec.type === 'pie') {
    const s = spec.series[0];
    const pts = (spec.pointColors || []).map((c, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(c)}</c:spPr></c:dPt>`).join('');
    plot = `<c:pieChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${pts}${cat}<c:val>${numRef(s.ref, s.values)}</c:val></c:ser><c:firstSliceAng val="0"/></c:pieChart>`;
  } else if (spec.type === 'line') {
    const sers = spec.series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${sername(s)}<c:spPr><a:ln w="28575" cap="rnd">${fill(s.color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill(s.color)}</c:spPr></c:marker>${cat}<c:val>${numRef(s.ref, s.values)}</c:val><c:smooth val="0"/></c:ser>`).join('');
    plot = `<c:lineChart><c:grouping val="standard"/>${sers}<c:marker val="1"/><c:axId val="${ax1}"/><c:axId val="${ax2}"/></c:lineChart>`;
  } else {
    const stacked = spec.type === 'stacked';
    const sers = spec.series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${sername(s)}<c:spPr>${fill(s.color)}</c:spPr>${cat}<c:val>${numRef(s.ref, s.values)}</c:val></c:ser>`).join('');
    plot = `<c:barChart><c:barDir val="col"/><c:grouping val="${stacked ? 'stacked' : 'clustered'}"/>${sers}${stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="${ax1}"/><c:axId val="${ax2}"/></c:barChart>`;
  }
  if (spec.type !== 'pie') {
    axes = `<c:catAx><c:axId val="${ax1}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="${ax2}"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx><c:valAx><c:axId val="${ax2}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/><c:tickLblPos val="nextTo"/><c:crossAx val="${ax1}"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  }
  const legend = spec.legend === false ? '' : '<c:legend><c:legendPos val="r"/><c:layout/></c:legend>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:lang val="en-US"/><c:chart>${titleXml(spec.title)}<c:plotArea><c:layout/>${plot}${axes}</c:plotArea>${legend}<c:plotVisOnly val="1"/></c:chart><c:printSettings><c:headerFooter/><c:pageMargins b="0.75" l="0.7" r="0.7" t="0.75" header="0.3" footer="0.3"/><c:pageSetup/></c:printSettings></c:chartSpace>`;
}

const anchorXml = (a, id, rid) =>
  `<xdr:twoCellAnchor><xdr:from><xdr:col>${a.from[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.from[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${a.to[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.to[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="Chart ${id - 100}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;

// Adds the charts to the Dashboard sheet's drawing (ExcelJS cannot create charts, so we extend its output).
async function injectCharts(JSZip, buffer, charts) {
  const zip = await JSZip.loadAsync(buffer);
  const relsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  const rels = await zip.file(relsPath).async('string');
  const target = /Target="\.\.\/drawings\/(drawing\d+\.xml)"/.exec(rels);
  if (!target) throw new Error('Dashboard drawing not found');
  const drawingPath = 'xl/drawings/' + target[1];
  const drawingRels = 'xl/drawings/_rels/' + target[1] + '.rels';
  let drawing = await zip.file(drawingPath).async('string');
  let dRels = await zip.file(drawingRels).async('string');
  let types = await zip.file('[Content_Types].xml').async('string');
  const anchors = []; const relXml = []; const typeXml = [];
  charts.forEach((c, i) => {
    const n = i + 1; const rid = 'rIdChart' + n;
    zip.file('xl/charts/chart' + n + '.xml', chartXml(c.spec, i));
    anchors.push(anchorXml(c.anchor, 100 + n, rid));
    relXml.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${n}.xml"/>`);
    typeXml.push(`<Override PartName="/xl/charts/chart${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
  });
  drawing = drawing.replace('</xdr:wsDr>', anchors.join('') + '</xdr:wsDr>');
  dRels = dRels.replace('</Relationships>', relXml.join('') + '</Relationships>');
  types = types.replace('</Types>', typeXml.join('') + '</Types>');
  zip.file(drawingPath, drawing); zip.file(drawingRels, dRels); zip.file('[Content_Types].xml', types);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ------------------------------------------------------------------ the workbook
export async function buildBackup({ tickets = [], submissions = [], users = [], audit = [], generatedBy = '', logo = null, now = new Date() }) {
  const exMod = await import('exceljs'); const ExcelJS = exMod.default || exMod;
  const zMod = await import('jszip'); const JSZip = zMod.default || zMod;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'BIUST Maintenance & Facilities Log'; wb.created = now;
  wb.calcProperties = { fullCalcOnLoad: true };
  const NAVY = 'FF0B1220'; const AMBER = 'FFF2A93C';
  const dash = wb.addWorksheet('Dashboard', { views: [{ showGridLines: false }], properties: { tabColor: { argb: AMBER } } });
  const calls = wb.addWorksheet('Calls');
  const sum = wb.addWorksheet('Summary');
  const hot = wb.addWorksheet('Hotspots');
  const notesWs = wb.addWorksheet('Notes');
  const subWs = wb.addWorksheet('Submissions');
  const accWs = wb.addWorksheet('Accounts');
  const audWs = wb.addWorksheet('Audit log');
  const listsWs = wb.addWorksheet('Lists');
  const about = wb.addWorksheet('About');

  const header = (ws, row = 1) => {
    ws.getRow(row).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { vertical: 'middle', wrapText: true }; });
    ws.getRow(row).height = 24;
  };
  const todayLocal = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  // ---------------- Calls
  const sorted = [...tickets].sort((a, b) => String(a.reportedAt).localeCompare(String(b.reportedAt)));
  const N = sorted.length;
  const LAST = Math.max(N + 1, 2) + 500; // formulas cover extra rows so people can keep adding calls
  const R = (col) => `Calls!$${col}$2:$${col}$${LAST}`;
  const callCols = ['Call ID', 'Date Reported', 'Block', 'Room', 'Category', 'Description', 'Status', 'Date Closed', 'Days Open', 'Resolution (hours)', 'Urgent', 'Reported By', 'Contact', 'Assigned To', 'Resolved By', 'Semester', 'SLA target (hours)', 'SLA result', 'Reported Month', 'Notes', 'Ticket ID', 'Photo'];
  calls.addRow(callCols); header(calls);
  const widths = [14, 17, 16, 14, 14, 44, 13, 17, 10, 12, 8, 18, 14, 16, 16, 22, 10, 11, 12, 50, 22, 8];
  widths.forEach((w, i) => { calls.getColumn(i + 1).width = w; });
  const rows = sorted.map((t, i) => {
    const r = i + 2;
    const rep = local(t.reportedAt); const closed = t.status === 'done' ? local(t.resolvedAt) : null;
    const done = t.status === 'done';
    const days = !done && rep ? Math.max(0, Math.floor((todayLocal - Date.UTC(rep.getUTCFullYear(), rep.getUTCMonth(), rep.getUTCDate())) / DAY)) : '';
    const hours = done && closed && rep ? Math.round(((closed - rep) / 3600000) * 10) / 10 : '';
    const target = slaHours(t);
    const sla = done ? (hours === '' ? '' : hours <= target ? 'Met' : 'Breached') : (days === '' ? '' : days * 24 > target ? 'Overdue' : 'On track');
    const noteText = (t.notes || []).filter((n) => !n.isSystem).map((n) => (n.byName || '') + ': ' + n.text).join(' | ');
    const row = calls.addRow([
      t.code || '', rep, blockText(t.block), t.room || '', catText(t.category), t.description || '', STATUS_LABEL[t.status] || t.status, closed,
      { formula: `IF(OR(G${r}="Done",B${r}=""),"",MAX(0,INT(TODAY())-INT(B${r})))`, result: days },
      { formula: `IF(AND(G${r}="Done",H${r}<>""),ROUND((H${r}-B${r})*24,1),"")`, result: hours },
      t.urgent ? 'Yes' : 'No', t.reportedBy || '', t.contact || '', (t.assignedTo && t.assignedTo.name) || '', (t.resolvedBy && t.resolvedBy.name) || '',
      semText(t), target,
      { formula: `IF(G${r}="Done",IF(J${r}="","",IF(J${r}<=Q${r},"Met","Breached")),IF(I${r}="","",IF(I${r}*24>Q${r},"Overdue","On track")))`, result: sla },
      monthKey(t.reportedAt), noteText, t.id || '', (t.photo || t.photoId) ? 'Yes' : 'No',
    ]);
    row.getCell(2).numFmt = 'dd mmm yyyy hh:mm'; row.getCell(8).numFmt = 'dd mmm yyyy hh:mm';
    row.getCell(6).alignment = { wrapText: true, vertical: 'top' };
    return { t, rep, closed, done, days, hours, sla, month: monthKey(t.reportedAt) };
  });
  calls.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
  calls.autoFilter = { from: 'A1', to: 'V1' };
  const rule = (ref, formulae, argb, font) => calls.addConditionalFormatting({ ref, rules: [{ type: 'cellIs', operator: 'equal', formulae, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb } }, font: { color: { argb: font } } } }] });
  rule(`G2:G${LAST}`, ['"Done"'], 'FFDCFCE7', 'FF166534'); rule(`G2:G${LAST}`, ['"In progress"'], 'FFDBEAFE', 'FF1E40AF');
  rule(`G2:G${LAST}`, ['"No access"'], 'FFFEE2E2', 'FF991B1B'); rule(`G2:G${LAST}`, ['"Pending"'], 'FFFEF3C7', 'FF92400E');
  rule(`R2:R${LAST}`, ['"Overdue"'], 'FFFEE2E2', 'FF991B1B'); rule(`R2:R${LAST}`, ['"Breached"'], 'FFFEF3C7', 'FF92400E'); rule(`R2:R${LAST}`, ['"Met"'], 'FFDCFCE7', 'FF166534');
  calls.addConditionalFormatting({ ref: `I2:I${LAST}`, rules: [
    { type: 'cellIs', operator: 'greaterThan', formulae: [10], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } }, font: { bold: true, color: { argb: 'FF991B1B' } } } },
    { type: 'cellIs', operator: 'greaterThan', formulae: [5], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } } } },
  ] });
  const allBlocks = BLOCKS.map(blockText);
  calls.dataValidations.add(`G2:G${LAST}`, { type: 'list', allowBlank: true, formulae: ['"Pending,In progress,No access,Done"'] });
  calls.dataValidations.add(`K2:K${LAST}`, { type: 'list', allowBlank: true, formulae: ['"Yes,No"'] });
  calls.dataValidations.add(`E2:E${LAST}`, { type: 'list', allowBlank: true, formulae: [`Lists!$B$2:$B$${CATEGORIES.length + 1}`] });
  calls.dataValidations.add(`C2:C${LAST}`, { type: 'list', allowBlank: true, formulae: [`Lists!$A$2:$A$${allBlocks.length + 1}`] });

  // ---------------- Summary (the tables the dashboard charts read)
  const raNames = (b) => users.filter((u) => u.role === 'reporter' && u.active !== false && Array.isArray(u.assignedBlocks) && u.assignedBlocks.includes(b)).map((u) => u.name || u.email).join(', ');
  sum.addRow(['Block', 'RA(s)', 'Total', 'Open', 'Closed', 'Urgent open', 'Avg fix (h)', 'Oldest open (days)']); header(sum);
  const blockRows = BLOCKS.map((b, i) => {
    const r = i + 2; const label = blockText(b);
    const mine = rows.filter((x) => blockText(x.t.block) === label);
    const open = mine.filter((x) => !x.done); const closedList = mine.filter((x) => x.done);
    const hrs = closedList.map((x) => x.hours).filter((h) => h !== '');
    const oldest = open.length ? Math.max(...open.map((x) => (x.days === '' ? 0 : x.days))) : '';
    sum.addRow([label, raNames(b),
      { formula: `COUNTIFS(${R('C')},A${r},${R('A')},"<>")`, result: mine.length },
      { formula: `COUNTIFS(${R('C')},A${r},${R('G')},"<>Done",${R('A')},"<>")`, result: open.length },
      { formula: `COUNTIFS(${R('C')},A${r},${R('G')},"Done")`, result: closedList.length },
      { formula: `COUNTIFS(${R('C')},A${r},${R('G')},"<>Done",${R('K')},"Yes",${R('A')},"<>")`, result: open.filter((x) => x.t.urgent).length },
      { formula: `IFERROR(AVERAGEIFS(${R('J')},${R('C')},A${r},${R('G')},"Done"),"")`, result: hrs.length ? Math.round((hrs.reduce((a, c) => a + c, 0) / hrs.length) * 10) / 10 : '' },
      { formula: `IF(D${r}=0,"",_xlfn.MAXIFS(${R('I')},${R('C')},A${r},${R('G')},"<>Done"))`, result: oldest },
    ]);
  });
  const B = BLOCKS.length;
  sum.getCell('J1').value = 'Category'; sum.getCell('K1').value = 'Calls'; sum.getCell('L1').value = 'Open'; sum.getCell('M1').value = 'Closed';
  const catRows = CATEGORIES.map((c, i) => {
    const r = i + 2; const mine = rows.filter((x) => x.t.category === c.id);
    sum.getCell(`J${r}`).value = c.label;
    sum.getCell(`K${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('A')},"<>")`, result: mine.length };
    sum.getCell(`L${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('G')},"<>Done",${R('A')},"<>")`, result: mine.filter((x) => !x.done).length };
    sum.getCell(`M${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('G')},"Done")`, result: mine.filter((x) => x.done).length };
    return mine.length;
  });
  // service targets
  ['Category', 'Target (h)', 'Met', 'Breached', 'Overdue now', '% met'].forEach((h, i) => { sum.getCell(11, 10 + i).value = h; });
  CATEGORIES.forEach((c, i) => {
    const r = 12 + i; const mine = rows.filter((x) => x.t.category === c.id);
    const met = mine.filter((x) => x.sla === 'Met').length; const br = mine.filter((x) => x.sla === 'Breached').length;
    sum.getCell(`J${r}`).value = c.label; sum.getCell(`K${r}`).value = SLA_HOURS[c.id] || DEFAULT_SLA_HOURS;
    sum.getCell(`L${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('R')},"Met")`, result: met };
    sum.getCell(`M${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('R')},"Breached")`, result: br };
    sum.getCell(`N${r}`).value = { formula: `COUNTIFS(${R('E')},J${r},${R('R')},"Overdue")`, result: mine.filter((x) => x.sla === 'Overdue').length };
    sum.getCell(`O${r}`).value = { formula: `IFERROR(L${r}/(L${r}+M${r}),"")`, result: met + br ? met / (met + br) : '' };
    sum.getCell(`O${r}`).numFmt = '0%';
  });
  // months
  const months = [...new Set(rows.map((x) => x.month).filter(Boolean))].sort();
  const monthList = [];
  if (months.length) {
    let [y, m] = months[0].split('-').map(Number); const [ly, lm] = months[months.length - 1].split('-').map(Number);
    while (y < ly || (y === ly && m <= lm)) { monthList.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } }
  }
  sum.getCell('Q1').value = 'Month'; sum.getCell('R1').value = 'Reports'; sum.getCell('S1').value = 'Avg fix (h)';
  const monthVol = []; const monthFix = [];
  monthList.forEach((mo, i) => {
    const r = i + 2; const mine = rows.filter((x) => x.month === mo); const hrs = mine.filter((x) => x.done && x.hours !== '').map((x) => x.hours);
    const avg = hrs.length ? Math.round((hrs.reduce((a, c) => a + c, 0) / hrs.length) * 10) / 10 : 0;
    monthVol.push(mine.length); monthFix.push(avg);
    sum.getCell(`Q${r}`).value = mo;
    sum.getCell(`R${r}`).value = { formula: `COUNTIF(${R('S')},Q${r})`, result: mine.length };
    sum.getCell(`S${r}`).value = { formula: `IF(COUNTIFS(${R('S')},Q${r},${R('G')},"Done")=0,0,ROUND(AVERAGEIFS(${R('J')},${R('S')},Q${r},${R('G')},"Done"),1))`, result: avg };
  });
  // speed bands (same cut-offs as the old tracker and the app)
  sum.getCell('U1').value = 'Speed band'; sum.getCell('V1').value = 'Rule'; sum.getCell('W1').value = 'Calls'; sum.getCell('X1').value = 'Share';
  const doneHrs = rows.filter((x) => x.done && x.hours !== '').map((x) => x.hours);
  const bands = [['Fast', 'up to 2 days', (h) => h <= 48, '"<=48"', null], ['Normal', '3–5 days', (h) => h > 48 && h <= 120, '">48"', '"<=120"'], ['Slow', '6–10 days', (h) => h > 120 && h <= 240, '">120"', '"<=240"'], ['Critical', '11+ days', (h) => h > 240, '">240"', null]];
  const bandCounts = bands.map((b) => doneHrs.filter(b[2]).length);
  bands.forEach((b, i) => {
    const r = i + 2;
    sum.getCell(`U${r}`).value = b[0]; sum.getCell(`V${r}`).value = b[1];
    sum.getCell(`W${r}`).value = { formula: `COUNTIFS(${R('G')},"Done",${R('J')},${b[3]}${b[4] ? ',' + R('J') + ',' + b[4] : ''})`, result: bandCounts[i] };
    sum.getCell(`X${r}`).value = { formula: `IFERROR(W${r}/SUM($W$2:$W$5),0)`, result: doneHrs.length ? bandCounts[i] / doneHrs.length : 0 };
    sum.getCell(`X${r}`).numFmt = '0%';
  });
  header(sum, 1);
  [11].forEach((r) => { for (let c = 10; c <= 15; c++) { const cell = sum.getCell(r, c); cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; } });
  sum.columns.forEach((c, i) => { c.width = [16, 28, 8, 8, 8, 11, 12, 16, 3, 14, 11, 8, 10, 12, 8, 3, 10, 9, 12, 3, 12, 14, 8, 8][i] || 10; });

  // ---------------- Hotspots (static snapshot, computed here)
  const roomMap = new Map();
  rows.forEach((x) => { const room = String(x.t.room || '').trim(); if (!room) return; const k = blockText(x.t.block) + '|' + room.toLowerCase(); if (!roomMap.has(k)) roomMap.set(k, { block: blockText(x.t.block), room, count: 0, cats: {}, times: [] }); const g = roomMap.get(k); g.count++; g.cats[catText(x.t.category)] = (g.cats[catText(x.t.category)] || 0) + 1; g.times.push(new Date(x.t.reportedAt).getTime()); });
  hot.addRow(['Block', 'Room', 'Reports', 'Breakdown', 'Last reported']); header(hot);
  [...roomMap.values()].filter((g) => g.count >= 2).sort((a, b) => b.count - a.count).slice(0, 40).forEach((g) => {
    const row = hot.addRow([g.block, g.room, g.count, Object.entries(g.cats).map(([c, n]) => n + ' ' + c.toLowerCase()).join(', '), local(new Date(Math.max(...g.times)).toISOString())]); row.getCell(5).numFmt = 'dd mmm yyyy';
  });
  const repGroups = new Map();
  rows.forEach((x) => { const room = String(x.t.room || '').trim(); if (!room) return; const k = blockText(x.t.block) + '|' + room.toLowerCase() + '|' + x.t.category; if (!repGroups.has(k)) repGroups.set(k, { block: blockText(x.t.block), room, category: catText(x.t.category), times: [] }); repGroups.get(k).times.push(new Date(x.t.reportedAt).getTime()); });
  hot.getCell('G1').value = 'Repeat faults — Block'; hot.getCell('H1').value = 'Room'; hot.getCell('I1').value = 'Category'; hot.getCell('J1').value = 'Reports'; hot.getCell('K1').value = 'Repeats within 60 days';
  let hr = 2;
  [...repGroups.values()].map((g) => { g.times.sort((a, b) => a - b); let rep = 0; for (let i = 1; i < g.times.length; i++) if (g.times[i] - g.times[i - 1] <= 60 * DAY) rep++; return { ...g, rep }; })
    .filter((g) => g.rep > 0).sort((a, b) => b.rep - a.rep).slice(0, 40).forEach((g) => { hot.getCell(`G${hr}`).value = g.block; hot.getCell(`H${hr}`).value = g.room; hot.getCell(`I${hr}`).value = g.category; hot.getCell(`J${hr}`).value = g.times.length; hot.getCell(`K${hr}`).value = g.rep; hr++; });
  for (let c = 7; c <= 11; c++) { const cell = hot.getCell(1, c); cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; }
  [16, 14, 9, 34, 14, 3, 22, 12, 14, 9, 22].forEach((w, i) => { hot.getColumn(i + 1).width = w; });

  // ---------------- Notes / Submissions / Accounts / Audit
  notesWs.addRow(['Call ID', 'When', 'By', 'Role', 'Type', 'Note']); header(notesWs);
  sorted.forEach((t) => (t.notes || []).forEach((n) => { const row = notesWs.addRow([t.code || '', local(n.at), n.byName || '', n.byRole || '', n.isSystem ? 'Automatic' : 'Note', n.text || '']); row.getCell(2).numFmt = 'dd mmm yyyy hh:mm'; }));
  [14, 17, 18, 12, 11, 80].forEach((w, i) => { notesWs.getColumn(i + 1).width = w; }); notesWs.views = [{ state: 'frozen', ySplit: 1 }];
  subWs.addRow(['Submitted', 'Original report date', 'Block', 'Room', 'Category', 'Description', 'Status', 'Reported by', 'Contact', 'Student email', 'Source', 'Reviewed by', 'Reviewed at', 'Linked ticket']); header(subWs);
  [...submissions].sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt))).forEach((s) => {
    const row = subWs.addRow([local(s.submittedAt), local(s.originalReportedAt), blockText(s.block), s.room || '', catText(s.category), s.description || '', s.status || '', s.reportedBy || '', s.contact || '', s.submittedByEmail || '', s.source || '', s.reviewedByName || '', local(s.reviewedAt), s.linkedTicketId || '']);
    row.getCell(1).numFmt = 'dd mmm yyyy hh:mm'; row.getCell(2).numFmt = 'dd mmm yyyy hh:mm'; row.getCell(13).numFmt = 'dd mmm yyyy hh:mm';
  });
  [17, 17, 16, 12, 14, 44, 11, 18, 14, 24, 11, 16, 17, 22].forEach((w, i) => { subWs.getColumn(i + 1).width = w; }); subWs.views = [{ state: 'frozen', ySplit: 1 }];
  accWs.addRow(['Name', 'Email', 'Role', 'Specialty', 'RA blocks', 'Active', 'Created', 'Last sign-in']); header(accWs);
  [...users].sort((a, b) => String(a.name).localeCompare(String(b.name))).forEach((u) => {
    const row = accWs.addRow([u.name || '', u.email || '', (ROLE_META[u.role] || { label: u.role }).label, u.specialty || '', Array.isArray(u.assignedBlocks) ? u.assignedBlocks.map(blockText).join(', ') : '', u.active === false ? 'No' : 'Yes', local(u.createdAt), local(u.lastLoginAt)]);
    row.getCell(7).numFmt = 'dd mmm yyyy'; row.getCell(8).numFmt = 'dd mmm yyyy hh:mm';
  });
  [22, 30, 12, 14, 30, 8, 14, 17].forEach((w, i) => { accWs.getColumn(i + 1).width = w; });
  audWs.addRow(['When', 'By', 'Action', 'Target', 'Detail']); header(audWs);
  [...audit].forEach((a) => { const row = audWs.addRow([local(a.at), a.byName || '', a.action || '', a.targetEmail || '', [a.role, a.access, a.count != null ? a.count + ' items' : ''].filter(Boolean).join(' · ')]); row.getCell(1).numFmt = 'dd mmm yyyy hh:mm'; });
  [17, 20, 22, 30, 30].forEach((w, i) => { audWs.getColumn(i + 1).width = w; });

  // ---------------- Lists
  listsWs.getCell('A1').value = 'Blocks'; listsWs.getCell('B1').value = 'Categories'; listsWs.getCell('C1').value = 'Statuses'; listsWs.getCell('D1').value = 'Roles';
  allBlocks.forEach((b, i) => { listsWs.getCell(i + 2, 1).value = b; });
  CATEGORIES.forEach((c, i) => { listsWs.getCell(i + 2, 2).value = c.label; });
  Object.values(STATUS_LABEL).forEach((s, i) => { listsWs.getCell(i + 2, 3).value = s; });
  Object.values(ROLE_META).forEach((r, i) => { listsWs.getCell(i + 2, 4).value = r.label; });
  let col = 6;
  BLOCKS.forEach((b) => { const list = ROOMS_BY_BLOCK[b]; if (!list) return; listsWs.getCell(1, col).value = blockText(b) + ' rooms'; list.forEach((room, i) => { listsWs.getCell(i + 2, col).value = room; }); col++; });
  header(listsWs, 1);

  // ---------------- About
  const done = rows.filter((x) => x.done).length;
  [
    ['BIUST Maintenance & Facilities Log — full backup'], [''],
    ['Generated', local(now.toISOString())], ['By', generatedBy || 'an admin'],
    ['Calls', N], ['Open', N - done], ['Closed', done], ['Submissions', submissions.length], ['Accounts', users.length], ['Audit entries', audit.length], [''],
    ['What is in this file'],
    ['Dashboard', 'KPIs and five charts. Everything is a live formula on the Calls sheet — edit a call and the numbers and charts follow.'],
    ['Calls', 'Every ticket, using the old tracker\'s columns (Call ID, Date Reported, Block, Room, Category, Description, Status, Date Closed, Days Open, Resolution) plus urgent, reporter, contact, assigned-to, resolved-by, semester, SLA, notes.'],
    ['Summary', 'The block, category, month, speed-band and service-target tables the dashboard reads.'],
    ['Hotspots', 'Rooms with repeated reports and faults that came back within 60 days (a snapshot at the time of the backup).'],
    ['Notes / Submissions / Accounts / Audit log', 'Everything else the app stores. Accounts lists people (no passwords are ever stored in the app).'],
    ['Lists', 'Blocks, categories, statuses, and the valid rooms per block (used for the dropdowns).'], [''],
    ['Good to know'],
    ['Photos', 'Photos are not included in this file (the Photo column says whether a call had one). They stay in the app.'],
    ['Restoring', 'This file is a snapshot. To load calls back into the app, use tools/import-legacy (its column matching understands these headers).'],
    ['Privacy', 'This file contains names, emails and contact numbers. Store it somewhere private and share it only with people who need it.'],
    ['Formulas', 'Days Open uses today\'s date, so it changes each day you open the file. Service targets are in constants.js (SLA_HOURS).'],
  ].forEach((r) => { const row = about.addRow(r); if (r.length === 1 && r[0]) row.getCell(1).font = { bold: true, size: r[0].startsWith('BIUST') ? 14 : 11 }; });
  about.getColumn(1).width = 34; about.getColumn(2).width = 110; about.getRow(13).eachCell((c) => { c.alignment = { wrapText: true, vertical: 'top' }; });

  // ---------------- Dashboard
  dash.columns = [{ width: 2 }, ...Array.from({ length: 12 }, () => ({ width: 13 })), { width: 2 }];
  const logoB64 = logo ? bytesToBase64(logo) : ONE_PX_PNG;
  const imgId = wb.addImage({ base64: logoB64, extension: 'png' });
  dash.addImage(imgId, { tl: { col: 1, row: 0.15 }, ext: { width: logo ? 46 : 1, height: logo ? 46 : 1 } });
  dash.mergeCells('C1:L1'); dash.getCell('C1').value = 'BIUST Maintenance & Facilities Log'; dash.getCell('C1').font = { bold: true, size: 20, color: { argb: NAVY } };
  dash.mergeCells('C2:L2'); dash.getCell('C2').value = 'Dashboard — backup generated ' + now.toLocaleString('en-GB') + (generatedBy ? ' by ' + generatedBy : ''); dash.getCell('C2').font = { color: { argb: 'FF6B7280' } };
  dash.getRow(1).height = 34;
  const total = N; const openN = N - done;
  const avgH = doneHrs.length ? doneHrs.reduce((a, c) => a + c, 0) / doneHrs.length : '';
  const met = rows.filter((x) => x.sla === 'Met').length; const br = rows.filter((x) => x.sla === 'Breached').length;
  const kpis = [
    ['Total calls', `COUNTA(${R('A')})`, total, '0'], ['Open', `COUNTIFS(${R('G')},"<>Done",${R('A')},"<>")`, openN, '0'], ['Closed', `COUNTIF(${R('G')},"Done")`, done, '0'],
    ['Avg time to fix (days)', `IFERROR(ROUND(AVERAGE(${R('J')})/24,1),"")`, avgH === '' ? '' : Math.round((avgH / 24) * 10) / 10, '0.0'],
    ['Fixed within target', `IFERROR(COUNTIF(${R('R')},"Met")/(COUNTIF(${R('R')},"Met")+COUNTIF(${R('R')},"Breached")),"")`, met + br ? met / (met + br) : '', '0%'],
    ['Overdue now', `COUNTIF(${R('R')},"Overdue")`, rows.filter((x) => x.sla === 'Overdue').length, '0'],
  ];
  const KPI_BG = 'FFF3F4F6';
  kpis.forEach((k, i) => {
    const c1 = 2 + i * 2; const a = colLetter(c1); const b = colLetter(c1 + 1);
    dash.mergeCells(`${a}4:${b}4`); dash.mergeCells(`${a}5:${b}5`);
    const lab = dash.getCell(`${a}4`); lab.value = k[0]; lab.font = { size: 10, color: { argb: 'FF6B7280' } }; lab.alignment = { horizontal: 'center' }; lab.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: KPI_BG } };
    const val = dash.getCell(`${a}5`); val.value = { formula: k[1], result: k[2] }; val.numFmt = k[3]; val.font = { size: 22, bold: true, color: { argb: i === 5 ? 'FFB42318' : NAVY } }; val.alignment = { horizontal: 'center', vertical: 'middle' }; val.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: KPI_BG } };
  });
  dash.getRow(5).height = 40;
  dash.getCell('B64').value = 'Charts and figures update from the Calls sheet. See the About sheet for what each tab holds.'; dash.getCell('B64').font = { italic: true, color: { argb: 'FF6B7280' } };

  const blockLabels = BLOCKS.map(blockText);
  const blockOpen = blockRows.length ? BLOCKS.map((b) => rows.filter((x) => blockText(x.t.block) === blockText(b) && !x.done).length) : [];
  const blockClosed = BLOCKS.map((b) => rows.filter((x) => blockText(x.t.block) === blockText(b) && x.done).length);
  const catColors = ['#F2A93C', '#5B9BD5', '#E8873A', '#8B96AD', '#4FB477', '#A78BFA', '#F472B6'];
  const charts = [
    { anchor: { from: [1, 7], to: [13, 24] }, spec: { type: 'stacked', title: 'Calls by block (open vs closed)', cats: { ref: `Summary!$A$2:$A$${B + 1}`, values: blockLabels },
      series: [{ name: 'Open', nameRef: 'Summary!$D$1', ref: `Summary!$D$2:$D$${B + 1}`, values: blockOpen, color: '#F2A93C' }, { name: 'Closed', nameRef: 'Summary!$E$1', ref: `Summary!$E$2:$E$${B + 1}`, values: blockClosed, color: '#4FB477' }] } },
    { anchor: { from: [1, 25], to: [7, 42] }, spec: { type: 'pie', title: 'Calls by category', cats: { ref: `Summary!$J$2:$J$${CATEGORIES.length + 1}`, values: CATEGORIES.map((c) => c.label) },
      series: [{ ref: `Summary!$K$2:$K$${CATEGORIES.length + 1}`, values: catRows }], pointColors: catColors } },
    { anchor: { from: [7, 25], to: [13, 42] }, spec: { type: 'line', title: 'Reports per month', legend: false, cats: { ref: `Summary!$Q$2:$Q$${Math.max(monthList.length, 1) + 1}`, values: monthList },
      series: [{ name: 'Reports', nameRef: 'Summary!$R$1', ref: `Summary!$R$2:$R$${Math.max(monthList.length, 1) + 1}`, values: monthVol, color: '#5B9BD5' }] } },
    { anchor: { from: [1, 43], to: [7, 60] }, spec: { type: 'line', title: 'Average time to fix, by month reported (hours)', legend: false, cats: { ref: `Summary!$Q$2:$Q$${Math.max(monthList.length, 1) + 1}`, values: monthList },
      series: [{ name: 'Avg fix (h)', nameRef: 'Summary!$S$1', ref: `Summary!$S$2:$S$${Math.max(monthList.length, 1) + 1}`, values: monthFix, color: '#F2A93C' }] } },
    { anchor: { from: [7, 43], to: [13, 60] }, spec: { type: 'column', title: 'How fast problems get fixed', legend: false, cats: { ref: 'Summary!$U$2:$U$5', values: bands.map((b) => b[0]) },
      series: [{ name: 'Calls', nameRef: 'Summary!$W$1', ref: 'Summary!$W$2:$W$5', values: bandCounts, color: '#4FB477' }] } },
  ];
  const raw = await wb.xlsx.writeBuffer();
  return injectCharts(JSZip, raw, charts);
}
