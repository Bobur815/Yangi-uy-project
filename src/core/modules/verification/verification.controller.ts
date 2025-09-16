import { Body, Controller, Post, UsePipes, ValidationPipe } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { SendOtpDto, VerifyOtpDto } from './dto/verification.dto';
import { EVerificationTypes } from 'src/common/types/everification-type';
import { TelegramOtpService } from 'src/core/modules/verification/telegram/telegram-otp.service';

@ApiTags('Verification')
@Controller('telegram')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class VerificationController {
    constructor(private readonly tgOtp: TelegramOtpService){}

   @ApiProperty({
    description: `Valid types:
    ${EVerificationTypes.REGISTER},
    ${EVerificationTypes.EDIT_PHONE},
    ${EVerificationTypes.RESET_PASSWORD}`
   })
   @Post('send-otp')
   sendOtp(@Body() body: SendOtpDto){
    return this.tgOtp.sendOtp(body)
   }

   @Post('verify')
   verifyOtp(@Body() body:VerifyOtpDto){
    return this.tgOtp.verifyOtp(body)
   }
}
