import { RepositoryMock } from '@test/helpers/repository.mock';

export const createTransactionManagerMock = () => {
  const relation = { add: jest.fn(), remove: jest.fn() };

  return {
    exists: jest.fn(),
    existsBy: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(<T>(entity: T) => Promise.resolve(entity)),
    createQueryBuilder: jest.fn(() => ({ relation: () => ({ of: () => relation }) })),
    relation,
  };
};

export type TransactionManagerMock = ReturnType<typeof createTransactionManagerMock>;

export const mockTransaction = (
  repository: RepositoryMock,
  getRepository: (entity: unknown) => RepositoryMock,
): TransactionManagerMock => {
  const transactionManager = createTransactionManagerMock();
  transactionManager.findOne.mockImplementation((entity: unknown, options: unknown): unknown =>
    getRepository(entity).findOne(options),
  );
  repository.manager.transaction.mockImplementation((callback: (manager: TransactionManagerMock) => Promise<unknown>) =>
    callback(transactionManager),
  );

  return transactionManager;
};
