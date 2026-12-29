import net from 'node:net';
import dns from 'node:dns/promises';

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 0) return true;
  return false;
}

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&pound;/g, '£')
    .replace(/&euro;/g, '€')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeta(html, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i'
    );
    const m = html.match(re1) || html.match(re2);
    if (m?.[1]) return decodeHtml(m[1]);
  }
  return '';
}

export async function fetchLinkPreview(rawUrl) {
  const normalized = /^https?:\/\//i.test(rawUrl.trim())
    ? rawUrl.trim()
    : `https://${rawUrl.trim()}`;

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Please enter a valid web link.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https links are supported.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local')) {
    throw new Error('Local addresses cannot be previewed.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Private IP addresses cannot be previewed.');
  } else {
    const resolved = await dns.lookup(host, { all: true }).catch(() => []);
    if (resolved.length === 0 || resolved.some((r) => isPrivateIp(r.address))) {
      throw new Error('Could not safely resolve that host.');
    }
  }

  const response = await fetch(parsed.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; NoelAtelierPreview/1.0)',
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(5500),
  });

  if (!response.ok) {
    throw new Error(`Could not load page (HTTP ${response.status}).`);
  }

  const reader = response.body?.getReader();
  let html = '';
  if (reader) {
    const decoder = new TextDecoder();
    let total = 0;
    while (total < 260_000) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      html += decoder.decode(value, { stream: true });
    }
    reader.cancel().catch(() => {});
  } else {
    html = (await response.text()).slice(0, 260_000);
  }

  const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
  const title =
    extractMeta(html, ['og:title', 'twitter:title']) || decodeHtml(titleTag).slice(0, 140);
  const description = extractMeta(html, [
    'og:description',
    'twitter:description',
    'description',
  ]).slice(0, 320);

  let image = extractMeta(html, ['og:image', 'twitter:image', 'og:image:secure_url']);
  if (image && !/^https?:\/\//i.test(image)) {
    try {
      image = new URL(image, parsed.origin).toString();
    } catch {
      image = '';
    }
  }

  const priceAmount = extractMeta(html, [
    'product:price:amount',
    'og:price:amount',
    'twitter:data1',
  ]);
  const priceCurrency = extractMeta(html, ['product:price:currency', 'og:price:currency']);
  let price = '';
  if (priceAmount) {
    const sym =
      priceCurrency === 'GBP'
        ? '£'
        : priceCurrency === 'EUR'
          ? '€'
          : priceCurrency === 'USD'
            ? '$'
            : priceCurrency
              ? `${priceCurrency} `
              : '';
    price = /^[£$€]/.test(priceAmount) ? priceAmount : `${sym}${priceAmount}`;
  }

  return {
    url: parsed.toString(),
    title,
    description,
    imageUrl: image,
    price,
  };
}
