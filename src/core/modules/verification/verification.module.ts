import { Module } from '@nestjs/common';
import { VerificationController } from './verification.controller';
import { RedisModule } from 'src/common/redis/redis.module';
import { PrismaModule } from 'src/core/database/prisma.module';
import { TelegramOtpModule } from 'src/core/modules/verification/telegram/telegram-otp.module';
import { TelegramOtpService } from 'src/core/modules/verification/telegram/telegram-otp.service';

@Module({
  imports: [RedisModule, PrismaModule, TelegramOtpModule],
  controllers: [VerificationController ]
})
export class VerificationModule {}
