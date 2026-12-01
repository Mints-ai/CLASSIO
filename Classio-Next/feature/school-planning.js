const SchoolPlanning = (()=>{
  const grades = ['1A', '2A', '3A', '4A'];
  const audience = grade => grade === 'all' ? 'Whole school' : `Class ${grade}`;
  const suggestedDate = '2026-12-02';
  function initial() {
    return [
      { id: 'sample-art-club', title: 'After-school Art Club', grade: '4A', date: '2026-12-02', time: '15:15', venue: 'Art room', capacity: 8, open: true,
        coordinator: 'Nisha Das', body: 'Try drawing and paper crafts. Materials are provided.', roster: ['p8'] },
      { id: 'sample-chess', title: 'Chess Club', grade: 'all', date: '2026-12-03', time: '15:15', venue: 'Library', capacity: 12, open: true,
        coordinator: 'Ravi Kumar', body: 'Learn the rules and play a friendly match.', roster: [] },
    ];
  }
  const isForGrade = (item, grade) => item.grade === 'all' || item.grade === grade;
  function create({ getState, pupil, esc, dateText, button, dialog, render, save, announce, log }) {
    const data = () => getState().classio;
    const clubs = () => getState().extracurricular;
    const events = () => data().posts.filter(item => item.type === 'event');
    const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');
    const school = () => getState().management;
    const id = key => key ? esc(key) : '';
    const badge = (label, colour = '') => `<span class="badge ${colour}">${esc(label)}</span>`;
    const description = (title, intro, roleName) => `<header class="page-head"><p class="eyebrow">${roleName}</p><h1>${title}</h1><p class="page-detail">${intro}</p></header>`;
    const span = (item) => [item.date ? dateText(item.date) : '', item.time, item.venue, audience(item.grade)].filter(Boolean).map(esc).join(' · ');
    const makeField = (name, label, value = '', type = 'text', optional = false, constraints = '') =>
      `<div class="form-row"><label for="planning-${name}">${label}</label><input id="planning-${name}" name="${name}" type="${type}" value="${esc(value)}" ${optional ? '' : 'required'} ${constraints}></div>`;
    const listAudience = (grade, locked) =>
      `<div class="form-row"><label for="planning-audience">Audience</label><select id="planning-audience" name="audience" ${locked ? 'disabled' : ''}>${['all', ...grades].map(key =>
        `<option value="${key}" ${grade === key ? 'selected' : ''}>${audience(key)}</option>`).join('')}</select>${locked ? '<small>Audience is fixed after a parent responds or a pupil signs up.</small>' : ''}</div>`;
    const bool = (name, label, checked, locked = false) =>
      `<label class="material-checkbox"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}> ${label}</label>`;
    function showModal(title, inner) {
      dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${esc(title)}</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>${inner}`;
      if (!dialog.open) dialog.showModal();
    }
    const form = (type, inner, submit, record = '') =>
      `<form data-planning-form="${type}" data-planning-id="${id(record)}">${inner}<button type="submit" class="btn primary">${submit}</button></form>`;
    function finish(message, record = true) {
      if (record) log(message);
      if (dialog.open) dialog.close();
      render();
      if (save()) announce(message);
    }
    function responseRows(event) {
      return school().pupils.filter(child => isForGrade(event, child.grade)).map(child =>
        ({ child, answer: data().rsvp[`${child.id}:${event.id}`] || '' }));
    }
    function eventSummary(event) {
      const replies = responseRows(event);
      return ['yes', 'no', ''].map(answer => replies.filter(row => row.answer === answer).length);
    }
    function eventCard(event) {
      const [yes, no, waiting] = eventSummary(event);
      const status = { pending: 'Pending approval', rejected: 'Changes requested', approved: 'Published' }[event.status] || '';
      return `<article class="card planning-card" aria-label="${esc(event.title)}"><div class="card-head"><div><h2>${esc(event.title)}</h2><p class="muted small">${span(event)}</p></div>
        ${badge(event.cancelled ? 'Cancelled' : status, event.status === 'approved' && !event.cancelled ? 'good' : 'wait')}</div>
        <p class="posted-body">${esc(event.body)}</p>
        ${event.status === 'approved' ? `<div class="planning-counts">${badge(`${yes} going`, 'good')}${badge(`${no} declined`)}${badge(`${waiting} awaiting reply`)}</div>` : ''}
        <div class="actions">${event.status === 'approved' ? button('View RSVPs', `planning-event-rsvps:${event.id}`) : ''}
        ${event.status === 'approved' && !event.cancelled ? button('Edit event', `planning-event-edit:${event.id}`) + button('Cancel event', `planning-event-cancel:${event.id}`, 'link') : ''}
        ${event.status === 'pending' ? button('Open approval queue', 'approvals') : ''}</div></article>`;
    }
    function adminEvents() {
      const items = events().slice().sort(byDate);
      return description('School events', 'Create events for a class or the whole school, review teacher submissions and track parent responses.', 'School management') +
        `<div class="planning-toolbar">${button('Create event', 'planning-event-new', 'primary')}</div>
        <div class="planning-grid">${items.length ? items.map(eventCard).join('') : '<section class="card"><p class="empty">No events yet.</p></section>'}</div>`;
    }
    function rosterDetails(records, columns, label) {
      if (!records.length) return '<p class="empty">No pupils to show.</p>';
      return `<div class="table-scroll"><table aria-label="${label}"><thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join('')}</tr></thead>
        <tbody>${records.map(record => `<tr>${record.map((value, index) => index === 0 ? `<th scope="row">${esc(value)}</th>` : `<td>${esc(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    function eventForm(event) {
      const locked = Boolean(event && Object.keys(data().rsvp).some(key => key.endsWith(`:${event.id}`)));
      const item = event || { grade: 'all', date: suggestedDate };
      showModal(event ? 'Edit event' : 'Create event', form('event',
        `${makeField('title', 'Event name', item.title, 'text', false, 'maxlength="120"')}
        ${listAudience(item.grade, locked)}
        <div class="form-grid">${makeField('date', 'Event date', item.date, 'date')}${makeField('time', 'Time (optional)', item.time, 'time', true)}</div>
        ${makeField('venue', 'Location (optional)', item.venue, 'text', true, 'maxlength="100"')}
        <div class="form-row"><label for="planning-details">Event details</label><textarea id="planning-details" name="details" maxlength="1500" required>${esc(item.body)}</textarea></div>
        ${bool('permission', 'Require parent permission', item.permission, locked)}`,
        event ? 'Save event' : 'Publish event', event?.id));
    }
    function clubForm(club) {
      const item = club || { grade: 'all', date: suggestedDate, capacity: 12 };
      showModal(club ? 'Edit activity' : 'Create extracurricular activity', form('club',
        `${makeField('title', 'Activity name', item.title, 'text', false, 'maxlength="120"')}
        ${listAudience(item.grade, Boolean(item.roster?.length))}
        <div class="form-grid">${makeField('date', 'Start date', item.date, 'date')}${makeField('time', 'Time (optional)', item.time, 'time', true)}</div>
        ${makeField('venue', 'Location', item.venue, 'text', false, 'maxlength="100"')}
        <div class="form-grid">${makeField('coordinator', 'Coordinator', item.coordinator, 'text', false, 'maxlength="100"')}${makeField('capacity', 'Capacity', item.capacity, 'number', false, `min="${Math.max(item.roster?.length || 1, 1)}" max="999"` )}</div>
        <div class="form-row"><label for="planning-details">Activity details</label><textarea id="planning-details" name="details" maxlength="1500" required>${esc(item.body)}</textarea></div>`,
        club ? 'Save activity' : 'Publish activity', club?.id));
    }
    function clubCard(club, admin) {
      const joined = club.roster.includes(pupil().id);
      const openPlaces = Math.max(0, club.capacity - club.roster.length);
      const status = !club.open ? badge('Sign-ups closed', 'wait') : openPlaces ? badge(`${openPlaces} ${openPlaces === 1 ? 'place' : 'places'} available`, 'good') : badge('Full', 'wait');
      return `<article class="card planning-card" aria-label="${esc(club.title)}"><div class="card-head"><div>
        <h2>${esc(club.title)}</h2><p class="muted small">${span(club)}</p></div>${status}</div>
        <p class="posted-body">${esc(club.body)}</p><p class="muted small">Coordinator · ${esc(club.coordinator)}</p>
        <div class="actions">${admin ? button(`View roster (${club.roster.length}/${club.capacity})`, `planning-club-roster:${club.id}`) +
          button('Edit activity', `planning-club-edit:${club.id}`) +
          button(club.open ? 'Close sign-ups' : 'Open sign-ups', `planning-club-toggle:${club.id}`, 'link')
          : joined ? badge('Signed up', 'good') + button('Withdraw sign-up', `planning-club-withdraw:${club.id}`, 'link')
          : club.open && openPlaces ? button('Sign up', `planning-club-join:${club.id}`, 'primary') : ''}</div></article>`;
    }
    function clubsPage(admin) {
      const items = clubs().filter(club => admin || isForGrade(club, pupil().grade)).sort(byDate);
      return description('Extracurriculars', admin ? 'Set up clubs and activities, manage capacity and see who has signed up.' :
        `Browse activities available to ${esc(pupil().name)} and manage their sign-ups.`, admin ? 'School management' : 'Student') +
        (admin ? `<div class="planning-toolbar">${button('Create activity', 'planning-club-new', 'primary')}</div>` : '') +
        `<div class="planning-grid">${items.length ? items.map(club => clubCard(club, admin)).join('') : '<section class="card"><p class="empty">No activities available.</p></section>'}</div>`;
    }
    function action(action, role) {
      const [command, record] = action.split(':');
      const admin = role === 'management';
      const event = events().find(item => item.id === record);
      const club = clubs().find(item => item.id === record);
      if (role === 'student' && club && isForGrade(club, pupil().grade)) {
        const child = pupil().id;
        if (command === 'planning-club-join' && club.open && club.roster.length < club.capacity && !club.roster.includes(child)) {
          club.roster.push(child);
          return finish(`Signed up for ${club.title}.`, false);
        }
        if (command === 'planning-club-withdraw' && club.roster.includes(child)) {
          club.roster = club.roster.filter(item => item !== child);
          return finish(`Sign-up withdrawn for ${club.title}.`, false);
        }
      }
      if (!admin) return;
      if (command === 'planning-event-new') return eventForm();
      if (command === 'planning-club-new') return clubForm();
      if (command === 'planning-event-edit' && event?.status === 'approved' && !event.cancelled) return eventForm(event);
      if (command === 'planning-event-cancel' && event?.status === 'approved' && !event.cancelled) return showModal('Cancel event',
        form('cancel', `<p>Cancel <strong>${esc(event.title)}</strong>? Parents will see the cancellation and existing RSVPs will stay in the event record.</p>`, 'Confirm cancellation', event.id));
      if (command === 'planning-event-rsvps' && event?.status === 'approved') {
        const records = responseRows(event).map(({child, answer}) => [child.name, audience(child.grade), answer === 'yes' ? event.permission ? 'Going · permission given' : 'Going' : answer === 'no' ? 'Declined' : 'Awaiting reply']);
        return showModal(`${event.title} · RSVPs`, rosterDetails(records, ['Pupil','Class','Response'], 'Parent responses'));
      }
      if (command === 'planning-club-edit' && club) return clubForm(club);
      if (command === 'planning-club-toggle' && club) {
        club.open = !club.open;
        return finish(`${club.title}: sign-ups ${club.open ? 'opened' : 'closed'}.`);
      }
      if (command === 'planning-club-roster' && club) {
        const records = club.roster.map(id => school().pupils.find(child => child.id === id)).filter(Boolean).map(child => [child.name, audience(child.grade)]);
        return showModal(`${club.title} · roster`, rosterDetails(records, ['Pupil','Class'], 'Activity roster'));
      }
    }
    function submit(element, role) {
      if (role !== 'management') return;
      const record = element.dataset.planningId;
      const type = element.dataset.planningForm;
      const event = events().find(item => item.id === record);
      if (type === 'cancel') {
        if (event?.status !== 'approved' || event.cancelled) return;
        event.cancelled = Date.now();
        return finish(`${event.title} was cancelled.`);
      }
      const values = new FormData(element);
      const get = key => String(values.get(key) || '').trim();
      const club = clubs().find(item => item.id === record);
      const previous = type === 'event' ? event : club;
      if (record && !previous) return;
      const common = { title: get('title'), body: get('details'), date: get('date'), time: get('time'), venue: get('venue'),
        grade: get('audience') || previous?.grade };
      if (!common.title || !common.body || !common.date || !['all', ...grades].includes(common.grade)) return announce('Enter an activity name, details, audience and date.');
      if (type === 'event') {
        if (event && (event.status !== 'approved' || event.cancelled)) return;
        const entry = { ...common, permission: element.elements.permission.disabled ? event.permission : values.has('permission') };
        if (event) Object.assign(event, entry);
        else data().posts.push({ ...entry, id: crypto.randomUUID(), approved: Date.now(), type: 'event', status: 'approved', author: 'School management' });
        return finish(`${common.title} ${event ? 'updated' : 'published'}.`);
      }
      if (type === 'club') {
        const capacity = Number(get('capacity'));
        const coordinator = get('coordinator');
        if (!coordinator || !common.venue || !Number.isInteger(capacity) || capacity < Math.max(1, club?.roster.length || 0) || capacity > 999) return announce('Check the location, coordinator and capacity.');
        const entry = { ...common, coordinator, capacity };
        if (club) Object.assign(club, entry);
        else clubs().push({ ...entry, id: crypto.randomUUID(), open: true, roster: [] });
        return finish(`${common.title} ${club ? 'updated' : 'published'}.`);
      }
    }
    return { adminEvents, clubsPage, action, submit };
  }
  return { initial, create, isForGrade };
})();

export { SchoolPlanning };
