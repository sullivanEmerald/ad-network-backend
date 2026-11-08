import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength, Min } from 'class-validator';

export class CreateInlineVideoDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    name!: string;

    @IsUrl({ require_protocol: true })
    @IsNotEmpty()
    destinationUrl!: string;

    @IsString()
    @IsNotEmpty()
    ctaText!: string;

    @IsNotEmpty()
    @IsString()
    duration!: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    width?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    height?: number;
}