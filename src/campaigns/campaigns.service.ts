import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Campaign, CampaignDocument } from './schemas/campaign.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { LaunchCampaignDto } from './dto/campaign.dto';
import { ReviveService } from '../revive/revive.service';
import { CampaignStatus } from './schemas/campaign.schema';
import { Creative, CreativeDocument } from '../creative/schema/creative.schema';
import { TargetingService } from './targeting.service';
import { AdvertiserUserDocument } from '../advertisers/schema/advertiser.schema';
import { CreativeService } from '../creative/creative.service';
import { Zone, ZoneDocument, ZoneStatus, LinkingMode } from '../zone/schema/zone.schema';
import {
    CampaignZoneLink,
    LinkStatus,
} from './schemas/campaign-zone.link';

@Injectable()
export class CampaignsService {
    constructor(
        @InjectModel(Campaign.name)
        private readonly campaignModel: Model<CampaignDocument>,
        @InjectModel(User.name)
        private readonly userModel: Model<UserDocument>,
        @InjectModel(Creative.name)
        private readonly creativeModel: Model<CreativeDocument>,
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        @InjectModel(CampaignZoneLink.name)
        private readonly campaignZoneLinkModel: Model<CampaignZoneLink>,
        private readonly reviveService: ReviveService,
        private readonly targetingService: TargetingService,
        private readonly creativeService: CreativeService
    ) { }

    async lanuchCampaign(dto: LaunchCampaignDto, userId: string) {
        const user_id = this.toObjectId(userId);

        const advertiser = await this.userModel
            .findOne({ _id: user_id, accountType: 'Advertiser' })
            .exec() as unknown as AdvertiserUserDocument | null;

        if (!advertiser) {
            throw new NotFoundException('Advertiser account not found');
        }

        if (advertiser.reviveAdvertiserId == null) {
            throw new NotFoundException('Advertiser is not linked to Revive');
        }

        const startDate = new Date(dto.startDate);
        const endDate = dto.endDate
            ? new Date(dto.endDate)
            : undefined;

        if (
            endDate &&
            endDate.getTime() <= startDate.getTime()
        ) {
            throw new BadRequestException(
                'End date must be after start date.',
            );
        }
        let reviveCampaignId: number;
        try {
            reviveCampaignId = await this.reviveService.addCampaign({
                advertiserId: advertiser.reviveAdvertiserId,
                campaignName: dto.campaignName,
                startDate: startDate,
                endDate: endDate
            });
        } catch (error) {
            console.log(error)
            throw new BadRequestException('Failed to create campaign')
        }

        const campaign = await this.campaignModel.create({
            advertiser: user_id,
            advertiserReviveId: advertiser.reviveAdvertiserId,
            campaignName: dto.campaignName,
            reviveCampaignId: reviveCampaignId,
            startDate,
            endDate,
        });

        return {
            message: "Campaign Created Successfully",
            campaignId: campaign._id
        };

    }

    async getCampaigns(userId: string) {
        const advertiserId = this.toObjectId(userId);

        const campaigns = await this.campaignModel
            .find({ advertiser: advertiserId })
            .sort({ createdAt: -1 })
            .lean()
            .exec();

        return Promise.all(
            campaigns.map((campaign) => this.transformCampaign(campaign)),
        );
    }

    async getCampaignById(id: string, userId: string) {
        const advertiserId = this.toObjectId(userId);
        const campaign = await this.campaignModel
            .findOne({ _id: this.toObjectId(id), advertiser: advertiserId })
            .lean()
            .exec();

        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        return this.transformCampaign(campaign);
    }

    async getCampaignSummary(campaignId: string, userId: string): Promise<unknown> {
        const advertiserId = this.toObjectId(userId);
        const campaign = await this.campaignModel
            .findOne({ _id: this.toObjectId(campaignId), advertiser: advertiserId })
            .lean()
            .exec();

        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        console.log("campaign summary", campaign)

        const banners = await this.creativeModel
            .findOne({ campaignId: campaign._id })
            .lean()
            .exec();

        if (!banners) {
            throw new NotFoundException('No banner found');
        }

        return {
            campaign: {
                id: campaign._id.toString(),
                campaignName: campaign.campaignName,
                startDate: campaign.startDate,
                endDate: campaign.endDate,
                status: campaign.status,
            },
            banners: this.transformBanner(banners)
        };
    }

    private async transformCampaign(campaign: CampaignDocument | Record<string, any>) {
        const { _id, ...campaignData } = campaign as any;

        const now = Date.now();
        const isRunning =
            new Date(campaignData.startDate).getTime() <= now &&
            (!campaignData.endDate ||
                new Date(campaignData.endDate).getTime() >= now);
        const isCompleted = new Date(campaignData.endDate) &&
            new Date(campaignData.endDate).getTime() < now

        return {
            campaignName: campaignData.campaignName,
            startDate: campaignData.startDate,
            endDate: campaignData.endDate,
            status: campaignData.status,
            statistics: isRunning || isCompleted
                ? await this.reviveService.getCampaignStatistics(
                    campaignData.reviveCampaignId,
                    campaignData.startDate,
                    campaignData.endDate || new Date(),
                )
                : null,
            isScheduled: new Date(campaignData.startDate).getTime() > Date.now(),
            isRunning,
            isCompleted,
            id: _id.toString(),
        };
    }

