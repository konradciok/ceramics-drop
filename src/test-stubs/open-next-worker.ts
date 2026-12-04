// Stand-in for the build-generated `.open-next/worker.js` so unit tests can
// import worker.ts (vitest.config.ts aliases it here; tests vi.mock it).
const handler = { fetch: async (): Promise<Response> => new Response(null, { status: 501 }) };
export default handler;
export class DOQueueHandler {}
export class DOShardedTagCache {}
export class BucketCachePurge {}
