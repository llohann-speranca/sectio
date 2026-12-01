import { LeonardoErrorCode } from '../errors';
import { PropertyDefinition } from '../properties/property.types';
import { resolveBrowseSort } from './browse-sort';

const title: PropertyDefinition = {
  id: '1',
  workspaceId: 'w',
  key: 'title',
  label: 'Title',
  type: 'text',
  required: false,
  sortOrder: 0,
};

const started: PropertyDefinition = {
  ...title,
  id: '2',
  key: 'actualStartDate',
  label: 'Started',
  type: 'date',
};

function codeOf(err: unknown): string | undefined {
  return (err as { response?: { code?: string } })?.response?.code;
}

describe('resolveBrowseSort', () => {
  it('defaults to updatedAt desc', () => {
    expect(resolveBrowseSort(undefined, [])).toEqual({
      kind: 'column',
      column: 'updatedAt',
      dir: 'desc',
    });
  });

  it('sorts a date property', () => {
    expect(
      resolveBrowseSort({ key: 'actualStartDate', dir: 'asc' }, [started]),
    ).toEqual({
      kind: 'property',
      key: 'actualStartDate',
      cast: 'date',
      dir: 'asc',
    });
  });

  it('refuses a page reference', () => {
    const ref: PropertyDefinition = { ...title, key: 'owner', type: 'ref' };
    expect(() => resolveBrowseSort({ key: 'owner' }, [ref])).toThrow(
      'Only text, date, and bool properties can be sorted',
    );
    try {
      resolveBrowseSort({ key: 'owner' }, [ref]);
    } catch (err) {
      expect(codeOf(err)).toBe(LeonardoErrorCode.FILTER_TYPE_MISMATCH);
    }
  });
});
