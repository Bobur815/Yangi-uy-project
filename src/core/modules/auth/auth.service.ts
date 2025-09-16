import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from 'src/core/database/prisma.service';
import * as bcrypt from 'bcrypt'
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RedisService } from 'src/common/redis/redis.service';
import { AppMailerService } from 'src/common/mailer/mailer.service';
import { JwtPayload } from 'src/common/utils/jwt-payload';
import { RegisterDto } from './dto/register-dto';
import { LoginDto } from './dto/login-dto';
import { EVerificationTypes } from 'src/common/types/everification-type';
import { TelegramOtpService } from 'src/core/modules/verification/telegram/telegram-otp.service';
import { Role } from '@prisma/client';
import { JwtRefreshOptions } from 'src/common/jwt/jwt.config';
import { Response } from 'express';

type JwtRefreshPayload = { sub: string; phone?: string; jti?: string; type?: 'access' | 'refresh' };

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: JwtService,
        private readonly redisService: RedisService,
        private readonly config: ConfigService,
        protected readonly verificationService: TelegramOtpService,

        @Inject('JWT_REFRESH_OPTIONS')
        private readonly refreshOpts: JwtSignOptions,
    ) { }

    private confirmKeyForRegister(phone: string) {
        return `reg_cfm_${phone}`;
    }

    private signAccessToken(payload: JwtPayload): Promise<string> {
        return this.jwtService.signAsync(payload);
    }

    private signRefreshToken(payload: JwtPayload): Promise<string> {
        return this.jwtService.signAsync(payload, this.refreshOpts);
    }

    private tempTgLinkKey(phone: string) {
        return `tglink:${phone}`;
    }

    private toSeconds(exp: string): number {
        const m = /^(\d+)([smhd])$/.exec(exp);
        if (!m) return 60 * 60 * 24 * 30; // default 30 days
        const n = parseInt(m[1], 10);
        const unit = m[2];
        const mul = unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
        return n * mul;
    }

    private rtKey = (jti: string) => `rt:${jti}`;

    private failKey(phone: string) { return `login:fail:${phone}`; }
    private lockKey(phone: string) { return `login:lock:${phone}`; }

    private async getTtl(key: string) {
        try { const ttl = await this.redisService.ttl(key); return Math.max(ttl ?? 0, 0); } catch { return 0; }
    }

    async generateTokens(phone: string) {
        const user = await this.prisma.user.findFirst({ where: { phone } });
        if (!user) {
            throw new NotFoundException(`User with phone ${phone} not found`);
        }

        const payload: JwtPayload = {
            id: user.id,
            phone: user.phone,
            role: user.role,
        };

        const accessToken = await this.signAccessToken(payload);
        const refreshToken = await this.signRefreshToken(payload);

        const ttl = this.config.get<number>(
            'JWT_REFRESH_TTL_SECONDS',
            7 * 24 * 3600,
        );
        await this.redisService
            .getClient()
            .set(`refresh_token:${user.id}`, refreshToken, 'EX', ttl);

        return { accessToken, refreshToken };
    }

    async checkPhone(phone: string) {
        const exists = !!(await this.prisma.user.findUnique({ where: { phone } }));
        return { exists };
    }

    async register(payload: RegisterDto) {
        const phone = payload.phone; // already normalized by DTO
        // 1) Make sure phone is confirmed (after OTP verify)
        const confirmKey = this.confirmKeyForRegister(phone);
        const confirmed = await this.redisService.get(confirmKey);
        if (!confirmed) {
            throw new BadRequestException('Phone is not verified');
        }

        // 2) Ensure phone is not already registered
        const exists = await this.prisma.user.findUnique({ where: { phone } });
        if (exists) {
            throw new ConflictException('Phone already registered');
        }

        // 3) Hash password
        const hash = await bcrypt.hash(payload.password, 10);

        // 4) Promote temp telegramChatId from Redis (if present)
        const tgLinkKey = this.tempTgLinkKey(phone);
        const tempChatId = await this.redisService.get(tgLinkKey);

        // 5) Decide final role (prevent privilege escalation)
        const role: Role = Role.USER; // force USER; ignore payload.role for safety

        // 6) Create user
        let user = await this.prisma.user.create({
            data: {
                fullName: payload.fullName,
                phone,
                password: hash,
                avatarUrl: payload.avatar ?? undefined,
                isPhoneVerified: true,
                role,
                telegramChatId: tempChatId ?? undefined,
            },
        });

        // 7) Cleanup redisService (confirmation + temp chat link)
        await Promise.all([
            this.redisService.del(confirmKey),
            this.redisService.del(tgLinkKey),
        ]);

        // 8) Issue tokens (use whatever signature you already have)
        // If your generateTokens expects phone:
        const tokens = await this.generateTokens(user.phone);
        // If you prefer using user.id, switch to generateTokens(user.id).

        return {
            ...tokens,
            user: {
                id: user.id,
                fullName: user.fullName,
                phone: user.phone,
                role: user.role,
                avatarUrl: user.avatarUrl,
            },
        };
    }

    async login({ phone, password }: LoginDto) {
        
        const lockTtl = await this.getTtl(this.lockKey(phone));
        if (lockTtl > 0) {
            throw new ForbiddenException(`Too many attempts. Try again in ${lockTtl}s`);
        }
        
        const user = await this.prisma.user.findUnique({ where: { phone } });
        
        const invalid = async () => {
            const fails = await this.redisService.incr(this.failKey(phone));
            if (fails === 1) await this.redisService.expire(this.failKey(phone), 15 * 60); // 15 min window
            if (fails >= 5) {
                await this.redisService.set(this.lockKey(phone), '1', 60); // lock 60s
                await this.redisService.del(this.failKey(phone));
            }
            throw new UnauthorizedException('Invalid phone or password');
        };
        
        if (!user || !user.password) {
            await invalid();
        }
        
        if (user!.isDisabled) {
            throw new ForbiddenException('Account disabled');
        }
        
        if (!user!.isPhoneVerified) {
            throw new ForbiddenException('Phone not verified');
        }
        
        const ok = await bcrypt.compare(password, user!.password!);
        if (!ok) {
            await invalid();
        }
        
        // success → reset fail counters
        await this.redisService.del(this.failKey(phone));
        await this.redisService.del(this.lockKey(phone));
        
        // issue tokens (replace with your actual implementation)
        const tokens = await this.generateTokens(user!!.phone);
        return {
            ...tokens,
            user: {
                id: user!.id,
                fullName: user!.fullName,
                phone: user!.phone,
                role: user!.role,
                avatarUrl: user!.avatarUrl,
            },
        };
    }

    // Verify incoming refresh token, rotate, and return new tokens
    async refreshTokens(incoming?: string) {
        if (!incoming) throw new UnauthorizedException('No refresh token');

        let payload: JwtRefreshPayload;
        try {
            payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(incoming, { secret: JwtRefreshOptions.secret });
        } catch {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }

        if (payload.type !== 'refresh' || !payload.sub || !payload.jti) {
            throw new UnauthorizedException('Invalid refresh token');
        }

        // Check session in Redis (anti-reuse / revocation)
        const storedUserId = await this.redisService.get(this.rtKey(payload.jti));
        if (!storedUserId || storedUserId !== payload.sub) {
            // Token is revoked or reused
            throw new UnauthorizedException('Refresh session not found');
        }

        // Load user (could also include role changes, disabled flags, etc.)
        const user = await this.prisma.user.findUnique({
            where: { id: payload.sub },
            select: { id: true, phone: true, fullName: true, role: true, avatarUrl: true, isDisabled: true },
        });
        if (!user || user.isDisabled) {
            // kill the old session
            await this.redisService.del(this.rtKey(payload.jti));
            throw new UnauthorizedException('Account not available');
        }

        // ROTATION: revoke old session (delete jti), issue new tokens
        await this.redisService.del(this.rtKey(payload.jti));
        return this.generateTokens(user.phone);
    }

    // Optional: revoke current session (logout)
    async logout(incoming?: string) {
        if (!incoming) return;
        try {
            const payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(incoming, { secret: JwtRefreshOptions.secret });
            if (payload?.jti) await this.redisService.del(this.rtKey(payload.jti));
        } catch {
            // ignore invalid token on logout
        }
    }

    // Cookie helper
    setRefreshCookie(res: Response, refreshToken: string) {
        const isProd = this.config.get('NODE_ENV') === 'production';
        res.cookie('refresh_token', refreshToken, {
            httpOnly: true,
            secure: isProd,          // set true in production (HTTPS)
            sameSite: 'strict',
            path: '/',               // or a narrower path if you prefer
            maxAge: this.toSeconds(JwtRefreshOptions.expiresIn!) * 1000,
        });
    }

    setAuthCookies(res: import("express").Response, tokens: { accessToken: string; refreshToken: string }) {
        // access token cookie (short-lived)
        res.cookie("access_token", tokens.accessToken, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 15 * 60 * 1000, // 15m
            path: "/",
        });
        // refresh token cookie (longer-lived)
        res.cookie("refresh_token", tokens.refreshToken, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7d
            path: "/",
        });
    }




}
