import { SavedQueryService } from './saved-query.service';

describe('SavedQueryService.query', () => {
  it('asks search for the same filters an unsaved query would use', async () => {
    const search = {
      searchPage: jest.fn().mockResolvedValue({
        items: [{ id: 'p1', title: 'Hub' }],
      }),
    };
    const properties = {
      listDefinitions: jest.fn().mockResolvedValue([]),
    };
    const svc = new SavedQueryService(
      {} as any,
      search as any,
      properties as any,
    );
    const filters = [{ key: 'kind', op: 'eq' as const, value: 'page' }];
    const out = await svc.query({ id: 'user' } as any, { id: 'ws' } as any, {
      filters,
      sort: { key: 'title', dir: 'asc' },
      limit: 10,
    });
    expect(search.searchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        query: '',
        filters,
        sort: { key: 'title', dir: 'asc' },
        limit: 10,
      }),
      { userId: 'user', workspaceId: 'ws' },
    );
    expect(out.items).toEqual([{ id: 'p1', title: 'Hub' }]);
  });
});
