/**
 * The downloadable A4 PDF: real, selectable text, drawn with pdfkit from the
 * same block list the on-screen document uses (see ./document.ts). No
 * browser is involved, so the file is the same wherever it is made.
 *
 * Layout rules, in one place:
 *   – A4, 48pt side margins; page one carries the compact charges table.
 *   – Every table repeats its header on a new page and never leaves a heading,
 *     a group caption or the totals alone at the bottom of a page.
 *   – Running header from page two; footer with contact and "Page x of y" on all.
 *   – The signature block is kept whole, two separate boxes, blank to sign.
 */
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { SITE } from '@/lib/site';
import { documentBlocks, type Col, type DocBlock, type TableRow } from './document';
import { LOGO_PATHS, LOGO_VIEWBOX } from './logo-data';
import { buildProposalModel, type ProposalModel } from './proposal';

const FONT_DIR = path.join(process.cwd(), 'lib', 'quotes', 'fonts');
const F = {
  sans: path.join(FONT_DIR, 'PlexSans-400.ttf'),
  medium: path.join(FONT_DIR, 'PlexSans-500.ttf'),
  bold: path.join(FONT_DIR, 'PlexSans-600.ttf'),
  serif: path.join(FONT_DIR, 'PlexSerif-500.ttf'),
  serifBold: path.join(FONT_DIR, 'PlexSerif-600.ttf'),
};

const C = {
  ink: '#1c2330',
  muted: '#5b6575',
  faint: '#8a93a1',
  hair: '#d9dee6',
  rule: '#1c3252',
  accent: '#1b6e92',
  wash: '#f1f5f8',
  caution: '#8a5a00',
};

const W = 595.28;
const H = 841.89;
const MX = 48;
const CW = W - MX * 2;
const TOP1 = 40;
const TOP2 = 78;
const BOTTOM = H - 66;

/**
 * Shown on the console's preview copy only, until the letterhead layout is
 * approved. Flip to true once it is; clients' copies never carry it.
 */
export const LETTERHEAD_APPROVED = false;

export type PdfOptions = { preview?: boolean };

export function renderQuotationPdf(
  m: ProposalModel,
  blocks: DocBlock[],
  opts: PdfOptions = {},
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: TOP2, bottom: 0, left: MX, right: MX },
      bufferPages: true,
      autoFirstPage: false,
      font: F.sans,
      info: {
        Title: `${SITE.name} ${m.docLabel} ${m.number}`,
        Author: SITE.name,
        Subject: `${m.docLabel} for ${m.preparedFor.name}`,
        Producer: SITE.name,
      },
      displayTitle: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      doc.registerFont('sans', F.sans);
      doc.registerFont('medium', F.medium);
      doc.registerFont('bold', F.bold);
      doc.registerFont('serif', F.serif);
      doc.registerFont('serifBold', F.serifBold);
      draw(doc, m, blocks, opts);
      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

type Doc = InstanceType<typeof PDFDocument>;

/* ------------------------------------------------------------ primitives ---- */

function drawLogo(doc: Doc, x: number, y: number, height: number) {
  const [vx, vy, vw, vh] = LOGO_VIEWBOX;
  const s = height / vh;
  doc.save();
  doc.translate(x, y).scale(s).translate(-vx, -vy);
  for (const [d, fill] of LOGO_PATHS) doc.path(d).fill(fill);
  doc.restore();
  return vw * s;
}

class Cursor {
  y = TOP1;
  constructor(
    readonly doc: Doc,
    readonly m: ProposalModel,
    readonly opts: PdfOptions,
  ) {}
  get top() {
    return this.doc.bufferedPageRange().count <= 1 ? TOP1 : TOP2;
  }
  newPage() {
    this.doc.addPage();
    this.y = this.doc.bufferedPageRange().count <= 1 ? TOP1 : TOP2;
  }
  need(h: number) {
    if (this.y + h > BOTTOM) this.newPage();
  }
  left() {
    return BOTTOM - this.y;
  }
}

