import { getCollection } from 'astro:content';
import { latestRelease } from './activity';

// Listed projects in directory order. Scripts outside Astro read the same files through scripts/projects.mjs.
export const work = (await getCollection('projects', ({ data }) => !data.draft))
  .sort((a, b) => a.data.order - b.data.order)
  .map(({ id, data: { order: _order, draft: _draft, ...project } }) => {
    // Local builds may lack the release snapshot refreshed during publishing.
    const state = id === 'gpuicn'
      ? `${project.state} · ${latestRelease(id)?.tag ?? 'v0.14.2'}`
      : project.state;
    return { slug: id, ...project, state };
  });
