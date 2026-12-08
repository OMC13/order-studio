import React from 'react';
import { assetUrl } from '../lib/utils';
import { amountInWords, code128Bars, fmtAmount, fmtInvoiceDate, invoiceTotals, lineTotal } from '../lib/invoice';

// The printable A4 invoice (794 × 1123 CSS px). Used for the live preview, the print page and the PDF.
const L = {
  fr: { title: 'FACTURE', no: 'N°', client: 'CLIENT', date: 'Date', due: 'Échéance', mf: 'M/F', mobile: 'Mobile', ref: 'Référence', desc: 'Description', qty: 'Quantité', unit: 'Unité', pu: 'PU HT', tva: 'TVA', total: 'Total HT', totalHT: 'TOTAL HT', base: 'BASE TVA', totalTVA: 'TOTAL TVA', net: 'NET À PAYER', words: 'Arrêtée la présente facture à la somme de :', contact: 'INFORMATIONS DE CONTACT', bank: 'INFORMATIONS BANCAIRES', bankName: 'Banque', taxCode: 'Code TVA', page: 'Page 1 / 1', notes: 'Notes' },
  en: { title: 'INVOICE', no: 'No.', client: 'BILL TO', date: 'Date', due: 'Due', mf: 'Tax ID', mobile: 'Mobile', ref: 'Reference', desc: 'Description', qty: 'Qty', unit: 'Unit', pu: 'Unit price', tva: 'VAT', total: 'Total', totalHT: 'SUBTOTAL', base: 'VAT BASE', totalTVA: 'TOTAL VAT', net: 'TOTAL DUE', words: 'This invoice is set at the sum of:', contact: 'CONTACT', bank: 'BANK DETAILS', bankName: 'Bank', taxCode: 'Tax code', page: 'Page 1 / 1', notes: 'Notes' },
};

function Barcode({ value, height = 30 }) {
  const { bars, width } = code128Bars(value || ' ');
  return (
    <svg width={Math.min(220, width * 1.1)} height={height + 10} viewBox={`0 0 ${width} ${height + 10}`} preserveAspectRatio="none" style={{ display: 'block' }}>
      {bars.map(([x, w], i) => <rect key={i} x={x} y={0} width={w} height={height} fill="#111" />)}
      <text x={width / 2} y={height + 9} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#111">{value}</text>
    </svg>
  );
}

