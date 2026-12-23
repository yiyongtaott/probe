// Aggregate public IP geolocation providers and choose the best-supported city.
// The browser only calls our same-origin /api/geo endpoint; provider details stay server-side.

import { isIP } from 'node:net';

const PROVIDER_TIMEOUT_MS = 3000;
const GEO_CACHE_TTL_MS = 10 * 60 * 1000;
const GEO_CACHE_FAILURE_TTL_MS = 60 * 1000;
const GEO_CACHE_LIMIT = 200;

const PROVIDER_PRIORITY = ['vore', 'taobao', 'tencent', 'zxinc', 'ipwho', 'ip2location', 'ipsb', 'cloudflare'];
const geoCache = new Map();

function cleanText(value, max = 120) {
    const text = String(value == null ? '' : value)
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
    return /^(?:x+|未知|未知地区|未知城市|未知地址|--+|none|null|undefined|n\/a)$/i.test(text) ? '' : text;
}

function cityKey(value) {
    return cleanText(value, 80).replace(/\s+/g, '').replace(/市$/u, '').toLowerCase();
}

export function normalizeIp(value) {
    let ip = String(value == null ? '' : value).trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (ip.includes('%')) ip = ip.split('%')[0];
    const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped) ip = mapped[1];
    if (isIP(ip) !== 6) return ip;
    const [head, tail] = ip.split('::');
    if (tail === undefined) return ip.split(':').map(group => group.padStart(4, '0')).join(':');
    const headParts = head ? head.split(':') : [];
    const tailParts = tail ? tail.split(':') : [];
    const fill = 8 - headParts.length - tailParts.length;
    if (fill < 0) return ip;
    return [...headParts, ...Array(fill).fill('0'), ...tailParts]
        .map(group => group.padStart(4, '0')).join(':');
}

export function isPublicIp(value) {
    const raw = String(value == null ? '' : value).trim().replace(/^\[|\]$/g, '');
    const ip = normalizeIp(raw);
    const version = isIP(ip);
    if (version === 4) {
        const octets = ip.split('.').map(Number);
        if (octets.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
        const [a, b, c] = octets;
        if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
        if (a === 100 && b >= 64 && b <= 127) return false;
        if (a === 169 && b === 254) return false;
        if (a === 172 && b >= 16 && b <= 31) return false;
        if (a === 192 && b === 168) return false;
        if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
        if (a === 198 && (b === 18 || b === 19)) return false;
        if (a === 198 && b === 51 && c === 100) return false;
        if (a === 203 && b === 0 && c === 113) return false;
        return true;
    }
    if (version === 6) {
        if (ip === '0000:0000:0000:0000:0000:0000:0000:0000' ||
            ip === '0000:0000:0000:0000:0000:0000:0000:0001') return false;
        const first = parseInt(ip.slice(0, 4), 16);
        if ((first & 0xfe00) === 0xfc00) return false;
        if ((first & 0xffc0) === 0xfe80) return false;
        if ((first & 0xff00) === 0xff00) return false;
        if (ip.startsWith('2001:0db8:')) return false;
        return true;
    }
    return false;
}

export function normalizePublicIps(list, limit = 4) {
    if (!Array.isArray(list)) return [];
    const ips = [];
    for (const value of list) {
        if (typeof value !== 'string') continue;
        const ip = normalizeIp(value);
        if (!isPublicIp(ip) || ips.includes(ip)) continue;
        ips.push(ip);
        if (ips.length >= limit) break;
    }
    return ips;
}

function priority(source) {
    const index = PROVIDER_PRIORITY.indexOf(source);
    return index === -1 ? PROVIDER_PRIORITY.length : index;
}

async function fetchJson(url, timeoutMs = PROVIDER_TIMEOUT_MS, extraHeaders = {}) {
    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; FLandreSys/1.0)',
            ...extraHeaders,
        },
        signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error('Geo provider returned ' + response.status);
    return response.json();
}