function text(
  c: Cursor,
  s: string,
  o: {
    font?: string;
    size?: number;
    color?: string;
    x?: number;
    w?: number;
    gap?: number;
    align?: 'left' | 'right' | 'center';
  } = {},
) {
  const { doc } = c;
  const size = o.size ?? 9.5;
  doc
    .font(o.font ?? 'sans')
    .fontSize(size)
    .fillColor(o.color ?? C.ink);
  const x = o.x ?? MX;
  const w = o.w ?? CW;
  const lineGap = o.gap ?? 2.2;
  const h = doc.heightOfString(s, { width: w, lineGap });
  c.need(h);
  doc.text(s, x, c.y, { width: w, lineGap, align: o.align ?? 'left' });
  c.y += h;
}

/* --------------------------------------------------------------- header ---- */

function firstPageHeader(c: Cursor) {
  const { doc, m, opts } = c;
  const logoW = drawLogo(doc, MX, c.y, 40);
  const tx = MX + logoW + 12;
  doc
    .font('serifBold')
    .fontSize(15)
    .fillColor(C.rule)
    .text(SITE.name, tx, c.y + 2, { lineBreak: false });
  doc.font('sans').fontSize(7.5).fillColor(C.muted);
  doc.text(
    SITE.address.lines.slice(0, 3).join(', ').replace('Kandasamy Layout', 'Kandasamy Layout'),
    tx,
    c.y + 20,
    { width: 260, lineBreak: false },
  );
  doc.text(SITE.address.lines.slice(3).join(', '), tx, c.y + 29, { width: 260, lineBreak: false });
  doc.text(`${SITE.email} · ${SITE.phone}`, tx, c.y + 38, { width: 260, lineBreak: false });

  const rx = W - MX - 170;
  doc
    .font('bold')
    .fontSize(10)
    .fillColor(C.accent)
    .text(m.docLabel.toUpperCase(), rx, c.y + 2, {
      width: 170,
      align: 'right',
      characterSpacing: 1.2,
      lineBreak: false,
    });
  doc
    .font('medium')
    .fontSize(9)
    .fillColor(C.ink)
    .text(m.number + (m.revision > 1 ? ` · rev ${m.revision}` : ''), rx, c.y + 17, {
      width: 170,
      align: 'right',
      lineBreak: false,
    });
  doc.font('sans').fontSize(8).fillColor(C.muted);
  doc.text(`Issued ${m.issuedOn}`, rx, c.y + 30, { width: 170, align: 'right', lineBreak: false });
  doc.text(
    m.acceptance ? `Accepted ${m.acceptance.on}` : `Valid until ${m.validUntil}`,
    rx,
    c.y + 40,
    {
      width: 170,
      align: 'right',
      lineBreak: false,
    },
  );
  c.y += 54;
  doc
    .moveTo(MX, c.y)
    .lineTo(W - MX, c.y)
    .lineWidth(1.2)
    .strokeColor(C.rule)
    .stroke();
  c.y += 12;
  doc
    .font('sans')
    .fontSize(8)
    .fillColor(C.faint)
    .text('PREPARED FOR', MX, c.y, { characterSpacing: 0.8, lineBreak: false });
  c.y += 11;
  doc
    .font('bold')
    .fontSize(11)
    .fillColor(C.ink)
    .text(m.preparedFor.name, MX, c.y, { lineBreak: false });
  c.y += 14;
  if (m.preparedFor.company) {
    doc
      .font('sans')
      .fontSize(9)
      .fillColor(C.muted)
      .text(m.preparedFor.company, MX, c.y, { lineBreak: false });
    c.y += 12;
  }
  if (opts.preview && !LETTERHEAD_APPROVED) {
    doc
      .font('medium')
      .fontSize(7)
      .fillColor(C.caution)
      .text('PREVIEW COPY · letterhead layout pending brand approval', W - MX - 260, c.y - 24, {
        width: 260,
        align: 'right',
        lineBreak: false,
      });
  }
  c.y += 8;
}

