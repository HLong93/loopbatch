"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LocaleSwitchLink } from "@/lib/site-config";
import "./language-switcher.css";

const labels = {
  en: ["Language", "Close", "Would you prefer this page in English?", "Switch to English"],
  es: ["Idioma", "Cerrar", "¿Prefieres ver esta página en español?", "Cambiar a español"],
  de: ["Sprache", "Schließen", "Möchtest du diese Seite auf Deutsch lesen?", "Zu Deutsch wechseln"],
  fr: ["Langue", "Fermer", "Préférez-vous cette page en français ?", "Passer en français"],
  ja: ["言語", "閉じる", "このページを日本語で表示しますか？", "日本語に切り替える"],
  pt: ["Idioma", "Fechar", "Prefere ver esta página em português?", "Mudar para português"],
} as const;

type Props = { links: LocaleSwitchLink[] };

// No functional storage consent on this site: dismiss for this document only.
// The URL and the rendered links never depend on visitor preferences.
export function LocaleHint({ links }: Props) {
  const [preferred, setPreferred] = useState("");
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    const refresh = () => setPreferred(navigator.language.toLowerCase().split("-")[0]);
    refresh();
    window.addEventListener("languagechange", refresh);
    return () => window.removeEventListener("languagechange", refresh);
  }, []);
  const target = links.find(({ code, current }) => !current && code === preferred);
  if (closed || !target || !Object.hasOwn(labels, target.code)) return null;
  const [, close, question, action] = labels[target.code as keyof typeof labels];
  return (
    <aside className="locale-hint" lang={target.code} aria-label={question}>
      <div>
        <span>{question}</span>
        <a href={target.href} hrefLang={target.code}>{action}</a>
        <button type="button" aria-label={close} onClick={() => {
          setClosed(true);
          document.getElementById("site-home")?.focus({ preventScroll: true });
        }}>×</button>
      </div>
    </aside>
  );
}

export function LanguageSwitcher({ links }: Props) {
  const [mobile, setMobile] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
    const narrow = window.matchMedia("(max-width: 39.999rem)");
    const sync = () => {
      if (!narrow.matches) dialog.current?.close();
      setMobile(narrow.matches);
    };
    sync();
    narrow.addEventListener("change", sync);
    return () => narrow.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    function outside(event: Event) {
      const menu = disclosure.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);

  const current = links.find(link => link.current);
  if (!current || links.length < 2 || !Object.hasOwn(labels, current.code)) return null;
  const [title, close] = labels[current.code as keyof typeof labels];
  const trigger = <>{title}: {current.label} <span aria-hidden="true">⌄</span></>;
  const choices = (
    <ul>
      {links.map(({ code, label, href, current }) => (
        <li key={code}>
          <a href={href} lang={code} hrefLang={code} aria-current={current ? "page" : undefined}>
            {label}{current && <span aria-hidden="true">✓</span>}
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <nav className="language-switcher" aria-label={title}>
      {mobile ? <>
        <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{trigger}</button>
        <dialog ref={dialog} aria-labelledby={titleId} onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
          <div>
            <div className="language-heading">
              <strong id={titleId}>{title}</strong>
              <button type="button" aria-label={close} onClick={() => dialog.current?.close()}>×</button>
            </div>
            {choices}
          </div>
        </dialog>
      </> : (
        <details ref={disclosure} onKeyDown={event => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary>{trigger}</summary>
          {choices}
        </details>
      )}
    </nav>
  );
}
