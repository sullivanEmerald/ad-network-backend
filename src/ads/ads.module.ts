import { Module } from '@nestjs/common';
import { AdsController } from './ads.controller';
import { AdsPlacementService } from './ads.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ZoneModule } from '../zone/zone.module';
import { ZoneSchema, Zone } from '../zone/schema/zone.schema';
import { VastParserService } from "./vast-parse.service"
import { HttpModule } from '@nestjs/axios';

@Module({
  controllers: [AdsController],
  imports: [
    MongooseModule.forFeature([{ name: Zone.name, schema: ZoneSchema }]),
    HttpModule,
  ],
  providers: [AdsPlacementService, VastParserService],
})
export class AdsModule { }
