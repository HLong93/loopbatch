'use client';

import { useEffect, useRef, useState } from 'react';
import { filterAnswers } from '@/lib/help-search';
import type { faq } from '@/content/help.json';
import styles from './Help.module.css';

export default function HelpSearch({ articles }: { articles: typeof faq }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const results = filterAnswers(articles, query, category);
  const categories = ['', ...new Set(articles.map(item => item.category))];

  useEffect(() => {
    let frame = 0;
    function followHash() {
      cancelAnimationFrame(frame);
      const id = window.location.hash.slice(1);
      if (!articles.some(item => item.id === id)) {
        setOpen('');
        return;
      }
      setQuery('');
      setCategory('');
      setOpen(id);
      // The requested answer may previously have been filtered out.
      frame = requestAnimationFrame(() => {
        const item = document.getElementById(id);
        item?.scrollIntoView({ block: 'start' });
        item?.querySelector('summary')?.focus({ preventScroll: true });
      });
    }
    followHash();
    window.addEventListener('hashchange', followHash);
    return () => {
      window.removeEventListener('hashchange', followHash);
      cancelAnimationFrame(frame);
    };
  }, [articles]);

  function show(id: string) {
    setOpen(id);
    const url = new URL(window.location.href);
    url.hash = id;
    history.replaceState(history.state, '', url);
  }

  function filter(text: string, topic: string) {
    if (open) show('');
    setQuery(text);
    setCategory(topic);
  }

  return <section aria-label="Search help articles">
    <label className={styles.search}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>
      <input type="search" ref={search} value={query} maxLength={120} autoComplete="off" data-clarity-mask="true"
        aria-label="Search help articles" placeholder="Search BPM, formats, refunds…"
        onChange={event => filter(event.target.value, category)} />
    </label>
    <div className={styles.filters} role="group" aria-label="Filter by category">
      {categories.map(topic => <button key={topic} type="button" aria-pressed={category === topic}
        onClick={() => filter(query, topic)}>{topic || 'All topics'}</button>)}
    </div>
    <p role="status" className={styles.count}>{results.length === 1 ? '1 article' : `${results.length} articles`}</p>
    {!results.length ? <div className="ss-flow">
      <p>No matching answers. Try another word or search all topics.</p>
      <button type="button" className="ss-secondary" onClick={() => { filter('', ''); search.current?.focus(); }}>Clear filters</button>
    </div> : <div className="ss-faq">
      {results.map(({ id, question, answer, link }) =>
        <details key={id} id={id} open={open === id} className={`ss-faq-item ${styles.article}`}>
          <summary onClick={event => { event.preventDefault(); show(open === id ? '' : id); }}>{question}</summary>
          <div className="ss-faq-answer">
            <p>{answer}</p>
            <a href={link.href}>{link.label}</a>
          </div>
        </details>)}
    </div>}
  </section>;
}
