import {
    IsDateString,
    IsEnum,
    IsMongoId,
    IsNumber,
    IsOptional,
    IsString,
    MinLength,
} from 'class-validator';
import { CampaignObjective } from '../schemas/campaign.schema';



export class LaunchCampaignDto {
    @IsString()
    @MinLength(3)
    campaignName!: string;

    @IsOptional()
    @IsString()
    @MinLength(3)
    description!: string;

    @IsDateString()
    startDate!: string;

    @IsOptional()
    @IsDateString()
    endDate?: string;

    @IsString()
    @IsEnum(CampaignObjective)
    objective!: CampaignObjective;

}