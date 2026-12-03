import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The repo is public. A customer export (emails, phones, names) was once
// committed as docs/complete-inpost.csv; tabular files are where such
// exports land, so no tracked one may carry an email address.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

describe('tracked data files', () => {
  it('contain no email addresses', () => {
    const files = execFileSync('git', ['ls-files', '*.csv', '*.tsv'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    const leaking = files.filter((f) => EMAIL.test(readFileSync(f, 'utf8')));
    expect(leaking).toEqual([]);
  });
});
