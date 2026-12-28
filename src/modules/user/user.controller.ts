import { Admin } from '@common/decorators/admin.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { User } from '@common/decorators/user.decorator';
import { toApiSchema } from '@common/helpers/api-schema.helper';
import { Role } from '@common/types/role.enum';
import { AuthGuard } from '@core/guards/auth.guard';
import { AdminEntity } from '@modules/admin/admin.entity';
import { AuthService } from '@modules/auth/auth.service';
import type { AuthResponse } from '@modules/auth/types/auth-response.interface';
import { tokenResponseSchema } from '@modules/token/dto/token-response.dto';
import { type CreateClientDto, createClientSchema } from '@modules/user/dto/create-client.dto';
import {
  type PagedUsersRequestDto,
  pagedUsersRequestSchema,
  type PagedUsersResponseDto,
  pagedUsersResponseSchema,
} from '@modules/user/dto/paged-users.dto';
import { type UpdateClientDto, updateClientSchema } from '@modules/user/dto/update-client.dto';
import { type UpdateUserDto, updateUserSchema } from '@modules/user/dto/update-user.dto';
import {
  type ClientResponseDto,
  clientResponseSchema,
  type UserResponseDto,
  userResponseSchema,
} from '@modules/user/dto/user-response.dto';
import { UserEntity } from '@modules/user/user.entity';
import { UserService } from '@modules/user/user.service';
import { Body, Controller, Get, HttpStatus, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

@ApiTags('User Resource')
@ApiSecurity('Token')
@UseGuards(AuthGuard)
@Controller('user')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly authService: AuthService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Get logged user' })
  @ApiResponse({ status: HttpStatus.OK, standardSchema: userResponseSchema })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Not authorized' })
  getLoggedUser(@User() user: UserEntity, @Admin() admin: AdminEntity): UserResponseDto {
    return this.userService.buildUserResponse(admin ?? user);
  }

  @Get('list')
  @Roles([Role.ADMIN])
  @ApiOperation({ summary: 'Get clients paged (admin only)' })
  @ApiResponse({ status: HttpStatus.OK, standardSchema: pagedUsersResponseSchema })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Not authorized' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Forbidden' })
  async findAll(
    @Query({ schema: pagedUsersRequestSchema }) query: PagedUsersRequestDto,
  ): Promise<PagedUsersResponseDto> {
    return await this.userService.findAll(query);
  }

  @Post('create')
  @Roles([Role.ADMIN])
  @ApiOperation({ summary: 'Create client (admin only)' })
  @ApiResponse({ status: HttpStatus.CREATED, standardSchema: clientResponseSchema })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Invalid request body' })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Not authorized' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Forbidden' })
  @ApiResponse({ status: HttpStatus.UNPROCESSABLE_ENTITY, description: 'Email or username has been taken' })
  async createClient(
    @Body({ schema: createClientSchema }) createClientDto: CreateClientDto,
  ): Promise<ClientResponseDto> {
    return await this.userService.createClient(createClientDto);
  }

  @Put('update/:id')
  @Roles([Role.ADMIN])
  @ApiOperation({ summary: 'Update client (admin only)' })
  @ApiResponse({ status: HttpStatus.OK, standardSchema: clientResponseSchema })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Not authorized' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Forbidden' })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found' })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Bonuses differ from expectedBonuses' })
  @ApiResponse({ status: HttpStatus.UNPROCESSABLE_ENTITY, description: 'Email or username has been taken' })
  async updateClient(
    @Param('id', ParseIntPipe) clientId: number,
    @Body({ schema: updateClientSchema }) updateClientDto: UpdateClientDto,
  ): Promise<ClientResponseDto> {
    return await this.userService.updateClient(clientId, updateClientDto);
  }

  @Put('update')
  @Roles([Role.CLIENT])
  @ApiBody({ schema: toApiSchema(z.object({ user: updateUserSchema })) })
  @ApiOperation({ summary: 'Update logged user' })
  @ApiResponse({ status: HttpStatus.OK, standardSchema: tokenResponseSchema })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Not authorized' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Forbidden' })
  @ApiResponse({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    description: 'Validation errors',
    schema: {
      example: {
        statusCode: 422,
        message: ['Email has been taken', 'Username has been taken'],
        error: 'Unprocessable Entity',
      },
    },
  })
  async updateLoggedUser(
    @User('id') userId: number,
    @Body('user', { schema: updateUserSchema }) updateUserDto: UpdateUserDto,
  ): Promise<AuthResponse> {
    const updatedUser = await this.userService.updateLoggedUser(userId, updateUserDto);

    return this.authService.buildAuthResponse(updatedUser);
  }
}
