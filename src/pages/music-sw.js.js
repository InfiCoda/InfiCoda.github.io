import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SITE_CONFIG } from '../config/site';
import worker from '../scripts/music-worker.js?raw';

// Updating the playlist or replacing a file at the same URL invalidates the audio cache.
export function GET() {
  const paths = SITE_CONFIG.bgmTracks.map(track => track.src);
  const hash = createHash('sha256').update(JSON.stringify(paths));
  for (const path of paths) hash.update(readFileSync('public' + path));
  const version = hash.digest('hex').slice(0, 16);
  return new Response(
    'self.playlist = ' + JSON.stringify({ paths, version }) + ';\n' + worker,
    { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }
  );
}
