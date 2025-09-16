import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from 'src/core/database/prisma.service';

@Injectable()
export class CategorySeeder implements OnModuleInit {
  private readonly logger = new Logger(CategorySeeder.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    const categories = [
      { name: 'house', imgUrl: '/uploads/category/house.jpg' },
      { name: 'apartment', imgUrl: '/uploads/category/apartment.jpg' },
      { name: 'villa', imgUrl: '/uploads/category/villa.jpg' },
      { name: 'land', imgUrl: '/uploads/category/land.jpg' },
      { name: 'office', imgUrl: '/uploads/category/office.jpg' },
      { name: 'shop', imgUrl: '/uploads/category/shop.jpg' },
      { name: 'garage', imgUrl: '/uploads/category/garage.jpg' },
      { name: 'warehouse', imgUrl: '/uploads/category/warehouse.jpg' },
      { name: 'farmhouse', imgUrl: '/uploads/category/farmhouse.jpg' },
    ];

    for (const cat of categories) {
      await this.prisma.category.upsert({
        where: { name: cat.name },
        update: { imgUrl: cat.imgUrl },
        create: cat,
      });
    }

    this.logger.log(`✅ Categories seeded (${categories.length} items)`);
  }
}
