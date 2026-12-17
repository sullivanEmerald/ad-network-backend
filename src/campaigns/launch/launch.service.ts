import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CampaignLaunch, CampaignLaunchDocument } from './schemas/launch.schema';
import { Campaign, CampaignDocument } from '../schemas/campaign.schema';
import { CreativeDocument, Creative } from '../../creative/schema/creative.schema';
import { UserDocument, User } from '../../users/schemas/user.schema';
import { ReviveService } from '../../revive/revive.service';
import { Advertiser, AdvertiserDocument, AdvertiserUserDocument } from '../../advertisers/schema/advertiser.schema';
import { CampaignStatus } from "../schemas/campaign.schema";
import { TargetingService } from '../targeting.service';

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
        private readonly targetingService: TargetingService,
    ) { }

    private toObjectId(id: string): Types.ObjectId {
        if (!Types.ObjectId.isValid(id)) {
            throw new NotFoundException('Campaign not found');
        }

        return new Types.ObjectId(id);
    }

    async launchCampaign(campaignId: string, advertiserId: string): Promise<any> {

        const userId = this.toObjectId(advertiserId)

        try {
            const campaign = await this.campaignModel.findOne({ _id: campaignId, advertiser: userId }).exec();

            if (!campaign) {
                this.logger.error(`Campaign with ID ${campaignId} not found for advertiser ${advertiserId}`);
                throw new NotFoundException(`campaign not found`);
            }

            const advertiser = await this.userModel
                .findOne({ _id: advertiserId, accountType: 'Advertiser' })
                .exec() as unknown as AdvertiserUserDocument | null;

            if (!advertiser || !advertiser.reviveAdvertiserId) {
                this.logger.error(`Advertiser with ID ${advertiserId} not found`);
                throw new NotFoundException(`advertiser not found`);
            }

            const creatives = await this.creativeModel.find({ campaignId: campaign._id }).exec();

            if (creatives.length === 0) {
                this.logger.error(`No creatives found for campaign with ID ${campaignId}`);
                throw new BadRequestException(`no creatives found for campaign`);
            }

            if (campaign.startDate === null) {
                throw new BadRequestException('campaign start date is required');
            }

            const reviveCampaignId = await this.reviveService.addCampaign({
                advertiserId: advertiser.reviveAdvertiserId,
                campaignName: campaign.campaignName,
                startDate: campaign.startDate,
                endDate: campaign.endDate,
            });

            campaign.revive.reviveCampaignId = reviveCampaignId;
            await campaign.save();


            for (const creative of creatives) {
                if (creative.reviveBannerId) {
                    continue;
                }

                let reviveBannerId = await this.reviveService.addBanner({
                    campaignId: reviveCampaignId,
                    bannerName: creative.name,
                    // imageFilename: creative.fileName,
                    // imageContent: creative.fileContent,
                    destinationUrl: creative.destinationUrl,
                    assetUrl: creative.assetUrl,
                    width: creative.width,
                    height: creative.height
                });

                creative.reviveBannerId = reviveBannerId;
                await creative.save();
                console.log("creative", creative)
            }



            campaign.status = CampaignStatus.ACTIVE;
            campaign.launchedAt = new Date();
            await campaign.save();

            return await this.targetingService.linkCampaignToZone(reviveCampaignId);

        } catch (error) {
            this.logger.error(`Error launching campaign: ${error}`);
            throw new BadRequestException('Failed to launch campaign');


        }
    }
}
