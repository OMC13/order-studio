import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import InvoiceSheet from '../components/InvoiceSheet';
import { invoicesAPI, settingsAPI } from '../lib/api';

// Bare A4 page used for printing and PDF export (no app chrome)
export default function InvoicePrint() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.dir = 'ltr';
    Promise.all([invoicesAPI.get(id), settingsAPI.get('invoice')]).then(([i, s]) => {
      setData({ inv: i.data, s: s.data });
      document.title = i.data.number;
    });
  }, [id]);
  useEffect(() => {
    if (!data || params.get('print') !== '1') return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [data]);
  if (!data) return null;
  const { inv, s } = data;
  const client = { full_name: inv.client_name, company_name: inv.client_company, address: inv.client_address, tax_id: inv.client_tax_id, phone: inv.client_phone };
  return (
    <div className="print-root" data-print-ready>
      <style>{`@page { size: A4; margin: 0; } html, body, #root { background: #fff !important; margin: 0; height: auto; overflow: visible; } .print-root { width: 794px; margin: 0 auto; } @media screen { body { background: #e5e5e5 !important; } .print-root { margin: 24px auto; box-shadow: 0 10px 40px rgba(0,0,0,.15); } }`}</style>
      <InvoiceSheet invoice={inv} seller={s} client={client} />
    </div>
  );
}