function decoratePages(doc: Doc, m: ProposalModel) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    if (i > 0) {
      doc.font('sans').fontSize(8).fillColor(C.muted);
      doc.text(`${SITE.name} · ${m.docLabel} ${m.number}`, MX, 40, {
        width: CW / 2,
        lineBreak: false,
      });
      doc.text(`Prepared for ${m.preparedFor.name}`, MX + CW / 2, 40, {
        width: CW / 2,
        align: 'right',
        lineBreak: false,
      });
      doc
        .moveTo(MX, 56)
        .lineTo(W - MX, 56)
        .lineWidth(0.6)
        .strokeColor(C.hair)
        .stroke();
    }
    const fy = H - 52;
    doc
      .moveTo(MX, fy - 8)
      .lineTo(W - MX, fy - 8)
      .lineWidth(0.6)
      .strokeColor(C.hair)
      .stroke();
    doc.font('sans').fontSize(7.5).fillColor(C.muted);
    doc.text(`${SITE.name} · ${SITE.email} · ${SITE.phone}`, MX, fy, {
      width: CW * 0.7,
      lineBreak: false,
    });
    doc.text(
      m.automated
        ? 'Automated estimate: starting prices, not a fixed offer.'
        : `Quotation ${m.number}${m.revision > 1 ? `, revision ${m.revision}` : ''}.`,
      MX,
      fy + 11,
      { width: CW * 0.7, lineBreak: false },
    );
    doc
      .font('medium')
      .fontSize(8)
      .fillColor(C.ink)
      .text(`Page ${i + 1} of ${range.count}`, W - MX - 120, fy, {
        width: 120,
        align: 'right',
        lineBreak: false,
      });
  }
}

/* ---------------------------------------------------------------- tables ---- */

const PADX = 5;
const PADY = 4.5;

function cellHeight(doc: Doc, col: Col, s: string, font: string, size: number, w: number) {
  doc.font(font).fontSize(size);
  return doc.heightOfString(s || ' ', { width: w * col.w - PADX * 2, lineGap: 1.6 });
}

function rowHeight(doc: Doc, cols: Col[], r: TableRow, w: number) {
  if (r.kind === 'group') {
    doc.font('bold').fontSize(8.5);
    return doc.heightOfString(r.cells.what ?? '', { width: w - PADX * 2 }) + PADY * 2;
  }
  const bold = r.kind === 'total';
  let h = 0;
  for (const col of cols)
    h = Math.max(
      h,
      cellHeight(doc, col, r.cells[col.key] ?? '', bold ? 'bold' : 'sans', bold ? 9.5 : 8.8, w),
    );
  return h + PADY * 2;
}

function tableHeader(c: Cursor, cols: Col[], w: number) {
  const { doc } = c;
  const h = 18;
  doc.rect(MX, c.y, w, h).fill(C.wash);
  let x = MX;
  doc.font('bold').fontSize(7.6).fillColor(C.muted);
  for (const col of cols) {
    doc.text(col.label.toUpperCase(), x + PADX, c.y + 5.6, {
      width: col.w * w - PADX * 2,
      align: col.align ?? 'left',
      characterSpacing: 0.5,
      lineBreak: false,
    });
    x += col.w * w;
  }
  doc
    .moveTo(MX, c.y + h)
    .lineTo(MX + w, c.y + h)
    .lineWidth(0.8)
    .strokeColor(C.rule)
    .stroke();
  c.y += h;
}

