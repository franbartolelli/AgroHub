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
import { JobsService } from './jobs.service.js';
import type { CreateJobDto, UpdateJobDto, UpdateJobStatusDto } from './jobs.service.js';
import { AuthGuard } from '../common/auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles } from '../common/roles.decorator.js';

@Controller('api/trabajos')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO')
  findAll(@Headers('authorization') authorization: string | undefined) {
    return this.jobsService.findAll(authorization);
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('JEFE', 'OFICINISTA')
  create(
    @Body() dto: CreateJobDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.jobsService.create(authorization, dto);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('JEFE', 'OFICINISTA')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.jobsService.update(authorization, id, dto);
  }

  @Patch(':id/estado')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobStatusDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.jobsService.updateStatus(authorization, id, dto);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('JEFE', 'OFICINISTA')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.jobsService.remove(authorization, id);
  }
}
