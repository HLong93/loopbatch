"use client";

import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type Tags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src: string; domain: string };
};
type Queue = ((...args: unknown[]) => void) & { q?: IArguments[] };

export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: Tags }).analyticsTags;
    if (!tags) return;
    const { ga4, clarity, gtm, cloudflare, plausible } = tags;
    const w = window as Window & { dataLayer?: unknown[]; gtag?: Queue; clarity?: Queue };

    function load(src: string, prepare: (script: HTMLScriptElement) => void) {
      if (Array.from(document.scripts).some(script => script.src === src)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      prepare(script);
      document.head.appendChild(script);
    }

    if (ga4) load(`https://www.googletagmanager.com/gtag/js?id=${ga4}`, () => {
      w.dataLayer ||= [];
      w.gtag = function () { w.dataLayer!.push(arguments); };
      w.gtag("js", new Date());
      w.gtag("config", ga4);
    });
    if (clarity) load(`https://www.clarity.ms/tag/${clarity}`, () => {
      w.clarity ||= function () { (w.clarity!.q ||= []).push(arguments); };
    });
    if (gtm) load(`https://www.googletagmanager.com/gtm.js?id=${gtm}`, () => {
      w.dataLayer ||= [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    });
    if (cloudflare) load("https://static.cloudflareinsights.com/beacon.min.js", script => {
      script.setAttribute("data-cf-beacon", JSON.stringify({ token: cloudflare }));
    });
    if (plausible?.domain && plausible.src) {
      try {
        if (new URL(plausible.src).protocol !== "https:") return;
      } catch { return; }
      load(plausible.src, script => script.setAttribute("data-domain", plausible.domain));
    }
  }, []);
  return null;
}
