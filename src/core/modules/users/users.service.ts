import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { UsersQuery } from 'src/common/types/users.query';
import { PrismaService } from 'src/core/database/prisma.service';



type UpdateMePayload = {
  fullName?: string;
  phone?: string;
};

type AdminUpdatePayload = {
  fullName?: string;
  phone?: string;
  role?: Role;
  isDisabled?: boolean;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) { }


  private parseBool(v?: string): boolean | undefined {
    if (v === undefined) return undefined;
    return v === 'true' ? true : v === 'false' ? false : undefined;
  }

  private buildWhere(q: UsersQuery): Prisma.UserWhereInput {
    const AND: Prisma.UserWhereInput[] = [];

    if (q.role) {
      AND.push({ role: q.role });
    }

    if (q.search) {
      const s = q.search.trim();
      if (s) {
        AND.push({
          OR: [
            { fullName: { contains: s, mode: 'insensitive' } },
            { phone: { contains: s, mode: 'insensitive' } },
          ],
        });
      }
    }

    const hasAvatar = this.parseBool(q.hasAvatar);
    if (hasAvatar !== undefined) {
      AND.push(
        hasAvatar
          ? { avatarUrl: { not: null } }
          : { avatarUrl: null },
      );
    }

    const isDisabled = this.parseBool(q.isDisabled);
    if (isDisabled !== undefined) {
      AND.push({ isDisabled });
    }

    // date range
    if (q.createdFrom || q.createdTo) {
      const createdAt: any = {};
      if (q.createdFrom) createdAt.gte = new Date(q.createdFrom);
      if (q.createdTo) createdAt.lte = new Date(q.createdTo);
      AND.push({ createdAt });
    }

    return AND.length ? { AND } : {};
  }

  async findPublicById(userId: string) {
    const me = await this.prisma.user.findFirst({
      where: { id: userId, isDisabled: false, deletedAt: null },
      select: { id: true, fullName: true, role: true, avatarUrl: true, phone: true },
    });
    if (!me) throw new NotFoundException('User not found');
    return { data: me };
  }

  async findUsers(q: UsersQuery) {
    const where = this.buildWhere(q);
    const take = Math.min(Number(q.limit ?? 10), 100);
    const skip = Math.max(Number(q.offset ?? 0), 0);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },

      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      meta: { total, offset: skip, limit: take },
      data: items,
    };
  }


  async updateMe(userId: string, payload: UpdateMePayload, avatarUrl?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    
    const data: Prisma.UserUpdateInput = {};
    if (payload.fullName !== undefined) data.fullName = payload.fullName;
    if (payload.phone !== undefined) data.phone = payload.phone;
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;
    
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true,
        avatarUrl: true,
        isDisabled: true,
        updatedAt: true,
      },
    });
    
    return updated
  }

  /** Update (admin) */

  async adminUpdateUser(id: string, payload: AdminUpdatePayload, avatarUrl?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const data: Prisma.UserUpdateInput = {};
    if (payload.fullName !== undefined) data.fullName = payload.fullName;
    if (payload.phone !== undefined) data.phone = payload.phone;
    if (payload.role !== undefined) data.role = payload.role;
    if (payload.isDisabled !== undefined) data.isDisabled = payload.isDisabled;
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true,
        avatarUrl: true,
        isDisabled: true,
        updatedAt: true,
      },
    });
    
    return updated
  }

  /** Delete profile (self) = sanitize + disable (soft) */

  async deactivateMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: 'Deleted User',
        avatarUrl: null,
        isDisabled: true,
        deletedAt: new Date(),
      },
      select: {
        id: true,
        phone: true,
        fullName: true,
        role: true,
        avatarUrl: true,
        isDisabled: true,
        deletedAt: true,
        updatedAt: true,
      },
    });

    return { message: 'Profile deactivated', user: updated };
  }

  async adminHardDelete(id: string) {
    const exists = await this.prisma.user.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('User not found');

    if (exists.role === 'ADMIN') throw new ForbiddenException('Cannot delete admin');

    await this.prisma.user.delete({ where: { id } });
    return { message: 'User deleted' };
  }
}
