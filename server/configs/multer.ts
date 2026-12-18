import multer from 'multer';

export default multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 * 1024 }
});

// Check both the claimed media type and the file signature before forwarding.
export function imageExtension({ mimetype, buffer }: Pick<Express.Multer.File, 'mimetype' | 'buffer'>) {
  if (mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (mimetype === 'image/jpeg' && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'jpg';
  if (mimetype === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function profileTransformation(removeBackground: unknown) {
  const enabled = ['true', 'yes'].includes(String(removeBackground));
  return 'w-300,h-300,fo-face,z-0.75' + (enabled ? ',e-bgremove' : '');
}
