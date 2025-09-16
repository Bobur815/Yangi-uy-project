// src/telegram/telegram-otp.service.ts
import {
    HttpException,
    HttpStatus,
    Inject,
    Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/core/database/prisma.service';
import { RedisService } from 'src/common/redis/redis.service';
import { Telegraf } from 'telegraf';
import { EVerificationTypes } from 'src/common/types/everification-type';
import { generateOtp } from 'src/common/utils/generate-otp';
import { SendOtpDto, VerifyOtpDto } from 'src/core/modules/verification/dto/verification.dto';

@Injectable()
export class TelegramOtpService {
    private readonly ttlSeconds: number;

    constructor(
        private readonly prisma: PrismaService,
        private readonly cfg: ConfigService,
        private readonly redis: RedisService,
        @Inject('TELEGRAM_BOT') private readonly bot: Telegraf,
    ) {
        this.ttlSeconds = Number(this.cfg.get('OTP_TTL_SECONDS') ?? 600);
    }

    /** Same key scheme you already use */
    private getKey(type: EVerificationTypes, phone: string, confirmation?: boolean) {
        const storeKeys: Record<EVerificationTypes, string> = {
            [EVerificationTypes.REGISTER]: 'reg_',
            [EVerificationTypes.EDIT_PHONE]: 'edph_',
            [EVerificationTypes.RESET_PASSWORD]: 'respass_',
            [EVerificationTypes.RESEND_OTP]: 'resend_',
        };
        let key = storeKeys[type];
        if (confirmation) key += 'cfm_';
        return key + phone;
    }

    private TG_LINK_KEY = (phone: string) => `tglink:${phone}`;

    private async findUserByPhone(phone: string) {
        return this.prisma.user.findFirst({ where: { phone } });
    }
    private async throwIfUserNotExists(phone: string) {
        const u = await this.findUserByPhone(phone);
        if (!u) throw new HttpException('User not found', HttpStatus.BAD_REQUEST);
        return u;
    }
    private async throwIfUserExists(phone: string) {
        const u = await this.findUserByPhone(phone);
        return u;
    }

    private async resolveChatId(type: EVerificationTypes, phone: string): Promise<string> {
        const user = await this.findUserByPhone(phone);
        const chatId = user?.telegramChatId;

        if (chatId) return String(chatId);

        // NEW: For registration flow, allow using the temporary link from Redis
        if (type === EVerificationTypes.REGISTER || type === (EVerificationTypes as any)?.REGISTER) {
            const temp = await this.redis.get(this.TG_LINK_KEY(phone));
            if (temp) return String(temp);
        }

        throw new HttpException('TELEGRAM_NOT_LINKED', HttpStatus.NOT_FOUND);
    }


    /**
     * /telegram/send-otp
     * Mirrors your VerificationService.sendOtp semantics, but sends via Telegram.
     */
    async sendOtp(payload: SendOtpDto) {
        const { type, phone } = payload;

        // detect resend the same way you do
        const RESEND_OTP =
            (global as any).EVerificationTypes?.RESEND_OTP ?? 'resend_otp';

        const isResend =
            type === RESEND_OTP ||
            type === (EVerificationTypes as any)?.RESEND_OTP ||
            type === 'resend_otp';

        let otp: string;
        let key: string | undefined;

        if (isResend) {
            // find an active session of any primary type for same phone
            const candidateTypes = [
                EVerificationTypes.REGISTER,
                EVerificationTypes.RESET_PASSWORD,
                EVerificationTypes.EDIT_PHONE,
            ] as const;

            let foundSession: string | null = null;

            for (const t of candidateTypes) {
                const k = this.getKey(t, phone);
                const sess = await this.redis.get(k);
                if (sess) {
                    key = k;
                    foundSession = sess;
                    break;
                }
            }

            if (!foundSession) {
                throw new HttpException(
                    'No active verification code to resend',
                    HttpStatus.BAD_REQUEST,
                );
            }

            try {
                otp = JSON.parse(foundSession);
            } catch {
                otp = (foundSession as unknown as string) ?? '';
            }

        } else {
            key = this.getKey(type as EVerificationTypes, phone);
            const session = await this.redis.get(key);
            if (session) {
                throw new HttpException(
                    'Code already sent to user',
                    HttpStatus.BAD_REQUEST,
                );
            }

            // Keep your type-based existence rules
            switch (type) {
                case EVerificationTypes.REGISTER:
                    await this.throwIfUserExists(phone); // same as your code (no error thrown)
                    break;
                case EVerificationTypes.RESET_PASSWORD:
                case EVerificationTypes.EDIT_PHONE:
                    await this.throwIfUserNotExists(phone);
                    break;
                default:
                    throw new HttpException('Invalid verification type', HttpStatus.BAD_REQUEST);
            }

            otp = generateOtp();
            await this.redis.set(key, JSON.stringify(otp), this.ttlSeconds);
            // (Optional) bind a short session token
            const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            await this.redis.set(`${key}:token`, token, this.ttlSeconds);
        }

        // send to Telegram
        const chatId = await this.resolveChatId(type as EVerificationTypes, phone);

        try {
            const appName = this.cfg.get('APP_NAME') ?? 'Your App';
            const ttlMin = Math.ceil(this.ttlSeconds / 60);
            await this.bot.telegram.sendMessage(
                chatId,
                `🔐 ${appName}\n\nYour verification code:\n\n👉 *${otp}*\n\n⏳ Valid for ${ttlMin} minute(s).`,
                { parse_mode: 'Markdown' },
            );
            return { message: isResend ? 'Code resent' : 'Confirmation code sent' };
        } catch (error) {
            // If first time send fails, clean up the session like your code
            if (!isResend && key) {
                try { await this.redis.del(key); } catch { }
                try { await this.redis.del(`${key}:token`); } catch { }
            }
            throw new HttpException(
                'Failed to send verification code',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    async verifyOtp(payload: VerifyOtpDto) {
        const { type, phone, otpCode, tgOtpToken } = payload;
        
        const activeKey = this.getKey(type as EVerificationTypes, phone);
        const session = await this.redis.get(activeKey);
        if (!session) {
            throw new HttpException('OTP expired', HttpStatus.BAD_REQUEST);
        }

        if (tgOtpToken) {
            const storedToken = await this.redis.get(`${activeKey}:token`);
            if (!storedToken || storedToken !== tgOtpToken) {
                throw new HttpException('OTP session invalid', HttpStatus.UNAUTHORIZED);
            }
        }

        if (otpCode !== JSON.parse(session)) {
            throw new HttpException('Invalid OTP!', HttpStatus.BAD_REQUEST);
        }


        await this.redis.del(activeKey);
        await this.redis.set(
            this.getKey(type as EVerificationTypes, phone, true),
            JSON.stringify(otpCode),
            this.ttlSeconds,
        );

        await this.redis.del(`${activeKey}:token`);

        return { success: true, message: 'Verification successful' };
    }
}
