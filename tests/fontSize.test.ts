import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_FONT_SIZE,
  FONT_SIZES,
  FONT_SIZE_STORAGE_KEY,
  applyFontSize,
  getStoredFontSize,
  isFontSize,
  parseFontSize,
  setStoredFontSize,
} from '../src/lib/storage.ts';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

describe('font size tiers & storage', () => {
  it('defines exactly 3 tiers with small as the default', () => {
    assert.deepEqual(FONT_SIZES, ['small', 'medium', 'large']);
    assert.equal(DEFAULT_FONT_SIZE, 'small');
    assert.equal(isFontSize('small'), true);
    assert.equal(isFontSize('medium'), true);
    assert.equal(isFontSize('large'), true);
    assert.equal(isFontSize('xlarge'), false);
    assert.equal(isFontSize(''), false);
    assert.equal(isFontSize(null), false);
  });

  it('defaults to small for first-time users and invalid stored values', () => {
    const empty = createMemoryStorage();
    assert.equal(getStoredFontSize(empty), 'small');

    const invalid = createMemoryStorage({ [FONT_SIZE_STORAGE_KEY]: 'huge' });
    assert.equal(getStoredFontSize(invalid), 'small');
    assert.equal(parseFontSize(null), 'small');
    assert.equal(parseFontSize(undefined), 'small');
    assert.equal(parseFontSize('xl'), 'small');
  });

  it('persists and restores each tier across reloads', () => {
    const storage = createMemoryStorage();

    for (const tier of FONT_SIZES) {
      setStoredFontSize(tier, storage);
      assert.equal(storage.getItem(FONT_SIZE_STORAGE_KEY), tier);
      assert.equal(getStoredFontSize(storage), tier);
    }
  });

  it('handles unavailable or throwing storage safely (e.g. private mode)', () => {
    const brokenStorage = {
      getItem(): string | null {
        throw new Error('SecurityError');
      },
      setItem(): void {
        throw new Error('QuotaExceededError');
      },
    };

    assert.equal(getStoredFontSize(brokenStorage), 'small');
    assert.equal(getStoredFontSize(null), 'small');
    assert.doesNotThrow(() => setStoredFontSize('large', brokenStorage));
    assert.doesNotThrow(() => setStoredFontSize('medium', null));
  });

  it('applies the chosen tier to the root element dataset', () => {
    const fakeRoot = { dataset: {} as DOMStringMap };
    applyFontSize('medium', fakeRoot);
    assert.equal(fakeRoot.dataset.fontSize, 'medium');

    applyFontSize('large', fakeRoot);
    assert.equal(fakeRoot.dataset.fontSize, 'large');

    assert.doesNotThrow(() => applyFontSize('small', null));
  });
});

describe('font size CSS tiers and layout invariants', () => {
  const cssPath = path.resolve(import.meta.dirname, '../src/index.css');
  const css = fs.readFileSync(cssPath, 'utf8');

  it('maps the current body sizes to small and scales medium and large clearly upward', () => {
    assert.match(css, /\.article-body\s*\{[^}]*font-size:\s*var\(--reader-body-size\);/);
    assert.match(css, /\.article-body\s*\{[^}]*line-height:\s*var\(--reader-body-line-height\);/);

    // Default single-column tiers: 1.125rem (small) < 1.3125rem (medium) < 1.5rem (large)
    assert.match(css, /:root\s*\{[^}]*--reader-body-size:\s*1\.125rem;/);
    assert.match(css, /:root\[data-font-size='medium'\]\s*\{[^}]*--reader-body-size:\s*1\.3125rem;/);
    assert.match(css, /:root\[data-font-size='large'\]\s*\{[^}]*--reader-body-size:\s*1\.5rem;/);

    // Narrow & Duo dual-pane tiers: 1.08rem (small) < 1.25rem (medium) < 1.4375rem (large)
    assert.match(css, /@media \(min-width: 820px\), \(min-width: 680px\) and \(horizontal-viewport-segments: 2\)\s*\{\s*:root\s*\{[^}]*--reader-body-size:\s*1\.08rem;/);
    assert.match(css, /--reader-body-size:\s*1\.25rem;/);
    assert.match(css, /--reader-body-size:\s*1\.4375rem;/);
  });

  it('preserves pull-to-refresh and Duo hinge CSS rules', () => {
    assert.match(css, /html\.is-pulling,\s*html\.is-pulling body\s*\{[^}]*overscroll-behavior-y:\s*none;/);
    assert.match(css, /@media \(min-width: 680px\) and \(horizontal-viewport-segments: 2\)/);
    assert.match(css, /env\(viewport-segment-left 1 0, 0px\)/);
    assert.match(css, /env\(viewport-segment-right 0 0, 50vw\)/);
  });
});
