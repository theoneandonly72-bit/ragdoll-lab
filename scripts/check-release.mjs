// Blocks a deploy that would put v6.000 live before the release time.
// Release time: 2026-12-20 12:01:00 UTC, one minute after the LIVE event timer
// hits zero (12:00:00 UTC). Keep in sync with RELEASE_AT in worker.release.js.
const RELEASE_AT = Date.UTC(2026, 11, 20, 12, 1, 0);

if (Date.now() < RELEASE_AT) {
  console.error(
    `Deploy blocked: v6.000 must not go live before ${new Date(RELEASE_AT).toISOString()}. ` +
      'Deploy to the preview environment instead.',
  );
  process.exit(1);
}

console.log('Release time has passed. Deploy may continue.');
