import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/core/database/prisma.service';
import * as bcrypt from 'bcrypt'
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { VerificationService } from '../verification/verification.service';
import { RedisService } from 'src/common/redis/redis.service';
import { AppMailerService } from 'src/common/mailer/mailer.service';
import { JwtPayload } from 'src/common/utils/jwt-payload';
import { RegisterDto } from './dto/register-dto';
import { LoginDto } from './dto/login-dto';
import { EVerificationTypes } from 'src/common/types/everification-type';


@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: JwtService,
        private readonly redisService: RedisService,
        private readonly config: ConfigService,
        private readonly mailService: AppMailerService,
        protected readonly verificationService: VerificationService,

        @Inject('JWT_REFRESH_OPTIONS')
        private readonly refreshOpts: JwtSignOptions,
    ) { }

    private signAccessToken(payload: JwtPayload): Promise<string> {
        return this.jwtService.signAsync(payload);
    }

    private signRefreshToken(payload: JwtPayload): Promise<string> {
        return this.jwtService.signAsync(payload, this.refreshOpts);
    }

    async generateTokens(email: string) {
        const user = await this.prisma.user.findFirst({ where: { email } });
        if (!user) {
            throw new NotFoundException(`User with email ${email} not found`);
        }

        const payload: JwtPayload = {
            id: user.id,
            email: user.email,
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

    async register(payload: RegisterDto) {
        await this.verificationService.checkConfirmOtp({
            type: EVerificationTypes.REGISTER,
            email: payload.email,
            otp: payload.otpCode,
        });

        const hash_password = await bcrypt.hash(payload.password, 10)
        await this.prisma.user.create({
            data: {
                email: payload.email,
                fullName: payload.fullName,
                password: hash_password
            }
        })

        return await this.generateTokens(payload.email)
    }

    async login(payload: LoginDto) {
        const user = await this.prisma.user.findFirst({
            where: { email: payload.email }
        })

        if (!user) {
            throw new NotFoundException(`User with email ${payload.email} not found`)
        }

        const isMatch = await bcrypt.compare(payload.password, user.password)
        if (!isMatch) {
            throw new ConflictException("Incorrect password")
        }

        return this.generateTokens(user.email)
    }

    // src/modules/auth/auth.service.ts (append)

    async googleLoginOrLink(googleUser: {
        provider: "GOOGLE";
        providerAccountId: string;
        email: string | null;
        fullName: string | null;
        avatarUrl: string | null;
    }) {
        const { providerAccountId, email, fullName, avatarUrl } = googleUser;

        // 1) find by googleId
        let user = await this.prisma.user.findUnique({
            where: { googleId: providerAccountId },
        });

        // 2) link by email if exists
        if (!user && email) {
            const byEmail = await this.prisma.user.findUnique({ where: { email } });
            if (byEmail) {
                user = await this.prisma.user.update({
                    where: { id: byEmail.id },
                    data: {
                        googleId: providerAccountId,
                        avatarUrl: avatarUrl ?? byEmail.avatarUrl ?? undefined,
                        isEmailVerified: true,
                        fullName: byEmail.fullName || fullName || "User",
                    },
                });
            }
        }

        // 3) create if still missing
        if (!user) {
            if (!email) throw new ConflictException("Google did not provide an email");
            user = await this.prisma.user.create({
                data: {
                    email,
                    fullName: fullName ?? "User",
                    password: null,
                    googleId: providerAccountId,
                    avatarUrl: avatarUrl ?? undefined,
                    isEmailVerified: true,
                    role: "USER",
                },
            });
        }

        const tokens = await this.generateTokens(user.email);
        return { user, ...tokens };
    }

    /**
     * This is optional: if you prefer sending tokens via HTTP-only cookies (more secure),
     * use it in the controller instead of putting tokens in URL.
     */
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
