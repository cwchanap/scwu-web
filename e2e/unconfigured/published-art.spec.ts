import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// HPA-972 published the authored EN stock digits (en/7–10) and the Menu's
// stage thumbnails: a production-like browser fetches each published path
// under the asset base without a 404. The thumbnails come from the
// exporter's stage catalog (HPA-1227), so a future stage joins this loop
// with no spec edit. The bundle serves the exported art same-origin (CI
// too, from the export's published files; without an export it skips — the
// render that shows these is the Menu UI's, task 5).
test.skip(
  !existsSync('public/assets/en/7.png'),
  'run bun run assets to export the art',
);

test('serves the published EN digits and stage thumbnails', async ({
  request,
}) => {
  // Read inside the test: Playwright's loader takes no JSON import, and a
  // missing catalog with the export present fails here instead of skipping.
  const catalog = JSON.parse(
    readFileSync('src/game/generated/stage-catalog.json', 'utf8'),
  ) as Record<string, { thumbnail: string }>;
  const thumbnails = Object.values(catalog).map(
    (entry) => `/assets/${entry.thumbnail}`,
  );
  expect(thumbnails.length).toBeGreaterThan(0);

  for (const path of [
    '/assets/en/7.png',
    '/assets/en/8.png',
    '/assets/en/9.png',
    '/assets/en/10.png',
    '/assets/ui/18.png',
    '/assets/ui/23.png',
    ...thumbnails,
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect((await response.body()).subarray(1, 4).toString(), path).toBe('PNG');
  }
});

test('serves each authored stage’s own music', async ({ request }) => {
  const stages = JSON.parse(
    readFileSync('art/stages/game/stages.json', 'utf8'),
  );
  for (const key of Object.keys(stages)) {
    const response = await request.get(`/assets/sounds/${key}.mp3`);
    expect(response.ok(), key).toBe(true);
    const theme = readFileSync(`art/stages/game/${key}.mp3`);
    expect((await response.body()).equals(theme), key).toBe(true);
  }
});
