import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumberString, IsISO8601, IsIn } from 'class-validator';

export class UsersQueryDto {
  @ApiPropertyOptional({ description: 'Search by name, email, or address' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter: created from (ISO date string)' })
  @IsOptional()
  @IsISO8601()
  createdFrom?: string;

  @ApiPropertyOptional({ description: 'Filter: created to (ISO date string)' })
  @IsOptional()
  @IsISO8601()
  createdTo?: string;

  @ApiPropertyOptional({ description: 'Pagination offset (default 0)' })
  @IsOptional()
  @IsNumberString()
  offset?: number;

  @ApiPropertyOptional({ description: 'Pagination limit (default 10, max 100)' })
  @IsOptional()
  @IsNumberString()
  limit?: number;

  @ApiPropertyOptional({ description: 'Filter: has avatar (true/false)' })
  @IsOptional()
  @IsIn(['true', 'false'])
  hasAvatar?: string;

  @ApiPropertyOptional({ description: 'Filter: is disabled (true/false)' })
  @IsOptional()
  @IsIn(['true', 'false'])
  isDisabled?: string;
}
