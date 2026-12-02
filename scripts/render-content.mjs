// Render both static language pages from the shared markup in index.html.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const source = fs.readFileSync(new URL('index.html', root), 'utf8');
const context = { window: {} };
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

for (const lang of ['en', 'he']) {
  vm.runInNewContext(fs.readFileSync(new URL(`assets/i18n/${lang}.js`, root), 'utf8'), context);
  const strings = context.window.SYNA_TRANSLATIONS[lang];
  const value = key => {
    const result = key.split('.').reduce((obj, part) => obj?.[part], strings);
    if (typeof result !== 'string') throw new Error(`Missing ${lang} key: ${key}`);
    return result;
  };

  let html = source.replace(/<([a-z][\w-]*)\b([^>]*\bdata-i18n(?:-html)?="([^"]+)"[^>]*)>[\s\S]*?<\/\1>/g, (match, tag, attrs, key) => {
    const content = attrs.includes('data-i18n-html=') ? value(key) : escape(value(key));
    return `<${tag}${attrs}>${content}</${tag}>`;
  });
  html = html.replace(/<([a-z][\w-]*)\b([^>]*\bdata-i18n-attr="([^"]+)"[^>]*)>/g, (match, tag, attrs, bindings) => {
    for (const binding of bindings.split(',')) {
      const [attr, key] = binding.split(':');
      const pattern = new RegExp(`\\s${attr}="[^"]*"`, 'g');
      attrs = attrs.replace(pattern, '') + ` ${attr}="${escape(value(key))}"`;
    }
    return `<${tag}${attrs}>`;
  });
  html = html.replace(/(src|href)="(assets\/(?:css|js)\/[^"?]+)(?:\?v=[^"]*)?"/g, (_, attr, asset) => {
    const digest = createHash('sha256').update(fs.readFileSync(new URL(asset, root))).digest('hex').slice(0, 10);
    return `${attr}="${asset}?v=${digest}"`;
  });

  if (lang === 'he') {
    html = html.replace('<html lang="en" dir="ltr">', '<html lang="he" dir="rtl">');
    html = html.replace('rel="canonical" href="https://synarobotics.com/"', 'rel="canonical" href="https://synarobotics.com/he/"');
    html = html.replace(/(src|href)="assets\//g, '$1="../assets/');
    html = html.replace(/<a class="lang-btn[^"]*"[^>]+hreflang="(en|he)"[^>]*>/g, (_, target) => {
      const active = target === lang;
      const href = active ? './' : '../';
      const key = active ? 'heShort' : 'enShort';
      return `<a class="lang-btn${active ? ' is-active' : ''}" href="${href}" lang="${target}" hreflang="${target}"${active ? ' aria-current="page"' : ''} data-i18n="language.${key}">`;
    });
  }

  const output = new URL(lang === 'he' ? 'he/index.html' : 'index.html', root);
  if (process.argv.includes('--check')) {
    assert.equal(fs.readFileSync(output, 'utf8'), html, `Regenerate ${lang} HTML with node scripts/render-content.mjs`);
  } else {
    fs.mkdirSync(new URL('./', output), { recursive: true });
    fs.writeFileSync(output, html);
  }
}
