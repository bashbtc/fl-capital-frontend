import { describe, expect, it } from 'vitest';
import {
  getPaginationItems,
  readDirectoryQuery,
  writeDirectoryQuery,
} from './directory-state';

describe('directory URL state', () => {
  it('round-trips page, filters, sorting, and search', () => {
    const params = new URLSearchParams(
      'q=%D0%90%D0%BD%D0%BD%D0%B0&role=user&status=locked&sort=lastSignIn&dir=desc&page=73',
    );
    const query = readDirectoryQuery(params);
    expect(query).toMatchObject({
      search: 'Анна',
      role: 'user',
      status: 'locked',
      sort: 'lastSignIn',
      direction: 'desc',
      page: 73,
    });
    expect(readDirectoryQuery(writeDirectoryQuery(query))).toEqual(query);
  });

  it('falls back from invalid URL values', () => {
    expect(
      readDirectoryQuery(
        new URLSearchParams(
          'role=owner&status=disabled&sort=nope&dir=down&page=-5',
        ),
      ),
    ).toMatchObject({
      role: 'all',
      status: 'all',
      sort: 'name',
      direction: 'asc',
      page: 1,
    });
  });
});

describe('smart pagination', () => {
  it('shows a five-page desktop window with boundaries', () => {
    expect(getPaginationItems(1, 100, 5)).toEqual([
      1,
      2,
      3,
      4,
      5,
      'ellipsis',
      100,
    ]);
    expect(getPaginationItems(50, 100, 5)).toEqual([
      1,
      'ellipsis',
      48,
      49,
      50,
      51,
      52,
      'ellipsis',
      100,
    ]);
    expect(getPaginationItems(100, 100, 5)).toEqual([
      1,
      'ellipsis',
      96,
      97,
      98,
      99,
      100,
    ]);
  });

  it('uses a narrower mobile window and omits needless ellipses', () => {
    expect(getPaginationItems(1, 100, 3)).toEqual([1, 2, 3, 'ellipsis', 100]);
    expect(getPaginationItems(50, 100, 3)).toEqual([
      1,
      'ellipsis',
      49,
      50,
      51,
      'ellipsis',
      100,
    ]);
    expect(getPaginationItems(3, 4, 3)).toEqual([1, 2, 3, 4]);
    expect(getPaginationItems(4, 7, 3)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('clamps out-of-range pages and handles one page', () => {
    expect(getPaginationItems(999, 2, 5)).toEqual([1, 2]);
    expect(getPaginationItems(1, 1, 5)).toEqual([1]);
  });
});
