import {
  Body,
  Controller,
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
import { WorkOrdersService } from './work-orders.service.js';
import type { CreateWorkOrderDto, ReviewWorkOrderDto } from './work-orders.service.js';

const ORDER_CREATORS = ['JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO'] as const;

@Controller('api/ordenes-trabajo')
@UseGuards(AuthGuard, RolesGuard)
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @Get()
  @Roles('JEFE', 'OFICINISTA')
  findPending(@Headers('authorization') authorization: string | undefined) {
    return this.workOrdersService.findPending(authorization);
  }

  @Get('historial')
  @Roles('JEFE', 'OFICINISTA')
  findHistory(
    @Headers('authorization') authorization: string | undefined,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('cliente') cliente?: string,
    @Query('operario') operario?: string,
    @Query('campaniaId') campaniaId?: string,
  ) {
    return this.workOrdersService.findHistory(authorization, {
      desde,
      hasta,
      cliente,
      operario,
      campaniaId,
    });
  }

  @Get('operadores')
  @Roles(...ORDER_CREATORS)
  findOperators(@Headers('authorization') authorization: string | undefined) {
    return this.workOrdersService.findOperators(authorization);
  }

  @Post()
  @Roles(...ORDER_CREATORS)
  create(
    @Body() dto: CreateWorkOrderDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.workOrdersService.create(authorization, dto);
  }

  @Patch(':id')
  @Roles('JEFE', 'OFICINISTA')
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewWorkOrderDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.workOrdersService.review(authorization, id, dto);
  }
}
