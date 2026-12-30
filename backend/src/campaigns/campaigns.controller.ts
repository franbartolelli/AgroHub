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
import { CampaignsService } from './campaigns.service.js';
import type { CampaignDto } from './campaigns.service.js';

@Controller('api/campanias')
@UseGuards(AuthGuard, RolesGuard)
@Roles('JEFE', 'OFICINISTA')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  findAll(@Headers('authorization') authorization: string | undefined) {
    return this.campaignsService.findAll(authorization);
  }

  @Post()
  create(
    @Body() dto: CampaignDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.campaignsService.create(authorization, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CampaignDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.campaignsService.update(authorization, id, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.campaignsService.remove(authorization, id);
  }
}
