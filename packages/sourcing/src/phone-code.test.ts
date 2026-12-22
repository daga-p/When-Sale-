import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// This check lives here because it reads files, and only this package has Node's types.

/** Parts of Intl that Node and browsers have and the iPhone engine (Hermes) does not. */
const MISSING_ON_IPHONE = /\bIntl\.(PluralRules|RelativeTimeFormat|ListFormat|DisplayNames|Segmenter|Locale|DurationFormat)\b/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('code that runs on the phone', () => {
  it('uses no Intl feature the iPhone engine lacks', () => {
    const roots = ['../../../app/src', '../../core/src'].map((path) =>
      fileURLToPath(new URL(path, import.meta.url)),
    );
    const files = roots.flatMap(sourceFiles);
    expect(files.length).toBeGreaterThan(20);
    const offenders = files.filter((path) => MISSING_ON_IPHONE.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
