import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { CropsController } from './crops.controller.js';
import { CropsService } from './crops.service.js';

@Module({
  imports: [UsersModule],
  controllers: [CropsController],
  providers: [CropsService],
})
export class CropsModule {}
