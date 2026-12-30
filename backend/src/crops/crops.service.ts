import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

export interface CropDto {
  nombre: string;
}

@Injectable()
export class CropsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async findAll(token: string | undefined) {
    await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    return this.prisma.cultivo.findMany({
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
  }

  async create(token: string | undefined, dto: CropDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const name = this.normalize(dto);
    await this.ensureNameAvailable(name);
    try {
      const crop = await this.prisma.cultivo.create({ data: { nombre: name } });
      await this.usersService.audit(user.id, null, 'CULTIVO_CREADO', 'EXITO', {
        cultivoId: crop.id,
        nombre: crop.nombre,
      });
      return crop;
    } catch (error) {
      this.throwIfUniqueConstraint(error);
      throw error;
    }
  }

  async update(token: string | undefined, id: number, dto: CropDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const existing = await this.prisma.cultivo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Cultivo ${id} no encontrado`);
    const name = this.normalize(dto);
    await this.ensureNameAvailable(name, id);

    try {
      const updated = await this.prisma.$transaction(async (transaction) => {
        const crop = await transaction.cultivo.update({
          where: { id },
          data: { nombre: name },
        });
        if (existing.nombre !== name) {
          await transaction.orden.updateMany({
            where: { cultivo_id: id },
            data: { tipo_cultivo: name },
          });
          await transaction.orden_trabajo.updateMany({
            where: { cultivo: existing.nombre },
            data: { cultivo: name },
          });
        }
        return crop;
      });
      await this.usersService.audit(user.id, null, 'CULTIVO_MODIFICADO', 'EXITO', {
        cultivoId: id,
        nombreAnterior: existing.nombre,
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
    const crop = await this.prisma.cultivo.findUnique({ where: { id } });
    if (!crop) throw new NotFoundException(`Cultivo ${id} no encontrado`);
    const [linkedJobs, linkedWorkOrders] = await Promise.all([
      this.prisma.orden.count({ where: { cultivo_id: id } }),
      this.prisma.orden_trabajo.count({ where: { cultivo: crop.nombre } }),
    ]);
    if (linkedJobs + linkedWorkOrders > 0) {
      throw new ConflictException('No se puede eliminar un cultivo utilizado en trabajos u órdenes');
    }
    await this.prisma.cultivo.delete({ where: { id } });
    await this.usersService.audit(user.id, null, 'CULTIVO_ELIMINADO', 'EXITO', {
      cultivoId: id,
      nombre: crop.nombre,
    });
    return { deleted: true, id };
  }

  private normalize(dto: CropDto) {
    if (
      !dto ||
      typeof dto !== 'object' ||
      Array.isArray(dto) ||
      Object.keys(dto).some((key) => key !== 'nombre')
    ) {
      throw new BadRequestException('Los datos del cultivo no son válidos');
    }
    if (typeof dto.nombre !== 'string' || !dto.nombre.trim() || dto.nombre.trim().length > 100) {
      throw new BadRequestException('El nombre del cultivo es obligatorio y no puede superar 100 caracteres');
    }
    return dto.nombre.trim();
  }

  private async ensureNameAvailable(name: string, excludeId?: number) {
    const existing = await this.prisma.cultivo.findFirst({
      where: {
        nombre: { equals: name, mode: 'insensitive' },
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Ya existe un cultivo con ese nombre');
  }

  private throwIfUniqueConstraint(error: unknown): void {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Ya existe un cultivo con ese nombre');
    }
  }
}
