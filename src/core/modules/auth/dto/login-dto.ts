// login.dto.ts
import { IsString, MinLength, Matches } from 'class-validator';
import { Transform } from 'class-transformer';

export class LoginDto {
  @Transform(({ value }) => {
    if (!value) return value;
    let p = String(value).trim().replace(/\s+/g, '');
    if (!p.startsWith('+')) p = '+' + p;
    return p;
  })
  @IsString()
  @Matches(/^\+\d{7,16}$/, { message: 'Invalid phone' })
  phone: string;

  @IsString()
  @MinLength(6)
  password: string;
}
