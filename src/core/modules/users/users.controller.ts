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
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiQuery, ApiTags, ApiBody, ApiOkResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';

import { UsersService } from './users.service';
import { UsersQueryDto } from './dto/user-query.dto';
import AdminUpdateUserDto from './dto/admin-update-user.dto';

import { Roles } from 'src/core/decorators/role.decorator';
import { toPublicUrl, uploadAvatar } from 'src/common/upload/upload.util';
import { UpdateMeDto } from './dto/update-me.dto';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('users')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class UsersController {
  constructor(private readonly users: UsersService) { }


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

  @Get('me')
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            email: { type: 'string' },
            fullName: { type: 'string' },
            role: { type: 'string', enum: ['USER', 'SELLER', 'AGENT', 'ADMIN'] },
            avatarUrl: { type: 'string', nullable: true },
          },
        },
      },
    },
  })
  async me(@Req() req: any) {
    const userId = req.user?.sub || req.user?.id;
    const user = await this.users.findPublicById(userId);
    const { data } = user;
    return { data };
  }

  @Get('sellers')
  async getSellers(@Query() q: UsersQueryDto) {
    return this.users.findUsers({ ...q, role: 'SELLER' });
  }

  @Get('agents')
  async getAgents(@Query() q: UsersQueryDto) {
    return this.users.findUsers({ ...q, role: 'AGENT' });
  }


  @Patch('me')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Update profile. Send fields you want to change. Avatar is optional.',
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string', example: 'John Doe' },
        // email removed (not editable now)
        avatar: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(uploadAvatar()) // expects field name "avatar"
  async updateMe(
    @Req() req: any,
    @Body() body: UpdateMeDto,
    @UploadedFile() avatar?: Express.Multer.File,
  ) {
    const userId = req.user?.sub || req.user?.id;
    
    if (!userId) {
      throw new UnauthorizedException('Unauthorized');
    }
    
    
    const nothingToUpdate = !body?.fullName && !avatar;
    if (nothingToUpdate) {
      throw new BadRequestException('Nothing to update');
    }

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
    const updatedProfile = await this.users.updateMe(req.user.id, {}, avatarUrl);
    console.log(updatedProfile);
    
    return updatedProfile
  }


  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Admin update user (fields optional). Avatar field name: avatar',
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string', example: 'Agent Alice' },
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


  @Delete('me')
  async deleteMyProfile(@Req() req: any) {
    return this.users.deactivateMyProfile(req.user.id);
  }


  @Delete(':id')
  @Roles(Role.ADMIN)
  async adminDelete(@Param('id') id: string) {
    return this.users.adminHardDelete(id);
  }
}
