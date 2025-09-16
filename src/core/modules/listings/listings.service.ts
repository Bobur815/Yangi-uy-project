import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/core/database/prisma.service';
import { CreateListingDto } from './dto/create-listing.dto';
import { toPublicUrl } from 'src/common/upload/upload.util';
import { Prisma, Status } from '@prisma/client';
import { FindPublicArgs } from 'src/common/utils/FindPublicArgs';

@Injectable()
export class ListingsService {
    constructor(private prisma: PrismaService) { }

    async findPublic(params: FindPublicArgs) {
        const {
            page = 1,
            limit = 12,
            q,
            region,
            district,
            rooms,
            priceMin,
            priceMax,
            sort = 'new',
            deal,
            rentTerm,
            categoryId,
        } = params;

        const safePage = Math.max(1, Number(page) || 1);
        const safeLimit = Math.min(100, Math.max(1, Number(limit) || 12));
        const skip = (safePage - 1) * safeLimit;
        const take = safeLimit;

        let minP = typeof priceMin === 'number' ? priceMin : undefined;
        let maxP = typeof priceMax === 'number' ? priceMax : undefined;
        if (minP != null && maxP != null && minP > maxP) {
            const t = minP;
            minP = maxP;
            maxP = t;
        }

        const searchOR: Prisma.ListingWhereInput[] = q
            ? [
                { title: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
                { address: { contains: q, mode: 'insensitive' } },
                { region: { contains: q, mode: 'insensitive' } },
                { district: { contains: q, mode: 'insensitive' } },
            ]
            : [];

        let roomsFilter: Prisma.ListingWhereInput | undefined;
        if (rooms) {
            if (rooms === '4+') {
                roomsFilter = {
                    OR: [{ rooms: '4+' }, { bedrooms: { gte: 4 } }],
                };
            } else {
                // numeric string like '1','2','3','4'
                const n = Number(rooms);
                roomsFilter = Number.isFinite(n)
                    ? { OR: [{ rooms }, { bedrooms: n }] }
                    : { rooms }; // fallback to string equality
            }
        }

        const where: Prisma.ListingWhereInput = {
            status: Status.ACTIVE,
            ...(searchOR.length ? { OR: searchOR } : {}),
            ...(region ? { region } : {}),
            ...(district ? { district } : {}),
            ...(roomsFilter ? roomsFilter : {}),
            ...(minP != null || maxP != null
                ? {
                    price: {
                        ...(minP != null ? { gte: minP } : {}),
                        ...(maxP != null ? { lte: maxP } : {}),
                    },
                }
                : {}),
            ...(deal ? { deal } : {}),
            ...(deal === 'RENT' && rentTerm ? { rentTerm } : {}),
            ...(categoryId != null
                ? { categoryId: Number(categoryId) }
                : {}),
        };

        const orderBy: Prisma.ListingOrderByWithRelationInput[] = (() => {
            switch (sort) {
                case 'price_asc':
                    return [{ price: 'asc' }, { createdAt: 'desc' }];
                case 'price_desc':
                    return [{ price: 'desc' }, { createdAt: 'desc' }];
                case 'new':
                default:
                    return [{ createdAt: 'desc' }];
            }
        })();

        const [total, items] = await this.prisma.$transaction([
            this.prisma.listing.count({ where }),
            this.prisma.listing.findMany({
                where,
                orderBy,
                skip,
                take,
                include: {
                    photos: {
                        select: { id: true, url: true, orderIndex: true },
                        orderBy: [{ orderIndex: 'asc' }, { id: 'asc' }],
                    },
                },
            }),
        ]);

        return {
            items,
            total,
            page: safePage,
            limit: safeLimit,
        };
    }

    async getPublic(id: string) {
        const listing = await this.prisma.listing.findUnique({ where: { id } })
        return listing
    }

    async findMine(userId: string, { page, limit, status, q }: any) {
        const where: any = { sellerId: userId, deletedAt: null };
        if (status && status !== 'ALL') where.status = status;
        if (q) where.title = { contains: q, mode: 'insensitive' };

        const [data, total] = await this.prisma.$transaction([
            this.prisma.listing.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
                select: {
                    id: true, title: true, deal: true, price: true, currency: true,
                    region: true, district: true, status: true, createdAt: true,
                },
            }),
            this.prisma.listing.count({ where }),
        ]);

        return { data, total, page, limit };
    }

    async deleteMine(userId: string, id: string) {
        const found = await this.prisma.listing.findFirst({ where: { id, sellerId: userId } });
        if (!found) throw new Error('Not found or forbidden');
        await this.prisma.listing.delete({ where: { id } });
        return { ok: true };
    }

    async updateMine(userId: string, id: string, body: any, files: any) {
        const found = await this.prisma.listing.findFirst({ where: { id, sellerId: userId } });
        if (!found) throw new Error('Not found or forbidden');
        const updated = await this.prisma.listing.update({
            where: { id },
            data: {
                title: body.title ?? undefined,
                description: body.description ?? undefined,
                price: body.price != null ? Number(body.price) : undefined,
                currency: body.currency ?? undefined,
                status: body.status ?? undefined,
                deal: body.deal ?? undefined,
                rentTerm: body.rentTerm ?? undefined,
                availableFrom: body.availableFrom ?? undefined,
                country: body.country ?? undefined,
                region: body.region ?? undefined,
                district: body.district ?? undefined,
                address: body.address ?? undefined,
                zip: body.zip ?? undefined,
                rooms: body.rooms ?? undefined,
                bedrooms: body.bedrooms != null ? Number(body.bedrooms) : undefined,
                bathrooms: body.bathrooms != null ? Number(body.bathrooms) : undefined,
                area_m2: body.area_m2 != null ? Number(body.area_m2) : undefined,
                land_area_m2: body.land_area_m2 != null ? Number(body.land_area_m2) : undefined,
                floor: body.floor != null ? Number(body.floor) : undefined,

                photos: files.photos ? {
                    deleteMany: {},
                    create: (files.photos || []).map((f: any, idx: number) => ({ url: toPublicUrl(f, 'listings/mixed'), orderIndex: idx })),
                } : undefined,
            },
            select: { id: true },
        });
        return { data: updated };
    }

    async create(
        ownerId: string,
        payload: CreateListingDto,
        files: { photos?: Express.Multer.File[] }
    ) {
        const photoUrls = (files.photos || []).map(f => toPublicUrl(f, 'listings/mixed'));
        if (!photoUrls.length) {
            throw new BadRequestException('Photos not found');
        }

        const created = await this.prisma.listing.create({
            data: {
                title: payload.title,
                description: payload.description,
                price: payload.price,
                currency: payload.currency,               // 'UZS' | 'USD' etc. (enum)
                deal: payload.deal,                       // 'RENT' | 'SALE'
                rentTerm: payload.rentTerm ?? null,       // 'MONTHLY' | 'YEARLY' | null
                availableFrom: payload.availableFrom ?? null,
                rooms: payload.rooms,
                country: payload.country,
                region: payload.region,
                district: payload.district,
                address: payload.address ?? null,
                zip: payload.zip ?? null,

                bedrooms: payload.bedrooms ?? null,
                bathrooms: payload.bathrooms ?? null,
                area_m2: payload.area_m2 ?? null,
                land_area_m2: payload.land_area_m2 ?? null,
                floor: payload.floor ?? null,

                status: 'ACTIVE',
                sellerId: ownerId,
                categoryId: payload.categoryId,

                photos: {
                    create: photoUrls.map((url, idx) => ({
                        url,
                        orderIndex: idx,
                    })),
                },
            },
            select: { id: true, title: true },
        });

        return { data: created };
    }
}
