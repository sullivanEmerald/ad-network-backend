import { Module, forwardRef } from '@nestjs/common';
import { CreativeService } from './creative.service';
import { CreativeSchema, Creative } from './schema/creative.schema';
import { Campaign, CampaignSchema } from '../campaigns/schemas/campaign.schema';
import { MongooseModule } from '@nestjs/mongoose';
import { ReviveModule } from '../revive/revive.module';
import { CreativeController } from './creative.controller';
import { LinkedBanner, LinkedBannerSchema } from './schema/linked-banner.schema';
import { S3StorageService } from './s3-storage.service';
import { VideoMetadataService } from '../common/video-metadata.service';
import { ZoneModule } from '../zone/zone.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Creative.name, schema: CreativeSchema, },
      { name: LinkedBanner.name, schema: LinkedBannerSchema },
      { name: Campaign.name, schema: CampaignSchema, },
    ]),
    forwardRef(() => ReviveModule),
    forwardRef(() => ZoneModule),
  ],
  providers: [CreativeService, S3StorageService, VideoMetadataService],
  controllers: [CreativeController],
  exports: [CreativeService, MongooseModule]
})
export class CreativeModule { }
