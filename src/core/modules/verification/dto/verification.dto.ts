import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsEnum, IsMobilePhone, IsNotEmpty, IsString, Matches } from "class-validator";
import { EVerificationTypes } from "src/common/types/everification-type";

export class SendOtpDto {

    @ApiProperty({
        enum: EVerificationTypes
    })
    @IsNotEmpty()
    @IsEnum(EVerificationTypes)
    type: EVerificationTypes

    @Transform(({ value }) => {
        if (!value) return value;
        let p = String(value).trim().replace(/\s+/g, '');
        if (!p.startsWith('+')) p = '+' + p;
        return p;
    })
    @IsString()
    phone: string;
}


export class VerifyOtpDto extends SendOtpDto {
    @ApiProperty({
        description: 'One-time password sent via Telegram account',
        example: '123456'
    })
    @Transform(({ value }) => {
        if (!value) return value;
        const s = String(value).replace(/\D/g, '');
        return s.slice(0, 6);
    })
    @Matches(/^\d{6}$/, {
        message: 'OTP code must be 6 digits',
    })
    otpCode: string;

    tgOtpToken?: string;
}