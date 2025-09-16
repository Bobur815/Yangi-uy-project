import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "src/core/database/prisma.service";
import * as bcrypt from 'bcrypt';
import { Role } from "@prisma/client";

@Injectable()
export class DemoUserSeeder implements OnModuleInit {
  private readonly logger = new Logger(DemoUserSeeder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) { }
  async onModuleInit() {
    await this.seedDemoUsersIfEnabled();
  }

  private async seedDemoUsersIfEnabled() {
    const enabled = this.config.get<string>('SEED_DEMO_USERS') === 'true';
    if (!enabled) {
      this.logger.log('↪️ Demo user seeding skipped (SEED_DEMO_USERS != true)');
      return;
    }

    const demoPassword = this.config.get<string>('DEMO_PASSWORD') || 'Password123!';
    const hash = await bcrypt.hash(demoPassword, 10);

    const users: Array<{ fullName: string; phone: string; role: Role }> = [
      { fullName: 'Demo Buyer', phone: '+998901000001', role: Role.USER },
      { fullName: 'Demo Seller 1', phone: '+998901000002', role: Role.SELLER },
      { fullName: 'Demo Seller 2', phone: '+998901000003', role: Role.SELLER },
      { fullName: 'Demo Agent 1', phone: '+998901000004', role: Role.AGENT },
      { fullName: 'Demo Agent 2', phone: '+998901000005', role: Role.AGENT },
    ];

    for (const u of users) {
      await this.prisma.user.upsert({
        where: { phone: u.phone },
        update: {
          fullName: u.fullName,
          role: u.role,
          password: hash,
          isPhoneVerified: true,
          isDisabled: false,
        },
        create: {
          ...u,
          password: hash,
          isPhoneVerified: true,
          isDisabled: false,
        },
      });
    }

    this.logger.log(`✅ Seeded ${users.length} demo users (password: ${demoPassword})`);
  }
}