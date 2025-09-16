// src/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaModule } from 'src/core/database/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { VerificationModule } from '../verification/verification.module';
import { UsersModule } from '../users/users.module';
import { PassportModule } from '@nestjs/passport';
import { JwtAccessOptions, JwtRefreshOptions } from 'src/common/jwt/jwt.config';
import { RedisModule } from 'src/common/redis/redis.module';
import { MailerModule } from 'src/common/mailer/mailer.module';
import { JwtStrategy } from 'src/common/utils/jwt-strategy';
import { TelegramOtpModule } from '../verification/telegram/telegram-otp.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisModule,
    VerificationModule,
    UsersModule,
    MailerModule,
    TelegramOtpModule,
    PassportModule.register({ defaultStrategy: 'jwt', session: false }),
    JwtModule.register(JwtAccessOptions),
  ],
  controllers: [AuthController],
  providers: [
    JwtStrategy, 
    AuthService,
    { provide: 'JWT_REFRESH_OPTIONS', useValue: JwtRefreshOptions },
  ],
  exports: [AuthService],
})
export class AuthModule {}