export default function InvoiceSheet({ invoice: inv, seller: s, client }) {
  const lang = inv.language === 'en' ? 'en' : 'fr';
  const T = L[lang];
  const dec = Number(inv.decimals ?? s.decimals ?? 3);
  const cur = inv.currency || s.currency || 'DT';
  const money = (n) => `${fmtAmount(n, dec, lang)} ${cur}`;
  const tot = invoiceTotals(inv.items || [], dec);
  const accent = s.accent || '#111111';
  const c = client || {};
  const clientName = c.company_name || c.full_name || '';
  const box = { borderTop: `3px solid ${accent}`, boxShadow: '0 0 0 1px #e5e5e5' };

  return (
    <div className="invoice-sheet" style={{ width: 794, minHeight: 1123, background: '#fff', color: '#111', fontFamily: 'Inter, Arial, sans-serif', fontSize: 11, position: 'relative', padding: '40px 46px 150px', boxSizing: 'border-box', direction: 'ltr', textAlign: 'left' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ minHeight: 60 }}>{s.logo_url && <img src={assetUrl(s.logo_url)} alt="" style={{ maxHeight: 70, maxWidth: 220, objectFit: 'contain' }} />}</div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1, color: accent }}>{T.title}</div>
          <div style={{ fontSize: 13, marginTop: 8 }}>{T.no} <b>{inv.number}</b></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}><Barcode value={inv.number} /></div>
        </div>
      </div>

      {/* Client + date */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 22 }}>
        <div style={{ ...box, width: 300, padding: '12px 14px 14px' }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>{T.client}</div>
          <div style={{ fontSize: 12 }}>{clientName}</div>
          {c.company_name && c.full_name && c.full_name !== c.company_name && <div style={{ fontSize: 10.5, color: '#444' }}>{c.full_name}</div>}
          {c.address && <div style={{ fontSize: 10.5, lineHeight: 1.6, whiteSpace: 'pre-line', marginTop: 2 }}>{c.address}</div>}
          <div style={{ marginTop: 10, paddingLeft: 6, fontSize: 10.5, lineHeight: 1.7 }}>
            {c.tax_id && <div>{T.mf} {c.tax_id}</div>}
            {c.phone && <div>{T.mobile} : {c.phone}</div>}
          </div>
        </div>
        <div style={{ ...box, width: 170, padding: '12px 12px' }}>
          <div style={{ fontSize: 11 }}>{T.date} {fmtInvoiceDate(inv.date)}</div>
          {inv.due_date && <div style={{ fontSize: 11, marginTop: 4 }}>{T.due} {fmtInvoiceDate(inv.due_date)}</div>}
        </div>
      </div>

      {/* Items */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 34, fontSize: 10.5, boxShadow: '0 0 0 1px #e5e5e5' }}>
        <thead>
          <tr style={{ background: '#e3e3e3' }}>
            {['#', T.ref, T.desc, T.qty, T.unit, T.pu, T.tva, T.total].map((h, i) => (
              <th key={i} style={{ padding: '9px 8px', fontWeight: 700, textAlign: i === 2 || i === 1 ? 'left' : i >= 5 ? 'right' : 'center', width: [22, 70, undefined, 58, 42, 78, 40, 82][i] }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(inv.items || []).map((it, i) => (
            <tr key={i} style={{ verticalAlign: 'top', borderTop: i ? '1px solid #eee' : undefined }}>
              <td style={{ padding: '12px 8px', textAlign: 'center' }}>{i + 1}</td>
              <td style={{ padding: '12px 8px' }}>{it.ref}</td>
              <td style={{ padding: '12px 8px' }}>
                <div style={{ whiteSpace: 'pre-line' }}>{it.description}</div>
                {it.details && <div style={{ marginTop: 10, whiteSpace: 'pre-line', color: '#222' }}>{it.details}</div>}
              </td>
              <td style={{ padding: '12px 8px', textAlign: 'center' }}>{it.qty}</td>
              <td style={{ padding: '12px 8px', textAlign: 'center' }}>{it.unit}</td>
              <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{money(it.price)}</td>
              <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{Number(it.tva) || 0} %</td>
              <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{money(lineTotal(it))}</td>
            </tr>
          ))}
          <tr><td colSpan={8} style={{ height: 20 }} /></tr>
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <div style={{ ...box, width: 240 }}>
          {[[T.totalHT, tot.ht], [T.base, tot.base], [T.totalTVA, tot.tva]].map(([k, v], i) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 8px', borderTop: i ? '1px solid #e5e5e5' : undefined }}><span>{k}</span><span>{money(v)}</span></div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 26 }}>
        <div style={{ width: 240, background: '#e3e3e3', borderTop: `2px solid ${accent}`, padding: '11px 16px', display: 'flex', justifyContent: 'space-between', gap: 14, fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>
          <span>{T.net}</span><span>{money(tot.total)}</span>
        </div>
      </div>

      <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.6 }}>
        <div>{T.words}</div>
        <div>{amountInWords(tot.total, cur, lang)}</div>
      </div>
      {inv.notes && <div style={{ marginTop: 14, fontSize: 10.5, color: '#333', whiteSpace: 'pre-line' }}>{inv.notes}</div>}

      {/* Stamp + signature */}
      {((inv.stamp && s.stamp_url) || (inv.signature && s.signature_url)) && (
        <div style={{ position: 'relative', width: 240, height: 150, marginTop: 24, marginLeft: 70 }}>
          {inv.stamp && s.stamp_url && <img src={assetUrl(s.stamp_url)} alt="" style={{ position: 'absolute', left: 0, top: 0, width: 190, height: 120, objectFit: 'contain', transform: `rotate(${s.stamp_rotate ?? -3}deg)`, mixBlendMode: 'multiply', opacity: 0.92 }} />}
          {inv.signature && s.signature_url && <img src={assetUrl(s.signature_url)} alt="" style={{ position: 'absolute', left: 90, top: 50, width: 140, height: 90, objectFit: 'contain', mixBlendMode: 'multiply' }} />}
        </div>
      )}

      {/* Footer */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '0 46px 18px' }}>
        <div style={{ borderTop: `1.5px solid ${accent}`, margin: '0 -46px', marginBottom: 14 }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 18, fontSize: 9.5, lineHeight: 1.75 }}>
          <div>
            <div style={{ textTransform: 'uppercase' }}>{s.name}</div>
            {s.address && <div>{s.address}</div>}
            {s.city && <div>{s.city}</div>}
            {s.tax_code && <div>{T.taxCode} : {s.tax_code}</div>}
          </div>
          <div>
            <div>{T.contact}</div>
            {s.email && <div>@ {s.email}</div>}
            {s.phone && <div>☏ {s.phone}</div>}
            {s.website && <div>{s.website}</div>}
          </div>
          <div>
            <div>{T.bank}</div>
            {s.bank && <div>{T.bankName} {s.bank}</div>}
            {s.iban && <div>IBAN {s.iban}</div>}
            {s.swift && <div>SWIFT {s.swift}</div>}
          </div>
        </div>
        {s.footer_note && <div style={{ textAlign: 'center', fontSize: 9, color: '#555', marginTop: 6 }}>{s.footer_note}</div>}
        <div style={{ textAlign: 'center', fontSize: 9.5, marginTop: 8 }}>{T.page}</div>
      </div>
    </div>
  );
}
