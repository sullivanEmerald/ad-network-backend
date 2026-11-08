
export interface UploadedMediaFile {
    fieldname: string;
    originalname: string;
    encoding: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
}

export type UploadedImageFile = UploadedMediaFile;

export type UploadedVideoFile = UploadedMediaFile;

