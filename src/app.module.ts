import { Module } from '@nestjs/common';
import { UsersModule } from './core/modules/users/users.module';
import { AuthModule } from './core/modules/auth/auth.module';
import { ListingsModule } from './core/modules/listings/listings.module';
import { ContactsModule } from './core/modules/contacts/contacts.module';
import { FavoriteModule } from './core/modules/favorite/favorite.module';
import { ConfigModule } from '@nestjs/config';
import { AdminSeeder } from './core/database/seed/admin.seedors';
import { CategorySeeder } from './core/database/seed/category.seeder';
import { DemoUserSeeder } from './core/database/seed/demo-users.seeder';
import { CategoriesModule } from './core/modules/categories/categories.module';

@Module({
  imports: [
    ConfigModule.forRoot({isGlobal:true}),
    UsersModule, AuthModule, ListingsModule, ContactsModule, FavoriteModule, CategoriesModule],
    providers: [AdminSeeder, CategorySeeder, DemoUserSeeder],
})
export class AppModule {}
