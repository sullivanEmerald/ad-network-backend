import { Module } from '@nestjs/common';
import { AdsController } from './ads.controller';
import { AdsPlacementService } from './ads.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ZoneModule } from '../zone/zone.module';
import { ZoneSchema, Zone } from '../zone/schema/zone.schema';
import { VastParserService } from "./vast-parse.service"
import { HttpModule } from '@nestjs/axios';
import { CreativeSchema, Creative } from '../creative/schema/creative.schema';
import { CreativeModule } from '../creative/creative.module';

@Module({
  controllers: [AdsController],
  imports: [
    MongooseModule.forFeature([
      { name: Zone.name, schema: ZoneSchema },
      { name: Creative.name, schema: CreativeSchema }
    ]),
    HttpModule,
    CreativeModule
  ],
  providers: [AdsPlacementService, VastParserService],
})
export class AdsModule { }
