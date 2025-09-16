import { Currency, Deal, RentTerm } from '@prisma/client';
import {
  IsEnum, IsInt, IsOptional, IsString, IsDateString, Min, IsNumber, ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

const toNumber = ({ value }: { value: any }) =>
  value === '' || value === null || value === undefined ? undefined : Number(value);

const emptyToUndefined = ({ value }: { value: any }) =>
  value === '' ? undefined : value;

export class CreateListingDto {
  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @Transform(toNumber)
  @IsInt()
  @Min(0)
  price!: number;

  @IsEnum(Currency)
  currency!: Currency;

  @IsEnum(Deal)
  deal!: Deal;

  @ValidateIf(o => o.deal === 'RENT')
  @IsEnum(RentTerm)
  rentTerm?: RentTerm;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsDateString()
  availableFrom?: string;

  @IsString()
  country!: string;

  @IsString()
  region!: string;

  @IsString()
  district!: string;

  @IsString()
  rooms: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  address?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  zip?: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  bedrooms?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  bathrooms?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  area_m2?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  land_area_m2?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  floor?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @Transform(toNumber)
  @IsInt()
  categoryId!: number;
}
