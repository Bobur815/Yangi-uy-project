// src/core/modules/auth/dto/check-phone.dto.ts
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class CheckPhoneDto {
  @Transform(({ value }) => {
    if (!value) return value;
    let p = String(value).trim().replace(/\s+/g, '');
    if (!p.startsWith('+')) p = '+' + p; // normalize to +E.164
    return p;
  })
  @IsString()
  @Matches(/^\+\d{7,16}$/, { message: 'Invalid phone' })
  phone: string;
}
