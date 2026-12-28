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
    const client = await this.saveChanges(new UserEntity(), createClientDto);

    return this.buildUserResponse(client).user as ClientResponseDto;
  }

  async updateClient(clientId: number, updateClientDto: UpdateClientDto): Promise<ClientResponseDto> {
    const { expectedBonuses, ...changes } = updateClientDto;
    const client = await this.findCurrentUser({ id: clientId });

    if (!client) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    if (expectedBonuses !== undefined && expectedBonuses !== client.bonuses) {
      throw new HttpException('Bonuses have been changed', HttpStatus.CONFLICT);
    }

    const updatedClient = await this.saveChanges(client, changes);

    return this.buildUserResponse(updatedClient).user as ClientResponseDto;
  }

  async updateLoggedUser(userId: number, updateUserDto: UpdateUserDto): Promise<UserEntity> {
    const user = await this.findCurrentUser({ id: userId });

    return await this.saveChanges(user, updateUserDto);
  }

  findCurrentUser(where: FindOptionsWhere<UserEntity>): Promise<UserEntity> {
    return this.userRepository.findOne({ where });
  }

  buildUserResponse(account: Account): UserResponseDto {
    delete account.password;
    delete account.tokenVersion;

    return { user: account };
  }

  private async saveChanges(
    user: UserEntity,
    changes: CreateClientDto | UpdateUserDto | UpdateClientDto,
  ): Promise<UserEntity> {
    if (changes.email && changes.email !== user.email) {
      await this.adminService.ensureEmailIsFree(changes.email);
    }

    if (changes.username && changes.username !== user.username) {
      const isUserNameExist = await this.findCurrentUser({ username: changes.username });

      if (isUserNameExist) {
        throw new HttpException('Username has been taken', HttpStatus.UNPROCESSABLE_ENTITY);
      }
    }

    Object.assign(user, changes);
    return await this.userRepository.save(user);
  }
}
