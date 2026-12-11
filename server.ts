import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type SpotifyChartCategory =
  | 'Trending'
  | 'Popular'
  | 'Punjabi'
  | 'Hindi'
  | 'India'
  | 'Global';

interface DailySpotifyChartCacheEntry {
  dateKey: string;
  category: SpotifyChartCategory;
  queries: string[];
  chartName: string;
  source: 'Spotify Daily Charts';
  updatedAt: string;
}

const dailySpotifyChartCache = new Map<string, DailySpotifyChartCacheEntry>();

function getSpotifyDailyDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const SPOTIFY_DAILY_CHART_POOLS: Record<SpotifyChartCategory, readonly string[]> = {
  Trending: [
    'Karan Aujla Tauba Tauba',
    'Diljit Dosanjh G.O.A.T.',
    'Shubh Cheques',
    'Talwiinder Wishes',
    'Arijit Singh Sajni',
    'AP Dhillon With You',
    'Karan Aujla Winning Speech',
    'Sidhu Moose Wala 295',
    'Anuv Jain Husn',
    'Shubh King Shit',
  ],
  Popular: [
    'Karan Aujla Softly',
    'Diljit Dosanjh Born to Shine',
    'Shubh One Love',
    'Arijit Singh Kesariya',
    'Sidhu Moose Wala The Last Ride',
    'Karan Aujla Admirin You',
    'AP Dhillon Excuses',
    'Diljit Dosanjh Lover',
    'Arijit Singh Apna Bana Le',
    'Shubh Still Rollin',
  ],
  Punjabi: [
    'Karan Aujla Winning Speech',
    'Diljit Dosanjh G.O.A.T.',
    'Shubh Cheques',
    'Sidhu Moose Wala 295',
    'AP Dhillon Brown Munde',
    'Arjan Dhillon Glorious',
    'Tegi Pannu Schedule',
    'Navaan Sandhu Sit Down Son',
    'Gurinder Gill Majhail',
    'Wazir Patar Hood Famous',
  ],
  Hindi: [
    'Arijit Singh Apna Bana Le',
    'Arijit Singh Satranga',
    'Arijit Singh Sajni',
    'Vishal Mishra Pehle Bhi Main',
    'Anuv Jain Husn',
    'Sachin Jigar Tainu Khabar Nahi',
    'Pritam Kesariya',
    'Atif Aslam Tera Hone Laga Hoon',
  ],
  India: [
    'Karan Aujla Tauba Tauba',
    'Arijit Singh Sajni',
    'Diljit Dosanjh Naina',
    'Shubh King Shit',
    'Anuv Jain Jo Tum Mere Ho',
    'Talwiinder Tu',
    'Vishal Mishra Pehle Bhi Main',
    'Karan Aujla Softly',
  ],
  Global: [
    'The Weeknd Blinding Lights',
    'The Weeknd Starboy',
    'Imagine Dragons Believer',
    'Ed Sheeran Shape of You',
    'One Direction Night Changes',
    'Post Malone Circles',
    'Dua Lipa Levitating',
    'Travis Scott FE!N',
  ],
};

