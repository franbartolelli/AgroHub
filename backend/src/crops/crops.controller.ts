import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../common/auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles } from '../common/roles.decorator.js';
import { CropsService } from './crops.service.js';
import type { CropDto } from './crops.service.js';

@Controller('api/cultivos')
@UseGuards(AuthGuard, RolesGuard)
export class CropsController {
  constructor(private readonly cropsService: CropsService) {}

  @Get()
  @Roles('JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO')
  findAll(@Headers('authorization') authorization: string | undefined) {
    return this.cropsService.findAll(authorization);
  }

  @Post()
  @Roles('JEFE', 'OFICINISTA')
  create(
    @Body() dto: CropDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.cropsService.create(authorization, dto);
  }

  @Patch(':id')
  @Roles('JEFE', 'OFICINISTA')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CropDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.cropsService.update(authorization, id, dto);
  }

  @Delete(':id')
  @Roles('JEFE', 'OFICINISTA')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.cropsService.remove(authorization, id);
  }
}
