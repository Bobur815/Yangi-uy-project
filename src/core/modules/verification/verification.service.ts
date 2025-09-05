import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { SendOtpDto, VerifyOtpDto } from './dto/verification.dto';
import { RedisService } from 'src/common/redis/redis.service';
import { PrismaService } from 'src/core/database/prisma.service';
import { AppMailerService } from 'src/common/mailer/mailer.service';
import { EVerificationTypes, ICheckOtp } from 'src/common/types/everification-type';
import { generateOtp } from 'src/common/utils/generate-otp';

@Injectable()
export class VerificationService {

    constructor(
        private readonly prisma: PrismaService,
        private readonly mailService: AppMailerService,
        private readonly redis: RedisService
    ) { }

    public getKey(type: EVerificationTypes, email: string, confirmation?: boolean) {
        const storeKeys: Record<EVerificationTypes, string> = {
            [EVerificationTypes.REGISTER]: 'reg_',
            [EVerificationTypes.EDIT_EMAIL]: 'edph_',
            [EVerificationTypes.RESET_PASSWORD]: 'respass_',
            [EVerificationTypes.RESEND_OTP]: 'resend_',
        };

        let key = storeKeys[type]
        if (confirmation) {
            key += 'cfm_'
        }

        key += email
        return key
    }

    private async throwIfUserExists(email: string) {
        const user = await this.prisma.user.findFirst({
            where: {
                email: email
            }
        })
        // if (user) {
        //     throw new HttpException('email already used', HttpStatus.BAD_REQUEST)
        // }
        return user
    }

    private async throwIfUserNotExists(email: string) {
        const user = await this.prisma.user.findFirst({
            where: {
                email
            }
        })
        if (!user) {
            throw new HttpException('User not found', HttpStatus.BAD_REQUEST)
        }
        return user
    }

    async sendOtp(payload: SendOtpDto) {
        const { type, email } = payload;

        const RESEND_OTP =
            (global as any).EVerificationTypes?.RESEND_OTP ?? 'resend_otp';

        const isResend =
            type === RESEND_OTP ||
            type === (EVerificationTypes as any)?.RESEND_OTP ||
            type === 'resend_otp';

        const TTL_SECONDS = 600;
        let otp: string;
        let key: string | undefined;

        if (isResend) {
            const candidateTypes = [
                EVerificationTypes.REGISTER,
                EVerificationTypes.RESET_PASSWORD,
                EVerificationTypes.EDIT_EMAIL,
            ];

            let foundSession: string | null = null;

            for (const t of candidateTypes) {
                const k = this.getKey(t, email);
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
                otp = foundSession as unknown as string;
            }
        } else {
            key = this.getKey(type, email);

            const session = await this.redis.get(key);
            if (session) {
                throw new HttpException(
                    'Code already sent to user',
                    HttpStatus.BAD_REQUEST,
                );
            }

            switch (type) {
                case EVerificationTypes.REGISTER:
                    await this.throwIfUserExists(email);
                    break;
                case EVerificationTypes.RESET_PASSWORD:
                case EVerificationTypes.EDIT_EMAIL:
                    await this.throwIfUserNotExists(email);
                    break;
                default:
                    throw new HttpException(
                        'Invalid verification type',
                        HttpStatus.BAD_REQUEST,
                    );
            }

            otp = generateOtp();

            await this.redis.set(key, JSON.stringify(otp), TTL_SECONDS);
        }

        try {
            await this.mailService.sendVerificationCode(email, otp);
            return { message: isResend ? 'Code resent' : 'Confirmation code sent' };
        } catch (error) {
            if (!isResend && key) {
                try {
                    await this.redis.del(key);
                } catch { }
            }
            throw new HttpException(
                'Failed to send verification code',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }


    async verifyOtp(payload: VerifyOtpDto) {
        const { type, email, otpCode } = payload
        const session = await this.redis.get(this.getKey(type, email))

        if (!session) {

            throw new HttpException('OTP expired', HttpStatus.BAD_REQUEST)
        }

        if (otpCode !== JSON.parse(session)) {
            throw new HttpException('Invalid OTP!', HttpStatus.BAD_REQUEST)
        }

        await this.redis.del(this.getKey(type, email));
        await this.redis.set(
            this.getKey(type, email, true),
            JSON.stringify(otpCode),
            600
        );

        return {
            success: true,
            message: 'Verification successfull'
        }
    }

    public async checkConfirmOtp(payload: ICheckOtp) {
        const { type, email, otp } = payload
        const session = await this.redis.get(this.getKey(type, email, true))

        if (!session) {
            throw new HttpException('OTP expired or incorrect data!', HttpStatus.BAD_REQUEST)
        }

        if (otp !== JSON.parse(session)) {
            throw new HttpException('Invalid OTP!', HttpStatus.BAD_REQUEST)
        }

        await this.redis.del(this.getKey(type, email, true))
        return true
    }
}
