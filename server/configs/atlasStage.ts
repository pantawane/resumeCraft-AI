/** Synthetic staging only. Never accept an arbitrary connection string or URI options. */
export function atlasStageUri(host: string, password: string): string {
  if (!/^rc-v2-stage\.[a-z0-9]{5,32}\.mongodb\.net$/.test(host) ||
      !/^[a-zA-Z0-9]{16,128}$/.test(password)) {
    throw new Error('Invalid staging Atlas host or password.');
  }
  return 'mongodb+srv://rc_stage:' + password + '@' + host +
    '/resumecraft_stage?authSource=admin&tls=true&retryWrites=true&w=majority&appName=ResumeCraftStage';
}
