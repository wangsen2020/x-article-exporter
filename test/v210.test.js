import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOCALES = ['en', 'zh_CN', 'ja', 'es', 'pt_BR', 'id', 'ar'];

test('manifest.json is version 2.10.1 with unchanged permissions', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.10.1');
  assert.deepEqual(manifest.permissions, ['debugger', 'downloads', 'identity', 'storage', 'unlimitedStorage']);
});

test('all 7 locale catalogs highlight free wording within Chrome Web Store limits', () => {
  for (const loc of LOCALES) {
    const raw = fs.readFileSync(path.join(ROOT, '_locales', loc, 'messages.json'), 'utf8');
    const json = JSON.parse(raw);
    const name = json.extName?.message || '';
    const desc = json.extDescription?.message || '';
    assert.ok(name.length > 0 && name.length <= 75, `${loc} extName length ${name.length} out of bounds`);
    assert.ok(desc.length > 0 && desc.length <= 132, `${loc} extDescription length ${desc.length} out of bounds`);
    assert.match(name, /free|免费|無料|gratis|grátis|مجاني|مجانًا/i);
    assert.match(desc, /free|免费|無料|gratis|grátis|مجاني|مجانًا/i);
  }
});

test('popup, extract, and options wire Copy Markdown and Author Filter cleanly', () => {
  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  const popupJs = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  const extractJs = fs.readFileSync(path.join(ROOT, 'extract.js'), 'utf8');
  const optionsHtml = fs.readFileSync(path.join(ROOT, 'options.html'), 'utf8');
  const optionsJs = fs.readFileSync(path.join(ROOT, 'options.js'), 'utf8');

  assert.match(popupHtml, /id="copy_md"/);
  assert.match(popupJs, /\['copy_md',\s*'copy_md'\]/);
  assert.match(extractJs, /\['copy_md',\s*t\('fmtCopyMd'\)\]/);
  assert.match(extractJs, /if\s*\(mode === 'copy_md'\)/);
  assert.match(optionsHtml, /id="authorFilter"/);
  assert.match(optionsJs, /syncAuthorOptions\(\)/);
});
