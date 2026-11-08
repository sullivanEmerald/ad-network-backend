
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Post,
    UploadedFile,
    UseInterceptors,
    UseGuards,
    UsePipes,
    ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreativeService } from './creative.service';
import { CreateCreativeDto } from './dto/create-creative.dto';
import * as creativeTypes from './types/creative.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateInlineVideoDto } from './dto/create-inline-video.dto';

@UseGuards(JwtAuthGuard)
@Controller('campaigns')
export class CreativeController {
    constructor(
        private readonly creativeService: CreativeService,
    ) { }

    @Post(':campaignId/banners')
    @UseInterceptors(
        FileInterceptor('image', {
            limits: {
                fileSize: 5 * 1024 * 1024, // 5MB
            },
        }),
    )
    async createCreative(
        @Param('campaignId') campaignId: string,
        @Body() dto: CreateCreativeDto,
        @UploadedFile() file: creativeTypes.UploadedImageFile,
    ) {
        console.log("dto for uploading creative", dto)
        return this.creativeService.create(
            campaignId,
            dto,
            file,
        );
    }

    @Post(':campaignId/inline-video')
    @HttpCode(HttpStatus.CREATED)
    @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
    @UseInterceptors(
        FileInterceptor('video', {
            limits: { fileSize: 100 * 1024 * 1024 },
        }),
    )
    async createInlineVideo(
        @Param('campaignId') campaignId: string,
        @Body() dto: CreateInlineVideoDto,
        @UploadedFile() video: creativeTypes.UploadedVideoFile,
    ) {
        console.log("dto for uploading inline video", dto)
        console.log("video file for uploading inline video", video)
        return this.creativeService.createInlineVideo(campaignId, dto, video);
    }

    @Get(":campaignId/banners")
    async getBanners(@Param("campaignId") campaignId: string,) {
        const banners = await this.creativeService.getBanners(
            campaignId,
        )
        console.log(banners)
        return banners;
    }
}
