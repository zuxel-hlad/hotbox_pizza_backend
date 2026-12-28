import { Roles } from '@common/decorators/roles.decorator';
import { User } from '@common/decorators/user.decorator';
import { Role } from '@common/types/role.enum';
import { AuthGuard } from '@core/guards/auth.guard';
import {
  type CreatePizzaDtoRequest,
  createPizzaResponseSchema,
  createPizzaSchema,
} from '@modules/pizza/dto/create-pizza.dto';
import {
  type PagedPizzaRequestDto,
  pagedPizzaRequestSchema,
  pagedPizzaResponseSchema,
  pizzaResponseSchema,
} from '@modules/pizza/dto/paged-pizza.dto';
import { type UpdatePizzaDtoRequest, updatePizzaSchema } from '@modules/pizza/dto/update-pizza.dto';
import { PizzaEntity } from '@modules/pizza/pizza.entity';
import { PizzaService } from '@modules/pizza/pizza.service';
import { PagedPizzaResponse } from '@modules/pizza/types/paged-pizza-response.interface';
import { PizzaResponse } from '@modules/pizza/types/pizza-response.interface';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { DeleteResult } from 'typeorm';
import { z } from 'zod';

@ApiTags('Pizza resource')
@Controller('pizza')
export class PizzaController {
  constructor(private readonly pizzaService: PizzaService) {}

  @Get('favorite')
  @UseGuards(AuthGuard)
  @Roles([Role.CLIENT])
  @ApiResponse({ status: HttpStatus.FORBIDDEN, example: { statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden.' } })
  @ApiSecurity('Token')
  @ApiResponse({ status: HttpStatus.OK, standardSchema: z.array(pizzaResponseSchema) })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, example: { statusCode: HttpStatus.NOT_FOUND, message: 'Not found' } })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    example: { statusCode: HttpStatus.UNAUTHORIZED, message: 'Unauthorized' },
  })
  @ApiOperation({ summary: 'Get favorite pizza' })
  async getFavoritePizza(@User('id') userId: number): Promise<PizzaResponse[]> {
    return await this.pizzaService.getFavoritePizza(userId);
  }

  @Get(':id')
  @ApiResponse({ status: HttpStatus.OK, standardSchema: createPizzaResponseSchema })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    example: { statusCode: HttpStatus.NOT_FOUND, message: 'Not found' },
  })
  @ApiOperation({ summary: 'Get single pizza' })
  async getSinglePizza(@Param('id', ParseIntPipe) id: number): Promise<PizzaEntity> {
    return await this.pizzaService.getSinglePizza(id);
  }

  @Get()
  @ApiResponse({ status: HttpStatus.OK, standardSchema: pagedPizzaResponseSchema })
  @ApiOperation({ summary: 'Get pizza paged' })
  async findAll(
    @User('id') userId: number,
    @Query({ schema: pagedPizzaRequestSchema }) query: PagedPizzaRequestDto,
  ): Promise<PagedPizzaResponse> {
    return await this.pizzaService.findAll(userId, query);
  }

  @Post('create')
  @UseGuards(AuthGuard)
  @Roles([Role.ADMIN])
  @ApiResponse({ status: HttpStatus.FORBIDDEN, example: { statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden.' } })
  @ApiSecurity('Token')
  @ApiResponse({ status: HttpStatus.CREATED, standardSchema: createPizzaResponseSchema })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    example: { statusCode: HttpStatus.UNAUTHORIZED, message: 'Not authorized' },
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    example: { statusCode: HttpStatus.CONFLICT, message: 'Pizza with "PizzaNameEn" and "PizzaNameUa" already exist.' },
  })
  @ApiOperation({ summary: 'Create new pizza (admin only)' })
  async create(@Body({ schema: createPizzaSchema }) createPizzaDto: CreatePizzaDtoRequest): Promise<PizzaEntity> {
    return await this.pizzaService.create(createPizzaDto);
  }

  @Put('update/:id')
  @UseGuards(AuthGuard)
  @Roles([Role.ADMIN])
  @ApiResponse({ status: HttpStatus.FORBIDDEN, example: { statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden.' } })
  @ApiSecurity('Token')
  @ApiResponse({ status: HttpStatus.OK, standardSchema: createPizzaResponseSchema })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    example: { statusCode: HttpStatus.UNAUTHORIZED, message: 'Not authorized' },
  })
  @ApiOperation({ summary: 'Update single pizza (admin only)' })
  async update(
    @Body({ schema: updatePizzaSchema }) updateDto: UpdatePizzaDtoRequest,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PizzaEntity> {
    return await this.pizzaService.update(updateDto, id);
  }

  @Delete('delete/:id')
  @UseGuards(AuthGuard)
  @Roles([Role.ADMIN])
  @ApiResponse({ status: HttpStatus.FORBIDDEN, example: { statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden.' } })
  @ApiSecurity('Token')
  @ApiResponse({ status: HttpStatus.OK })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, example: { statusCode: HttpStatus.NOT_FOUND, message: 'Not found' } })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    example: { statusCode: HttpStatus.BAD_REQUEST, message: 'Validation failed' },
  })
  @ApiOperation({ summary: 'Delete single pizza (admin only)' })
  async deleteSinglePizza(@Param('id', ParseIntPipe) id: number): Promise<DeleteResult> {
    return await this.pizzaService.deleteSinglePizza(id);
  }

  @Put('toggle/favorite/:id')
  @UseGuards(AuthGuard)
  @Roles([Role.CLIENT])
  @ApiResponse({ status: HttpStatus.FORBIDDEN, example: { statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden.' } })
  @ApiSecurity('Token')
  @ApiResponse({ status: HttpStatus.OK, standardSchema: createPizzaResponseSchema })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Unauthorized' })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Bad request' })
  @ApiOperation({ summary: 'Toggle favorite pizza' })
  async toggleFavorite(
    @User('id', ParseIntPipe) userId: number,
    @Param('id', ParseIntPipe) pizzaId: number,
  ): Promise<PizzaEntity> {
    return await this.pizzaService.toggleFavorite(userId, pizzaId);
  }
}
