import { z } from 'zod';
import { sanitizedNonEmptyString } from './common.schema';

export const MAX_SIGNED_URL_PATHS = 100;

export const signedUrlsBodySchema = z
  .object({
    paths: z
      .array(sanitizedNonEmptyString(500))
      .min(1, 'At least one storage path is required')
      .max(
        MAX_SIGNED_URL_PATHS,
        `Cannot request more than ${MAX_SIGNED_URL_PATHS} signed URLs at once`,
      )
      .transform((paths) => [...new Set(paths)]),
  })
  .strict();

export type SignedUrlsBody = z.infer<typeof signedUrlsBodySchema>;
