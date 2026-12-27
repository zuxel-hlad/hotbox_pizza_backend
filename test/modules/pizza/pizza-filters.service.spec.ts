import { PagedPizzaRequestDto } from '@modules/pizza/dto/paged-pizza.dto';
import { PizzaFiltersService } from '@modules/pizza/pizza-filters.service';
import { SortEnum } from '@modules/pizza/pizza.constants';
import { createQueryBuilderMock, QueryBuilderMock } from '@test/helpers/query-builder.mock';
import { DataSource } from 'typeorm';

describe('PizzaFiltersService', () => {
  let queryBuilder: QueryBuilderMock;
  let pizzaFiltersService: PizzaFiltersService;

  const getFilteredData = (query: Partial<PagedPizzaRequestDto>) =>
    pizzaFiltersService.getFilteredData({ page: 1, pageSize: 10, ...query });

  const getSearchParameter = (): string => {
    const [, parameters] = queryBuilder.where.mock.calls[0] as [string, { search: string }];

    return parameters.search;
  };

  beforeEach(() => {
    queryBuilder = createQueryBuilderMock([{ id: 1 }], 12);
    const dataSource = { getRepository: () => ({ createQueryBuilder: () => queryBuilder }) };
    pizzaFiltersService = new PizzaFiltersService(dataSource as unknown as DataSource);
  });

  it.each([
    [undefined, '%%'],
    ['  Маргарита  Пепероні ', '%Маргарита%Пепероні%'],
  ])('normalizes the search query %p', async (searchQuery, search) => {
    await getFilteredData({ searchQuery });

    expect(getSearchParameter()).toBe(search);
  });

  it.each([
    [{}, []],
    [{ priceMin: 100 }, [['pizza.price >= :priceMin', { priceMin: 100 }]]],
    [{ priceMax: 300 }, [['pizza.price <= :priceMax', { priceMax: 300 }]]],
    [
      { priceMin: 100, priceMax: 300 },
      [
        ['pizza.price >= :priceMin', { priceMin: 100 }],
        ['pizza.price <= :priceMax', { priceMax: 300 }],
      ],
    ],
  ])('filters by the given price bounds %j', async (query, conditions) => {
    await getFilteredData(query);

    expect(queryBuilder.andWhere.mock.calls).toEqual(conditions);
  });

  it('sorts by the requested columns', async () => {
    await getFilteredData({ price: SortEnum.ASC, calories: SortEnum.DESC, favoritesCount: SortEnum.ASC });

    expect(queryBuilder.orderBy).toHaveBeenCalledWith({
      'pizza.price': 'ASC',
      'pizza.calories': 'DESC',
      'pizza.favoritesCount': 'ASC',
      'pizza.id': 'DESC',
    });
  });

  it('uses the id only to break ties', async () => {
    await getFilteredData({ price: SortEnum.ASC });

    const [sortOptions] = queryBuilder.orderBy.mock.calls[0] as [Record<string, SortEnum>];

    expect(Object.keys(sortOptions)).toEqual(['pizza.price', 'pizza.id']);
  });

  it('shows the newest pizzas first by default', async () => {
    await getFilteredData({});

    expect(queryBuilder.orderBy).toHaveBeenCalledWith({ 'pizza.id': 'DESC' });
  });

  it('pages the result', async () => {
    const result = await getFilteredData({ page: 2, pageSize: 5 });

    expect(queryBuilder.skip).toHaveBeenCalledWith(5);
    expect(queryBuilder.take).toHaveBeenCalledWith(5);
    expect(result).toEqual({
      totalPages: 3,
      totalElements: 12,
      pageSize: 5,
      pageNumber: 2,
      nextPage: true,
      prevPage: true,
      content: [{ id: 1 }],
    });
  });
});
