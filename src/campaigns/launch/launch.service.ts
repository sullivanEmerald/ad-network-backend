import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CampaignLaunch, CampaignLaunchDocument } from './schemas/launch.schema';
import { Campaign, CampaignDocument } from '../schemas/campaign.schema';
import { CreativeDocument, Creative } from '../../creative/schema/creative.schema';
import { UserDocument, User } from '../../users/schemas/user.schema';
import { ReviveService } from '../../revive/revive.service';
import { Advertiser, AdvertiserDocument } from '../../advertisers/schema/advertiser.schema';

@Injectable()
export class LaunchService {
    private readonly logger = new Logger(LaunchService.name);
    constructor(
        @InjectModel(CampaignLaunch.name) private campaignLaunchModel: Model<CampaignLaunchDocument>,
        @InjectModel(Campaign.name) private campaignModel: Model<CampaignDocument>,
        @InjectModel(Creative.name) private creativeModel: Model<CreativeDocument>,
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        @InjectModel(Advertiser.name) private advertiserModel: Model<AdvertiserDocument>,
        private readonly reviveService: ReviveService,
    ) { }

    async launchCampaign(campaignId: string, advertiserId: string): Promise<any> {
        const campaign = await this.campaignModel.findOne({ _id: campaignId, advertiserId }).exec();

        if (!campaign) {
            this.logger.error(`Campaign with ID ${campaignId} not found for advertiser ${advertiserId}`);
            throw new NotFoundException(`campaign not found`);
        }

        const advertiser = await this.advertiserModel.findOne({ _id: advertiserId }).exec();

        if (!advertiser || !advertiser.reviveAdvertiserId) {
            this.logger.error(`Advertiser with ID ${advertiserId} not found`);
            throw new NotFoundException(`advertiser not found`);
        }

        const creatives = await this.creativeModel.find({ campaignId: campaign._id }).exec();

        if (creatives.length === 0) {
            this.logger.error(`No creatives found for campaign with ID ${campaignId}`);
            throw new BadRequestException(`no creatives found for campaign`);
        }

        const reviveCampaignId = await this.reviveService.createReviveCampaign(campaign, advertiser.reviveAdvertiserId, creatives);

        campaign.reviveCampaignId = reviveCampaignId;
        await campaign.save();


    }
}
