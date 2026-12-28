import { AdminModule } from '@modules/admin/admin.module';
import { AuthModule } from '@modules/auth/auth.module';
import { UserFiltersService } from '@modules/user/user-filters.service';
import { UserController } from '@modules/user/user.controller';
import { UserEntity } from '@modules/user/user.entity';
import { UserService } from '@modules/user/user.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity]), AuthModule, AdminModule],
  controllers: [UserController],
  providers: [UserService, UserFiltersService],
  exports: [UserService],
})
export class UserModule {}
