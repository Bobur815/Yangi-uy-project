import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register-dto';
import { LoginDto } from './dto/login-dto';
import { AuthGuard } from '@nestjs/passport';
import { Request, Response } from 'express';
import { CheckPhoneDto } from './dto/check-phone.dto';
import { RefreshTokenDto } from './dto/refreshToken.dto';

@ApiTags('Auth')
@Controller('auth')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    // auth.controller.ts
    @Post('register')
    @ApiOperation({ summary: 'Register a new user with phone, password, fullName (OTP already verified)' })
    @ApiCreatedResponse({
        description: 'User registered and tokens issued',
        schema: {
            example: {
                accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                user: {
                    id: 'uuid',
                    fullName: 'Alice',
                    phone: '+998901234567',
                    role: 'USER',
                    avatarUrl: null,
                },
            },
        },
    })
    async register(@Body() payload: RegisterDto, @Res({ passthrough: true }) res: Response) {
        const result = await this.authService.register(payload);

        this.authService.setRefreshCookie(res, result.refreshToken);

        return { accessToken: result.accessToken, user: result.user };
    }


    @Post('login')
    @HttpCode(200)
    @ApiOperation({ summary: 'Login user with phone and password' })
    @ApiBody({ type: LoginDto })
    @ApiOkResponse({ description: 'Tokens issued', schema: { example: { accessToken: '...', refreshToken: '...' } } })
    async login(@Body() payload: LoginDto, @Res({ passthrough: true }) res: Response) {
        const result = await this.authService.login(payload); // returns { accessToken, refreshToken, user }
        this.authService.setRefreshCookie(res, result.refreshToken); // <-- set cookie now
        return { accessToken: result.accessToken, user: result.user };
    }

    @Post('check-phone')
    async checkPhone(@Body() payload: CheckPhoneDto) {
        console.log(payload.phone);

        return this.authService.checkPhone(payload.phone)
    }

    @Post('refresh')
    @HttpCode(200)
    async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const incoming = dto.refreshToken || req.cookies?.refresh_token;
        const result = await this.authService.refreshTokens(incoming);

        this.authService.setRefreshCookie(res, result.refreshToken);

        return { accessToken: result.accessToken };
    }

    @Post('refresh-token')
    @HttpCode(200)
    async refreshToken(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
        return this.refresh(dto, req, res);
    }

    @Post('logout')
    @HttpCode(200)
    async logout(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const incoming = dto.refreshToken || req.cookies?.refresh_token;
        await this.authService.logout(incoming);
        res.clearCookie('refresh_token', { path: '/' });
        return { ok: true };
    }
}
