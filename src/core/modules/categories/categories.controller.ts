import { Controller, Get } from '@nestjs/common';
import { PrismaService } from 'src/core/database/prisma.service';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getAll() {
    const categories = await this.prisma.category.findMany({
      select: {
        id: true,
        name: true,
        imgUrl: true,
      },
    });

    return { data: categories };
  }
}
