import { UserFiltersService } from '@modules/user/user-filters.service';
import { UserEntity } from '@modules/user/user.entity';
import { createQueryBuilderMock, QueryBuilderMock } from '@test/helpers/query-builder.mock';
import { createRepositoryMock } from '@test/helpers/repository.mock';
import { Repository } from 'typeorm';

describe('UserFiltersService', () => {
  const users = [{ id: 2 }, { id: 1 }];
  let queryBuilder: QueryBuilderMock;
  let filtersService: UserFiltersService;

  beforeEach(() => {
    const userRepository = createRepositoryMock();
    queryBuilder = createQueryBuilderMock(users, 12);
    userRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    filtersService = new UserFiltersService(userRepository as unknown as Repository<UserEntity>);
  });

  it('pages clients and never selects their secrets', async () => {
    const result = await filtersService.getFilteredData({ page: 2, pageSize: 5 });

    expect(queryBuilder.select).toHaveBeenCalledWith(
      expect.not.arrayContaining([expect.stringMatching(/password|tokenVersion/)]),
    );
    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
    expect(queryBuilder.skip).toHaveBeenCalledWith(5);
    expect(queryBuilder.take).toHaveBeenCalledWith(5);
    expect(result).toMatchObject({ content: users, totalElements: 12, totalPages: 3, pageNumber: 2 });
  });

  it('searches by the name, the email and the phone', async () => {
    await filtersService.getFilteredData({ page: 1, pageSize: 10, search: ' jo_ ' });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringMatching(/user.username .* user.email .*user.phone/),
      {
        search: '%jo\\_%',
      },
    );
  });
});
