import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from 'src/core/database/prisma.service';
import { Role } from '@prisma/client';

@Injectable()
export class AdminSeeder implements OnModuleInit {
  private readonly logger = new Logger(AdminSeeder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.seedAdmin();
  }

  private async seedAdmin() {
    const phone = this.config.get<string>('ADMIN_PHONE') || '+998901662714';
    const password = this.config.get<string>('ADMIN_PASSWORD') || '123456';
    const fullName = this.config.get<string>('ADMIN_FULL_NAME') || 'Boburmirzo';

    // idempotent admin creation (by role or by phone)
    const existingAdmin = await this.prisma.user.findFirst({
      where: { role: Role.ADMIN },
      select: { id: true },
    });

    if (!existingAdmin) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await this.prisma.user.upsert({
        where: { phone }, // phone is unique
        update: {
          fullName,
          role: Role.ADMIN,
          password: hashedPassword,
          isPhoneVerified: true,
          isDisabled: false,
        },
        create: {
          phone,
          fullName,
          role: Role.ADMIN,
          password: hashedPassword,
          isPhoneVerified: true,
          isDisabled: false,
        },
      });
      this.logger.log('✅ Admin created');
    } else {
      this.logger.log('ℹ️ Admin already exists');
    }
  }

  
}
