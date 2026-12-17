import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdvertisersService } from './advertisers.service';
import { AdvertisersController } from './advertisers.controller';
import { UsersModule } from '../users/users.module';
import { AdvertisersRepository } from './advertisers.repositpory';
import { ReviveModule } from '../revive/revive.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { CreativeModule } from '../creative/creative.module';

@Module({
    imports: [
        ConfigModule,
        ReviveModule,
        UsersModule,
        CampaignsModule,
        CreativeModule,
    ],
    providers: [AdvertisersService, AdvertisersRepository],
    controllers: [AdvertisersController],
    exports: [AdvertisersService],
})
export class AdvertisersModule { }
