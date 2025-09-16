import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/core/database/prisma.service';
import { RedisService } from 'src/common/redis/redis.service';
import { Telegraf, Context } from 'telegraf';
import { TelegramOtpService } from './telegram-otp.service';
import { EVerificationTypes } from 'src/common/types/everification-type';

@Injectable()
export class TelegramOtpUpdate implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(TelegramOtpUpdate.name);

    constructor(
        @Inject('TELEGRAM_BOT') private readonly bot: Telegraf<Context>,
        private readonly cfg: ConfigService,
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        private readonly tgOtp: TelegramOtpService,
    ) { }

    onModuleInit() {
        // /start — ask to share phone
        this.bot.start(async (ctx) => {
            await ctx.reply(
                'Assalomu alaykum! 🔐 Telegram orqali OTP olish uchun telefon raqamingizni ulashing:',
                {
                    reply_markup: {
                        keyboard: [[{ text: '📱 Telefon raqamimni ulashish', request_contact: true }]],
                        resize_keyboard: true,
                        one_time_keyboard: true,
                    },
                },
            );
        });

        // When contact is shared
        this.bot.on('contact', async (ctx) => {
            const anyMsg: any = ctx.message;
            const chatId = String(anyMsg.chat.id);
            const rawPhone: string | undefined = anyMsg?.contact?.phone_number;

            // make phone visible to catch/finally
            const phone = this.normalizePhone(rawPhone);

            if (!phone) {
                await ctx.reply('Telefon raqamni ololmadim. Iltimos, tugmani bosib qayta yuboring.');
                return;
            }

            // --- burst/dup guard (5s) ---
            const lockKey = `tg:contact:lock:${chatId}`;
            const already = await this.redis.get(lockKey);
            if (already) return;                         // ignore duplicate quick taps
            await this.redis.set(lockKey, '1', 5);       // TTL 5s

            const TG_LINK_KEY = (p: string) => `tglink:${p}`;

            try {
                // 1) link by phone
                const user = await this.prisma.user.findFirst({ where: { phone } });

                if (!user) {
                    // user wants to register → remember chatId temporarily and send REGISTER OTP
                    await this.redis.set(TG_LINK_KEY(phone), chatId, 60 * 60 * 24); // 24h
                    try {
                        await this.tgOtp.sendOtp({ type: EVerificationTypes.REGISTER, phone });
                    } catch (err: any) {
                        const msg = err?.response || err?.message || '';
                        if (msg === 'Code already sent to user') {
                            await this.tgOtp.sendOtp({ type: EVerificationTypes.RESEND_OTP, phone });
                        } else {
                            throw err;
                        }
                    }

                    await ctx.reply(
                        '✅ Raqamingiz qabul qilindi. Ro‘yxatdan o‘tish uchun OTP kodingiz yuborildi. Ilovaga qaytib tasdiqlang.',
                        { reply_markup: { remove_keyboard: true } },
                    );
                    return;
                }

                // Existing user: persist chatId if new/changed
                if (user.telegramChatId !== chatId) {
                    await this.prisma.user.update({
                        where: { id: user.id },
                        data: { telegramChatId: chatId },
                    });
                }

                // 2) Try to send an OTP that best fits current state
                const candidateTypes = [
                    EVerificationTypes.REGISTER,
                    EVerificationTypes.RESET_PASSWORD,
                    EVerificationTypes.EDIT_PHONE,
                ] as const;

                let hadActive = false;
                for (const t of candidateTypes) {
                    const k = this.tgOtp['getKey'](t, phone);
                    const sess = await this.redis.get(k);
                    if (sess) { hadActive = true; break; }
                }

                if (hadActive) {
                    await this.tgOtp.sendOtp({ type: EVerificationTypes.RESEND_OTP, phone });
                } else {
                    try {
                        await this.tgOtp.sendOtp({ type: EVerificationTypes.RESET_PASSWORD, phone });
                    } catch (err: any) {
                        const msg = err?.response || err?.message || '';
                        if (msg === 'Code already sent to user') {
                            await this.tgOtp.sendOtp({ type: EVerificationTypes.RESEND_OTP, phone });
                        } else {
                            // fall back to REGISTER if business rules allow
                            await this.tgOtp.sendOtp({ type: EVerificationTypes.REGISTER, phone });
                        }
                    }
                }

                await ctx.reply('✅ Raqam ulandi. OTP kodingiz yuborildi. Ilovaga qaytib tasdiqlang.', {
                    reply_markup: { remove_keyboard: true },
                });

            } catch (err) {
                const msg = (err as any)?.response || (err as any)?.message || '';
                // if still hit "already sent", make it idempotent here as well
                if (msg === 'Code already sent to user') {
                    try {
                        await this.tgOtp.sendOtp({ type: EVerificationTypes.RESEND_OTP, phone });
                        await ctx.reply('✅ OTP qayta yuborildi. Ilovaga qaytib tasdiqlang.', {
                            reply_markup: { remove_keyboard: true },
                        });
                        return;
                    } catch { }
                }
                // generic error
                await ctx.reply('Xatolik yuz berdi. Keyinroq urinib ko‘ring.', {
                    reply_markup: { remove_keyboard: true },
                });
                throw err;
            }
        });



        // Launch (polling)
        this.bot.launch()
            .then(() => this.logger.log('Telegram bot launched (polling)'))
            .catch((err) => this.logger.error('Bot launch error', err));
    }

    async onModuleDestroy() {
        try {
            await this.bot.stop('nest_shutdown');
        } catch (e) {
            this.logger.warn('Bot stop failed', e as any);
        }
    }

    // Helper: normalize to +998... (E.164-like)
    private normalizePhone(input?: string): string | null {
        if (!input) return null;
        let p = input.trim().replace(/\s+/g, '');
        if (!p.startsWith('+')) p = '+' + p;
        return p;
    }
}