    private transformBanner(Banner: CreativeDocument | Record<string, any>) {
        const { _id, ...banner } = Banner as any;

        return {
            name: banner.name,
            destinationUrl: banner.destinationUrl,
            file: banner.fileName,
            id: _id.toString(),
        };
    }

    private toObjectId(id: string): Types.ObjectId {
        if (!Types.ObjectId.isValid(id)) {
            throw new NotFoundException('Campaign not found');
        }

        return new Types.ObjectId(id);
    }

    // async findDraft(userId: string) {
    //     const campaign = await this.campaignModel
    //         .find({ userId, status: 'draft' })
    //         .sort({ updatedAt: -1 })
    //         .lean();
    //     console.log("campaign service findDraft", campaign)

    //     const transformedCampaign = campaign.map((c) => ({
    //         ...c.data,
    //         id: c._id.toString(),
    //         status: c.status,
    //         lastSavedAt: c.lastSavedAt,
    //     }));

    //     return transformedCampaign;
    // 

    // async createDraft(dto: Partial<Campaign>, userId: string) {
    //     const organizationId = this.toObjectId(userId);
    //     const organization = await this.userModel.findById(organizationId).exec();
    //     if (!organization) {
    //         throw new NotFoundException('Organization not found');
    //     }

    //     const advertiser = await this.userModel
    //         .findOne({ _id: organizationId, accountType: 'advertiser' })
    //         .exec() as unknown as AdvertiserUserDocument | null;
    //     if (!advertiser) {
    //         throw new NotFoundException('Advertiser not found for this organization');
    //     }
    //     if (advertiser.reviveAdvertiserId == null) {
    //         throw new NotFoundException('Advertiser is not linked to Revive');
    //     }

    //     // const startDate = new Date(dto?.startDate);
    //     // const endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    //     // if (endDate && endDate.getTime() <= startDate.getTime()) {
    //     //     throw new BadRequestException('End date must be after start date.');
    //     // }

    //     return this.campaignModel.create({
    //         organizationId,
    //         advertiserId: advertiser.reviveAdvertiserId,
    //         campaignName: dto.campaignName,
    //         startDate: dto.startDate,
    //         endDate: dto.endDate,
    //         status: dto.status ?? CampaignStatus.CREATED,
    //     });
    // }

    async findDraftById(id: string, userId: string) {
        const advertiserId = this.toObjectId(userId)
        const campaign = await this.campaignModel.findOne({ _id: id, advertiser: advertiserId }).lean();
        if (!campaign) {
            throw new NotFoundException('Draft not found');
        }

        return campaign;
    }

    async finalLaunch(campaignId: string, zoneId: string | null) {
        const newCampaignId = new Types.ObjectId(campaignId)
        try {
            const campaign = await this.campaignModel.findById(newCampaignId);
            if (!campaign) {
                throw new NotFoundException('Campaign not found');
            }

            if (!campaign.reviveCampaignId) {
                throw new BadRequestException(
                    'Campaign has not been synchronized with Revive',
                );
            }

            const campaignCreatives = await this.creativeService.getSingleCreativeByCampaignId(campaignId);

            const linkCampaignToZoneResult = await this.targetingService.applyAutomaticLinking(
                campaign._id as Types.ObjectId,
                campaign.reviveCampaignId,
                zoneId,
                campaignCreatives?.type
            );

            const { success, message } = linkCampaignToZoneResult;

            if (!success) {
                console.error('Error during final launch:', message);
                throw new BadRequestException(message);
            }
            campaign.status = CampaignStatus.ACTIVE;
            await campaign.save();

            return {
                status: campaign.status,
                message,
                success
            };
        } catch (error) {
            console.error('Error during final launch:', error);
            throw new BadRequestException('Failed to launch campaign');
        }
    }

    async storeCampaign(campaignId: string) {
        const newCampaignId = new Types.ObjectId(campaignId)
        const campaign = await this.campaignModel.findById(newCampaignId);
        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }
        campaign.status = CampaignStatus.STORED;
        await campaign.save();
        return campaign;
    }


    async getEligibleZones(campaignId: string) {
        const campaignObjectId = this.toObjectId(campaignId);
        const campaign = await this.campaignModel.findById(campaignObjectId);
        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }
        const campaignCreatives = await this.creativeService.getCreativeByCampaignId(campaignId);

        const sizePairs = [
            ...new Map(
                campaignCreatives
                    .filter((creative) => creative.width != null && creative.height != null)
                    .map((creative) => [
                        `${creative.width}x${creative.height}`,
                        { width: creative.width, height: creative.height },
                    ]),
            ).values(),
        ];

        if (sizePairs.length === 0) {
            throw new BadRequestException(
                'Campaign needs at least one banner with dimensions to check for eligible zones',
            );
        }

        const linkedZoneIds = await this.campaignZoneLinkModel
            .find({
                campaignId: campaignObjectId,
                status: LinkStatus.ACTIVE,
            })
            .distinct('zoneId');

        const zones = await this.zoneModel
            .find({
                _id: { $nin: linkedZoneIds },
                status: ZoneStatus.ENABLED,
                linkingMode: LinkingMode.automatic,
                $or: sizePairs,
            })
            .lean();

        return zones.map((zone) => ({
            ...zone,
            matchingBannerCount: campaignCreatives.filter(
                (creative) =>
                    creative.width === zone.width &&
                    creative.height === zone.height,
            ).length,
        }));
    }
}
