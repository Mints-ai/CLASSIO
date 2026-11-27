export default (()=>{
  const resourceTypes = new Set(['book', 'folder', 'page', 'resource', 'url']);
  const json = (body, status = 200) => Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

  async function moodleResources(request, env) {
    if (request.method !== 'GET') return json({ state: 'method_not_allowed' }, 405);
    const { MOODLE_BASE_URL: base, MOODLE_COURSE_ID: courseId, MOODLE_SERVICE_TOKEN: token, MOODLE_REVIEWER_EMAIL: reviewer } = env;
    if (!base || !courseId || !token || !reviewer) return json({ state: 'needs_setup' });
    const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
    if (!request.headers.get('oai-authenticated-user-id') || !email) return json({ state: 'sign_in_required' }, 401);
    if (email !== reviewer.trim().toLowerCase()) return json({ state: 'access_denied' }, 403);

    let site;
    try { site = new URL(base); }
    catch { return json({ state: 'invalid_configuration' }, 503); }
    if (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash || !/^[1-9]\d*$/.test(courseId)) {
      return json({ state: 'invalid_configuration' }, 503);
    }
    site.pathname = site.pathname.replace(/\/+$/, '') + '/';
    try {
      const response = await fetch(new URL('webservice/rest/server.php', site), {
        method: 'POST',
        body: new URLSearchParams({
          wstoken: token,
          wsfunction: 'core_course_get_contents',
          moodlewsrestformat: 'json',
          courseid: courseId,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return json({ state: 'moodle_unavailable' }, 502);
      const sections = await response.json();
      if (!Array.isArray(sections)) return json({ state: 'moodle_unavailable' }, 502);
      const resources = [];
      for (const section of sections) {
        if (!section || section.visible === 0 || section.visible === false || section.uservisible === false) continue;
        for (const item of Array.isArray(section.modules) ? section.modules : []) {
          if (!item || !resourceTypes.has(item.modname) || !Number.isSafeInteger(item.id) || item.id <= 0 ||
              typeof item.name !== 'string' || !item.name.trim() ||
              item.visible === 0 || item.visible === false || item.uservisible === false || item.visibleoncoursepage === 0) continue;
          resources.push({
            id: item.id,
            name: item.name.slice(0, 180),
            section: typeof section.name === 'string' ? section.name.slice(0, 120) : '',
            type: item.modname,
            url: new URL(`mod/${item.modname}/view.php?id=${item.id}`, site).href,
          });
          if (resources.length === 100) return json({ state: 'connected', resources });
        }
      }
      return json({ state: 'connected', resources });
    } catch {
      return json({ state: 'moodle_unavailable' }, 502);
    }
  }

  return {
    async fetch(request, env) {
      const path = new URL(request.url).pathname;
      if (path === '/api/moodle/resources') return moodleResources(request, env);
      const assetPath = path === '/' ? '/index.html' : path;
      if (!Object.hasOwn(assets, assetPath)) return new Response('Page not found', { status: 404 });
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
      const asset = assets[assetPath];
      const headers = { 'Content-Type': asset.type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
      return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.data), letter => letter.charCodeAt(0)), { headers });
    },
  };
})();
