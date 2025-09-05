import { Module } from '@nestjs/common';
import { VerificationService } from './verification.service';
import { VerificationController } from './verification.controller';
import { RedisModule } from 'src/common/redis/redis.module';
import { PrismaModule } from 'src/core/database/prisma.module';
import { MailerModule } from '@nestjs-modules/mailer';

@Module({
  imports: [RedisModule, PrismaModule, MailerModule],
  providers: [VerificationService],
  controllers: [VerificationController ],
  exports:[VerificationService]
})
export class VerificationModule {}
