// Static, empty responses. Cloudflare's existing path totals count requests.
export function getStaticPaths() {
  return ['matty', 'gpuicn'].flatMap(project =>
    ['view', 'visit', 'source', 'release'].map(action => ({
      params: { event: project + '-' + action },
    })),
  );
}

export const GET = () => new Response('ok\n');
