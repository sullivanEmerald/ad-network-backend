import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CampaignLaunch, CampaignLaunchSchema } from './schemas/launch.schema';
import { LaunchService } from './launch.service';
import { CreativeModule } from '../../creative/creative.module';
import { CampaignsModule } from '../campaigns.module';
import { ZoneModule } from '../../zone/zone.module';
import { ReviveModule } from '../../revive/revive.module';
import { UsersModule } from '../../users/users.module'
import { ReviveService } from '../../revive/revive.service';
import { TargetingService } from '../targeting.service';
import { LaunchController } from './launch.controller';
import { Campaign, CampaignSchema } from '../schemas/campaign.schema';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: CampaignLaunch.name, schema: CampaignLaunchSchema },
            { name: Campaign.name, schema: CampaignSchema },
        ]),
        CreativeModule,
        forwardRef(() => CampaignsModule),
        ZoneModule,
        ReviveModule,
        UsersModule
    ],
    providers: [LaunchService, ReviveService],
    controllers: [LaunchController],
})
export class LaunchModule { }
