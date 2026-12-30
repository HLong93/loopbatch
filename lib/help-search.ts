type Answer = { id: string; question: string; answer: string; category: string; link: { label: string } };

function words(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/(half|double)[ -]?time/g, '$1 time').match(/[a-z0-9]+/g) ?? [];
}

// One insertion, deletion, substitution or swapped pair. Keep short codes exact.
function closeWord(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

export function filterAnswers<T extends Answer>(articles: T[], query: string, category: string) {
  const terms = words(query);
  return articles.filter(article => {
    if (category && article.category !== category) return false;
    if (!query.trim()) return true;
    const tokens = words(`${article.id} ${article.category} ${article.question} ${article.answer} ${article.link.label}`);
    return terms.length > 0 && terms.every(term => tokens.some(token =>
      token.includes(term) || (term.length >= 4 && closeWord(term, token))));
  });
}
