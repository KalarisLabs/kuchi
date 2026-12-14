import type { APIRoute, GetStaticPaths } from 'astro';
import { directorySkills, readSkillFile } from '../../../lib/skill-directory';

export const prerender = true;
export const getStaticPaths: GetStaticPaths = () => directorySkills.flatMap(skill => skill.files.map(file => ({
  params: { file: `${skill.id}/${file}` }, props: { id: skill.id, file },
})));

export const GET: APIRoute = async ({ props }) => {
  const text = await readSkillFile(props.id, props.file);
  return new Response(text ?? 'Skill file not found.', {
    status: text === null ? 404 : 200,
    headers: {
      'Content-Type': props.file.endsWith('.md') ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
};
