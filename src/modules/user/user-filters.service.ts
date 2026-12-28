import { toLikePattern } from '@common/helpers/like-pattern.helper';
import { toPagedData } from '@common/helpers/paged.helper';
import { PagedUsersRequestDto, PagedUsersResponseDto } from '@modules/user/dto/paged-users.dto';
import { UserEntity } from '@modules/user/user.entity';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Injectable()
export class UserFiltersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async getFilteredData({ page, pageSize, search }: PagedUsersRequestDto): Promise<PagedUsersResponseDto> {
    const baseQuery = this.userRepository
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.email',
        'user.username',
        'user.birthDate',
        'user.bonuses',
        'user.image',
        'user.phone',
        'user.role',
      ]);

    if (search) {
      baseQuery.andWhere(
        "(user.username ILIKE :search OR user.email ILIKE :search OR regexp_replace(user.phone, '[^0-9+]', '', 'g') ILIKE :search)",
        { search: toLikePattern(search) },
      );
    }

    const [content, totalElements] = await baseQuery
      .orderBy('user.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return toPagedData(content, totalElements, page, pageSize);
  }
}
