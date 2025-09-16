import {
    Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UploadedFiles, UseGuards, UseInterceptors, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/core/decorators/role.decorator';
import { Role } from '@prisma/client';
import { uploadListingMixed } from 'src/common/upload/upload.util';
import { CreateListingDto } from './dto/create-listing.dto';
import { ListingsService } from './listings.service';
import { ApiConsumes } from '@nestjs/swagger';
import { SortKey } from 'src/common/utils/FindPublicArgs';

@Controller('listings')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class ListingsController {
    constructor(private readonly listings: ListingsService) { }

    @Get('my')
    @UseGuards(AuthGuard('jwt'))

    async myListings(
        @Req() req: any,
        @Query('page') page = '1',
        @Query('limit') limit = '10',
        @Query('status') status?: 'ACTIVE' | 'INACTIVE',
        @Query('q') q?: string,
    ) {
        const userId = req.user.id;
        return this.listings.findMine(userId, { page: +page, limit: +limit, status, q });
    }

    @Delete(':id')
    @UseGuards(AuthGuard('jwt'))

    async deleteMine(@Req() req: any, @Param('id') id: string) {
        return this.listings.deleteMine(req.user.id, id);
    }

    @Patch(':id')
    @UseGuards(AuthGuard('jwt'))

    @ApiConsumes('multipart/form-data')
    @UseInterceptors(uploadListingMixed(12, 5))
    async updateMine(
        @Req() req: any,
        @Param('id') id: string,
        @Body() body: any,
    ) {
        const files = (req.files || {}) as {
            photos?: Express.Multer.File[];
            docs?: Express.Multer.File[];
        };
        return this.listings.updateMine(req.user.id, id, body, files);
    }

    @Get(':id')
    async getOne(@Param('id') id: string) {
        return this.listings.getPublic(id);
    }

    @Get()
    async getAll(
        @Query('page') page = '1',
        @Query('limit') limit = '12',
        @Query('q') q?: string,
        @Query('region') region?: string,
        @Query('district') district?: string,
        @Query('rooms') rooms?: string,
        @Query('priceMin') priceMin?: string,
        @Query('priceMax') priceMax?: string,
        @Query('sort') sort?: SortKey,
        @Query('deal') deal?: 'RENT' | 'SALE',
        @Query('rentTerm') rentTerm?: 'DAILY' | 'MONTHLY' | 'LONG_TERM',
        @Query('categoryId') categoryId?: string,) {
        const listings = await this.listings.findPublic({ limit, page, q, region, district, rooms, priceMin, priceMax, sort, deal, rentTerm, categoryId });
        return listings
    }

    @Post()
    @UseGuards(AuthGuard('jwt'))

    @Roles(Role.SELLER, Role.AGENT)
    @UseInterceptors(uploadListingMixed(12, 5))
    async create(@Req() req: any, @Body() payload: CreateListingDto) {
        const ownerId = req.user?.id;

        const files = (req.files || {}) as {
            photos?: Express.Multer.File[];
            docs?: Express.Multer.File[];
        };

        return this.listings.create(ownerId, payload, files);
    }
}
