import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiQuery, ApiTags, ApiBody } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';

import { UsersService } from './users.service';
import { UsersQueryDto } from './dto/user-query.dto';
import UpdateMeDto from './dto/update-me.dto';
import AdminUpdateUserDto from './dto/admin-update-user.dto';

import { Roles } from 'src/core/decorators/role.decorator';
import { toPublicUrl, uploadAvatar } from 'src/common/upload/upload.util';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(AuthGuard('jwt'))
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** ========== GET LISTS (with filters) ========== */

  @Get()
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'createdFrom', required: false })
  @ApiQuery({ name: 'createdTo', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'hasAvatar', required: false, description: 'true | false' })
  @ApiQuery({ name: 'isDisabled', required: false, description: 'true | false' })
  async getAll(@Query() q: UsersQueryDto) {
    return this.users.findUsers({ ...q });
  }

  @Get('sellers')
  async getSellers(@Query() q: UsersQueryDto) {
    return this.users.findUsers({ ...q, role: 'SELLER' });
  }

  @Get('agents')
  async getAgents(@Query() q: UsersQueryDto) {
    return this.users.findUsers({ ...q, role: 'AGENT' });
  }

  /** ========== UPDATE (self) ========== */

  @Patch('me')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Update profile. Send fields you want to change. Avatar is optional.',
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string', example: 'John Doe' },
        email: { type: 'string', example: 'john@example.com' },
        avatar: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(uploadAvatar()) 
  async updateMe(
    @Req() req: any,
    @Body() body: UpdateMeDto,
    @UploadedFile() avatar?: Express.Multer.File,
  ) {
    const userId = req.user.id;
    const avatarUrl = avatar ? toPublicUrl(avatar, 'avatars') : undefined;
    return this.users.updateMe(userId, body, avatarUrl);
  }

  @Patch('me/avatar')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Upload/replace avatar only (field: avatar)',
    schema: {
      type: 'object',
      properties: { avatar: { type: 'string', format: 'binary' } },
      required: ['avatar'],
    },
  })
  @UseInterceptors(uploadAvatar())
  async updateMyAvatar(@Req() req: any, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Avatar is required');
    const avatarUrl = toPublicUrl(file, 'avatars');
    return this.users.updateMe(req.user.id, {}, avatarUrl);
  }

  /** ========== UPDATE (admin) ========== */

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Admin update user (fields optional). Avatar field name: avatar',
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string', example: 'Agent Alice' },
        email: { type: 'string', example: 'agent.alice@yoursite.uz' },
        role: { type: 'string', enum: ['USER', 'SELLER', 'AGENT', 'ADMIN'] },
        isDisabled: { type: 'boolean', example: false },
        avatar: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(uploadAvatar())
  async adminUpdateUser(
    @Param('id') id: string,
    @Body() body: AdminUpdateUserDto,
    @UploadedFile() avatar?: Express.Multer.File,
  ) {
    const avatarUrl = avatar ? toPublicUrl(avatar, 'avatars') : undefined;
    return this.users.adminUpdateUser(id, body, avatarUrl);
  }

  /** ========== DELETE PROFILE (self -> soft/sanitize) ========== */

  @Delete('me')
  async deleteMyProfile(@Req() req: any) {
    return this.users.deactivateMyProfile(req.user.id);
  }

  /** ========== DELETE (admin -> hard) ========== */

  @Delete(':id')
  @Roles(Role.ADMIN)
  async adminDelete(@Param('id') id: string) {
    return this.users.adminHardDelete(id);
  }
}
