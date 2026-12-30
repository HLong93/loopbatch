'use client';

import { useEffect, useState } from 'react';
import { currencies, localToday, receiptTotal } from '@/lib/expense';
import styles from './Invoice.module.css';

const blank = { claimant: '', studio: '', reference: '', date: '', amount: '', currency: 'USD', purpose: '' };

export default function ExpenseSheet() {
  const [fields, setFields] = useState(blank);
  const [today, setToday] = useState('');
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => setToday(localToday()), []);

  const total = receiptTotal(fields.amount, fields.currency);
  const errors = {
    claimant: !fields.claimant.trim() && 'Enter your name.',
    studio: !fields.studio.trim() && 'Enter a studio or project.',
    reference: !fields.reference.trim() && 'Enter the reference from your receipt.',
    date: (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || fields.date > today) && 'Enter a valid payment date no later than today.',
    amount: !total && 'Enter a positive total in the receipt currency. Use a decimal point if needed, without grouping or symbols.',
  };
  const invalid = Object.values(errors).some(Boolean);
  function bind(field: keyof typeof fields) {
    return {
      value: fields[field],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setFields({ ...fields, [field]: event.target.value }),
    };
  }
  function required(field: keyof typeof errors) {
    const showError = submitted && !!errors[field];
    return { ...bind(field), required: true, 'aria-invalid': showError, 'aria-describedby': showError ? `${field}-error` : undefined };
  }
  function error(field: keyof typeof errors) {
    return submitted && errors[field] && <span className={styles.error} id={`${field}-error`}>{errors[field]}</span>;
  }

  return <div className={styles.workspace} data-clarity-mask="true">
    <form className={styles.editor} autoComplete="off" noValidate onSubmit={event => {
      event.preventDefault();
      setSubmitted(true);
      if (invalid) {
        const form = event.currentTarget;
        requestAnimationFrame(() => form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      } else {
        window.print();
      }
    }}>
      <p>Entries stay in this tab and are not saved by LoopBatch. Do not enter card details.</p>
      <label>Submitted by<input type="text" maxLength={64} {...required('claimant')} />{error('claimant')}</label>
      <label>Studio or project<input type="text" maxLength={80} {...required('studio')} />{error('studio')}</label>
      <div className={styles.pair}>
        <label>Payment date<input type="date" max={today} {...required('date')} />{error('date')}</label>
        <label>Receipt or order ID<input type="text" maxLength={64} spellCheck={false} {...required('reference')} />{error('reference')}</label>
      </div>
      <div className={styles.pair}>
        <label>Currency<select {...bind('currency')}>{currencies.map(code => <option key={code}>{code}</option>)}</select></label>
        <label>Total paid incl. tax<input type="text" inputMode="decimal" maxLength={11} {...required('amount')} />{error('amount')}</label>
      </div>
      <label>Business purpose (optional)<textarea maxLength={180} rows={2} {...bind('purpose')} /></label>
      {submitted && invalid && <p role="alert">Correct the highlighted fields before printing.</p>}
      <div className="ss-cluster">
        <button type="submit" className="ss-primary">Print or save PDF</button>
        <button type="button" className="ss-secondary" onClick={() => { setFields(blank); setSubmitted(false); }}>Clear form</button>
      </div>
    </form>
    <article className={styles.paper} aria-label="Expense sheet preview">
      <div className={styles.masthead}><strong>LoopBatch</strong><span>Reimbursement attachment</span></div>
      <h2>Studio expense sheet</h2>
      {invalid && <p className={styles.draft}>Draft · Complete the required fields before submitting.</p>}
      <dl>
        <div><dt>Submitted by</dt><dd>{fields.claimant.trim() || '—'}</dd></div>
        <div><dt>Studio or project</dt><dd>{fields.studio.trim() || '—'}</dd></div>
        <div><dt>Expense</dt><dd>LoopBatch Pro · One-time unlock</dd></div>
        <div><dt>Payment date</dt><dd>{errors.date ? '—' : fields.date}</dd></div>
        <div><dt>Receipt or order ID</dt><dd>{fields.reference.trim() || '—'}</dd></div>
        {fields.purpose.trim() && <div><dt>Business purpose</dt><dd>{fields.purpose.trim()}</dd></div>}
        <div className={styles.total}><dt>Total paid</dt><dd>{total ?? '—'}</dd></div>
      </dl>
      <p><strong>Attach the original payment receipt.</strong> This self-prepared sheet is not a seller-issued invoice, tax invoice or proof of payment. LoopBatch has not verified these details.</p>
    </article>
  </div>;
}
