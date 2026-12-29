"use client";

import { useEffect, useRef } from "react";
import type { LocaleSwitchLink } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import "./language-bar.css";

const preference = "loopbatch.languages.closed";

export function LanguageBar({ links }: { links: LocaleSwitchLink[] }) {
  const bar = useRef<HTMLDetailsElement>(null);
  const { languages: title, hideLanguages: close } = uiStringsFor(links.find(link => link.current)?.code ?? "en");

  // Native disclosure and real links also work without JS. Remember only
  // dismissal, never a visitor's language or an automatic destination.
  useEffect(() => {
    const node = bar.current;
    if (!node) return;
    try {
      if (localStorage.getItem(preference) === "1") node.open = false;
    } catch { /* Storage is optional. */ }
    function remember() {
      try {
        if (node?.open) localStorage.removeItem(preference);
        else localStorage.setItem(preference, "1");
      } catch { /* The disclosure still works for this page. */ }
    }
    node.addEventListener("toggle", remember);
    return () => node.removeEventListener("toggle", remember);
  }, []);

  if (!links.length) return null;
  return (
    <details className="language-bar ss-container" open ref={bar}>
      <summary>
        <span className="language-show">{title} ▾</span>
        <span className="language-hide"><span className="sr-only">{close}</span><span aria-hidden="true">×</span></span>
      </summary>
      <nav aria-label={title}>
        {links.map(({ code, label, href, current }) => (
          <a key={code} href={href} hrefLang={code} lang={code} aria-current={current ? "page" : undefined}>{label}</a>
        ))}
      </nav>
    </details>
  );
}
