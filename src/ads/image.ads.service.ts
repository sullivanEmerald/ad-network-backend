import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { Creative, CreativeDocument } from '../creative/schema/creative.schema';// adjust path
import { buildImageFeedAd } from './builders/image-ad.builder';
import { FeedAdDto } from './dto/feed-ad.dto';
import { CreativeType } from '../creative/schema/creative.schema';

@Injectable()
export class ImageAdsService {
    constructor(
        @InjectModel(Creative.name) private creativeModel: Model<CreativeDocument>,
        private config: ConfigService,
    ) { }

    async getNextImageAd(): Promise<FeedAdDto | null> {
        const creative = await this.creativeModel
            .findOne({
                type: CreativeType.IMAGE,
                reviveBannerId: { $ne: null },
                assetUrl: { $ne: null },
            })
            .sort({ lastServedAt: 1 })
            .exec();

        if (!creative?.assetUrl || !creative.reviveBannerId) return null;

        await this.creativeModel.updateOne(
            { _id: creative._id },
            { lastServedAt: new Date() },
        );

        return buildImageFeedAd({
            bannerId: creative.reviveBannerId,
            campaignId: creative.reviveCampaignId,
            zoneId: this.config.get<number>('revive.imageZoneId')!,
            name: creative.name,
            imageUrl: creative.assetUrl,
            destinationUrl: creative.destinationUrl ?? '',
            width: creative.width ?? 0,
            height: creative.height ?? 0,
            deliveryBase: this.config.get<string>('revive.deliveryBase')!,
        });
    }
}