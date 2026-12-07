import { IsOptional, IsEnum, IsNumber, Min, IsString } from 'class-validator';
export class CampaignBudget {
    @IsNumber()
    @Min(50)
    budgetAmount!: number;

    @IsEnum(['daily', 'lifetime'])
    budgetType!: 'daily' | 'lifetime';

    @IsEnum(['standard', 'accelerated'])
    pacing!: 'standard' | 'accelerated';
}