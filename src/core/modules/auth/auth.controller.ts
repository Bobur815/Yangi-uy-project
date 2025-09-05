import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register-dto';
import { LoginDto } from './dto/login-dto';
import { AuthGuard } from '@nestjs/passport';
import { Response } from 'express';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('register')
    @ApiOperation({ summary: 'Register a new user with email, password, fullName and OTP code' })
    @ApiBody({ type: RegisterDto })
    @ApiCreatedResponse({
        description: 'User registered and tokens issued',
        type: Object,
        example: { accessToken: '...', refreshToken: '...' },
    })
    async register(@Body() payload: RegisterDto) {
        return this.authService.register(payload);
    }

    @Post('login')
    @ApiOperation({ summary: 'Login user with email and password' })
    @ApiBody({ type: LoginDto })
    @ApiOkResponse({
        description: 'User logged in and tokens issued',
        type: Object,
        example: { accessToken: '...', refreshToken: '...' },
    })
    async login(@Body() payload: LoginDto) {
        return this.authService.login(payload);
    }

    /** ---------------- Google OAuth ---------------- */

    // Step 1: redirect the user to Google
    @Get('google')
    @UseGuards(AuthGuard('google'))
    async googleAuth() {
        // Passport handles the redirect
    }

    // Step 2: Google OAuth callback
    @Get('google/callback')
    @UseGuards(AuthGuard('google'))
    async googleCallback(@Req() req: any, @Res() res: Response) {
        const { accessToken, refreshToken } = await this.authService.googleLoginOrLink(req.user);

        this.authService.setAuthCookies(res, { accessToken, refreshToken });
        const redirectTo = process.env.FRONTEND_URL ?? 'http://localhost:5173';
        return res.redirect(redirectTo);

        
    }
}