async function fromVore(ip) {
    const data = await fetchJson('https://api.vore.top/api/IPdata?ip=' + encodeURIComponent(ip));
    if (!data || Number(data.code) !== 200) return null;
    const info = data.ipdata || {};
    const detail = data.detail || {};
    const adcode = data.adcode || {};
    const candidate = {
        source: 'vore',
        weight: 3,
        country: cleanText(detail.country || (adcode.p ? '中国' : ''), 60),
        region: cleanText(detail.state || info.info1, 60),
        city: cleanText(detail.city || info.info2 || adcode.c, 60),
        district: cleanText(detail.district || info.info3, 60),
        postal: cleanText(detail.zipcode, 24),
        isp: cleanText(detail.isp || info.isp, 80),
        org: cleanText(detail.org, 80),
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromTencent(ip) {
    if (isIP(ip) !== 4) return null;
    const data = await fetchJson('https://r.inews.qq.com/api/ip2city?ip=' + encodeURIComponent(ip));
    if (!data || Number(data.ret) !== 0) return null;
    if (data.ip && normalizeIp(data.ip) !== normalizeIp(ip)) return null;
    const candidate = {
        source: 'tencent',
        weight: 2,
        country: cleanText(data.country, 60),
        region: cleanText(data.province, 60),
        city: cleanText(data.city, 60),
        district: cleanText(data.district, 60),
        postal: '',
        isp: '',
        org: '',
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromTaobao(ip) {
    const data = await fetchJson('https://ip.taobao.com/outGetIpInfo?ip=' + encodeURIComponent(ip) + '&accessKey=alibaba-inc');
    if (!data || Number(data.code) !== 0 || !data.data) return null;
    const detail = data.data;
    const candidate = {
        source: 'taobao',
        weight: 3,
        country: cleanText(detail.country, 60),
        region: cleanText(detail.region, 60),
        city: cleanText(detail.city, 60),
        district: cleanText(detail.county, 60),
        postal: '',
        isp: cleanText(detail.isp, 80),
        org: '',
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromZxinc(ip) {
    const data = await fetchJson('https://ip.zxinc.org/api.php?type=json&ip=' + encodeURIComponent(ip));
    if (!data || Number(data.code) !== 0 || !data.data) return null;
    const detail = data.data;
    const raw = cleanText(detail.country || detail.location, 120);
    const parts = raw.split(/\s*[–—-]\s*/).map(part => part.trim()).filter(Boolean);
    let city = parts[2] || '';
    let isp = cleanText(detail.local, 80);
    if (/\s/.test(city)) {
        const words = city.split(/\s+/);
        city = words.shift();
        if (!isp) isp = words.join(' ');
    }
    const candidate = {
        source: 'zxinc',
        weight: 2,
        country: parts[0] || '',
        region: parts[1] || '',
        city,
        district: parts[3] && parts[3] !== city ? parts[3] : '',
        postal: '',
        isp,
        org: '',
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromIpwho(ip) {
    let data = null;
    try {
        data = await fetchJson('https://ipwho.is/' + encodeURIComponent(ip) + '?lang=zh-CN');
    } catch {
        // Some addresses have no Chinese record; retry the plain endpoint.
    }
    if (!data || data.success === false) {
        data = await fetchJson('https://ipwho.is/' + encodeURIComponent(ip));
    }
    if (!data || data.success === false) return null;
    const connection = data.connection || {};
    const candidate = {
        source: 'ipwho',
        weight: 2,
        country: cleanText(data.country, 60),
        region: cleanText(data.region, 60),
        city: cleanText(data.city, 60),
        district: '',
        postal: cleanText(data.postal, 24),
        isp: cleanText(connection.isp, 80),
        org: cleanText(connection.org, 80),
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromIp2Location(ip) {
    const data = await fetchJson('https://api.ip2location.io/?ip=' + encodeURIComponent(ip));
    if (!data || data.error) return null;
    const candidate = {
        source: 'ip2location',
        weight: 1,
        country: cleanText(data.country_name, 60),
        region: cleanText(data.region_name, 60),
        city: cleanText(data.city_name, 60),
        district: '',
        postal: cleanText(data.zip_code, 24),
        isp: cleanText(data.isp || data.as, 80),
        org: '',
    };
    return candidate.city || candidate.region ? candidate : null;
}

async function fromIpSb(ip) {
    const data = await fetchJson('https://api.ip.sb/geoip/' + encodeURIComponent(ip));
    if (!data || data.error) return null;
    const candidate = {
        source: 'ipsb',
        weight: 1,
        country: cleanText(data.country, 60),
        region: cleanText(data.region, 60),
        city: cleanText(data.city, 60),
        district: '',
        postal: cleanText(data.postal_code, 24),
        isp: cleanText(data.isp, 80),
        org: cleanText(data.organization, 80),
    };
    const lat = Number(data.latitude);
    const lon = Number(data.longitude);
    if ((candidate.city || candidate.region) &&
        Number.isFinite(lat) && Number.isFinite(lon) &&
        Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        let reverse = null;
        const cache = globalThis.caches?.default || null;
        const cacheKey = 'https://geo-cache.internal/reverse/' +
            lat.toFixed(3) + ',' + lon.toFixed(3);
        try {
            try {
                if (cache) {
                    const hit = await cache.match(cacheKey);
                    if (hit) reverse = await hit.json();
                }
            } catch {
                reverse = null;
            }
            if (!reverse) {
                try {
                    reverse = await fetchJson(
                        'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' +
                        encodeURIComponent(lat) + '&longitude=' + encodeURIComponent(lon) +
                        '&localityLanguage=zh-Hans',
                        1500,
                    );
                } catch {
                    try {
                        const data = await fetchJson(
                            'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=zh-CN&lat=' +
                            encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lon),
                            2500,
                            { 'User-Agent': 'FLandreSys/1.0 (+https://flandretiamat.dpdns.org)' },
                        );
                        const address = data?.address || {};
                        const locality = cleanText(
                            address.district || address.city_district || address.county || address.suburb,
                            80,
                        );
                        const reverseCity = [address.region, address.city, address.county]
                            .find(value => /市$|自治州$|地区$|盟$/.test(cleanText(value, 60))) ||
                            cleanText(address.city, 60);
                        if (locality || reverseCity) {
                            reverse = {
                                locality,
                                city: reverseCity,
                                postcode: address.postcode,
                            };
                        }
                    } catch {
                        reverse = null;
                    }
                }
            }
            if (reverse && cache) {
                try {
                    await cache.put(cacheKey, new Response(JSON.stringify(reverse), {
                        headers: {
                            'Content-Type': 'application/json',
                            'Cache-Control': 'public, max-age=86400',
                        },
                    }));
                } catch {
                    // Cache storage is optional; the provider result is still usable.
                }
            }
        } finally {
            if (reverse) {
                const locality = cleanText(reverse.locality, 80);
                if (locality && locality !== candidate.city && locality !== candidate.region) {
                    candidate.district = locality;
                }
                candidate.districtCity = cleanText(reverse.city, 60);
                if (!candidate.postal) candidate.postal = cleanText(reverse.postcode, 24);
            }
        }
    }
    return candidate.city || candidate.region ? candidate : null;
}

function fromCloudflare(cf) {
    if (!cf || typeof cf !== 'object') return null;
    const candidate = {
        source: 'cloudflare',
        weight: 1,
        country: cleanText(cf.country, 60),
        region: cleanText(cf.region, 60),
        city: cleanText(cf.city, 60),
        district: '',
        postal: cleanText(cf.postalCode, 24),
        isp: cleanText(cf.asOrganization || cf.org, 80),
        org: '',
    };
    return candidate.city || candidate.region ? candidate : null;
}

export function mergeGeoCandidates(candidates) {
    if (!Array.isArray(candidates) || !candidates.length) return null;
    const ordered = [...candidates].sort((a, b) => priority(a.source) - priority(b.source));

    // City-level consensus uses weighted votes; provider priority breaks ties.
    const votes = new Map();
    for (const candidate of ordered) {
        const key = cityKey(candidate.city);
        if (!key) continue;
        const entry = votes.get(key) || { key, weight: 0, bestPriority: priority(candidate.source) };
        let weight = candidate.weight || 1;
        // Chinese-focused databases are excellent for domestic addresses but can
        // return placeholders or wrong countries for foreign addresses.
        if (['vore', 'taobao', 'zxinc'].includes(candidate.source) &&
            candidate.country && !/^(?:中国|china|cn)$/i.test(candidate.country)) weight = 1;
        entry.weight += weight;
        entry.bestPriority = Math.min(entry.bestPriority, priority(candidate.source));
        votes.set(key, entry);
    }
    const winner = [...votes.values()].sort((a, b) =>
        b.weight - a.weight || a.bestPriority - b.bestPriority)[0] || null;
    const matching = winner
        ? ordered.filter(candidate =>
            cityKey(candidate.city) === winner.key ||
            cityKey(candidate.districtCity) === winner.key)
        : ordered;
    const field = (name, includeAll = true) => {
        const fromMatching = matching.map(candidate => candidate[name]).find(Boolean);
        if (fromMatching) return fromMatching;
        return includeAll ? ordered.map(candidate => candidate[name]).find(Boolean) || '' : '';
    };

    const country = field('country');
    const region = field('region');
    const city = field('city');
    const district = (() => {
        if (!winner) return ordered.map(candidate => candidate.district).find(Boolean) || '';
        for (const candidate of ordered) {
            if (!candidate.district) continue;
            if (cityKey(candidate.city) === winner.key || cityKey(candidate.districtCity) === winner.key) {
                return cleanText(candidate.district, 80);
            }
        }
        return '';
    })();
    const postal = field('postal', false);
    const isp = field('isp');
    const org = field('org');

    const parts = [];
    for (const value of [country, region, city, district]) {
        const text = cleanText(value, 80);
        if (text && !parts.includes(text)) parts.push(text);
    }
    if (!parts.length) return null;
    const place = parts.join(' · ') + (postal ? '（邮编 ' + cleanText(postal, 24) + '）' : '');
    const networks = [...new Set([cleanText(isp, 80), cleanText(org, 80)].filter(Boolean))].join(' · ');
    const detail = networks ? '运营商 ' + networks : '';

    return {
        place,
        detail,
        country,
        region,
        city,
        district,
        postal,
        isp,
        org,
        sources: [...new Set(ordered.map(candidate => candidate.source))],
    };
}

async function settleLimited(tasks, limit = 4) {
    const results = new Array(tasks.length);
    let next = 0;
    async function worker() {
        while (next < tasks.length) {
            const index = next++;
            try {
                results[index] = { status: 'fulfilled', value: await tasks[index]() };
            } catch (reason) {
                results[index] = { status: 'rejected', reason };
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
    return results;
}

export async function lookupGeo(ip, cf = {}) {
    if (!ip || ip === 'unknown') return null;
    const cached = geoCache.get(ip);
    if (cached && cached.expires > Date.now()) return cached.value;

    const candidates = [];
    const cloudflare = fromCloudflare(cf);
    if (cloudflare) candidates.push(cloudflare);
    const results = await settleLimited([
        () => fromIpSb(ip),
        () => fromZxinc(ip),
        () => fromTaobao(ip),
        () => fromIpwho(ip),
        () => fromIp2Location(ip),
        () => fromTencent(ip),
        () => fromVore(ip),
    ], 4);
    for (const result of results) {
        if (result.status === 'fulfilled' && result.value) candidates.push(result.value);
    }
    const value = mergeGeoCandidates(candidates);
    if (geoCache.size >= GEO_CACHE_LIMIT) geoCache.delete(geoCache.keys().next().value);
    geoCache.set(ip, {
        value,
        expires: Date.now() + (value ? GEO_CACHE_TTL_MS : GEO_CACHE_FAILURE_TTL_MS),
    });
    return value;
}

export function clearGeoCache() {
    geoCache.clear();
}
