import { parseDownloadUrl, downloadHeaders } from './api/parse.js';

gopeed.events.onResolve(async (ctx) => {
  const preferredQuality = gopeed.settings.preferredQuality || '';
  const { filename, downloadLink, fileSize } = await parseDownloadUrl(ctx.req.url, preferredQuality);
  ctx.res = {
    name: 'vk-video',
    files: [
      {
        name: filename,
        size: fileSize,
        req: {
          url: downloadLink,
          extra: {
            header: downloadHeaders,
          },
        },
      },
    ],
  };
});
