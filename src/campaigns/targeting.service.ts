import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReviveService } from '../revive/revive.service';
import { Creative, CreativeDocument } from '../creative/schema/creative.schema';
import { Zone, ZoneDocument, LinkingMode, ZoneStatus } from '../zone/schema/zone.schema';
import {
    CampaignZoneLink,
    LinkInitiator,
    LinkStatus,
} from './schemas/campaign-zone.link';
import { Campaign, CampaignDocument, CampaignStatus } from './schemas/campaign.schema';
import { uniqueSizePairs, zoneSizeConditions } from "../zone/utils/zone-size.utils"
import { ConfigService } from '@nestjs/config';


@Injectable()
export class TargetingService {
    private readonly logger = new Logger(TargetingService.name);

    constructor(
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        @InjectModel(Campaign.name)
        private readonly campaignModel: Model<CampaignDocument>,
        @InjectModel(CampaignZoneLink.name)
        private readonly linkModel: Model<CampaignZoneLink>,
        @InjectModel(Creative.name)
        private readonly creativeModel: Model<CreativeDocument>,
        private readonly reviveService: ReviveService,
        private readonly configService: ConfigService,
    ) { }

    async applyAutomaticLinking(
        campaignMongoId: Types.ObjectId,
        reviveCampaignId: number,
        zoneId: string | null,
        creativeType: string | undefined
    ): Promise<{ success: boolean; message: string }> {
        try {

            let zoneId: number | null = null;

            if (creativeType === 'IMAGE') {
                const zone = await this.zoneModel.findOne({
                    type: 0,
                }).lean();

                if (!zone) {
                    throw new BadRequestException('Zone not found');
                }
                zoneId = zone?.reviveZoneId || null;

            } else {
                zoneId = Number(this.configService.get<string>('REVIVE_INFEED_ZONE_ID'));
            }


            if (!zoneId) {
                throw new BadRequestException('REVIVE_INFEED_ZONE_ID is not configured');
            }

            console.log("zone id that being send it this", zoneId)

            const linkCampaign = await this.reviveService.linkCampaignToZone(zoneId, campaignMongoId);

            console.log("link campaign result", linkCampaign)

            return {
                success: true,
                message: `Campaign has been successfully been linked to our inline video zone.`,
            }

        } catch (error: any) {
            this.logger.error(`Error applying automatic linking for campaign ${error.message}`);
            throw new BadRequestException(`Error applying automatic linking for campaign: ${error.message}`);
        }


    }

    async linkOne(
        campaignMongoId: Types.ObjectId,
        zoneMongoId: Types.ObjectId,
        reviveCampaignId: number,
        reviveZoneId: number,
        initiatedBy: LinkInitiator,
    ): Promise<void> {
        await this.reviveService.linkCampaignToZone(reviveZoneId, campaignMongoId);

        await this.linkModel.findOneAndUpdate(
            { campaignId: campaignMongoId, zoneId: zoneMongoId },
            {
                campaignId: campaignMongoId,
                zoneId: zoneMongoId,
                reviveCampaignId,
                reviveZoneId,
                status: LinkStatus.ACTIVE,
                initiatedBy,
            },
            { upsert: true, new: true },
        );
    }

    async unlinkAll(campaignMongoId: Types.ObjectId): Promise<void> {
        const links = await this.linkModel.find({
            campaignId: campaignMongoId,
            status: LinkStatus.ACTIVE,
        });

        for (const link of links) {
            try {
                await this.reviveService.unlinkCampaignFromZone(
                    link.reviveZoneId,
                    link.reviveCampaignId,
                );
                link.status = LinkStatus.UNLINKED;
                await link.save();
            } catch (error) {
                this.logger.error(
                    `Failed to unlink campaign ${campaignMongoId} from zone ${link.zoneId}`,
                    error,
                );
            }
        }
    }

    async getLinkedZoneCount(campaignMongoId: Types.ObjectId): Promise<number> {
        return this.linkModel.countDocuments({
            campaignId: campaignMongoId,
            status: LinkStatus.ACTIVE,
        });
    }

    async findEligibleCampaignsForZone(zone: Zone, zoneId: string) {
        const matchingCreatives = await this.creativeModel.find({
            width: Number(zone.width),
            height: Number(zone.height),
        }).lean();

        const campaignIds = [...new Set(matchingCreatives.map(c => c.campaignId.toString()))];

        const alreadyLinked = await this.linkModel.find({
            zoneId: new Types.ObjectId(zoneId),
            status: LinkStatus.ACTIVE,
        }).distinct('campaignId');

        const alreadyLinkedIds = new Set(alreadyLinked.map(id => id.toString()));
        const eligibleIds = campaignIds.filter(id => !alreadyLinkedIds.has(id));

        const campaigns = await this.campaignModel.find({
            _id: { $in: eligibleIds },
            status: {
                $in: [CampaignStatus.ACTIVE, CampaignStatus.ASSIGNED, CampaignStatus.QUEUED],
            },
        }).populate('advertiser', 'advertiserName advertiserEmail').lean();

        return campaigns.map(campaign => ({
            ...campaign,
            matchingBannerCount: matchingCreatives.filter(
                c => c.campaignId.toString() === campaign._id.toString(),
            ).length,
        }));
    }
}