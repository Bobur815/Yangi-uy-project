import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsEnum, IsMobilePhone, IsNotEmpty, IsString, Matches } from "class-validator";
import { EVerificationTypes } from "src/common/types/everification-type";

export class SendOtpDto{

    @ApiProperty({
        enum: EVerificationTypes
    })
    @IsNotEmpty()
    @IsEnum(EVerificationTypes)
    type:EVerificationTypes

    @ApiProperty({
        description:'User email',
        example:'example@gmail.com'
    })
    @IsNotEmpty()
    @IsEmail()
    email: string;
}


export class VerifyOtpDto extends SendOtpDto{
    @ApiProperty({
        description: 'One-time password sent via Email',
        example: '123456'
    })
    @IsString()
    @Matches(/^\d{6}$/, {
        message: 'OTP code must be 6 digits',
    })
    otpCode: string;
}