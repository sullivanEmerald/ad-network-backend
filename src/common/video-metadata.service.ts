import {
    Injectable,
    BadRequestException,
    InternalServerErrorException,
    Logger,
} from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

@Injectable()
export class VideoMetadataService {
    private readonly logger = new Logger(VideoMetadataService.name);

    async getDuration(filePath: string): Promise<number> {
        try {
            const { stdout } = await execFileAsync(
                'ffprobe',
                [
                    '-v', 'error',
                    '-show_entries', 'format=duration',
                    '-of', 'default=noprint_wrappers=1:nokey=1', // Outputs just the raw number
                    filePath,
                ],
                { timeout: 10_000 },
            );

            const duration = parseFloat(stdout.trim());

            if (!Number.isFinite(duration) || duration <= 0) {
                throw new BadRequestException('Invalid video duration');
            }

            return duration;
        } catch (error: any) {
            this.logger.error(`Failed to get duration: ${error.message}`);

            if (error instanceof BadRequestException) {
                throw error;
            }
            throw new InternalServerErrorException('Could not extract video duration');
        }
    }
}