import { BadRequestException } from '@nestjs/common';
import { buildPropertyFilterExpressions } from './property-filter.builder';
import { PropertyDefinition } from './property.types';

const defs: PropertyDefinition[] = [
  {
    id: '1',
    workspaceId: 'w',
    key: 'kind',
    label: 'Kind',
    type: 'text',
    required: false,
    sortOrder: 0,
    options: ['page', 'decision', 'log'],
  },
  {
    id: '2',
    workspaceId: 'w',
    key: 'tags',
    label: 'Tags',
    type: 'text[]',
    required: false,
    sortOrder: 1,
  },
  {
    id: '3',
    workspaceId: 'w',
    key: 'date',
    label: 'Date',
    type: 'date',
    required: false,
    sortOrder: 2,
  },
  {
    id: '4',
    workspaceId: 'w',
    key: 'flag',
    label: 'Flag',
    type: 'bool',
    required: false,
    sortOrder: 3,
  },
];

describe('buildPropertyFilterExpressions', () => {
  it('returns empty for no filters', () => {
    expect(buildPropertyFilterExpressions(undefined, defs)).toEqual([]);
    expect(buildPropertyFilterExpressions([], defs)).toEqual([]);
  });

  it('builds eq for text', () => {
    const exprs = buildPropertyFilterExpressions(
      [{ key: 'kind', op: 'eq', value: 'decision' }],
      defs,
    );
    expect(exprs).toHaveLength(1);
  });

  it('rejects undeclared key', () => {
    expect(() =>
      buildPropertyFilterExpressions(
        [{ key: 'nope', op: 'eq', value: 'x' }],
        defs,
      ),
    ).toThrow(BadRequestException);
  });

  it('rejects contains on text', () => {
    expect(() =>
      buildPropertyFilterExpressions(
        [{ key: 'kind', op: 'contains', value: 'x' }],
        defs,
      ),
    ).toThrow(BadRequestException);
  });

  it('allows contains on text[]', () => {
    const exprs = buildPropertyFilterExpressions(
      [{ key: 'tags', op: 'contains', value: 'a' }],
      defs,
    );
    expect(exprs).toHaveLength(1);
  });

  it('rejects bad between date', () => {
    expect(() =>
      buildPropertyFilterExpressions(
        [{ key: 'date', op: 'between', value: { from: 'not-a-date' } }],
        defs,
      ),
    ).toThrow(BadRequestException);
  });

  it('builds between with from+to', () => {
    const exprs = buildPropertyFilterExpressions(
      [
        {
          key: 'date',
          op: 'between',
          value: { from: '2026-01-01', to: '2026-12-31' },
        },
      ],
      defs,
    );
    expect(exprs).toHaveLength(1);
  });

  it('builds exists/missing on a stored property and refuses them on kind', () => {
    expect(
      buildPropertyFilterExpressions([{ key: 'tags', op: 'exists' }], defs),
    ).toHaveLength(1);
    expect(
      buildPropertyFilterExpressions([{ key: 'tags', op: 'missing' }], defs),
    ).toHaveLength(1);
    expect(() =>
      buildPropertyFilterExpressions([{ key: 'kind', op: 'exists' }], defs),
    ).toThrow(BadRequestException);
  });

  it('builds bool eq', () => {
    expect(
      buildPropertyFilterExpressions(
        [{ key: 'flag', op: 'eq', value: true }],
        defs,
      ),
    ).toHaveLength(1);
  });

  it('keeps a list as separate AND clauses and folds any/not into one', () => {
    expect(
      buildPropertyFilterExpressions(
        [
          { key: 'tags', op: 'contains', value: 'a' },
          { key: 'flag', op: 'eq', value: true },
        ],
        defs,
      ),
    ).toHaveLength(2);
    expect(
      buildPropertyFilterExpressions(
        [
          {
            any: [
              { key: 'tags', op: 'contains', value: 'a' },
              { key: 'flag', op: 'eq', value: true },
            ],
          },
        ],
        defs,
      ),
    ).toHaveLength(1);
    expect(
      buildPropertyFilterExpressions(
        [{ not: [{ key: 'flag', op: 'eq', value: false }] }],
        defs,
      ),
    ).toHaveLength(1);
  });

  it('rejects an empty group', () => {
    expect(() => buildPropertyFilterExpressions([{ any: [] }], defs)).toThrow(
      BadRequestException,
    );
    expect(() => buildPropertyFilterExpressions([{ not: [] }], defs)).toThrow(
      BadRequestException,
    );
  });
});
