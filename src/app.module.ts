import { Module } from '@nestjs/common';
import { UsersModule } from './core/modules/users/users.module';
import { AuthModule } from './core/modules/auth/auth.module';
import { ListingsModule } from './core/modules/listings/listings.module';
import { ContactsModule } from './core/modules/contacts/contacts.module';
import { PhotosModule } from './core/modules/photos/photos.module';
import { FavoriteModule } from './core/modules/favorite/favorite.module';

@Module({
  imports: [UsersModule, AuthModule, ListingsModule, ContactsModule, PhotosModule, FavoriteModule],
})
export class AppModule {}
