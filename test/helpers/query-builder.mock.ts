export const createQueryBuilderMock = <T>(entities: T[] = [], count = entities.length) => {
  const builder = {
    select: jest.fn(),
    where: jest.fn(),
    orWhere: jest.fn(),
    andWhere: jest.fn(),
    clone: jest.fn(),
    skip: jest.fn(),
    take: jest.fn(),
    orderBy: jest.fn(),
    getCount: jest.fn().mockResolvedValue(count),
    getMany: jest.fn().mockResolvedValue(entities),
    getManyAndCount: jest.fn().mockResolvedValue([entities, count]),
  };

  for (const method of ['select', 'where', 'orWhere', 'andWhere', 'clone', 'skip', 'take', 'orderBy'] as const) {
    builder[method].mockReturnValue(builder);
  }

  return builder;
};

export type QueryBuilderMock = ReturnType<typeof createQueryBuilderMock>;
