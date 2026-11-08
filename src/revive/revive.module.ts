import { Module, forwardRef } from '@nestjs/common';
import { ReviveService } from './revive.service';
import { CreativeModule } from '../creative/creative.module';
import { Creative, CreativeSchema } from '../creative/schema/creative.schema';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    forwardRef(() => CreativeModule),
    MongooseModule.forFeature([{ name: Creative.name, schema: CreativeSchema }]),
  ],
  providers: [ReviveService],
  exports: [ReviveService],
})
export class ReviveModule { }
