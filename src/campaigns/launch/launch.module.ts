import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CampaignLaunch, CampaignLaunchSchema } from './schemas/launch.schema';
import { LaunchService } from './launch.service';
import { CreativeModule } from '../../creative/creative.module';
import { CampaignsModule } from '../campaigns.module';
import { ZoneModule } from '../../zone/zone.module';
import { ReviveModule } from '../../revive/revive.module';
import { UsersModule } from '../../users/users.module'
import { ReviveService } from '../../revive/revive.service';
import { Advertiser, AdvertiserSchema } from '../../advertisers/schema/advertiser.schema';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: CampaignLaunch.name, schema: CampaignLaunchSchema },
            { name: Advertiser.name, schema: AdvertiserSchema },
        ]),
        CreativeModule,
        CampaignsModule,
        ZoneModule,
        ReviveModule,
        UsersModule
    ],
    providers: [LaunchService, ReviveService],
})
export class LaunchModule { }
