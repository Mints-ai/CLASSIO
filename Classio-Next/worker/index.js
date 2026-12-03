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

  // Public visitors can still use browser-local demo records. Only a signed-in
  // Site owner of a record can read or write that record across devices.
  async function demoEnrolments(request, env) {
    const owner = request.headers.get('oai-authenticated-user-id')?.trim();
    if (!owner) return json({ state: 'local_only' }, 401);
    if (!env.DB) return json({ state: 'unavailable' }, 503);
    try {
      if (request.method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT admission_json FROM demo_enrolments WHERE owner_id = ? ORDER BY enrolled_at DESC LIMIT 1000'
        ).bind(owner).all();
        return json({ state: 'connected', records: results.map(row => ({
          admission: JSON.parse(row.admission_json),
        })) });
      }
      if (request.method !== 'POST') return json({ state: 'method_not_allowed' }, 405);
      if (request.headers.get('origin') !== new URL(request.url).origin ||
          request.headers.get('sec-fetch-site') === 'cross-site' ||
          !request.headers.get('content-type')?.startsWith('application/json')) {
        return json({ state: 'forbidden' }, 403);
      }
      const raw = await request.text();
      if (raw.length > 16000) return json({ state: 'invalid_record' }, 400);
      let payload;
      try { payload = JSON.parse(raw); } catch { return json({ state: 'invalid_record' }, 400); }
      const a = payload?.admission;
      const short = (value, max) => typeof value === 'string' && value.length <= max;
      const text = (value, max) => short(value, max) && !!value.trim();
      const validGrade = ['1A','2A','3A','4A'].includes(a?.grade);
      if (!a || !/^[a-zA-Z0-9-]{1,64}$/.test(a.id ?? '') || a.status !== 'Enrolled' ||
          !validGrade || !text(a.reference, 80) || !text(a.name, 150) || !text(a.guardian, 150) ||
          !short(a.contact, 180) || !/^\d{4}-\d{2}-\d{2}$/.test(a.received ?? '') ||
          !['m1','m2','m3','m4'].includes(a.enrolmentTeacherId) ||
          a.pupilId !== 'p-adm-' + a.id) {
        return json({ state: 'invalid_record' }, 400);
      }
      const timestamp = new Date().toISOString();
      const admission = { id: a.id, reference: a.reference, name: a.name, grade: a.grade,
        guardian: a.guardian, contact: a.contact, received: a.received, status: 'Enrolled',
        documents: [], notes: '', pupilId: a.pupilId,
        enrolledAt: timestamp, enrolmentTeacherId: a.enrolmentTeacherId };
      const limit = await env.DB.prepare('SELECT count(*) AS count FROM demo_enrolments WHERE owner_id = ?').bind(owner).first();
      if (limit?.count >= 1000) return json({ state: 'limit_reached' }, 409);
      await env.DB.prepare('INSERT OR IGNORE INTO demo_enrolments (owner_id, admission_id, admission_json, enrolled_at) VALUES (?, ?, ?, ?)')
        .bind(owner, a.id, JSON.stringify(admission), timestamp).run();
      const row = await env.DB.prepare('SELECT admission_json FROM demo_enrolments WHERE owner_id = ? AND admission_id = ?').bind(owner, a.id).first();
      return json({ state: 'connected', record: { admission: JSON.parse(row.admission_json) } });
    } catch {
      return json({ state: 'unavailable' }, 503);
    }
  }

  return {
    async fetch(request, env) {
      const path = new URL(request.url).pathname;
      if (path === '/api/demo/enrolments') return demoEnrolments(request, env);
      if (path === '/api/moodle/resources') return moodleResources(request, env);
      const route = path.replace(/\/$/, '');
      const assetPath = Object.hasOwn(assets, path) ? path : route ? `${route}.html` : '/index.html';
      if (!Object.hasOwn(assets, assetPath)) return new Response('Page not found', { status: 404 });
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
      const asset = assets[assetPath];
      const headers = { 'Content-Type': asset.type, 'Cache-Control': path.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' };
      return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.data), letter => letter.charCodeAt(0)), { headers });
    },
  };
})();
