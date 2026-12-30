import assert from 'node:assert/strict';
import { test } from 'node:test';
import { absoluteSiteUrl, hreflangAlternates, languageSwitcherLinks, resolveRoute, siteConfig, siteOrigin } from '../lib/site-config.ts';
import worker from '../worker.mjs';

const homes = { en: '/', es: '/es/', de: '/de/', fr: '/fr/', ja: '/ja/', pt: '/pt/' };
const cluster = Object.entries({ ...homes, 'x-default': '/' })
  .map(([hrefLang, path]) => ({ hrefLang, href: siteOrigin() + path }));

for (const [language, path] of Object.entries(homes)) {
  test(`${path} is self-canonical and links to the full reciprocal home cluster`, () => {
    const { route, locale } = resolveRoute(path);
    assert.equal(locale?.code ?? siteConfig.language, language);
    assert.equal(route.index, true);
    assert.equal(absoluteSiteUrl(route.canonical), siteOrigin() + path);
    assert.deepEqual(hreflangAlternates(path), cluster);
    const choices = languageSwitcherLinks(path);
    assert.deepEqual(choices.map(({ code, href }) => [code, href]), Object.entries(homes));
    assert.deepEqual(choices.map(link => link.label), ['English', 'Español', 'Deutsch', 'Français', '日本語', 'Português']);
    assert.deepEqual(choices.filter(link => link.current).map(link => link.code), [language]);
  });
}

test('English tools and legal pages keep their original routes without a home fallback', () => {
  for (const route of siteConfig.routes.filter(r => r.path !== '/')) {
    assert.equal(resolveRoute(route.path).route, route);
    assert.deepEqual(hreflangAlternates(route.path), []);
    assert.deepEqual(languageSwitcherLinks(route.path), []);
  }
});

test('unsupported languages, case variants and untranslated slugs are not routes', () => {
  for (const path of ['/en/', '/ES/', '/FR/', '/it/', '/ko/', '/es/batch/', '/de/pricing/', '/fr/batch/', '/ja/pricing/', '/pt/batch/', '/es/de/', '/de/missing/']) {
    assert.equal(resolveRoute(path), null, path);
    assert.deepEqual(hreflangAlternates(path), []);
    assert.deepEqual(languageSwitcherLinks(path), []);
  }
});

test('a noindex translation drops out on all sides', t => {
  const translation = siteConfig.locales.find(l => l.code === 'es').routes[0];
  const original = translation.index;
  t.after(() => { translation.index = original; });
  translation.index = false;
  assert.deepEqual(hreflangAlternates('/es/'), []);
  for (const path of ['/', '/de/', '/fr/', '/ja/', '/pt/']) {
    assert.deepEqual(hreflangAlternates(path), cluster.filter(link => link.hrefLang !== 'es'));
    assert.deepEqual(languageSwitcherLinks(path).map(link => link.code), ['en', 'de', 'fr', 'ja', 'pt']);
  }
});

test('noindex on the primary removes the cluster without hiding the translated routes', t => {
  const primary = resolveRoute('/').route;
  const original = primary.index;
  t.after(() => { primary.index = original; });
  primary.index = false;
  for (const [code, path] of Object.entries(homes)) {
    assert.equal(resolveRoute(path).locale?.code ?? siteConfig.language, code);
    assert.deepEqual(hreflangAlternates(path), []);
    assert.deepEqual(languageSwitcherLinks(path), []);
  }
});

test('asset aliases cannot redirect to translated homes; English slash redirects survive', async () => {
  const origin = 'https://audiobpmcalculator.com';
  const env = {
    NEXT_PUBLIC_SITE_URL: origin, SHIPSITE_ENVIRONMENT: 'production',
    ASSETS: { fetch: async request => {
      const path = new URL(request.url ?? request).pathname;
      if (path === '/404/') return new Response('Not found');
      return Response.redirect(origin + path.replace(/(\/index\.html)?$/, '/'), 307);
    } },
  };
  for (const path of ['/es', '/de/index.html', '/fr', '/ja/index.html', '/pt', '/batch']) {
    const response = await worker.fetch(new Request(origin + path, { headers: { 'Accept-Language': 'es-MX' } }), env);
    assert.equal(response.status, path === '/batch' ? 308 : 404);
    assert.equal(response.headers.get('Location'), path === '/batch' ? origin + '/batch/' : null);
  }
});
