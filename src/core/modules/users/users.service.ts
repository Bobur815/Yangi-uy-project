import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from 'src/core/database/prisma.service';

type UsersQuery = {
  search?: string;
  createdFrom?: string;
  createdTo?: string;
  offset?: number;
  limit?: number;
  hasAvatar?: string;   // 'true' | 'false'
  isDisabled?: string;  // 'true' | 'false'
  role?: Role;          // optional (used for sellers/agents lists)
};

type UpdateMePayload = {
  fullName?: string;
  email?: string;
};

type AdminUpdatePayload = {
  fullName?: string;
  email?: string;
  role?: Role;
  isDisabled?: boolean;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Utilities */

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
            { email: { contains: s, mode: 'insensitive' } },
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

  /** Lists with filters */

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
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          avatarUrl: true,
          isDisabled: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      meta: { total, offset: skip, limit: take },
      data: items,
    };
  }

  /** Update (self) */

  async updateMe(userId: string, payload: UpdateMePayload, avatarUrl?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // (Optional) prevent email change here if you require OTP elsewhere
    const data: Prisma.UserUpdateInput = {};
    if (payload.fullName !== undefined) data.fullName = payload.fullName;
    if (payload.email !== undefined) data.email = payload.email;
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;

    // No role changes here (self)
    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
        isDisabled: true,
        updatedAt: true,
      },
    });
  }

  /** Update (admin) */

  async adminUpdateUser(id: string, payload: AdminUpdatePayload, avatarUrl?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const data: Prisma.UserUpdateInput = {};
    if (payload.fullName !== undefined) data.fullName = payload.fullName;
    if (payload.email !== undefined) data.email = payload.email;
    if (payload.role !== undefined) data.role = payload.role;
    if (payload.isDisabled !== undefined) data.isDisabled = payload.isDisabled;
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;

    return this.prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
        isDisabled: true,
        updatedAt: true,
      },
    });
  }

  /** Delete profile (self) = sanitize + disable (soft) */

  async deactivateMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Keep basics: id, email, createdAt. Sanitize optional fields.
    // NOTE: fullName is required in schema; anonymize instead of nulling.
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: 'Deleted User',
        avatarUrl: null,
        // Optional: wipe contacts (cascades on Contact because onDelete: Cascade)
        // contact: { deleteMany: {} },
        isDisabled: true,     // if you added this field
        deletedAt: new Date(),// if you added this field
      },
      select: {
        id: true,
        email: true,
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

  /** Admin hard delete (irreversible) */

  async adminHardDelete(id: string) {
    const exists = await this.prisma.user.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('User not found');

    // if you want to forbid deleting admins:
    // if (exists.role === 'ADMIN') throw new ForbiddenException('Cannot delete admin');

    await this.prisma.user.delete({ where: { id } });
    return { message: 'User deleted' };
  }
}