function drawRow(c: Cursor, cols: Col[], r: TableRow, w: number, h: number) {
  const { doc } = c;
  if (r.kind === 'group') {
    doc.rect(MX, c.y, w, h).fill(C.wash);
    doc
      .font('bold')
      .fontSize(8.5)
      .fillColor(C.rule)
      .text(r.cells.what ?? '', MX + PADX, c.y + PADY, {
        width: w - PADX * 2,
      });
  } else {
    const total = r.kind === 'total';
    if (total) {
      doc
        .moveTo(MX, c.y)
        .lineTo(MX + w, c.y)
        .lineWidth(0.9)
        .strokeColor(C.rule)
        .stroke();
    }
    let x = MX;
    for (const col of cols) {
      const s = r.cells[col.key] ?? '';
      const isMoney = col.align === 'right';
      doc
        .font(total ? 'bold' : isMoney || r.kind === 'sub' ? 'medium' : 'sans')
        .fontSize(total ? 9.5 : 8.8)
        .fillColor(
          r.kind === 'sub'
            ? C.muted
            : col.key === 'incl' || col.key === 'detail' || col.key === 'note'
              ? C.muted
              : C.ink,
        );
      doc.text(s, x + PADX, c.y + PADY, {
        width: col.w * w - PADX * 2,
        align: col.align ?? 'left',
        lineGap: 1.6,
      });
      x += col.w * w;
    }
  }
  doc
    .moveTo(MX, c.y + h)
    .lineTo(MX + w, c.y + h)
    .lineWidth(0.4)
    .strokeColor(C.hair)
    .stroke();
  c.y += h;
}

function table(c: Cursor, b: Extract<DocBlock, { t: 'table' }>) {
  const { doc } = c;
  const w = CW;
  // A short table is never split: if it will not fit in what is left, it starts on the next page.
  const whole =
    (b.caption ? 13 : 0) +
    18 +
    b.rows.reduce((n, r) => n + rowHeight(doc, b.cols, r, w), 0) +
    (b.note ? 24 : 0);
  if (whole <= 330 && c.y + whole > BOTTOM) c.newPage();
  if (b.caption) {
    doc.font('bold').fontSize(8).fillColor(C.accent);
    c.need(18 + 18 + (b.rows[0] ? rowHeight(doc, b.cols, b.rows[0], w) : 0));
    doc.text(b.caption.toUpperCase(), MX, c.y, { characterSpacing: 0.9, lineBreak: false });
    c.y += 13;
  } else {
    c.need(18 + (b.rows[0] ? rowHeight(doc, b.cols, b.rows[0], w) : 0));
  }
  tableHeader(c, b.cols, w);
  for (let i = 0; i < b.rows.length; i++) {
    const r = b.rows[i]!;
    let h = rowHeight(doc, b.cols, r, w);
    // Keep a group caption with the first row under it, and keep the closing
    // sub-total/total rows together with the row above them.
    let need = h;
    if (r.kind === 'group' && b.rows[i + 1]) need += rowHeight(doc, b.cols, b.rows[i + 1]!, w);
    const startsClosing =
      (r.kind === 'sub' || r.kind === 'total') &&
      (i === 0 || (b.rows[i - 1]!.kind !== 'sub' && b.rows[i - 1]!.kind !== 'total'));
    if (startsClosing) {
      need = 0;
      for (
        let j = i;
        j < b.rows.length && (b.rows[j]!.kind === 'sub' || b.rows[j]!.kind === 'total');
        j++
      )
        need += rowHeight(doc, b.cols, b.rows[j]!, w);
      if (i > 0) need += rowHeight(doc, b.cols, b.rows[i - 1]!, w) * 0; // the previous row stays where it is
    }
    if (c.y + need > BOTTOM) {
      c.newPage();
      tableHeader(c, b.cols, w);
    }
    h = rowHeight(doc, b.cols, r, w);
    drawRow(c, b.cols, r, w, h);
  }
  if (b.note) {
    c.y += 4;
    text(c, b.note, { size: 8, color: C.muted });
  }
  c.y += 12;
}

/* ---------------------------------------------------------------- blocks ---- */

