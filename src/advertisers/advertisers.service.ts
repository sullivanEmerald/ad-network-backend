import { ConflictException, Injectable } from '@nestjs/common';
import { CreateAdvertiserDto } from './dto/create-advertiser.dto';
import { AdvertisersRepository } from "./advertisers.repositpory";
import { Types } from 'mongoose';
import { ReviveService } from '../revive/revive.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CreativeService } from '../creative/creative.service';

@Injectable()
export class AdvertisersService {
    constructor(
        private readonly advertisersRepository: AdvertisersRepository,
        private readonly reviveService: ReviveService,
        private readonly campaignsService: CampaignsService,
        private readonly creativeService: CreativeService
    ) { }

    async createAdvertiser(dto: CreateAdvertiserDto, userId: string) {
        const organizationObjectId = new Types.ObjectId(userId);
        const existingAdvertiser = await this.advertisersRepository.findByOrganizationId(organizationObjectId);
        if (existingAdvertiser) {
            throw new ConflictException('Advertiser already exists for this organization');
        }

        try {
            const advertiserId = await this.reviveService.addAdvertiser(dto.name, dto.email);

            return await this.advertisersRepository.create({
                organizationId: organizationObjectId,
                name: dto.name,
                email: dto.email,
                reviveAdvertiserId: advertiserId
            });

        } catch (error) {
            throw error;
        }

    }

    async getAdvertiser(advertiserId: number): Promise<any> {
        return this.reviveService.getAdvertiser(advertiserId);
    }

    async getAdvertiserByOrganizationId(organizationId: string) {
        const organizationObjectId = new Types.ObjectId(organizationId);
        const advertiser = await this.advertisersRepository.findByOrganizationId(organizationObjectId);
        const transformedAdvertiser = advertiser ? {
            id: advertiser._id.toString(),
            name: advertiser.advertiserName,
            email: advertiser.advertiserEmail,
        } : null;
        return transformedAdvertiser;
    }

    async getAdvertiserDashboardMetrics(advertiserId: string) {
        const advertiserObjectId = new Types.ObjectId(advertiserId);
        const advertiser = await this.advertisersRepository.findById(advertiserObjectId);

        if (!advertiser) {
            throw new ConflictException('Advertiser not found');
        }
        const [
            totalCampaigns,
            totalActiveCampaigns,
            totalCompletedCampaigns,
            totalCampaignBudget,
            totalRunningCampaigns,
            totalCreatives,
        ] = await Promise.all([
            this.campaignsService.getTotalCampaigns(advertiserId),
            this.campaignsService.getTotalActiveCampaigns(advertiserId),
            this.campaignsService.getTotalCompletedCampaigns(advertiserId),
            this.campaignsService.getTotalCampaignBudget(advertiserId),
            this.campaignsService.getTotalRunningCampaigns(advertiserId),
            this.creativeService.getTotalCreativesByAdvertiserId(advertiserId),
        ]);

        return {
            id: advertiser._id.toString(),
            name: advertiser.advertiserName,
            email: advertiser.advertiserEmail,
            totalCampaigns,
            totalActiveCampaigns,
            totalCompletedCampaigns,
            totalCampaignBudget,
            totalRunningCampaigns,
            totalCreatives,
        };
    }
}
