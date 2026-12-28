import { AdminService } from '@modules/admin/admin.service';
import { Account } from '@modules/auth/types/account.type';
import { CreateClientDto } from '@modules/user/dto/create-client.dto';
import { PagedUsersRequestDto, PagedUsersResponseDto } from '@modules/user/dto/paged-users.dto';
import { UpdateClientDto } from '@modules/user/dto/update-client.dto';
import { UpdateUserDto } from '@modules/user/dto/update-user.dto';
import { ClientResponseDto, UserResponseDto } from '@modules/user/dto/user-response.dto';
import { UserFiltersService } from '@modules/user/user-filters.service';
import { UserEntity } from '@modules/user/user.entity';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(UserEntity) private readonly userRepository: Repository<UserEntity>,
    private readonly adminService: AdminService,
    private readonly userFilters: UserFiltersService,
  ) {}

  async findAll(query: PagedUsersRequestDto): Promise<PagedUsersResponseDto> {
    return await this.userFilters.getFilteredData(query);
  }

  async createClient(createClientDto: CreateClientDto): Promise<ClientResponseDto> {
    const newClient = new UserEntity();

    await this.ensureLoginIsFree(newClient, createClientDto);

    const client = await this.userRepository.save(Object.assign(newClient, createClientDto));

    return this.buildUserResponse(client).user as ClientResponseDto;
  }

  async updateClient(clientId: number, updateClientDto: UpdateClientDto): Promise<ClientResponseDto> {
    const { expectedBonuses, ...changes } = updateClientDto;
    const client = await this.findCurrentUser({ id: clientId });

    if (!client) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    await this.ensureLoginIsFree(client, changes);

    const updatedClient = await this.saveChanges(clientId, changes, expectedBonuses);

    return this.buildUserResponse(updatedClient).user as ClientResponseDto;
  }

  async updateLoggedUser(userId: number, updateUserDto: UpdateUserDto): Promise<UserEntity> {
    const user = await this.findCurrentUser({ id: userId });

    await this.ensureLoginIsFree(user, updateUserDto);

    return await this.saveChanges(userId, updateUserDto);
  }

  findCurrentUser(where: FindOptionsWhere<UserEntity>): Promise<UserEntity> {
    return this.userRepository.findOne({ where });
  }

  buildUserResponse(account: Account): UserResponseDto {
    delete account.password;
    delete account.tokenVersion;

    return { user: account };
  }

  private async ensureLoginIsFree(
    user: UserEntity,
    changes: CreateClientDto | UpdateUserDto | UpdateClientDto,
  ): Promise<void> {
    if (changes.email && changes.email !== user.email) {
      await this.adminService.ensureEmailIsFree(changes.email);
    }

    if (changes.username && changes.username !== user.username) {
      const isUserNameExist = await this.findCurrentUser({ username: changes.username });

      if (isUserNameExist) {
        throw new HttpException('Username has been taken', HttpStatus.UNPROCESSABLE_ENTITY);
      }
    }
  }

  private async saveChanges(
    userId: number,
    changes: UpdateUserDto | UpdateClientDto,
    expectedBonuses?: number,
  ): Promise<UserEntity> {
    return await this.userRepository.manager.transaction(async (manager) => {
      const user = await manager.findOne(UserEntity, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });

      if (expectedBonuses !== undefined && expectedBonuses !== user.bonuses) {
        throw new HttpException('Bonuses have been changed', HttpStatus.CONFLICT);
      }

      return await manager.save(Object.assign(user, changes));
    });
  }
}
