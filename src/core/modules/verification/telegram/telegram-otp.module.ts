// src/telegram/telegram-otp.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/core/database/prisma.service';
import { RedisModule } from 'src/common/redis/redis.module';
import { Telegraf } from 'telegraf';
import { TelegramOtpService } from './telegram-otp.service';
import { TelegramOtpUpdate } from './telegram-otp.update';

@Module({
  imports: [ConfigModule, RedisModule],
  providers: [
    PrismaService,
    TelegramOtpService,
    TelegramOtpUpdate,
    {
      provide: 'TELEGRAM_BOT',
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => {
        const token = cfg.get<string>('TELEGRAM_BOT_TOKEN');
        if (!token) {
          throw new Error('TELEGRAM_BOT_TOKEN is not set');
        }
        return new Telegraf(token);
      },
    },
  ],
  exports: [TelegramOtpService],
})
export class TelegramOtpModule {}
