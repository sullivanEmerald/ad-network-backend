import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { randomUUID } from 'crypto';
import { UploadedImageFile, UploadedVideoFile } from './types/creative.types';

@Injectable()
export class S3StorageService {
    private readonly client: S3Client;
    private readonly bucket: string;
    private readonly region: string;
    private readonly publicBaseUrl?: string;

    constructor(private readonly configService: ConfigService) {
        this.region = this.configService.get<string>('AWS_REGION', 'us-east-1');
        this.bucket = this.configService.get<string>('AWS_S3_BUCKET', '');
        this.publicBaseUrl = this.configService.get<string>('AWS_S3_PUBLIC_BASE_URL');

        // Explicitly pass credentials and region here
        this.client = new S3Client({
            region: this.region,
            credentials: {
                accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID', ''),
                secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY', ''),
            },
        });
    }

    async uploadImage(file: UploadedImageFile): Promise<{ key: string; url: string }> {
        if (!this.bucket) {
            throw new InternalServerErrorException('AWS_S3_BUCKET is not configured');
        }

        const extensionByMimeType: Record<string, string> = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/webp': 'webp',
        };
        const extension = extensionByMimeType[file.mimetype];
        if (!extension) {
            throw new InternalServerErrorException('Unsupported image content type');
        }

        const key = `creative-images/${randomUUID()}.${extension}`;
        try {
            await this.client.send(new PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: file.buffer,
                ContentType: file.mimetype,
                CacheControl: 'public, max-age=31536000, immutable',
            }));
        } catch (error: unknown) {
            console.error('Failed to upload image to S3', error);
            throw new InternalServerErrorException('Failed to upload image to S3');
        }

        const url = this.publicBaseUrl
            ? `${this.publicBaseUrl.replace(/\/$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`
            : `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key.split('/').map(encodeURIComponent).join('/')}`;

        return { key, url };
    }

    async uploadVideo(file: UploadedVideoFile): Promise<{ key: string; url: string }> {
        if (!this.bucket) {
            throw new InternalServerErrorException('AWS_S3_BUCKET is not configured');
        }

        const extensionByMimeType: Record<string, string> = {
            'video/mp4': 'mp4',
            'video/webm': 'webm',
        };
        const extension = extensionByMimeType[file.mimetype];
        if (!extension) {
            throw new InternalServerErrorException('Unsupported video content type');
        }

        const key = `creative-videos/${randomUUID()}.${extension}`;
        try {
            await new Upload({
                client: this.client,
                params: {
                    Bucket: this.bucket,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                    CacheControl: 'public, max-age=31536000, immutable',
                },
            }).done();
        } catch (error: unknown) {
            console.error('Failed to upload video to S3', error);
            throw new InternalServerErrorException('Failed to upload video to S3');
        }

        const url = this.publicBaseUrl
            ? `${this.publicBaseUrl.replace(/\/$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`
            : `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key.split('/').map(encodeURIComponent).join('/')}`;

        return { key, url };
    }

    async deleteObject(key: string): Promise<void> {
        if (!this.bucket) return;
        try {
            await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
        } catch {
            // Cleanup is best-effort
        }
    }
}