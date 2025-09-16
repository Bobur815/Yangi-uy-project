// src/core/modules/auth/dto/register.dto.ts
import { IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class RegisterDto {
  @IsString()
  fullName: string;

  @Transform(({ value }) => {
    if (!value) return value;
    let p = String(value).trim().replace(/\s+/g, '');
    if (!p.startsWith('+')) p = '+' + p;
    return p;
  })
  @Matches(/^\+\d{7,16}$/, { message: 'Invalid phone' })
  phone: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsOptional()
  @IsString()
  avatar?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  role?: string; // we'll enforce default USER in service
}
