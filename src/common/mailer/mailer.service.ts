import { Injectable } from '@nestjs/common';
import { MailerService as NestMailerService} from "@nestjs-modules/mailer"

@Injectable()
export class AppMailerService {
    constructor(private readonly mailerService: NestMailerService){}

    async sendVerificationCode(to: string, code: string) {
        return this.mailerService.sendMail({
          to,
          subject: 'Verify your email',
          template: 'index',
          context: { 
            code,
            expiresIn: 15,
            year: new Date().getFullYear(),
            },
        });
    }

    async sendPasswordResetCode(email: string, code: string) {
        return this.mailerService.sendMail({
          to: email,
          subject: 'Your Password Reset Code',
          template: 'reset-password', 
          context: {
            code,
            expiresIn: 15,             
            year: new Date().getFullYear()
          },
        });
      }
}
