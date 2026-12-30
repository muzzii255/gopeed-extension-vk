const headers = {
  accept: '*/*',
  'accept-encoding': 'identity',
  'accept-language': 'en-US,en;q=0.6',
  'cache-control': 'no-cache',
  'content-type': 'application/x-www-form-urlencoded',
  origin: 'https://vk.com',
  pragma: 'no-cache',
  priority: 'u=1, i',
  referer: 'https://vk.com',
  cookie:
    'remixlang=3;  remixscreen_width=2560; remixscreen_height=1440; remixscreen_dpr=1; remixscreen_depth=24; remixscreen_orient=1; remixscreen_winzoom=1; remixsf=1; remixcurr_audio=null; remixmaudio=null; remixdark_color_scheme=1; remixcolor_scheme_mode=auto; remixdt=-25200;',
  'sec-ch-ua': '"Chromium";v="146", "Not-A.Brand";v="24", "Brave";v="146"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Linux"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'sec-gpc': '1',
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36',
  'x-requested-with': 'XMLHttpRequest',
};

const MAX_RETRIES = 3;

// Gopeed only shows MessageError to the user; any other error is swallowed and
// Gopeed falls back to downloading the page itself as an HTML file.
export function userError(message) {
  return typeof MessageError === 'function' ? new MessageError(message) : new Error(message);
}

export function extractVideoId(videoUrl) {
  const match = videoUrl.match(/z=video(-?\d+_\d+)/) || videoUrl.match(/video(-?\d+_\d+)/);
  return match ? match[1] : null;
}

// The download URL is signed for a Chrome user agent (srcAg=CHROME) and the CDN
// answers 400 to anything else, so the download itself must send one too.
export const downloadHeaders = {
  'user-agent': headers['user-agent'],
  referer: 'https://vk.com',
};

async function fetchPlayerParams(payload) {
  const resp = await fetch('https://vk.com/al_video.php?act=show', {
    method: 'POST',
    headers: headers,
    body: payload,
  });
  if (!resp.ok) return null;

  let body;
  try {
    body = await resp.json();
  } catch (e) {
    return null;
  }
  const arr = body?.payload?.[1];
  if (!Array.isArray(arr) || arr.length === 0) return null;
  return arr[arr.length - 1]?.player?.params?.[0] || null;
}

export async function parseDownloadUrl(videoUrl, preferredQuality = '') {
  const allQualities = ['url2160', 'url1440', 'url1080', 'url720', 'url480', 'url360', 'url240', 'url144'];
  const videoId = extractVideoId(videoUrl);
  if (!videoId) {
    throw userError('Invalid VK video URL. Could not find the video ID.');
  }

  var payload = `act=show&al=1&al_ad=0&autoplay=1&list=&module=group&screen=0&show_next=1&video=${videoId}&webcast=0`;

  let downloadLink;
  let fileSize = 0;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const urlBody = await fetchPlayerParams(payload);
    if (!urlBody) continue;

    downloadLink = undefined;
    if (preferredQuality) {
      const preferredKey = `url${preferredQuality}`;
      if (urlBody[preferredKey] && urlBody[preferredKey] !== '') {
        downloadLink = urlBody[preferredKey];
      }
    }

    if (!downloadLink) {
      for (const key of allQualities) {
        if (urlBody[key] && urlBody[key] !== '') {
          downloadLink = urlBody[key];
          break;
        }
      }
    }

    if (!downloadLink) continue;

    const headResp = await fetch(downloadLink, {
      method: 'HEAD',
      headers: downloadHeaders,
    });
    const contentLength = headResp.headers.get('content-length');
    if (contentLength) {
      fileSize = parseInt(contentLength, 10);
    }

    if (fileSize > 0) {
      break;
    }
  }

  if (!downloadLink) {
    throw userError('Could not get a download link for this VK video. It may be private, deleted or require login.');
  }

  var filename = videoId + '.mp4';
  return { downloadLink, filename, fileSize };
}
