"use client";

import type { PageCta } from "@/lib/content";
import { count } from "@/lib/free-events";

export function ProducerActions({ ctas }: { ctas: PageCta[] }) {
  return (
    <div className="producer-actions">
      {ctas.map(({ label, href, primary }) => (
        <a key={href} href={href} hrefLang="en" className={primary ? "ss-primary" : "ss-secondary"}
          onClick={event => {
            if (event.isTrusted && !event.defaultPrevented) {
              count(href === "/batch/" ? "batch_open" : "analyzer_open", "locale_home");
            }
          }}>
          {label}
        </a>
      ))}
    </div>
  );
}
