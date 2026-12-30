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
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../common/auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles } from '../common/roles.decorator.js';
import { ClientsService } from './clients.service.js';
import type { ClientDto } from './clients.service.js';

@Controller('api/clientes')
@UseGuards(AuthGuard, RolesGuard)
@Roles('JEFE', 'OFICINISTA')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  findAll(
    @Headers('authorization') authorization: string | undefined,
    @Query('nombre') name?: string,
  ) {
    return this.clientsService.findAll(authorization, name);
  }

  @Get('opciones')
  @Roles('JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO')
  findOptions(@Headers('authorization') authorization: string | undefined) {
    return this.clientsService.findOptions(authorization);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.clientsService.findOne(authorization, id);
  }

  @Post()
  create(
    @Body() dto: ClientDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.clientsService.create(authorization, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ClientDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.clientsService.update(authorization, id, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.clientsService.remove(authorization, id);
  }
}
