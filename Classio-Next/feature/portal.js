import { SchoolManagement } from "./management";
import { SchoolDay } from "./school-day";
import { SchoolPlanning } from "./school-planning";
import { ClassioFeed } from "./classio-feed";
import { StudentGrowth } from "./student-growth";
import { ClassioSimulations } from "./simulations";
import { TeachingMaterials } from "./teaching-materials";
import { MaterialFiles } from "./material-files";
import { connectDemo } from "../lib/demo-client";
export async function mount(root, signal, session) {
  const school = 'Sunrise Public School';
  const demoPupil = () => state.management.pupils.find(item => item.id === 'anaya');
  const pupil = () => role === 'student' && !activeSimulation
    ? state.management.pupils.find(item => item.id === session.pupilId)
    : demoPupil();
  const pupilName = () => pupil().name;
  const teacherName = () => {
    const assigned = state.management.teachers['4A'];
    return assigned ? management.staffName(assigned) : 'Demo teacher';
  };
  const initials = name => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const roles = {
    management: ['School Admin', 'Head teacher', 'HT'],
    get teacher() { const name = teacherName(); return ['Teacher', name, initials(name)]; },
    get student() { const name = role === 'student' ? pupil().name : ''; return ['Student', name, initials(name)]; },
  };
  const nav = {
    teacher: [['today', 'Today', '▦'], ['timetable', 'My timetable', '▥'], ['classes', 'My classes', '♙'], ['posts', 'Daily posts', '▣'], ['lesson', 'Lesson workspace', '▤'], ['materials', 'Teaching materials', '▧'], ['attendance', 'Absence reports', '◷'], ['growth', 'Student growth', '◈'], ['messages', 'Parent messages', '✉']],
    management: SchoolManagement.navigation,
    student: [
      ['today', 'Today', '▦'], ['timetable', 'Timetable', '▥'], ['materials', 'Learning', '▧'], ['homework', 'Homework', '▣'],
      ['growth', 'Progress', '◈'], ['attendance', 'Attendance', '◷'], ['messages', 'Messages', '✉'],
      ['events', 'Events', '◫'], ['clubs', 'Extracurriculars', '♧'], ['fees', 'Fees', '₹'],
    ],
  };
  const navigationGroups = {
    management: [
      ['School', ['today', 'approvals', 'classes', 'people', 'attendance', 'fees']],
      ['Learning', ['learning', 'growth']],
      ['Community', ['events', 'clubs', 'communications']],
    ],
    teacher: [
      ['Classroom', ['today', 'timetable', 'classes', 'attendance']],
      ['Teaching', ['posts', 'lesson', 'materials', 'growth']],
      ['Community', ['messages']],
    ],
    student: [
      ['School day', ['today', 'timetable', 'attendance']],
      ['Learning', ['materials', 'homework', 'growth']],
      ['Community', ['messages', 'events', 'clubs', 'fees']],
    ],
  };
  const initial = () => ({
    classio: ClassioFeed.initial(),
    extracurricular: SchoolPlanning.initial(),
    growth: StudentGrowth.initial(),
    notes: 'We compared fractions using pictures. We shaded halves and quarters and explained which fraction was larger.',
    homework: 'Worksheet questions 1–5',
    due: '2026-11-27',
    draft: null,
    published: null,
    absences: [],
    messages: [],
    management: SchoolManagement.initial(),
    materials: TeachingMaterials.initial(),
  });
  const storageKey = 'classroom-day-demo-v1';
  const storage = await connectDemo(signal);
  if (signal.aborted) return;
  function readState() {
    try {
      const stored = { ...initial(), ...(storage.snapshot ?? JSON.parse(localStorage.getItem(storageKey))) };
      const firstTeacher = stored.messages.find(message => !message.teacherId && message.from === 'teacher');
      const legacyTeacher = stored.management.staff.find(member => member.name === firstTeacher?.author)?.id
        || stored.management.teachers['4A'] || 'm4';
      stored.messages = stored.messages.map(message => ({
        ...message, pupilId: message.pupilId ?? 'anaya', teacherId: message.teacherId ?? legacyTeacher,
      }));
      stored.absences = stored.absences.map(report => ({ ...report, pupilId: report.pupilId ?? 'anaya' }));
      SchoolManagement.removeSeededCurrentMarks(stored.management);
      return stored;
    }
    catch { return initial(); }
  }
  let state = readState();
  let activeSimulation;
  let savedDemo;
  let role = session.role;
  let page = 'today';
  const selectedTeacher = {};
  let selectedPupil = 'anaya';
  const teacherPupils = () => state.management.pupils.filter(child => ClassioFeed.teacherGrades.includes(child.grade));
  const messagePupil = () => role === 'student' ? pupil() : teacherPupils().find(child => child.id === selectedPupil) ?? teacherPupils()[0];
  const familyName = child => `${child.name}’s family`;
  let timer;
  const main = document.querySelector('#main');
  const dialog = document.querySelector('#dialog');
  const toast = document.querySelector('#status');
  const escape = (v = '') => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateText = date => date ? new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z')) : '';
  const button = (label, action, style = 'secondary') => `<button type="button" class="btn ${style}" data-action="${action}">${label}</button>`;
  function announce(text) {
    clearTimeout(timer);
    toast.textContent = text;
    toast.classList.add('visible');
    timer = setTimeout(() => toast.classList.remove('visible'), 4100);
  }
  function save() {
    if (activeSimulation) return true;
    return storage.save(state, announce);
  }
  const management = SchoolManagement.create({ getState: () => state, escape, dateText, button, announce, save, render, dialog });
  const planning = SchoolPlanning.create({
    getState: () => state, pupil, esc: escape, dateText, button, dialog, render, save, announce, log: management.log,
  });
  const subjectStaff = { English: 'm1', Hindi: 'm2', Art: 'm3', Library: 'm1' };
  function classTeacherId(grade, subject) {
    return subjectStaff[subject] || state.management.teachers[grade];
  }
  function classTeacher(grade, subject) {
    return management.staffName(classTeacherId(grade, subject));
  }
  const timetable = SchoolDay.create({
    getState: () => state, pupil, teacherName, classTeacher, header, button, esc: escape,
    dateText, showPage, render, announce, save, activity: management.log,
  });
  const classio = ClassioFeed.create({
    state: () => state, esc: escape, button, save, render, main, dialog, announce, dateText, pupil,
    author: teacherName, log: management.log,
    simulatesMoodle: () => activeSimulation?.scenario.id === 'moodle',
  });
  const growth = StudentGrowth.create({
    state: () => state, pupil, author: teacherName, staffName: management.staffName, teacherGrades: ClassioFeed.teacherGrades,
    esc: escape, dateText, button, dialog, save, render, announce, log: management.log, files: () => activeSimulation?.files || MaterialFiles,
  });
  const materials = TeachingMaterials.create({
    getState: () => state, esc: escape, button, announce, save, render, dialog, main, queueMaterials: classio.enqueue,
    files: () => activeSimulation?.files || MaterialFiles,
  });
  function header(title, description) {
    return `<div class="page-head"><p class="eyebrow">Class ${role === 'student' ? escape(pupil().grade) : '4A'} · ${roles[role][0]} view</p><h1>${title}</h1><p class="page-detail">${description}</p></div>`;
  }
  function hero(title, copy, action, label) {
    return `<section class="hero">
      <div class="hero-copy"><p class="eyebrow">Wednesday, 25 November · Class ${role === 'student' ? escape(pupil().grade) : '4A'}</p><h1>${title}</h1><p>${copy}</p>${button(label, action, 'primary')}</div>
    </section>`;
  }
  function worksheet(label = 'Open worksheet') {
    return `<a class="btn secondary" href="./worksheet.html" target="_blank" rel="noopener">${label}</a>`;
  }
  function homeworkLine(rec) {
    if (!rec.homework && !rec.due) return '<p class="muted">No homework set for this lesson.</p>';
    return `<p><strong>${escape(rec.homework || 'Homework')}</strong>${rec.due ? ` · Due ${escape(dateText(rec.due))}` : ''}</p>`;
  }
  function teacherToday() {
    const lessonStatus = state.published ? 'Published' : state.draft ? 'Draft ready' : 'Ready to edit';
    const latest = state.absences.filter(item => teacherPupils().some(child => child.id === item.pupilId)).at(-1);
    return `${hero('Good morning, ' + escape(teacherName().split(' ')[0]), 'Record attendance, submit updates for review and keep track of your class.', 'posts', 'Open daily posts')}
      ${timetable.mainClassCard()}
      <div class="grid">${timetable.timetableCard('teacher-overview')}
      <div class="stack">
        <section class="card"><div class="card-head"><h2>Lesson recap</h2><span class="badge ${state.published ? 'good' : 'wait'}">${lessonStatus}</span></div>
          <p class="muted">Comparing fractions · Maths</p>${state.management.requested['4A'] && !state.published ? '<p class="notice">School management requested this recap.</p>' : ''}${button(state.published ? 'View lesson' : 'Work on recap', 'lesson')}</section>
        <section class="card"><div class="card-head"><h2>Absence reports</h2><span class="badge">${state.absences.length} ${state.absences.length === 1 ? 'report' : 'reports'}</span></div>
          <p class="muted">${latest ? `${escape(state.management.pupils.find(child => child.id === latest.pupilId).name)} · ${escape(dateText(latest.date))} · ${escape(latest.reason)}` : 'No absence reports for your classes yet.'}</p>${button('View attendance', 'attendance')}</section>
      </div></div>`;
  }
  function studentToday() {
    return `${hero(escape(pupilName().split(' ')[0]) + '’s school day', 'See today’s lessons, homework, attendance and school announcements.', 'materials', 'View learning materials')}
      <div class="grid"><div class="stack">${timetable.timetableCard('student-overview')}${timetable.studentAttendanceCard()}
      <section class="card"><h2>Contact the school</h2>${button('Message a teacher', 'messages')}</section></div>
      <div class="stack">
        <section class="portal-dashboard-section" aria-labelledby="today-homework"><div class="portal-section-head"><h2 id="today-homework">Homework</h2>${button('View checklist', 'homework', 'link')}</div>
          ${classio.studentPosts('homework')}</section>
        <section class="portal-dashboard-section" aria-labelledby="today-announcements"><div class="portal-section-head"><h2 id="today-announcements">School announcements</h2></div>
          ${classio.notices()}${classio.studentPosts('announcements')}</section>
      </div></div>`;
  }
  function teacherLesson() {
    return `${header('Comparing fractions', 'Maths · Wednesday, 25 November · 10:00–10:40')}
      <div class="grid">
        <section class="card">
          <div class="card-head"><h2>Lesson notes</h2>${state.published ? '<span class="badge good">Published</span>' : '<span class="badge">Class 4 Maths</span>'}</div>
          <form id="lesson-form">
            <div class="form-row"><label for="notes">What did you teach?</label><textarea id="notes" name="notes" maxlength="800" required>${escape(state.notes)}</textarea></div>
            <div class="form-grid">
              <div class="form-row"><label for="homework">Homework</label><input id="homework" name="homework" maxlength="140" value="${escape(state.homework)}"></div>
              <div class="form-row"><label for="due">Due date</label><input type="date" id="due" name="due" value="${escape(state.due)}"></div>
            </div>
            <div class="document"><div><strong>Lesson resource</strong><br><span class="muted small">Comparing fractions worksheet</span></div>${worksheet('Preview worksheet')}</div>
            <button type="submit" class="btn primary">✦ Draft recap with AI</button>
          </form>
        </section>
        <section class="card">
          <div class="card-head"><h2>Prepare a post for approval</h2></div>
          <p class="notice"><strong>Demo AI.</strong> Drafts use a local sample. Check the student version before sending it to management.</p>
          ${state.draft ? `<form id="publish-form">
            <div class="form-row"><label for="parent-draft">Student learning update</label><textarea id="parent-draft" name="parentDraft" required maxlength="1800">${escape(state.draft.parent)}</textarea></div>
            <button type="submit" class="btn primary">Submit for approval</button>
          </form>` : '<p class="empty">Draft the recap to preview what students will see.</p>'}
        </section>
      </div>`;
  }
  function studentLesson() {
    const recap = state.published;
    return `${header('Comparing fractions', 'Maths · Class 4A')}
      <section class="card"><h2>Lesson recap</h2>
      ${recap ? `<p class="posted-body">${escape(recap.parent)}</p>${homeworkLine(recap)}${worksheet()}` : '<p class="empty">The teacher hasn’t shared a recap yet.</p>'}
      ${button('Back to Learning', 'materials', 'link')}</section>`;
  }
  function attendance() {
    const staff = role === 'teacher';
    const pupils = staff ? teacherPupils() : [pupil()];
    const reports = state.absences.filter(item => pupils.some(child => child.id === item.pupilId)).reverse();
    const heading = staff ? header('Absence reports', 'Review reports submitted by families in your classes.') :
      header(escape(pupilName().split(' ')[0]) + '’s Attendance', 'See attendance marks and report an absence.');
    return `${heading}${staff ? '' : timetable.studentAttendance()}
      <section class="card"><div class="card-head"><h2>Absence reports</h2>${staff ? '' : button('Report an absence', 'absence-form', 'primary')}</div>
      ${reports.length ? reports.map(item => `<div class="entry">
        <div class="card-head"><h3>${escape(pupils.find(child => child.id === item.pupilId).name)} · ${escape(dateText(item.date))}</h3><span class="badge ${item.ack ? 'good' : 'wait'}">${item.ack ? 'Acknowledged' : 'Reported'}</span></div>
        <p><strong>Reason</strong> ${escape(item.reason)}</p>${item.note ? `<p class="posted-body">${escape(item.note)}</p>` : ''}
        ${staff && !item.ack ? button('Acknowledge report', `ack-${escape(item.id)}`) : ''}
      </div>`).join('') : '<p class="empty">No absences have been reported.</p>'}</section>`;
  }
  // Demo presence is scoped to this browser and expires when the teacher view stops checking in.
  const availabilityPrefix = 'classio-availability:';
  const availabilityFallback = new Map();
  let simulationAvailability = new Map();
  const offline = { visible: false, checkedInAt: 0 };
  const availabilityTimeout = 90_000;
  const teacherId = () => state.management.teachers['4A'];

  function teacherAvailability(id) {
    if (activeSimulation) return simulationAvailability.get(id) ?? offline;
    try {
      return JSON.parse(localStorage.getItem(availabilityPrefix + id)) ?? availabilityFallback.get(id) ?? offline;
    } catch {
      return availabilityFallback.get(id) ?? offline;
    }
  }
  function saveTeacherAvailability(id, availability) {
    if (activeSimulation) {
      simulationAvailability.set(id, availability);
      return;
    }
    availabilityFallback.set(id, availability);
    try { localStorage.setItem(availabilityPrefix + id, JSON.stringify(availability)); } catch {}
  }
  const isTeacherOnline = id => {
    const availability = teacherAvailability(id);
    return availability.visible && Date.now() - availability.checkedInAt < availabilityTimeout;
  };
  const presenceBadge = id => `<span class="teacher-presence" data-teacher-presence="${escape(id)}"></span>`;

  function updatePresenceBadges() {
    main.querySelectorAll('[data-teacher-presence]').forEach(badge => {
      const online = isTeacherOnline(badge.dataset.teacherPresence);
      badge.textContent = online ? 'Online' : 'Offline';
      badge.classList.toggle('is-online', Boolean(online));
    });
  }
  function checkTeacherPresence() {
    const id = teacherId();
    if (role === 'teacher' && id && document.visibilityState === 'visible' && teacherAvailability(id).visible) {
      saveTeacherAvailability(id, { visible: true, checkedInAt: Date.now() });
    }
    if (role === 'student' && page === 'messages') updatePresenceBadges();
  }
  function renderTeacherStatus() {
    const status = document.querySelector('#teacher-status');
    const id = teacherId();
    status.hidden = role !== 'teacher' || !id;
    if (status.hidden) return;
    const online = teacherAvailability(id).visible;
    status.innerHTML = `<span class="teacher-status-label" id="teacher-status-label">Your status</span>
      <div class="teacher-status-options" role="group" aria-labelledby="teacher-status-label">
        <button type="button" data-action="status-online" aria-pressed="${online}">Online</button>
        <button type="button" data-action="status-offline" aria-pressed="${!online}">Offline</button>
      </div>`;
  }

  function teacherContacts(child) {
    if (!child) return [];
    const { grade } = child;
    const mainTeacher = state.management.teachers[grade];
    const subjectsByTeacher = new Map();
    if (mainTeacher) subjectsByTeacher.set(mainTeacher, []);
    for (const subject of grade === '4A' ? SchoolDay.mainClassSubjects : []) {
      const id = classTeacherId(grade, subject);
      if (!id) continue;
      if (!subjectsByTeacher.has(id)) subjectsByTeacher.set(id, []);
      subjectsByTeacher.get(id).push(subject);
    }
    return [...subjectsByTeacher].map(([id, subjects]) => ({
      id,
      name: management.staffName(id),
      description: [...(id === mainTeacher ? ['Class teacher'] : []), ...subjects].join(' · '),
    }));
  }
  function activeTeacher(contacts) {
    return contacts.find(contact => contact.id === selectedTeacher[role]) || contacts[0];
  }
  function messages() {
    const staff = role === 'teacher';
    const child = messagePupil();
    const contacts = teacherContacts(child);
    const recipient = activeTeacher(contacts);
    const heading = header(staff ? 'Parent messages' : 'Messages', staff ? 'Open an inbox to read and reply to family messages.' : 'Choose a teacher who teaches your child.');
    const picker = staff && child ? `<div class="form-row"><label for="message-pupil">Pupil</label>
      <select id="message-pupil">${teacherPupils().map(item => `<option value="${escape(item.id)}" ${item.id === child.id ? 'selected' : ''}>${escape(item.name)} · Class ${escape(item.grade)}</option>`).join('')}</select></div>` : '';
    if (!recipient) return heading + picker + '<section class="card"><p>No teachers are listed for this class yet.</p></section>';
    const pupilMessages = state.messages.filter(message => message.pupilId === child.id);
    const thread = pupilMessages.filter(message => message.teacherId === recipient.id);
    return `${heading}${picker}
      <div class="cio-inbox-tabs"><strong>Direct messages</strong>${button('Class group', 'open-class-groups')}</div>
      <div class="messaging-layout">
        <section class="card"><h2>${staff ? 'Teacher inboxes' : 'Your child’s teachers'}</h2>
          ${staff ? '<p class="muted small">Choose a teacher’s inbox to test replies in the demo.</p>' : ''}
          <ul class="teacher-contacts">${contacts.map(contact => {
            const messages = pupilMessages.filter(item => item.teacherId === contact.id);
            return `<li><button type="button" data-action="chat-teacher-${escape(contact.id)}" aria-pressed="${contact.id === recipient.id}">
              <span class="avatar" aria-hidden="true">${escape(initials(contact.name))}</span>
              <span class="contact-text"><strong>${escape(contact.name)}</strong>${staff ? '' : presenceBadge(contact.id)}<small>${escape(contact.description)}</small></span>
              ${messages.length ? `<span class="badge" aria-label="${messages.length} messages">${messages.length}</span>` : ''}
            </button></li>`;
          }).join('')}</ul>
        </section>
        <section class="card">
          <div class="card-head"><div><h2>${escape(staff ? familyName(child) : recipient.name)}</h2>
          <p class="muted small message-recipient">${staff ? `Inbox for ${escape(recipient.name)} · Class ${escape(child.grade)}` : escape(recipient.description)}</p></div>${staff ? '' : presenceBadge(recipient.id)}</div>
          ${thread.length ? thread.map(message => `<div class="message ${message.from === (staff ? 'teacher' : 'parent') ? 'own' : ''}">
            <strong>${escape(message.author || (message.from === 'teacher' ? recipient.name : familyName(child)))}</strong><p>${escape(message.body)}</p>
          </div>`).join('') : '<p class="empty">No messages in this conversation yet.</p>'}
          <form id="message-form">
            <div class="form-row"><label for="message">Message</label><textarea id="message" name="message" required maxlength="900" placeholder="Write a message"></textarea></div>
            <button type="submit" class="btn primary">Send message</button>
          </form>
        </section>
      </div>`;
  }
  function render() {
    renderTeacherStatus();
    const navigation = [...nav[role], ['simulations', 'Demo simulations', '◈']];
    const groups = [...navigationGroups[role], ['Demo', ['simulations']]];
    const navItem = ([key, label, icon]) => {
      const queued = role === 'management' && key === 'approvals' ? state.classio.posts.filter(post => post.status === 'pending').length : role === 'teacher' && key === 'attendance' ? state.absences.filter(item => !item.ack && teacherPupils().some(child => child.id === item.pupilId)).length : 0;
      const current = key === page || (key === 'messages' && page === 'groups');
      return `<button type="button" data-action="${key}" title="${label}" ${current ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span><span class="nav-label">${label}</span>${queued ? `<span class="nav-count">${queued}</span>` : ''}</button>`;
    };
    document.querySelector('#navigation').innerHTML = groups.map(([heading, keys]) =>
      `<div class="portal-nav-group"><span class="portal-nav-heading">${heading}</span>
        ${keys.map(key => navItem(navigation.find(item => item[0] === key))).join('')}</div>`).join('');
    const [label, name, initials] = roles[role];
    const classLabel = role === 'management' ? 'Classes 1–4' : 'Class ' + (role === 'student' ? pupil().grade : '4A');
    document.querySelector('#profile').innerHTML = `<span class="avatar" aria-hidden="true">${initials}</span><div><b>${escape(name)}</b><small>${escape(label)}</small></div>`;
    document.querySelector('#portal-role').textContent = label;
    document.querySelector('#portal-section').textContent = navigation.find(item => item[0] === page)?.[1] ?? ({ groups: 'Class group', lesson: 'Lesson recap' })[page] ?? '';
    document.querySelector('#portal-class').textContent = classLabel;
    const guide = document.querySelector('#simulation-guide');
    const showGuide = Boolean(activeSimulation && page !== 'simulations');
    guide.hidden = !showGuide;
    guide.innerHTML = showGuide ? ClassioSimulations.banner(activeSimulation, button) : '';
    document.querySelector('#reset').hidden = Boolean(activeSimulation);
    if (page === 'simulations') {
      main.innerHTML = ClassioSimulations.page(button, activeSimulation);
      document.title = 'Demo simulations · Classio';
      return;
    }
    if (role === 'management') {
      if (page === 'approvals') main.innerHTML = classio.approvals();
      else if (page === 'events') main.innerHTML = planning.adminEvents();
      else if (page === 'clubs') main.innerHTML = planning.clubsPage(true);
      else if (page === 'growth') main.innerHTML = growth.dashboard(role);
      else main.innerHTML = management.pages[page]();
      document.title = 'Classio · School management · ' + school;
      return;
    }
    if (page === 'today') main.innerHTML = role === 'teacher' ? teacherToday() : studentToday();
    if (page === 'timetable') main.innerHTML = role === 'teacher' ? timetable.teacherTimetable() : timetable.studentTimetable();
    if (role === 'teacher' && page === 'classes') main.innerHTML = timetable.teacherClasses();
    if (page === 'lesson') main.innerHTML = role === 'teacher' ? teacherLesson() : studentLesson();
    if (page === 'materials') main.innerHTML = role === 'teacher' ? materials.teacherPage() : materials.studentPage(pupil());
    if (page === 'attendance') main.innerHTML = attendance();
    if (page === 'fees' && role === 'student') main.innerHTML = management.studentFees(pupil());
    if (page === 'messages') {
      main.innerHTML = messages();
      if (role === 'student') updatePresenceBadges();
    }
    if (role === 'student' && page === 'homework') main.innerHTML = classio.familyPage('homework');
    if (role === 'student' && page === 'events') main.innerHTML = classio.familyPage('event');
    if (role === 'student' && page === 'clubs') main.innerHTML = planning.clubsPage(false);
    if (page === 'posts' && role === 'teacher') main.innerHTML = classio.teacherHub();
    if (page === 'groups') main.innerHTML = (role === 'teacher' ? classio.teacherGroups() : classio.familyPage('group')) + button('Back to messages', 'messages', 'link');
    if (page === 'growth') main.innerHTML = growth.dashboard(role);
    document.title = `Classio · ${label} · ${school}`;
  }
  function showPage(next) {
    if (next === 'growth' && role === 'teacher') growth.openDirectory();
    page = next;
    checkTeacherPresence();
    render();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  function resetSimulationViews() {
    delete selectedTeacher.teacher;
    delete selectedTeacher.student;
    selectedPupil = 'anaya';
    management.reset();
    timetable.reset();
    materials.reset({ clearFiles: false });
    classio.reset();
    growth.reset();
  }
  function simulationStep(step) {
    if (!activeSimulation || !activeSimulation.scenario.steps[step]) return;
    activeSimulation.step = step;
    const [roleId, screen] = activeSimulation.scenario.steps[step];
    role = roleId;
    if (dialog.open) dialog.close();
    showPage(screen);
    document.querySelector('#simulation-guide h2')?.focus({ preventScroll: true });
  }
  function simulationAction(action) {
    const [command, value] = action.split(':');
    if (command === 'sim-start') {
      const scenario = ClassioSimulations.find(value);
      if (!scenario) return;
      if (!activeSimulation) savedDemo = { state, role };
      activeSimulation = { scenario, step: 0, files: MaterialFiles.practiceStorage() };
      state = initial();
      simulationAvailability = new Map();
      scenario.seed?.(state);
      resetSimulationViews();
      simulationStep(0);
    } else if (command === 'sim-step') {
      simulationStep(Number(value));
    } else if (command === 'sim-exit' && activeSimulation) {
      ({ state, role } = savedDemo);
      activeSimulation = savedDemo = undefined;
      resetSimulationViews();
      showPage('simulations');
      announce('Practice session closed. Your regular demo is available.');
    }
  }
  function openAbsence() {
    dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">Report an absence</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>
      <p class="muted">${escape(pupilName())} · Class ${escape(pupil().grade)}</p>
      <form id="absence-form">
        <div class="form-row"><label for="absence-date">Date of absence</label><input type="date" id="absence-date" name="date" value="2026-11-25" required></div>
        <div class="form-row"><label for="absence-reason">Reason</label><select id="absence-reason" name="reason" required><option value="">Choose a reason</option><option>Illness</option><option>Medical appointment</option><option>Family reason</option><option>Other</option></select></div>
        <div class="form-row"><label for="absence-note">Note for the school (optional)</label><textarea id="absence-note" name="note" maxlength="500" placeholder="Use fictional details for this demo"></textarea><small>In this demo, the note appears only in the teacher and family views.</small></div>
        <button type="submit" class="btn primary">Submit absence report</button>
      </form>`;
    dialog.showModal();
  }
  const listen = (target, type, callback) => target.addEventListener(type, callback, {signal});
  listen(root.querySelector('.brand'), 'click', event => {
    event.preventDefault();
    showPage('today');
  });
  listen(root.querySelector('#reset'), 'click', () => {
    dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">Reset this demo?</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>
      <p>This restores fictional school records and clears demo reports, notices, messages, recaps, posts, and lesson materials from this demo session.</p><div class="actions">${button('Cancel', 'close-dialog')}${button('Reset demo', 'confirm-reset', 'primary')}</div>`;
    dialog.showModal();
  });
  listen(root, 'click', event => {
    const control = event.target.closest('[data-action]');
    if (!control) return;
    const action = control.dataset.action;
    if (role === 'teacher' && teacherId() && ['status-online', 'status-offline'].includes(action)) {
      const visible = action === 'status-online';
      saveTeacherAvailability(teacherId(), { visible, checkedInAt: visible ? Date.now() : 0 });
      renderTeacherStatus();
      document.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      announce(visible ? 'Your demo status is online.' : 'Your demo status is offline.');
      return;
    }
    if (action.startsWith('sim-')) return simulationAction(action);
    if (action === 'simulations' || nav[role].some(([key]) => key === action)) return showPage(action);
    if (role === 'student' && action === 'lesson' && pupil().grade === '4A') return showPage(action);
    if (action === 'absence-form' && role === 'student') return openAbsence();
    if (action === 'close-dialog') return dialog.close();
    if (action === 'open-class-groups' && ['teacher', 'student'].includes(role)) return showPage('groups');
    if (action.startsWith('sg-')) return growth.action(action, role);
    if (action.startsWith('planning-')) return planning.action(action, role);
    if (action.startsWith('cio-')) return classio.action(action, role);
    if (action.startsWith('chat-teacher-') && page === 'messages' && ['teacher', 'student'].includes(role)) {
      const id = action.slice('chat-teacher-'.length);
      if (!teacherContacts(messagePupil()).some(contact => contact.id === id)) return;
      selectedTeacher[role] = id;
      render();
      return document.querySelector(`[data-action="${CSS.escape(action)}"]`)?.focus({ preventScroll: true });
    }
    if (action.startsWith('materials-')) return materials.action(action, role, pupil().grade);
    if (action.startsWith('schedule-')) return timetable.navigate(action, role);
    if (role === 'management' && action.startsWith('manage-')) return management.action(action);
    if (action === 'confirm-reset') {
      for (const id of state.management.staff.map(member => member.id)) {
        availabilityFallback.delete(id);
        try { localStorage.removeItem(availabilityPrefix + id); } catch {}
      }
      state = initial();
      delete selectedTeacher.teacher;
      delete selectedTeacher.student;
      selectedPupil = 'anaya';
      dialog.close();
      management.reset();
      timetable.reset();
      materials.reset({ clearFiles: false });
      MaterialFiles.clear().catch(() => announce('Demo files could not be cleared.'));
      classio.reset();
      growth.reset();
      role = session.role;
      showPage('today');
      if (save()) announce('The demo was reset.');
      return;
    }
    if (role === 'teacher' && action.startsWith('ack-')) {
      const item = state.absences.find(record => String(record.id) === action.slice(4));
      const child = item && teacherPupils().find(pupil => pupil.id === item.pupilId);
      if (!child) return;
      item.ack = true;
      management.log(`Class ${child.grade} · teacher acknowledged an absence report.`);
      render();
      main.focus({ preventScroll: true });
      if (save()) announce('Absence acknowledged.');
    }
  });
  listen(root, 'input', event => {
    const { id, value } = event.target;
    if (role !== 'teacher') return;
    if (id === 'growth-pupil-search') return growth.search(value);
    if (id.startsWith('material-')) return materials.input(event.target);
    if (['notes', 'homework', 'due'].includes(id)) state[id] = value;
    else if (id === 'parent-draft') state.draft.parent = value;
    else return;
    save();
  });
  for (const type of ['dragover','drop']) listen(main, type, event => growth.drop(event, role));
  listen(root, 'change', event => {
    if (role === 'teacher' && event.target.id === 'message-pupil' && teacherPupils().some(child => child.id === event.target.value)) {
      selectedPupil = event.target.value;
      delete selectedTeacher.teacher;
      render();
      document.querySelector('#message-pupil')?.focus();
      return;
    }
    if (event.target.id.startsWith('growth-')) return growth.change(event.target, role);
    if (role === 'management') { management.change(event.target); classio.change(event.target); }
    if (role === 'teacher') {
      timetable.change(event.target);
      materials.change(event.target);
    }
  });
  listen(root, 'submit', event => {
    const form = event.target;
    event.preventDefault();
    if (form.dataset.growthForm) return growth.submit(form, role, event.submitter?.value);
    if (form.dataset.planningForm) return planning.submit(form, role);
    if (form.dataset.classioForm) return classio.submit(form, role);
    if (role === 'management' && form.dataset.managementForm) return management.submit(form);
    if (role === 'teacher' && form.dataset.materialForm) return materials.submit(form);
    const values = new FormData(form);
    if (form.id === 'lesson-form' && role === 'teacher') {
      const notes = values.get('notes').trim();
      if (!notes) return announce('Add a few notes about what you taught.');
      state.notes = notes;
      state.homework = values.get('homework').trim();
      state.due = values.get('due');
      state.draft = {
        parent: `Here’s the Class 4A Maths update for today.\n\n${notes}\n\nThe worksheet is available on the lesson page.`,
      };
      render();
      document.querySelector('#parent-draft').focus({ preventScroll: true });
      if (save()) announce('The student update draft is ready to review.');
    }
    if (form.id === 'publish-form' && role === 'teacher') {
      const parentNote = values.get('parentDraft').trim();
      if (!parentNote) return announce('Add the student recap before publishing.');
      const homework = state.homework.trim();
      if (homework && !state.due) return announce('Choose a due date for the homework.');
      if (!classio.enqueue({ type: 'activity', grade: '4A', title: 'Comparing fractions', subject: 'Maths', body: parentNote, source: 'recap', moodle: true })) return;
      if (homework) classio.enqueue({ type: 'homework', grade: '4A', title: 'Fractions homework', subject: 'Maths', body: homework, date: state.due, source: 'recap-homework', moodle: true });
      showPage('posts');
      if (save()) announce('Sent for school approval.');
    }
    if (form.id === 'absence-form' && role === 'student') {
      state.absences.push({
        id: crypto.randomUUID(), pupilId: pupil().id, date: values.get('date'), reason: values.get('reason'),
        note: values.get('note').trim(), ack: false,
      });
      management.log(`Class ${pupil().grade} · family submitted an absence report.`);
      dialog.close();
      showPage('attendance');
      if (save()) announce('Absence reported to the school.');
    }
    if (form.id === 'message-form' && ['teacher', 'student'].includes(role)) {
      const body = values.get('message').trim();
      if (!body) return announce('Write a message before sending.');
      const child = messagePupil();
      const recipient = activeTeacher(teacherContacts(child));
      if (!recipient) return announce('Choose a teacher to start a conversation.');
      const staff = role === 'teacher';
      const author = staff ? recipient.name : familyName(child);
      state.messages.push({ from: staff ? 'teacher' : 'parent', author, body, pupilId: child.id, teacherId: recipient.id });
      management.log(`Class ${child.grade} · ${staff ? 'teacher' : 'family'} sent a message.`);
      render();
      document.querySelector('#message').focus({ preventScroll: true });
      if (save()) announce('Message added to the demo conversation.');
    }
  });
  const presenceInterval = setInterval(checkTeacherPresence, 20_000);
  document.addEventListener('visibilitychange', checkTeacherPresence, { signal });
  window.addEventListener('storage', event => {
    if (!event.key?.startsWith(availabilityPrefix)) return;
    if (role === 'student' && page === 'messages') updatePresenceBadges();
    if (role === 'teacher' && event.key === availabilityPrefix + teacherId()) {
      const online = document.querySelector('[data-action="status-online"]')?.getAttribute('aria-pressed') === 'true';
      if (online !== teacherAvailability(teacherId()).visible) renderTeacherStatus();
    }
  }, { signal });
  render();
  if (!storage.snapshot) save();
  return () => {
    clearTimeout(timer);
    clearInterval(presenceInterval);
  };
}
