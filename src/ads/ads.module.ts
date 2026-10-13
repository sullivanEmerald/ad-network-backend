import { Module } from '@nestjs/common';
import { AdsController } from './ads.controller';
import { AdsPlacementService } from './ads.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ZoneModule } from '../zone/zone.module';
import { ZoneSchema, Zone } from '../zone/schema/zone.schema';

@Module({
  controllers: [AdsController],
  imports: [
    MongooseModule.forFeature([{ name: Zone.name, schema: ZoneSchema }]),
  ],
  providers: [AdsPlacementService]
})
export class AdsModule { }
