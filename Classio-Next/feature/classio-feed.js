import { SchoolPlanning } from "./school-planning";
const ClassioFeed = (() => {
  const grades = ['4A', '3A', '2A', '1A'];
  const teacherGrades = ['4A', '3A', '2A'];
  const types = { activity: 'Activity', homework: 'Homework', event: 'Event', group: 'Class group' };
  const day = '2026-11-25';
  const statuses = { pending: 'Pending approval', approved: 'Approved', rejected: 'Changes requested' };
  const demoResource = { label: 'Comparing fractions worksheet', url: './sample-fractions.pdf' };
  function initial() {
    return {
      posts: [
        { id: 'sample-work', grade: '4A', type: 'homework', title: 'Practise halves and quarters', body: 'Draw two equal rectangles. Shade one half in one and a quarter in the other.', subject: 'Maths', date: '2026-11-27', moodle: true, status: 'approved' },
        { id: 'sample-event', grade: '4A', type: 'event', title: 'Class reading morning', body: 'Join Class 4A for a short story and a shared reading activity.', date: '2026-11-30', permission: true, status: 'approved' },
        { id: 'sample-approved', grade: '4A', type: 'activity', title: 'Reading and vocabulary', body: 'Pupils read a short story and shared the meaning of unfamiliar words.', status: 'approved' },
        { id: 'sample-group', grade: '4A', type: 'group', title: 'Class 4A reading group', body: 'This week we’re reading and sharing ideas about our favourite books.', repliesOpen: true, status: 'approved' },
        { id: 'sample-pending', grade: '4A', type: 'activity', title: 'Comparing fractions in pictures', body: 'Pupils drew halves and quarters and explained how they compared.', subject: 'Maths', status: 'pending', moodle: true },
      ],
      done: {}, rsvp: {}, read: {}, grow: [], discussions: {},
    };
  }
  function create({ state, esc, button, save, render, showPage, main, dialog, announce, dateText, pupil, author, log, simulatesMoodle }) {
    const data = () => state().classio;
    let approvalsFilter = 'all';
    let moodleResources = [];
    let moodleState = 'idle';
    let moodleRequest = 0;
    let reviewGrade = 'all';
    const typeLabel = post => types[post.type];
    const forChild = post => SchoolPlanning.isForGrade(post, pupil().grade);
    const postById = id => data().posts.find(post => post.id === id);
    const visiblePosts = () => data().posts.filter(post => post.status === 'approved' && forChild(post)).reverse().sort((a,b) => (b.approved || 0) - (a.approved || 0));
    const pupilKey = id => `${pupil().id}:${id}`;
    const field = (name, label, value = '', type = 'text', required = true) =>
      `<div class="form-row"><label for="cio-${name}">${label}</label><input id="cio-${name}" name="${name}" type="${type}" value="${esc(value)}" ${required ? 'required' : ''}></div>`;
    const area = (name, label, value = '') =>
      `<div class="form-row"><label for="cio-${name}">${label}</label><textarea id="cio-${name}" name="${name}" maxlength="2400" required>${esc(value)}</textarea></div>`;
    const select = (name, label, choices, selected) =>
      `<div class="form-row"><label for="cio-${name}">${label}</label><select id="cio-${name}" name="${name}">${choices.map(([value, label]) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>`;
    const title = (text, detail, label) => `<header class="page-head"><p class="eyebrow">${label}</p><h1>${text}</h1><p class="page-detail">${detail}</p></header>`;
    const badge = (text, style = '') => `<span class="badge ${style}">${esc(text)}</span>`;
    const statusBadge = post => badge(statuses[post.status], post.status === 'approved' ? 'good' : 'wait');
    const link = () => `<a class="btn secondary" href="${demoResource.url}" target="_blank" rel="noopener">${demoResource.label}</a>`;
    function moodleLink(post) {
      const item = post.moodleResource;
      if (!item?.url) return '';
      if (item.simulated && item.url === demoResource.url) {
        return `<a class="btn secondary" href="${demoResource.url}" target="_blank" rel="noopener">${esc(item.name)} · Simulated Moodle</a>`;
      }
      try {
        const url = new URL(item.url);
        if (url.protocol !== 'https:' || url.username || url.password ||
            !/\/mod\/(book|folder|page|resource|url)\/view\.php$/.test(url.pathname)) return '';
        return `<a class="btn secondary" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(item.name)} · Moodle</a>`;
      } catch { return ''; }
    }
    const empty = copy => `<p class="empty">${copy}</p>`;
    function modal(name, inside) {
      dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${esc(name)}</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>${inside}`;
      if (!dialog.open) dialog.showModal();
    }
    function form(mode, contents, label, id = '') {
      return `<form data-classio-form="${mode}" data-record="${esc(id)}">${contents}<button type="submit" class="btn primary">${label}</button></form>`;
    }
    function finish(message) {
      if (dialog.open) dialog.close();
      render();
      main.focus({ preventScroll: true });
      if (save()) announce(message);
    }
    function enqueue(input) {
      if (input.source) {
        const pending = data().posts.find(post => post.source === input.source && post.status === 'pending');
        if (pending) { announce('This item is already awaiting review.'); return false; }
      }
      data().posts.push({ ...input, id: crypto.randomUUID(), status: 'pending', submitted: Date.now(), author: author() });
      log(`${input.title} submitted for approval.`);
      return true;
    }
    function approve(post) {
      post.status = 'approved';
      post.approved = Date.now();
      if (post.source === 'recap') {
        const homework = [...data().posts].reverse().find(item => item.source === 'recap-homework' && item.status === 'approved');
        state().published = { author: post.author, parent: post.body, homework: homework?.body || '', due: homework?.date || '' };
        delete state().management.requested['4A'];
      }
      if (post.source === 'recap-homework' && state().published) Object.assign(state().published, { homework: post.body, due: post.date });
      if (post.source?.startsWith('materials:')) {
        const lesson = state().materials.flatMap(module => module.lessons).find(item => `materials:${item.id}` === post.source);
        if (lesson && post.snapshot) lesson.published = { ...post.snapshot, family: post.body };
      }
      log(`${post.title} approved and published.`);
    }
    function teacherHub() {
      const posts = [...data().posts].reverse();
      return title('Daily posts', 'Submit updates for review and track what school management has approved.', 'Teacher · Classes 1–4') +
        `<section class="card"><div class="card-head"><h2>Create an update</h2></div><div class="actions">${Object.entries(types).map(([type, label]) => button(`New ${label.toLowerCase()}`, `cio-new:${type}`, type === 'activity' ? 'primary' : 'secondary')).join('')}</div></section>
        ${moodlePanel()}
        <section class="card cio-section"><h2>Submission history</h2>${posts.length ? posts.map(post =>
          `<article class="entry"><div class="card-head"><div><h3>${esc(post.title)}</h3><p class="muted small">Class ${esc(post.grade)} · ${typeLabel(post)}</p></div>${statusBadge(post)}</div>
          ${post.reason ? `<p class="notice">Review note: ${esc(post.reason)}</p>` : ''}
          ${post.status === 'rejected' ? button('Edit and resubmit', `cio-edit:${post.id}`) : ''}</article>`).join('') : empty('Your submissions will appear here.')}</section>`;
    }
    function moodlePanel() {
      const messages = {
        idle: simulatesMoodle() ? 'Load resources from the fictional Class 4A Maths course.' : 'Load visible resources from the Class 4A Moodle course.',
        simulated: 'One sample resource loaded. Select it when creating a Class 4A activity or homework post.',
        loading: 'Checking the Moodle connection…',
        needs_setup: 'Live Moodle is awaiting setup. You can still use the sample worksheet.',
        sign_in_required: 'Sign in with the authorised reviewer account to load Moodle resources.',
        access_denied: 'This account does not have access to the live Moodle catalogue.',
        connected: moodleResources.length ? `${moodleResources.length} resources available. Choose a Moodle resource when creating a Class 4A activity or homework post.` : 'Connected. The configured Moodle course has no supported visible resources.',
        invalid_configuration: 'The Moodle connection needs its configuration checked.',
        moodle_unavailable: 'Could not load the Moodle course. Check the service setup or try again.',
      };
      return `<section class="card cio-section"><div class="card-head"><div><h2>Moodle resources</h2>
        <p class="small muted" role="status">${messages[moodleState]}</p></div>${badge(simulatesMoodle() ? 'Simulation' : moodleState === 'connected' ? 'Connected' : 'Sample available')}</div>
        <div class="actions"><button type="button" class="btn primary" data-action="cio-moodle" ${moodleState === 'loading' ? 'disabled' : ''}>Load Moodle resources</button>
        ${link()}</div></section>`;
    }
    async function loadMoodle() {
      const request = ++moodleRequest;
      if (simulatesMoodle()) {
        moodleResources = [{ id: 4001, name: 'Fractions practice', section: 'Class 4A Maths', url: demoResource.url, simulated: true }];
        moodleState = 'simulated';
        render();
        document.querySelector('[data-action="cio-moodle"]')?.focus();
        return;
      }
      moodleState = 'loading';
      render();
      try {
        const response = await fetch('./api/moodle/resources', { cache: 'no-store', headers: { Accept: 'application/json' } });
        const payload = await response.json();
        if (request !== moodleRequest) return;
        moodleState = ['needs_setup', 'sign_in_required', 'access_denied', 'connected', 'invalid_configuration'].includes(payload.state)
          ? payload.state : 'moodle_unavailable';
        if (moodleState === 'connected') moodleResources = payload.resources;
        else moodleResources = [];
      } catch {
        if (request !== moodleRequest) return;
        moodleState = 'moodle_unavailable';
        moodleResources = [];
      }
      render();
      document.querySelector('[data-action="cio-moodle"]')?.focus();
    }
    function queueItems() {
      return data().posts.filter(post => post.status === 'pending' &&
        (approvalsFilter === 'all' || post.type === approvalsFilter) && (reviewGrade === 'all' || post.grade === reviewGrade));
    }
    function approvals() {
      const queue = queueItems();
      return title('Pending approvals', 'Review teacher activities, homework, events and class announcements before they reach families.', 'School management · Classes 1–4') +
        `<section class="card"><div class="cio-filters">
        ${select('filter', 'Post type', [['all', 'All types'], ...Object.entries(types)], approvalsFilter)}
        ${select('review-grade', 'Class', [['all', 'All classes'], ...grades.map(grade => [grade, `Class ${grade}`])], reviewGrade)}
        ${queue.length > 1 ? button('Approve filtered posts', 'cio-bulk') : ''}</div>
        ${queue.length ? queue.map(post => `<article class="entry">
          <div class="card-head"><div><h3>${esc(post.title)}</h3><p class="muted small">Class ${esc(post.grade)} · ${typeLabel(post)}${post.author ? ` · ${esc(post.author)}` : ''}</p></div>${statusBadge(post)}</div>
          <p class="posted-body">${esc(post.body)}</p>${post.date ? `<p class="muted small">${esc(dateText(post.date))}</p>` : ''}
          ${post.moodle ? `<div class="actions cio-result">${badge('Moodle demo resource')}${link()}</div>` : ''}
          ${post.moodleResource ? `<div class="actions cio-result">${moodleLink(post)}</div>` : ''}
          <div class="actions">${button('Approve', `cio-approve:${post.id}`, 'primary')}${button('Edit before approval', `cio-review:${post.id}`)}${button('Request changes', `cio-reject:${post.id}`)}</div>
        </article>`).join('') : empty('No posts are waiting for review with these filters.')}</section>`;
    }
    function feedEntry(post) {
      const key = pupilKey(post.id);
      const done = data().done[key];
      const rsvp = data().rsvp[key];
      return `<article class="card cio-post" aria-label="${esc(post.title)}"><div class="card-head">
        <div><p class="eyebrow">${typeLabel(post)}${post.subject ? ` · ${esc(post.subject)}` : ''}</p><h2>${esc(post.title)}</h2></div>
        ${post.cancelled ? badge('Cancelled', 'wait') : post.date ? badge(dateText(post.date)) : ''}</div>
        ${post.type === 'event' && (post.venue || post.time) ? `<p class="muted small">${[post.time, post.venue].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
        <p class="posted-body">${esc(post.body)}</p>
        <div class="actions">
          ${post.moodle ? link() : ''}${moodleLink(post)}
          ${post.source?.startsWith('materials:') ? button('Open class materials', 'materials') : ''}
          ${post.type === 'homework' ? button(done ? 'Mark incomplete' : 'Mark complete', `cio-done:${post.id}`, done ? 'secondary' : 'primary') : ''}
          ${post.type === 'group' ? button('Open class discussion', `cio-thread:${post.id}`) : ''}
          ${post.type === 'event' && !post.cancelled ? button(rsvp === 'yes' ? 'Going ✓' : 'RSVP yes', `cio-yes:${post.id}`, rsvp === 'yes' ? 'primary' : 'secondary') + button(rsvp === 'no' ? 'Not going ✓' : 'RSVP no', `cio-no:${post.id}`, rsvp === 'no' ? 'primary' : 'secondary') : ''}
        </div>${post.type === 'event' && !post.cancelled && post.permission && rsvp === 'yes' ? '<p class="small muted cio-result">Permission recorded</p>' : ''}${done && post.type === 'homework' ? '<p class="small muted cio-result">Marked complete</p>' : ''}</article>`;
    }
    function notices() {
      const items = state().management.notices.filter(notice => ['all', pupil().grade].includes(notice.grade));
      return items.map(notice => {
        const id = notice.id || `old-${state().management.notices.indexOf(notice)}`;
        const read = data().read[pupilKey(id)];
        return `<article class="card cio-post"><p class="eyebrow">School notice</p><h2>${esc(notice.title)}</h2><p class="posted-body">${esc(notice.body)}</p>${read ? badge('Read', 'good') : button('Mark as read', `cio-read:${id}`)}</article>`;
      }).join('');
    }
    function discussion(post, role) {
      const messages = data().discussions?.[post.id] || [];
      const canReply = role === 'teacher' || post.repliesOpen;
      return modal(post.title, `<p class="posted-body">${esc(post.body)}</p>
        ${messages.map(message => `<div class="message"><strong>${esc(message.author)}</strong><p>${esc(message.body)}</p></div>`).join('')}
        ${canReply ? form('reply', area('reply', 'Group reply'), 'Send reply', post.id) : '<p class="muted">This thread is open for teacher announcements.</p>'}`);
    }
    function teacherGroups() {
      const posts = data().posts.filter(post => post.type === 'group' && post.status === 'approved').reverse();
      return title('Class group', 'Open an approved class announcement and read family replies.', 'Teacher') +
        `<div class="stack">${posts.length ? posts.map(post => feedEntry(post)).join('') : `<section class="card">${empty('No approved class groups yet.')}</section>`}</div>`;
    }
    function studentPosts(section) {
      const types = {
        homework: ['homework'], event: ['event'], group: ['group'], announcements: ['activity', 'event', 'group'],
      }[section];
      const list = visiblePosts().filter(post => types.includes(post.type));
      const fallback = section === 'homework' ? 'No homework has been shared yet.' : 'No class updates have been shared yet.';
      return list.length ? list.map(feedEntry).join('') : `<section class="card">${empty(fallback)}</section>`;
    }
    function familyPage(section) {
      const heading = { homework: 'Homework checklist', event: 'Events', group: 'Class group' }[section];
      return title(heading, `Published updates for ${esc(pupil().name)}.`, `Class ${esc(pupil().grade)} · Student`) +
        `<div class="stack">${studentPosts(section)}</div>`;
    }
    function resourceSelect(post, mode) {
      const choices = mode === 'review' ? [] : [...moodleResources];
      if (post.moodleResource && !choices.some(item => item.id === post.moodleResource.id)) choices.push(post.moodleResource);
      if (!choices.length) return '';
      return select('moodle-resource', 'Moodle course resource (optional)', [
        ['', 'None'], ...choices.map(item => [String(item.id), esc(item.section ? `${item.section} · ${item.name}` : item.name)]),
      ], String(post.moodleResource?.id || ''));
    }
    function editForm(post, mode) {
      const dated = ['homework', 'event'].includes(post.type);
      const fields = `${field('title', 'Title', post.title)}${mode === 'review' || post.source ? '' : select('grade', 'Class', teacherGrades.map(grade => [grade, `Class ${grade}`]), post.grade)}
        ${['activity', 'homework'].includes(post.type) ? field('subject', 'Subject (optional)', post.subject, 'text', false) : ''}
        ${dated ? field('date', post.type === 'homework' ? 'Due date' : 'Event date', post.date || day, 'date') : ''}
        ${area('body', 'Details for families', post.body)}
        ${post.type === 'group' ? `<label class="material-checkbox"><input type="checkbox" name="replies-open" ${post.repliesOpen ? 'checked' : ''}> Allow parent replies</label>` : ''}
        ${post.type === 'event' ? `<label class="material-checkbox"><input type="checkbox" name="permission" ${post.permission ? 'checked' : ''}> Require parent permission to attend</label>` : ''}
        ${['activity', 'homework'].includes(post.type) ? `<label class="material-checkbox"><input type="checkbox" name="moodle" ${post.moodle ? 'checked' : ''}> Attach the sample Moodle worksheet</label>${resourceSelect(post, mode)}` : ''}`;
      const formId = post.id || post.type;
      modal(mode === 'review' ? 'Edit before approval' : post.id ? 'Edit and resubmit' : `New ${typeLabel(post).toLowerCase()}`,
        form(mode, fields, mode === 'review' ? 'Approve edited post' : 'Submit for approval', formId));
    }
    function action(key, role) {
      const [cmd, id] = key.split(':');
      const post = postById(id);
      if (cmd === 'cio-thread' && post?.type === 'group' && post.status === 'approved' &&
          (role === 'teacher' || (role === 'student' && forChild(post)))) return discussion(post, role);
      if (role === 'student') {
        if (cmd === 'cio-read') {
          const notice = state().management.notices.find((notice, i) => (notice.id || `old-${i}`) === id);
          if (!notice || !['all', pupil().grade].includes(notice.grade)) return;
          data().read[pupilKey(id)] = true;
          return finish('Notice marked as read.');
        }
        if (!post || post.status !== 'approved' || !forChild(post)) return;
        if (cmd === 'cio-done' && post.type === 'homework') {
          const key = pupilKey(id);
          data().done[key] = !data().done[key];
          return finish(data().done[key] ? 'Homework marked complete.' : 'Homework marked incomplete.');
        }
        if (['cio-yes','cio-no'].includes(cmd) && post.type === 'event' && !post.cancelled) {
          if (cmd === 'cio-yes' && post.permission && data().rsvp[pupilKey(id)] !== 'yes') {
            return modal('Event permission', form('permission', `<p>Give permission for ${esc(pupil().name)} to attend ${esc(post.title)}.</p>
              <label class="material-checkbox"><input type="checkbox" required name="consent"> I give permission for this event.</label>`, 'Confirm permission', id));
          }
          data().rsvp[pupilKey(id)] = cmd.slice(4);
          return finish('Your RSVP was saved.');
        }
        return;
      }
      if (role === 'teacher') {
        if (cmd === 'cio-moodle') return loadMoodle();
        if (cmd === 'cio-new' && Object.hasOwn(types, id)) return editForm({ type: id, grade: '4A' }, 'create');
        if (cmd === 'cio-edit' && post?.status === 'rejected') return editForm(post, 'resubmit');

        return;
      }
      if (role !== 'management') return;
      if (cmd === 'cio-bulk') return modal('Approve filtered posts', form('bulk', `<p>${queueItems().length} posts will be published to their classes.</p>`, 'Confirm approval'));
      if (post?.status !== 'pending') return;
      if (cmd === 'cio-approve') { approve(post); return finish('Approved. The post is visible to families.'); }
      if (cmd === 'cio-review') return editForm(post, 'review');
      if (cmd === 'cio-reject') return modal('Request changes', form('reject', area('reason', 'Reason for requesting changes'), 'Return to teacher', post.id));
    }
    function change(control) {
      if (control.id === 'cio-filter') approvalsFilter = control.value;
      else if (control.id === 'cio-review-grade') reviewGrade = control.value;
      else return;
      render();
      document.getElementById(control.id)?.focus();
    }
    function submit(form, role) {
      const mode = form.dataset.classioForm;
      const id = form.dataset.record;
      const post = postById(id);
      const values = new FormData(form);
      const read = name => String(values.get(name) || '').trim();
      if (role === 'student' && mode === 'permission' && post?.status === 'approved' && post.type === 'event' && !post.cancelled && forChild(post) && values.has('consent')) {
        data().rsvp[pupilKey(id)] = 'yes';
        return finish('RSVP and permission saved.');
      }
      if (mode === 'reply' && post?.status === 'approved' && post.type === 'group' &&
          (role === 'teacher' || (role === 'student' && forChild(post) && post.repliesOpen))) {
        const body = read('reply');
        if (!body) return announce('Write a reply before sending.');
        const discussions = data().discussions ??= {};
        (discussions[id] ??= []).push({ author: role === 'teacher' ? author() : `${pupil().name}’s family`, body });
        if (save()) announce('Group reply added.');
        return discussion(post, role);
      }
      if (role === 'management' && mode === 'bulk') {
        for (const post of queueItems()) approve(post);
        return finish('Filtered posts approved.');
      }
      if (role === 'management' && mode === 'reject' && post?.status === 'pending') {
        const reason = read('reason');
        if (!reason) return announce('Enter a reason for requesting changes.');
        post.status = 'rejected';
        post.reason = reason;
        return finish('Returned to the teacher with your feedback.');
      }

      const input = { title: read('title'), body: read('body'), subject: read('subject'), date: read('date'), moodle: values.has('moodle'), permission: values.has('permission'), repliesOpen: values.has('replies-open') };
      const resourceId = Number(read('moodle-resource'));
      if (resourceId) {
        const resource = mode === 'review' ? post?.moodleResource :
          moodleResources.find(item => item.id === resourceId) || post?.moodleResource;
        if (resource?.id !== resourceId) return announce('Select an available Moodle resource.');
        if ((read('grade') || post?.grade) !== '4A') return announce('Live Moodle resources are available for Class 4A only.');
        input.moodleResource = { ...resource };
      } else input.moodleResource = null;
      if (!input.title || !input.body) return announce('Enter a title and details for families.');
      if (role === 'teacher' && mode === 'create' && Object.hasOwn(types, id)) {
        const grade = read('grade');
        if (!teacherGrades.includes(grade)) return;
        if (enqueue({ ...input, grade, type: id })) return finish('Submitted for school approval.');
      }
      if (role === 'teacher' && mode === 'resubmit' && post?.status === 'rejected') {
        const grade = read('grade') || post.grade;
        if (!teacherGrades.includes(grade)) return;
        Object.assign(post, input, { grade, status: 'pending', reason: '', submitted: Date.now() });
        return finish('Resubmitted for school approval.');
      }
      if (role === 'management' && mode === 'review' && post?.status === 'pending') {
        Object.assign(post, input);
        approve(post);
        return finish('Your edited post was approved and published.');
      }
    }
    function reset() { approvalsFilter = reviewGrade = 'all'; moodleRequest++; moodleResources = []; moodleState = 'idle'; }
    return { action, change, submit, enqueue, teacherHub, approvals, notices, studentPosts, familyPage, teacherGroups, reset };
  }
  return { initial, create, teacherGrades };
})();

export { ClassioFeed };
