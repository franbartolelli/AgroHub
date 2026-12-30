import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

export interface CampaignDto {
  anioInicio: number;
}

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async findAll(token: string | undefined) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    return this.prisma.campania.findMany({
      orderBy: { anio_inicio: 'desc' },
    });
  }

  async create(token: string | undefined, dto: CampaignDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const campaign = this.normalize(dto);
    try {
      const created = await this.prisma.campania.create({ data: campaign });
      await this.usersService.audit(user.id, null, 'CAMPANIA_CREADA', 'EXITO', {
        campaniaId: created.id,
        nombre: created.nombre,
      });
      return created;
    } catch (error) {
      this.throwIfUniqueConstraint(error);
      throw error;
    }
  }

  async update(token: string | undefined, id: number, dto: CampaignDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    if (!(await this.prisma.campania.findUnique({ where: { id }, select: { id: true } }))) {
      throw new NotFoundException(`Campaña ${id} no encontrada`);
    }
    const campaign = this.normalize(dto);
    try {
      const updated = await this.prisma.campania.update({
        where: { id },
        data: campaign,
      });
      await this.usersService.audit(user.id, null, 'CAMPANIA_MODIFICADA', 'EXITO', {
        campaniaId: id,
        nombre: updated.nombre,
      });
      return updated;
    } catch (error) {
      this.throwIfUniqueConstraint(error);
      throw error;
    }
  }

  async remove(token: string | undefined, id: number) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const campaign = await this.prisma.campania.findUnique({ where: { id } });
    if (!campaign) throw new NotFoundException(`Campaña ${id} no encontrada`);
    await this.prisma.campania.delete({ where: { id } });
    await this.usersService.audit(user.id, null, 'CAMPANIA_ELIMINADA', 'EXITO', {
      campaniaId: id,
      nombre: campaign.nombre,
    });
    return { deleted: true, id };
  }

  private normalize(dto: CampaignDto) {
    if (
      !dto ||
      typeof dto !== 'object' ||
      Array.isArray(dto) ||
      Object.keys(dto).some((key) => key !== 'anioInicio')
    ) {
      throw new BadRequestException('Los datos de la campaña no son válidos');
    }
    if (!Number.isInteger(dto.anioInicio) || dto.anioInicio < 2000 || dto.anioInicio > 9998) {
      throw new BadRequestException('El año inicial debe estar entre 2000 y 9998');
    }

    const nextYear = dto.anioInicio + 1;
    return {
      anio_inicio: dto.anioInicio,
      nombre: `${String(dto.anioInicio).slice(-2)}/${String(nextYear).slice(-2)}`,
      fecha_inicio: new Date(Date.UTC(dto.anioInicio, 4, 1)),
      fecha_fin: new Date(Date.UTC(nextYear, 3, 30)),
    };
  }

  private throwIfUniqueConstraint(error: unknown): void {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Ya existe una campaña para ese período');
    }
  }
}
