import type { Col, DocBlock, TableRow } from '@/lib/quotes/document';
import type { ProposalModel } from '@/lib/quotes/proposal';
import { SITE } from '@/lib/site';
import './proposal.css';

function Table({ b }: { b: Extract<DocBlock, { t: 'table' }> }) {
  const align = (c: Col) =>
    c.align === 'right' ? 'is-r' : c.align === 'center' ? 'is-c' : undefined;
  const cell = (r: TableRow, c: Col) => r.cells[c.key] ?? '';
  return (
    <figure className="pp-fig">
      {b.caption ? <figcaption className="pp-cap">{b.caption}</figcaption> : null}
      <div className="pp-table-wrap" role="region" aria-label={b.caption ?? 'Table'} tabIndex={0}>
        <table className="pp-table" data-table={b.id}>
          <colgroup>
            {b.cols.map((c) => (
              <col key={c.key} style={{ width: `${c.w * 100}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {b.cols.map((c) => (
                <th key={c.key} scope="col" className={align(c)}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) =>
              r.kind === 'group' ? (
                <tr key={i} className="is-group">
                  <th scope="colgroup" colSpan={b.cols.length}>
                    {r.cells.what}
                  </th>
                </tr>
              ) : (
                <tr
                  key={i}
                  className={
                    r.kind === 'total' ? 'is-total' : r.kind === 'sub' ? 'is-sub' : undefined
                  }
                >
                  {b.cols.map((c) => (
                    <td key={c.key} className={align(c)} data-col={c.key}>
                      {cell(r, c)}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {b.note ? <p className="pp-note">{b.note}</p> : null}
    </figure>
  );
}

/**
 * The A4 quotation on screen and in print. It draws exactly the blocks the PDF
 * is made from; the browser's own pagination applies when it is printed, and
 * the Download PDF button gives the paginated file.
 */
export function ProposalPaper({
  model: m,
  blocks,
  previewNote,
}: {
  model: ProposalModel;
  blocks: DocBlock[];
  /** Console only: the letterhead layout is not yet approved. */
  previewNote?: boolean;
}) {
  return (
    <article className="pp-paper" aria-label={`${m.docLabel} ${m.number}`}>
      <header className="pp-letterhead">
        <div className="pp-brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- the logo is a small static SVG */}
          <img src="/brand/logo-mark.svg" alt="" width={64} height={45} />
          <div>
            <p className="pp-name">{SITE.name}</p>
            <p>{SITE.address.lines.slice(0, 3).join(', ')}</p>
            <p>{SITE.address.lines.slice(3).join(', ')}</p>
            <p>
              {SITE.email} · {SITE.phone}
            </p>
          </div>
        </div>
        <div className="pp-docmeta">
          <p className="pp-doc">{m.docLabel}</p>
          <p>
            <strong>{m.number}</strong>
            {m.revision > 1 ? ` · revision ${m.revision}` : ''}
          </p>
          <p>Issued {m.issuedOn}</p>
          <p>{m.acceptance ? `Accepted ${m.acceptance.on}` : `Valid until ${m.validUntil}`}</p>
        </div>
      </header>
      {previewNote ? (
        <p className="pp-preview no-print">Preview · letterhead layout pending brand approval</p>
      ) : null}
      <div className="pp-to">
        <p>Prepared for</p>
        <p>
          <strong>{m.preparedFor.name}</strong>
        </p>
        {m.preparedFor.company ? <p className="pp-muted">{m.preparedFor.company}</p> : null}
      </div>

      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h1':
            return (
              <h2 key={i} className="pp-h1">
                {b.text}
              </h2>
            );
          case 'h2':
            return (
              <h3 key={i} className="pp-h2">
                {b.text}
              </h3>
            );
          case 'p':
            return (
              <p key={i} className={b.muted ? 'pp-p pp-muted' : 'pp-p'}>
                {b.text}
              </p>
            );
          case 'ul':
            return (
              <ul key={i} className="pp-ul">
                {b.items.map((x, j) => (
                  <li key={j}>{x}</li>
                ))}
              </ul>
            );
          case 'kv':
            return (
              <dl key={i} className="pp-kv">
                {b.rows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            );
          case 'table':
            return <Table key={i} b={b} />;
          case 'pagebreak':
            return <div key={i} className="pp-break" aria-hidden="true" />;
          case 'sign':
            return (
              <section key={i} className="pp-sign" aria-label="Signatures">
                {(
                  [
                    ['client', `For ${b.client.name || 'the client'}`, b.client],
                    ['company', `For ${SITE.name}`, b.company],
                  ] as const
                ).map(([k, title, who]) => (
                  <div key={k} className="pp-sign-box">
                    <p className="pp-sign-title">{title}</p>
                    <div className="pp-sign-field is-tall">
                      <span>Signature</span>
                      <i />
                    </div>
                    <div className="pp-sign-field">
                      <span>Name</span>
                      <b>{who.name}</b>
                      <i />
                    </div>
                    <div className="pp-sign-field">
                      <span>Designation</span>
                      <b>{who.designation}</b>
                      <i />
                    </div>
                    <div className="pp-sign-field">
                      <span>Date</span>
                      <i />
                    </div>
                  </div>
                ))}
                {b.acceptance ? <p className="pp-note pp-sign-note">{b.acceptance}</p> : null}
              </section>
            );
        }
      })}
      <footer className="pp-foot">
        <span>
          {SITE.name} · {SITE.email} · {SITE.phone}
        </span>
        <span>
          {m.automated
            ? 'Automated estimate: starting prices, not a fixed offer.'
            : `Quotation ${m.number}${m.revision > 1 ? `, revision ${m.revision}` : ''}.`}
        </span>
      </footer>
    </article>
  );
}