function sign(c: Cursor, b: Extract<DocBlock, { t: 'sign' }>) {
  const { doc } = c;
  const boxH = 250;
  c.need(boxH + 24);
  const gap = 24;
  const bw = (CW - gap) / 2;
  const party = (x: number, title: string, who: { name: string; designation: string }) => {
    doc.roundedRect(x, c.y, bw, boxH, 3).lineWidth(0.8).strokeColor(C.hair).stroke();
    doc
      .font('bold')
      .fontSize(8)
      .fillColor(C.accent)
      .text(title.toUpperCase(), x + 14, c.y + 14, {
        width: bw - 28,
        characterSpacing: 0.9,
        lineBreak: false,
      });
    let y = c.y + 38;
    const field = (label: string, value: string, tall = 0) => {
      doc
        .font('sans')
        .fontSize(7.5)
        .fillColor(C.faint)
        .text(label.toUpperCase(), x + 14, y, {
          characterSpacing: 0.6,
          lineBreak: false,
        });
      const lineY = y + 12 + (tall || 18);
      if (value)
        doc
          .font('medium')
          .fontSize(10)
          .fillColor(C.ink)
          .text(value, x + 14, lineY - 15, {
            width: bw - 28,
            lineBreak: false,
          });
      doc
        .moveTo(x + 14, lineY)
        .lineTo(x + bw - 14, lineY)
        .lineWidth(0.6)
        .strokeColor(C.faint)
        .stroke();
      y = lineY + 12;
    };
    field('Signature', '', 64);
    field('Name', who.name);
    field('Designation', who.designation);
    field('Date', '');
  };
  party(MX, `For ${b.client.name || 'the client'}`, b.client);
  party(MX + bw + gap, `For ${SITE.name}`, b.company);
  c.y += boxH + 12;
  if (b.acceptance) text(c, b.acceptance, { size: 8.5, color: C.muted });
}

function draw(doc: Doc, m: ProposalModel, blocks: DocBlock[], opts: PdfOptions) {
  const c = new Cursor(doc, m, opts);
  doc.addPage();
  c.y = TOP1;
  firstPageHeader(c);

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    switch (b.t) {
      case 'h1': {
        c.need(70);
        c.y += c.y > TOP2 ? 8 : 0;
        text(c, b.text, { font: 'serif', size: 16, color: C.rule, gap: 1 });
        c.y += 6;
        break;
      }
      case 'h2': {
        c.need(54);
        c.y += 4;
        text(c, b.text, { font: 'bold', size: 10, color: C.ink });
        c.y += 3;
        break;
      }
      case 'p':
        text(c, b.text, { color: b.muted ? C.muted : C.ink, size: b.muted ? 8.8 : 9.5 });
        c.y += 7;
        break;
      case 'ul':
        for (const it of b.items) {
          doc.font('sans').fontSize(9.2);
          const h = doc.heightOfString(it, { width: CW - 14, lineGap: 2 });
          c.need(h + 3);
          doc.fillColor(C.accent).text('•', MX + 2, c.y, { lineBreak: false });
          doc.fillColor(C.ink).text(it, MX + 14, c.y, { width: CW - 14, lineGap: 2 });
          c.y += h + 3.5;
        }
        c.y += 4;
        break;
      case 'kv':
        for (const [k, v] of b.rows) {
          c.need(14);
          doc
            .font('sans')
            .fontSize(8.8)
            .fillColor(C.muted)
            .text(k, MX, c.y, { width: 120, lineBreak: false });
          doc
            .font('medium')
            .fontSize(9)
            .fillColor(C.ink)
            .text(v, MX + 130, c.y, { width: CW - 130, lineBreak: false });
          c.y += 14;
        }
        c.y += 6;
        break;
      case 'table':
        table(c, b);
        break;
      case 'pagebreak': {
        const next = blocks[i + 1];
        // Before the acceptance page, only break when the signature block would not fit.
        const signIsNext =
          next?.t === 'h1' && blocks.slice(i + 1, i + 4).some((x) => x.t === 'sign');
        if (signIsNext) {
          if (c.left() < 340) c.newPage();
          else c.y += 10;
        } else if (c.y > TOP2 + 4) c.newPage();
        break;
      }
      case 'sign':
        sign(c, b);
        break;
    }
  }
  decoratePages(doc, m);
}

/** The one entry point: a quote record in, a PDF out. */
export function quotePdf(
  input: Parameters<typeof buildProposalModel>[0],
  opts: PdfOptions = {},
): Promise<{ pdf: Buffer; model: ProposalModel }> {
  const model = buildProposalModel(input);
  return renderQuotationPdf(model, documentBlocks(model), opts).then((pdf) => ({ pdf, model }));
}