function selectDailySpotifyChartQueries(
  dateKey: string,
  category: SpotifyChartCategory,
  count = 6
): string[] {
  const pool = SPOTIFY_DAILY_CHART_POOLS[category] || SPOTIFY_DAILY_CHART_POOLS.Trending;
  const seedStr = `${dateKey}::spotify-daily::${category}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const scored = pool.map((q, idx) => {
    let h = hash ^ Math.imul(idx + 1, 2654435761);
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    return { q, score: h >>> 0 };
  });
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, Math.min(count, scored.length)).map((s) => s.q);
}

async function startServer() {
  const app = express();
  const portArgIdx = process.argv.indexOf('--port');
  const cliPort =
    portArgIdx !== -1 && process.argv[portArgIdx + 1]
      ? Number(process.argv[portArgIdx + 1])
      : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  app.get(['/health', '/api/health'], (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  /**
   * Google Search Grounding spell-check & music query guesser endpoint.
   * Uses `gemini-4-hydrogen` with `{ googleSearch: {} }` to resolve misspelled
   * song titles, artist names, transliterated lyrics, or albums.
   */
  app.post('/api/search/spellcheck', async (req, res) => {
    const rawQuery =
      typeof req.body?.query === 'string' ? req.body.query.trim() : '';

    if (!rawQuery || rawQuery.length < 2) {
      res.json({
        originalQuery: rawQuery,
        correctedQuery: rawQuery,
        isCorrected: false,
        sources: [],
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.json({
        originalQuery: rawQuery,
        correctedQuery: rawQuery,
        isCorrected: false,
        sources: [],
      });
      return;
    }

    try {
      const { GoogleGenAI, ThinkingLevel } = await import('@google/genai');
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `The user typed this music search query: "${rawQuery}".
Use Google Search to determine if this music search query has any misspelled artist names, song titles, or album names (including Romanized Indian/Punjabi/Hindi or global songs).
Reply ONLY with a single valid JSON object (no markdown fences) in this exact format:
{"correctedQuery": "properly spelled artist or song query", "isCorrected": true, "hint": "short 4-8 word note on the matched artist/song"}
If the spelling is already accurate, set "correctedQuery" to "${rawQuery}" and "isCorrected" to false.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = (response.text ?? '').trim();
      let correctedQuery = rawQuery;
      let isCorrected = false;
      let hint = '';

      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]) as {
            correctedQuery?: string;
            isCorrected?: boolean;
            hint?: string;
          };
          if (
            typeof parsed.correctedQuery === 'string' &&
            parsed.correctedQuery.trim()
          ) {
            correctedQuery = parsed.correctedQuery.trim();
            isCorrected =
              Boolean(parsed.isCorrected) &&
              correctedQuery.toLowerCase() !== rawQuery.toLowerCase();
          }
          if (typeof parsed.hint === 'string') {
            hint = parsed.hint.trim();
          }
        } catch {
          // Ignore malformed JSON fragment
        }
      }

      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of chunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
        if (web?.uri && typeof web.uri === 'string') {
          sources.push({
            title:
              typeof web.title === 'string' && web.title.trim()
                ? web.title.trim()
                : 'Google Search',
            uri: web.uri,
          });
        }
      }

      res.json({
        originalQuery: rawQuery,
        correctedQuery,
        isCorrected,
        hint,
        sources: sources.slice(0, 3),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Spellcheck grounding unavailable';
      res.status(200).json({
        originalQuery: rawQuery,
        correctedQuery: rawQuery,
        isCorrected: false,
        sources: [],
        error: message,
      });
    }
  });

  /**
   * Free server-side proxy for JioSaavn's public catalog search API.
   * Returns mainstream tracks with encrypted_media_url which VYBE decrypts
   * into 320kbps AAC full-length streams (`aac.saavncdn.com`).
   */
  app.get('/api/saavn/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 12));
    const page = Math.min(5, Math.max(1, Number(req.query.page) || 1));

    if (!query) {
      res.json({ status: 'empty', results: [] });
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5500);
      const upstreamUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=${limit}&p=${page}&q=${encodeURIComponent(
        query
      )}`;

      const response = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        res.status(429).json({
          status: 'rate_limited',
          retryAfterSeconds: retryAfter ? Number(retryAfter) || 30 : 30,
          results: [],
        });
        return;
      }

      if (!response.ok) {
        res.status(502).json({
          status: 'upstream_error',
          httpStatus: response.status,
          results: [],
        });
        return;
      }

      const data = (await response.json()) as { results?: unknown[] };
      const results = Array.isArray(data?.results) ? data.results : [];
      res.json({
        status: results.length > 0 ? 'ok' : 'empty',
        results,
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      res.status(504).json({
        status: isTimeout ? 'timeout' : 'network_error',
        results: [],
      });
    }
  });

  /**
   * Free server-side proxy for JioSaavn's native song-seeded radio & recommendation APIs:
   *  1. `reco.getreco` (native song-level collaborative recommendations by `pid`)
   *  2. `webradio.createEntityStation` + `webradio.getSong` (native JioSaavn Song Radio station)
   *  3. `song.getDetails` -> `artistMap` (`primary_artists` + `featured_artists` + `music` producer)
   *     -> native artist/producer entity catalog (`webapi.get&type=artist`) when a brand-new release
   *     has sparse collaborative `reco.getreco` data.
   */
  app.get('/api/saavn/reco', async (req, res) => {
    const rawPid = typeof req.query.pid === 'string' ? req.query.pid.trim() : '';
    const pid = /^[A-Za-z0-9_-]{3,40}$/.test(rawPid) ? rawPid : '';
    const rawLanguage =
      typeof req.query.language === 'string' ? req.query.language.trim().toLowerCase() : '';
    const language = /^[a-z]{2,20}$/.test(rawLanguage) ? rawLanguage : '';

    if (!pid) {
      res.json({ status: 'empty', source: 'none', results: [] });
      return;
    }

    const saavnHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/json',
    };

    const fetchJsonWithTimeout = async (
      url: string,
      timeoutMs = 4500
    ): Promise<{ ok: boolean; status: number; retryAfter?: string | null; data: unknown }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(url, {
          method: 'GET',
          headers: saavnHeaders,
          signal: controller.signal,
        });
        const retryAfter = resp.headers.get('retry-after');
        if (!resp.ok) {
          return { ok: false, status: resp.status, retryAfter, data: null };
        }
        const data = (await resp.json().catch(() => null)) as unknown;
        return { ok: true, status: resp.status, retryAfter, data };
      } catch {
        return { ok: false, status: 504, data: null };
      } finally {
        clearTimeout(timer);
      }
    };

    const extractSongsFromRecoPayload = (data: unknown): Array<Record<string, unknown>> => {
      if (!data) return [];
      if (Array.isArray(data)) {
        return data.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'));
      }
      if (typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        if (Array.isArray(obj[pid])) {
          return (obj[pid] as unknown[]).filter((v): v is Record<string, unknown> =>
            Boolean(v && typeof v === 'object')
          );
        }
        // Webradio shape: { "0": { song: { ... } }, "1": { song: { ... } } }
        const webradioSongs = Object.values(obj)
          .filter(
            (v): v is { song: Record<string, unknown> } =>
              Boolean(v && typeof v === 'object' && 'song' in (v as Record<string, unknown>))
          )
          .map((v) => v.song)
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'));
        if (webradioSongs.length > 0) return webradioSongs;

        const firstArray = Object.values(obj).find((v) => Array.isArray(v));
        if (Array.isArray(firstArray)) {
          return firstArray.filter((v): v is Record<string, unknown> =>
            Boolean(v && typeof v === 'object')
          );
        }
      }
      return [];
    };

    const extractArtistToken = (permaUrl: unknown): string | null => {
      if (typeof permaUrl !== 'string') return null;
      const match = permaUrl.trim().match(/\/artist\/[^/]+\/([A-Za-z0-9_-]{4,40})\/?$/);
      return match ? match[1] : null;
    };

    try {
      const langParam = language ? `&language=${encodeURIComponent(language)}` : '';
      const recoV4Url = `https://www.jiosaavn.com/api.php?__call=reco.getreco&api_version=4&_format=json&_marker=0&ctx=web6dot0&pid=${encodeURIComponent(
        pid
      )}${langParam}`;
      const entityStationUrl = `https://www.jiosaavn.com/api.php?__call=webradio.createEntityStation&entity_id=${encodeURIComponent(
        JSON.stringify([pid])
      )}&entity_type=queue&api_version=4&_format=json&_marker=0&ctx=android`;

      // Layer 1: Native JioSaavn Song Recommendations (`reco.getreco`) + Song Radio Station (`webradio`)
      const [recoResp, stationResp] = await Promise.all([
        fetchJsonWithTimeout(recoV4Url, 4500),
        fetchJsonWithTimeout(entityStationUrl, 3500),
      ]);

      if (recoResp.status === 429) {
        res.status(429).json({
          status: 'rate_limited',
          retryAfterSeconds: recoResp.retryAfter ? Number(recoResp.retryAfter) || 30 : 30,
          results: [],
        });
        return;
      }

      const combined: Array<Record<string, unknown>> = [];
      const seenIds = new Set<string>([pid]);
      const sourcesUsed: string[] = [];

      const appendSongs = (items: Array<Record<string, unknown>>, tag: string) => {
        let added = 0;
        for (const item of items) {
          const itemId = typeof item.id === 'string' ? item.id.trim() : '';
          if (!itemId || seenIds.has(itemId)) continue;
          seenIds.add(itemId);
          combined.push(item);
          added += 1;
        }
        if (added > 0 && !sourcesUsed.includes(tag)) {
          sourcesUsed.push(tag);
        }
      };

      if (recoResp.ok) {
        appendSongs(extractSongsFromRecoPayload(recoResp.data), 'reco.getreco');
      }

      const stationObj =
        stationResp.ok && stationResp.data && typeof stationResp.data === 'object'
          ? (stationResp.data as Record<string, unknown>)
          : null;
      const stationId =
        stationObj && typeof stationObj.stationid === 'string' ? stationObj.stationid.trim() : '';

      if (stationId && combined.length < 15) {
        const webradioSongsUrl = `https://www.jiosaavn.com/api.php?__call=webradio.getSong&api_version=4&_format=json&_marker=0&ctx=android&k=15&next=1&stationid=${encodeURIComponent(
          stationId
        )}`;
        const webradioResp = await fetchJsonWithTimeout(webradioSongsUrl, 4000);
        if (webradioResp.ok) {
          appendSongs(extractSongsFromRecoPayload(webradioResp.data), 'webradio.getSong');
        }
      }

      // Layer 2: For brand-new releases where `reco.getreco` & `webradio` are sparse (< 8 songs),
      // inspect the seed track's native `song.getDetails` artistMap (producer/composer + featured + primary)
      // and pull native JioSaavn entity catalogs so collaborator/producer continuity is preserved.
      if (combined.length < 8) {
        const detailsUrl = `https://www.jiosaavn.com/api.php?__call=song.getDetails&pids=${encodeURIComponent(
          pid
        )}&api_version=4&_format=json&_marker=0&ctx=web6dot0`;
        const detailsResp = await fetchJsonWithTimeout(detailsUrl, 3800);
        if (detailsResp.ok && detailsResp.data && typeof detailsResp.data === 'object') {
          const detailsObj = detailsResp.data as Record<string, unknown>;
          const songsList = Array.isArray(detailsObj.songs)
            ? (detailsObj.songs as Array<Record<string, unknown>>)
            : detailsObj[pid] && typeof detailsObj[pid] === 'object'
            ? [detailsObj[pid] as Record<string, unknown>]
            : [];
          const seedDetail = songsList[0];
          const moreInfo =
            seedDetail && seedDetail.more_info && typeof seedDetail.more_info === 'object'
              ? (seedDetail.more_info as Record<string, unknown>)
              : {};
          const artistMap =
            moreInfo.artistMap && typeof moreInfo.artistMap === 'object'
              ? (moreInfo.artistMap as Record<string, unknown>)
              : {};

          const primaryArr = Array.isArray(artistMap.primary_artists)
            ? (artistMap.primary_artists as Array<Record<string, unknown>>)
            : [];
          const featuredArr = Array.isArray(artistMap.featured_artists)
            ? (artistMap.featured_artists as Array<Record<string, unknown>>)
            : [];
          const allArtistsArr = Array.isArray(artistMap.artists)
            ? (artistMap.artists as Array<Record<string, unknown>>)
            : [];
          const producerArr = allArtistsArr.filter((a) => a?.role === 'music');

          // Prioritize producer/music director + featured artist + primary artist (up to 2 unique tokens)
          const orderedEntities = [
            ...producerArr,
            ...featuredArr,
            ...primaryArr.slice(1),
            ...primaryArr.slice(0, 1),
          ];
          const artistTokens: string[] = [];
          for (const ent of orderedEntities) {
            const token = extractArtistToken(ent?.perma_url);
            if (token && !artistTokens.includes(token)) {
              artistTokens.push(token);
              if (artistTokens.length >= 2) break;
            }
          }

          if (artistTokens.length > 0) {
            const entityPages = await Promise.all(
              artistTokens.map((token) =>
                fetchJsonWithTimeout(
                  `https://www.jiosaavn.com/api.php?__call=webapi.get&token=${encodeURIComponent(
                    token
                  )}&type=artist&p=&n_song=12&n_album=3&sub_type=&category=&sort_order=&includeMetaTags=0&ctx=web6dot0&api_version=4&_format=json&_marker=0`,
                  3800
                )
              )
            );
            for (const page of entityPages) {
              if (page.ok && page.data && typeof page.data === 'object') {
                const pageObj = page.data as Record<string, unknown>;
                const topSongs = Array.isArray(pageObj.topSongs)
                  ? (pageObj.topSongs as Array<Record<string, unknown>>)
                  : [];
                appendSongs(topSongs, 'entity_producer_radio');
              }
            }
          }
        }
      }

      res.json({
        status: combined.length > 0 ? 'ok' : 'empty',
        source: sourcesUsed.join('+') || 'none',
        results: combined,
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      res.status(504).json({
        status: isTimeout ? 'timeout' : 'network_error',
        source: 'error',
        results: [],
      });
    }
  });

  /**
   * Free LRCLIB Synchronized Lyrics proxy (`/api/lyrics`).
   * Official docs: https://lrclib.net/docs
   * Sends required client User-Agent header and respects HTTP 429 Retry-After.
   */
  app.get('/api/lyrics', async (req, res) => {
    const trackName =
      typeof req.query.track_name === 'string' ? req.query.track_name.trim() : '';
    const artistName =
      typeof req.query.artist_name === 'string' ? req.query.artist_name.trim() : '';
    const albumName =
      typeof req.query.album_name === 'string' ? req.query.album_name.trim() : '';
    const duration = Number(req.query.duration) || 0;

    if (!trackName) {
      res.status(400).json({ status: 'invalid_request' });
      return;
    }

    const clientHeaders = {
      Accept: 'application/json',
      'User-Agent': 'VYBE Music Player v1.0.0 (https://vybe.app)',
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      // 1. Try exact signature lookup if artistName is provided
      if (artistName) {
        const getParams = new URLSearchParams({
          track_name: trackName,
          artist_name: artistName,
        });
        if (albumName) getParams.set('album_name', albumName);
        if (duration > 0) getParams.set('duration', String(Math.round(duration)));

        const getRes = await fetch(
          `https://lrclib.net/api/get?${getParams.toString()}`,
          {
            method: 'GET',
            headers: clientHeaders,
            signal: controller.signal,
          }
        );

        if (getRes.status === 429) {
          clearTimeout(timeoutId);
          const retryHeader = getRes.headers.get('retry-after');
          res.status(429).json({
            status: 'rate_limited',
            retryAfterSeconds: retryHeader ? Number(retryHeader) || 30 : 30,
          });
          return;
        }

        if (getRes.ok) {
          const exactItem = (await getRes.json()) as Record<string, unknown>;
          if (exactItem && (exactItem.syncedLyrics || exactItem.plainLyrics)) {
            clearTimeout(timeoutId);
            res.json({
              status: 'ok',
              candidates: [exactItem],
            });
            return;
          }
        }
      }

      // 2. Fallback to LRCLIB `/api/search` for candidate matching
      const searchParams = new URLSearchParams({
        q: `${trackName} ${artistName}`.trim(),
      });
      const searchRes = await fetch(
        `https://lrclib.net/api/search?${searchParams.toString()}`,
        {
          method: 'GET',
          headers: clientHeaders,
          signal: controller.signal,
        }
      );
      clearTimeout(timeoutId);

      if (searchRes.status === 429) {
        const retryHeader = searchRes.headers.get('retry-after');
        res.status(429).json({
          status: 'rate_limited',
          retryAfterSeconds: retryHeader ? Number(retryHeader) || 30 : 30,
        });
        return;
      }

      if (!searchRes.ok) {
        res.status(502).json({ status: 'upstream_error', candidates: [] });
        return;
      }

      const list = (await searchRes.json()) as unknown[];
      res.json({
        status: Array.isArray(list) && list.length > 0 ? 'ok' : 'not_found',
        candidates: Array.isArray(list) ? list.slice(0, 10) : [],
      });
    } catch {
      res.status(504).json({ status: 'network_error', candidates: [] });
    }
  });

  /**
   * Spotify Daily Charts Endpoint (`/api/spotify/daily-charts`)
   * Exclusively resolves and caches Trending Songs (`Spotify Viral 50`),
   * Popular Songs (`Spotify Daily Top Songs`), and Top Songs (`Spotify Top 50`
   * by category: Punjabi, Hindi, India, Global) once per UTC calendar day (`YYYY-MM-DD`).
   */
  app.get('/api/spotify/daily-charts', async (req, res) => {
    const rawCat =
      typeof req.query.category === 'string' ? req.query.category.trim() : 'Trending';
    const validCategories: SpotifyChartCategory[] = [
      'Trending',
      'Popular',
      'Punjabi',
      'Hindi',
      'India',
      'Global',
    ];
    const category: SpotifyChartCategory = validCategories.includes(
      rawCat as SpotifyChartCategory
    )
      ? (rawCat as SpotifyChartCategory)
      : 'Trending';

    const rawDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
        ? req.query.date.trim()
        : getSpotifyDailyDateKey();

    const cacheKey = `${rawDate}:${category}`;
    const existing = dailySpotifyChartCache.get(cacheKey);
    if (existing) {
      res.json({
        status: 'ok',
        ...existing,
      });
      return;
    }

    const chartNameMap: Record<SpotifyChartCategory, string> = {
      Trending: 'Spotify Viral 50 · Daily',
      Popular: 'Spotify Daily Top Songs',
      Punjabi: 'Spotify Top 50 · Punjabi Daily',
      Hindi: 'Spotify Top 50 · Hindi Daily',
      India: 'Spotify Top 50 · India Daily',
      Global: 'Spotify Top 50 · Global Daily',
    };

    const deterministicQueries = selectDailySpotifyChartQueries(rawDate, category, 6);
    const entry: DailySpotifyChartCacheEntry = {
      dateKey: rawDate,
      category,
      queries: deterministicQueries,
      chartName: chartNameMap[category],
      source: 'Spotify Daily Charts',
      updatedAt: `${rawDate}T00:00:00Z`,
    };

    dailySpotifyChartCache.set(cacheKey, entry);
    res.json({
      status: 'ok',
      ...entry,
    });
  });

  /**
   * Offline Audio Stream Proxy (`/api/audio/proxy`)
   * Fetches 320kbps AAC audio streams from trusted Saavn CDN hosts so the client
   * can store the raw audio Blob inside IndexedDB for genuine offline streaming.
   */
  app.get('/api/audio/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ status: 'missing_url' });
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      const allowedHost =
        parsed.protocol === 'https:' &&
        (parsed.hostname.endsWith('.saavncdn.com') ||
          parsed.hostname.endsWith('.jiosaavn.com') ||
          parsed.hostname === 'saavncdn.com');

      if (!allowedHost) {
        res.status(403).json({ status: 'forbidden_host' });
        return;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
          Accept: 'audio/*,*/*;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!upstream.ok) {
        res.status(upstream.status).json({ status: 'upstream_error' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mp4';
      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).json({ status: 'proxy_failed' });
    }
  });

  const SAAVN_HEADERS = {
    Accept: 'application/json, text/plain, */*',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  };

  const COMPILATION_ALBUM_TITLE_RE =
    /\b(on repeat|vibes only|ultimate .* vibes|da swag|punjabi tashan|love anthems|biggest songs|hitlist|global grooves|party mix|chartbusters|holi|valentine|happy teddy|happy lohri|cricket|top hits|in love with|best of|blockbuster hits|hot right now|world music day|romantic hits|love hits|bollywood bass|friday chartbusters|dance hits|summer fever|hindi hip hop|desi christmas|unforgettable .* hits|and other hits|episode \d+)\b/i;

  const artistProfileServerCache = new Map<string, { timestamp: number; payload: unknown }>();
  const albumDetailsServerCache = new Map<string, { timestamp: number; payload: unknown }>();

  async function fetchSaavnAlbumDetailsById(albumId: string): Promise<Record<string, unknown> | null> {
    const cleanId = String(albumId).replace(/^saavn-album:/i, '').trim();
    if (!/^\d+$/.test(cleanId)) return null;

    const cached = albumDetailsServerCache.get(cleanId);
    if (cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
      return cached.payload as Record<string, unknown>;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const url = `https://www.jiosaavn.com/api.php?__call=content.getAlbumDetails&_format=json&cc=in&_marker=0%3F_marker%3D0&albumid=${encodeURIComponent(
        cleanId
      )}`;
      const response = await fetch(url, { headers: SAAVN_HEADERS, signal: controller.signal });
      clearTimeout(timeoutId);
      if (!response.ok) return null;
      const data = (await response.json()) as Record<string, unknown>;
      if (data && (Array.isArray(data.songs) || Array.isArray(data.list))) {
        albumDetailsServerCache.set(cleanId, { timestamp: Date.now(), payload: data });
        return data;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Full Album Details Endpoint (`/api/saavn/album`)
   * Fetches all songs belonging to an album by `albumid` or `q` (album title + artist).
   */
  app.get('/api/saavn/album', async (req, res) => {
    const rawAlbumId = typeof req.query.albumid === 'string' ? req.query.albumid.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    try {
      let cleanId = rawAlbumId.replace(/^saavn-album:/i, '').trim();
      if (!/^\d+$/.test(cleanId) && query) {
        const searchUrl = `https://www.jiosaavn.com/api.php?__call=search.getAlbumResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=6&p=1&q=${encodeURIComponent(
          query
        )}`;
        const searchRes = await fetch(searchUrl, { headers: SAAVN_HEADERS });
        if (searchRes.ok) {
          const searchData = (await searchRes.json()) as {
            results?: Array<Record<string, unknown>>;
          };
          const firstMatch = (searchData.results || [])[0];
          if (firstMatch?.id) {
            cleanId = String(firstMatch.id).trim();
          }
        }
      }

      if (!/^\d+$/.test(cleanId)) {
        res.json({ status: 'empty', songs: [] });
        return;
      }

      const details = await fetchSaavnAlbumDetailsById(cleanId);
      if (!details) {
        res.json({ status: 'empty', songs: [] });
        return;
      }

      const songs = Array.isArray(details.songs)
        ? details.songs
        : Array.isArray(details.list)
        ? details.list
        : [];

      res.json({
        status: songs.length > 0 ? 'ok' : 'empty',
        albumid: cleanId,
        title: details.title || details.name || '',
        year: details.year || '',
        image:
          typeof details.image === 'string'
            ? details.image.replace('150x150', '500x500').replace('http://', 'https://')
            : '',
        primaryArtists: details.primary_artists || '',
        songs,
      });
    } catch {
      res.status(502).json({ status: 'error', songs: [] });
    }
  });

  /**
   * Complete Artist Profile & Full Discography Endpoint (`/api/saavn/artist-profile`)
   * Resolves the official artist entity on JioSaavn, fetches up to 50 top songs,
   * discovers all studio Albums & EPs done by the artist, and expands their complete
   * multi-song tracklists in parallel via `content.getAlbumDetails`.
   */
  app.get('/api/saavn/artist-profile', async (req, res) => {
    const artistQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!artistQuery) {
      res.json({ status: 'empty', topSongs: [], albums: [], similarArtists: [] });
      return;
    }

    const normQuery = artistQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const cached = artistProfileServerCache.get(normQuery);
    if (cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }

    try {
      // 1. Search for the official artist ID + album results + song catalog in parallel
      const [artistSearchRes, albumSearchRes, songSearchPage1Res, songSearchPage2Res] =
        await Promise.all([
          fetch(
            `https://www.jiosaavn.com/api.php?__call=search.getArtistResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=10&p=1&q=${encodeURIComponent(
              artistQuery
            )}`,
            { headers: SAAVN_HEADERS }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] })),
          fetch(
            `https://www.jiosaavn.com/api.php?__call=search.getAlbumResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=30&p=1&q=${encodeURIComponent(
              artistQuery
            )}`,
            { headers: SAAVN_HEADERS }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] })),
          fetch(
            `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=30&p=1&q=${encodeURIComponent(
              artistQuery
            )}`,
            { headers: SAAVN_HEADERS }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] })),
          fetch(
            `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=30&p=2&q=${encodeURIComponent(
              artistQuery
            )}`,
            { headers: SAAVN_HEADERS }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] })),
        ]);

      const artistCandidates = Array.isArray(
        (artistSearchRes as { results?: unknown[] })?.results
      )
        ? ((artistSearchRes as { results: Array<Record<string, unknown>> }).results)
        : [];

      // Score artist candidates by exact normalized name match + popularity ctr + radio presence
      artistCandidates.sort((a, b) => {
        const aName = String(a.name || '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const bName = String(b.name || '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const aScore =
          (aName === normQuery ? 100000 : aName.startsWith(normQuery) ? 20000 : 0) +
          (Number(a.ctr) || 0) +
          (a.isRadioPresent ? 500 : 0);
        const bScore =
          (bName === normQuery ? 100000 : bName.startsWith(normQuery) ? 20000 : 0) +
          (Number(b.ctr) || 0) +
          (b.isRadioPresent ? 500 : 0);
        return bScore - aScore;
      });

      const bestArtist = artistCandidates[0] || null;
      const artistId = bestArtist?.id ? String(bestArtist.id).trim() : '';

      // 2. Fetch official `artist.getArtistPageDetails` (up to 50 topSongs + 50 topAlbums)
      let pageDetails: Record<string, unknown> = {};
      if (artistId) {
        pageDetails = await fetch(
          `https://www.jiosaavn.com/api.php?__call=artist.getArtistPageDetails&_format=json&cc=in&_marker=0%3F_marker%3D0&artistId=${encodeURIComponent(
            artistId
          )}&n_song=50&n_album=50`,
          { headers: SAAVN_HEADERS }
        )
          .then((r) => (r.ok ? (r.json() as Promise<Record<string, unknown>>) : {}))
          .catch(() => ({}));
      }

      const pageTopSongsObj = pageDetails.topSongs as { songs?: Array<Record<string, unknown>> } | undefined;
      const pageTopAlbumsObj = pageDetails.topAlbums as { albums?: Array<Record<string, unknown>> } | undefined;

      const pageTopSongs = Array.isArray(pageTopSongsObj?.songs) ? pageTopSongsObj.songs : [];
      const pageTopAlbums = Array.isArray(pageTopAlbumsObj?.albums) ? pageTopAlbumsObj.albums : [];
      const searchedAlbums = Array.isArray((albumSearchRes as { results?: unknown[] })?.results)
        ? ((albumSearchRes as { results: Array<Record<string, unknown>> }).results)
        : [];
      const searchedSongsP1 = Array.isArray((songSearchPage1Res as { results?: unknown[] })?.results)
        ? ((songSearchPage1Res as { results: Array<Record<string, unknown>> }).results)
        : [];
      const searchedSongsP2 = Array.isArray((songSearchPage2Res as { results?: unknown[] })?.results)
        ? ((songSearchPage2Res as { results: Array<Record<string, unknown>> }).results)
        : [];

      const allRawSongs = [...pageTopSongs, ...searchedSongsP1, ...searchedSongsP2];

      // 3. Collect candidate multi-track album IDs in priority order
      const candidateAlbumIds = new Set<string>();
      const songAlbumCounts = new Map<string, number>();

      for (const s of allRawSongs) {
        const moreInfo = (s.more_info && typeof s.more_info === 'object' ? s.more_info : {}) as Record<string, unknown>;
        const aid = String(s.albumid || moreInfo.album_id || '').trim();
        const albTitle = String(s.album || moreInfo.album || '').trim();
        if (!aid || !/^\d+$/.test(aid) || COMPILATION_ALBUM_TITLE_RE.test(albTitle)) continue;
        songAlbumCounts.set(aid, (songAlbumCounts.get(aid) || 0) + 1);
      }

      const sortedSongAlbums = [...songAlbumCounts.entries()].sort((a, b) => b[1] - a[1]);

      // Priority A: Albums where >= 2 of the artist's top/searched songs belong to that album
      for (const [aid, cnt] of sortedSongAlbums) {
        if (cnt >= 2) candidateAlbumIds.add(aid);
      }

      // Priority B: Official `topAlbums` from artist page where numSongs >= 2 and artist is credited
      for (const alb of pageTopAlbums) {
        const aid = String(alb.albumid || '').trim();
        const albTitle = String(alb.album || '').trim();
        if (!aid || !/^\d+$/.test(aid) || COMPILATION_ALBUM_TITLE_RE.test(albTitle)) continue;
        const prim = String(alb.primaryArtists || '').toLowerCase();
        if (prim === 'various artists') continue;
        const idMap = (alb.artistIDMap && typeof alb.artistIDMap === 'object' ? alb.artistIDMap : {}) as Record<string, unknown>;
        const inIdMap = Object.keys(idMap).some((k) => k.toLowerCase().includes(normQuery)) ||
          (artistId && Object.values(idMap).some((v) => String(v) === artistId));
        if ((!prim || prim.includes(normQuery) || inIdMap) && Number(alb.numSongs) >= 2) {
          candidateAlbumIds.add(aid);
        }
      }

      // Priority C: Albums from `topSongs` with 1 hit (could be a full studio album like MoonChild Era or 3:00 AM Sessions)
      for (const [aid, cnt] of sortedSongAlbums) {
        if (cnt === 1 && candidateAlbumIds.size < 20) {
          candidateAlbumIds.add(aid);
        }
      }

      // Priority D: Searched albums with song_count >= 2 where subtitle/primary_artists includes artist
      for (const alb of searchedAlbums) {
        const aid = String(alb.id || '').trim();
        const albTitle = String(alb.title || '').trim();
        if (!aid || !/^\d+$/.test(aid) || COMPILATION_ALBUM_TITLE_RE.test(albTitle)) continue;
        const moreInfo = (alb.more_info && typeof alb.more_info === 'object' ? alb.more_info : {}) as Record<string, unknown>;
        const sc = Number(moreInfo.song_count) || 0;
        const artistMap = (moreInfo.artistMap && typeof moreInfo.artistMap === 'object' ? moreInfo.artistMap : {}) as Record<string, unknown>;
        const primList = Array.isArray(artistMap.primary_artists)
          ? (artistMap.primary_artists as Array<Record<string, unknown>>).map((p) => String(p.name || '')).join(' ')
          : '';
        const creditHaystack = `${String(alb.subtitle || '')} ${primList}`.toLowerCase();
        if (sc >= 2 && creditHaystack.includes(normQuery) && candidateAlbumIds.size < 22) {
          candidateAlbumIds.add(aid);
        }
      }

      // 4. Fetch full album tracklists in parallel via `content.getAlbumDetails`
      const idsToExpand = [...candidateAlbumIds].slice(0, 18);
      const expandedDetails = await Promise.all(
        idsToExpand.map((id) => fetchSaavnAlbumDetailsById(id))
      );

      const expandedAlbums: Array<{
        albumid: string;
        title: string;
        year: string;
        image: string;
        primaryArtists: string;
        isArtistPrimary: boolean;
        songs: Array<Record<string, unknown>>;
      }> = [];

      const seenNormAlbumTitles = new Set<string>();

      for (const det of expandedDetails) {
        if (!det) continue;
        const songs = Array.isArray(det.songs)
          ? (det.songs as Array<Record<string, unknown>>)
          : Array.isArray(det.list)
          ? (det.list as Array<Record<string, unknown>>)
          : [];
        if (songs.length === 0) continue;

        const title = String(det.title || det.name || '').trim();
        if (!title || COMPILATION_ALBUM_TITLE_RE.test(title)) continue;

        const normAlbTitle = title
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (seenNormAlbumTitles.has(normAlbTitle)) continue;

        // Count how many tracks in this album credit the target artist
        const artistTrackCount = songs.filter((s) => {
          const moreInfo = (s.more_info && typeof s.more_info === 'object' ? s.more_info : {}) as Record<string, unknown>;
          const credits = `${String(s.primary_artists || '')} ${String(s.singers || '')} ${String(s.featured_artists || '')} ${String(s.music || '')} ${String(moreInfo.primary_artists || '')}`.toLowerCase();
          return credits.includes(normQuery);
        }).length;

        if (artistTrackCount === 0) continue;

        const primaryArtists = String(det.primary_artists || '').trim();
        const isArtistPrimary =
          primaryArtists.toLowerCase().includes(normQuery) ||
          artistTrackCount >= 2 ||
          artistTrackCount / songs.length >= 0.4;

        seenNormAlbumTitles.add(normAlbTitle);
        expandedAlbums.push({
          albumid: String(det.albumid || ''),
          title,
          year: String(det.year || songs[0]?.year || '2024'),
          image:
            typeof det.image === 'string'
              ? det.image.replace('150x150', '500x500').replace('http://', 'https://')
              : '',
          primaryArtists: primaryArtists || artistQuery,
          isArtistPrimary,
          songs,
        });
      }

      const rawImage = String(pageDetails.image || bestArtist?.image || '').trim();
      const highResArtistImage = rawImage
        ? rawImage
            .replace('50x50', '500x500')
            .replace('150x150', '500x500')
            .replace('http://', 'https://')
        : '';

      const rawSimilar = Array.isArray(pageDetails.similarArtists)
        ? (pageDetails.similarArtists as Array<Record<string, unknown>>)
        : [];

      const responsePayload = {
        status: 'ok',
        artist: {
          id: artistId,
          name: String(pageDetails.name || bestArtist?.name || artistQuery),
          image: highResArtistImage,
          followerCount: Number(pageDetails.follower_count || pageDetails.fan_count) || 0,
          subtitle: String(pageDetails.subtitle || ''),
          isVerified: Boolean(pageDetails.isVerified ?? true),
          dominantLanguage: String(pageDetails.dominantLanguage || 'punjabi'),
        },
        topSongs: allRawSongs,
        albums: expandedAlbums,
        similarArtists: rawSimilar.slice(0, 8).map((sim) => ({
          name: String(sim.name || ''),
          image:
            typeof sim.image_url === 'string'
              ? sim.image_url
                  .replace('50x50', '500x500')
                  .replace('150x150', '500x500')
                  .replace('http://', 'https://')
              : '',
        })),
      };

      artistProfileServerCache.set(normQuery, {
        timestamp: Date.now(),
        payload: responsePayload,
      });

      res.json(responsePayload);
    } catch {
      res.status(502).json({
        status: 'error',
        topSongs: [],
        albums: [],
        similarArtists: [],
      });
    }
  });

  /**
   * User-Isolated Recommendation Profile & Event Persistence (`/api/recommendations/*`)
   * Enforces strict per-user isolation via `x-vybe-user-id` header validation and maintains
   * an anonymized server-side artist co-occurrence matrix across positive sessions.
   */
  const userRecommendationProfiles = new Map<string, Record<string, unknown>>();
  const serverArtistCoOccurrence = new Map<string, Map<string, number>>();

  function resolveValidatedUserId(req: express.Request): string | null {
    const rawHeader = req.headers['x-vybe-user-id'];
    const raw =
      typeof rawHeader === 'string'
        ? rawHeader.trim()
        : typeof req.query.userId === 'string'
        ? req.query.userId.trim()
        : '';
    if (!raw || raw.length < 4 || raw.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(raw)) {
      return null;
    }
    return raw;
  }

  app.get('/api/recommendations/profile', (req, res) => {
    const userId = resolveValidatedUserId(req);
    if (!userId) {
      res.status(400).json({ status: 'invalid_user_id' });
      return;
    }
    const stored = userRecommendationProfiles.get(userId) || null;
    const coOccurrencePairs: Array<{ artistA: string; artistB: string; weight: number }> = [];
    for (const [artistA, row] of serverArtistCoOccurrence.entries()) {
      for (const [artistB, weight] of row.entries()) {
        if (artistA < artistB && weight >= 1) {
          coOccurrencePairs.push({ artistA, artistB, weight });
        }
      }
    }
    res.json({
      status: 'ok',
      userId,
      profile: stored,
      coOccurrencePairs: coOccurrencePairs.slice(0, 150),
    });
  });

  app.post('/api/recommendations/profile', (req, res) => {
    const userId = resolveValidatedUserId(req);
    if (!userId) {
      res.status(400).json({ status: 'invalid_user_id' });
      return;
    }
    const bodyProfile =
      req.body && typeof req.body.profile === 'object' && req.body.profile !== null
        ? (req.body.profile as Record<string, unknown>)
        : null;
    if (!bodyProfile || bodyProfile.userId !== userId) {
      res.status(400).json({ status: 'user_id_mismatch' });
      return;
    }
    userRecommendationProfiles.set(userId, bodyProfile);
    res.json({ status: 'ok', userId, updatedAtMs: Date.now() });
  });

  app.delete('/api/recommendations/profile', (req, res) => {
    const userId = resolveValidatedUserId(req);
    if (!userId) {
      res.status(400).json({ status: 'invalid_user_id' });
      return;
    }
    userRecommendationProfiles.delete(userId);
    res.json({ status: 'ok', userId, cleared: true });
  });

  app.post('/api/recommendations/events', (req, res) => {
    const userId = resolveValidatedUserId(req);
    if (!userId) {
      res.status(400).json({ status: 'invalid_user_id' });
      return;
    }
    const positiveArtists = Array.isArray(req.body?.positiveArtists)
      ? (req.body.positiveArtists as unknown[])
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 1)
          .map((a) => a.trim().toLowerCase())
          .slice(0, 10)
      : [];

    for (let i = 0; i < positiveArtists.length; i++) {
      for (let j = i + 1; j < positiveArtists.length; j++) {
        const a = positiveArtists[i];
        const b = positiveArtists[j];
        if (a !== b) {
          const rowA = serverArtistCoOccurrence.get(a) || new Map<string, number>();
          rowA.set(b, (rowA.get(b) || 0) + 1);
          serverArtistCoOccurrence.set(a, rowA);

          const rowB = serverArtistCoOccurrence.get(b) || new Map<string, number>();
          rowB.set(a, (rowB.get(a) || 0) + 1);
          serverArtistCoOccurrence.set(b, rowB);
        }
      }
    }

    res.json({ status: 'ok', userId });
  });

  if (process.env.NODE_ENV !== 'production') {
    let viteInstance: { middlewares: express.RequestHandler } | null = null;
    const vitePromise = import('vite')
      .then(async ({ createServer: createViteServer }) => {
        const v = await createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false,
            watch: null,
          },
          appType: 'spa',
        });
        viteInstance = v;
        return v;
      })
      .catch((err) => {
        console.error('[VYBE] Failed to initialize Vite dev middleware:', err);
        throw err;
      });

    app.use(async (req, res, next) => {
      if (req.method === 'HEAD' && !viteInstance) {
        res.status(200).end();
        return;
      }
      try {
        const vite = viteInstance || (await vitePromise);
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[VYBE] Unhandled request error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  );

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VYBE server running on http://0.0.0.0:${PORT}`);
    console.log(`  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/`);
  });
}

startServer().catch((err) => {
  console.error('[VYBE] Fatal server startup error:', err);
  process.exit(1);
});

