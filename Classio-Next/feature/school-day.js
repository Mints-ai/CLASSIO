const SchoolDay = (() => {
  const today = '2026-11-25';
  const schoolWeek = ['2026-11-23', '2026-11-24', today, '2026-11-26', '2026-11-27'];
  const mainClass = '4A';
  const periods = [
    ['09:00', '09:40'], ['10:00', '10:40'], ['10:45', '11:25'],
    ['11:30', '12:10'], ['13:30', '14:10'],
  ];
  const subjects = {
    English: ['Aa', 'green'], Maths: ['½', ''], EVS: ['◎', 'orange'],
    Hindi: ['अ', 'green'], Art: ['◐', 'orange'], Library: ['▤', ''],
  };
  const classFourWeek = [
    [[0, 'English', 'Reading a short story'], [1, 'Maths', 'Fractions of a whole', true], [3, 'Hindi', 'Reading aloud'], [4, 'Art', 'Pattern drawing']],
    [[0, 'Hindi', 'Vocabulary practice'], [1, 'English', 'Writing a paragraph'], [3, 'EVS', 'Water in our homes', true], [4, 'Library', 'Independent reading']],
    [[0, 'English', 'Reading and vocabulary'], [1, 'Maths', 'Comparing fractions', true], [3, 'EVS', 'Sources of water', true], [4, 'Art', 'Shapes and colours']],
    [[0, 'English', 'Sentence building'], [1, 'Hindi', 'Word practice'], [3, 'Maths', 'Equivalent fractions', true], [4, 'Library', 'Story time']],
    [[0, 'English', 'Reading comprehension'], [1, 'Maths', 'Fraction practice', true], [3, 'EVS', 'Saving water', true], [4, 'Art', 'Weekly drawing activity']],
  ];
  const otherClasses = {
    '2A': { subject: 'Maths', days: [1, 3], slot: 2, topics: ['Addition with regrouping', 'Two-digit addition practice'] },
    '3A': { subject: 'EVS', days: [0, 2], slot: 4, topics: ['Plants around us', 'Parts of a plant'] },
  };
  const available = [mainClass, ...Object.keys(otherClasses)];
  const attendanceOptions = [
    { key: 'present', value: 'Present', label: 'Present' },
    { key: 'unmarked', value: '', label: 'Not marked' },
    { key: 'absent', value: 'Absent', label: 'Absent' },
  ];
  const statusLabel = status => status || 'Not marked';
  const currentStatus = status => status === 'Late' ? 'Present' : status || '';
  function attendanceButtons(pupil, status, prefix, esc) {
    return `<div class="attendance-choices" role="group" aria-label="Attendance for ${esc(pupil.name)}">${attendanceOptions.map(option =>
      `<button type="button" class="attendance-${option.key}" data-action="${prefix}:${esc(pupil.id)}:${option.key}" aria-pressed="${option.value === currentStatus(status)}">${option.label}</button>`).join('')}</div>`;
  }
  function attendanceSummary(statuses) {
    const marks = statuses.map(currentStatus);
    return attendanceOptions.map(option =>
      `<span class="attendance-total attendance-${option.key}">${marks.filter(mark => mark === option.value).length} ${option.label.toLowerCase()}</span>`).join('');
  }
  function attendanceSelection(action) {
    const [, id, key] = action.split(':');
    const option = attendanceOptions.find(item => item.key === key);
    return id && option ? { id, status: option.value } : null;
  }
  const weekday = date => new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const lessonSlot = (slot, subject, topic, grade, isMine = true, linked = false) => ({
    slot, subject, topic, grade, isMine, linked,
  });
  function childDay(date, grade = mainClass) {
    const day = schoolWeek.indexOf(date);
    if (grade !== mainClass) {
      const assignment = otherClasses[grade];
      const index = assignment?.days.indexOf(day) ?? -1;
      return index === -1 ? [] : [lessonSlot(assignment.slot, assignment.subject, assignment.topics[index], grade)];
    }
    return (classFourWeek[day] || []).map(([slot, subject, topic, isMine]) =>
      lessonSlot(slot, subject, topic, mainClass, Boolean(isMine), date === today && slot === 1));
  }
  function teacherDay(date) {
    const day = schoolWeek.indexOf(date);
    const entries = childDay(date).filter(item => item.isMine);
    for (const [grade, assignment] of Object.entries(otherClasses)) {
      const index = assignment.days.indexOf(day);
      if (index !== -1) entries.push(lessonSlot(assignment.slot, assignment.subject, assignment.topics[index], grade));
    }
    return entries.sort((a, b) => a.slot - b.slot);
  }
  function markRegister(data, date, pupilId, status, actor) {
    if (!date || !attendanceOptions.some(option => option.value === status)) return false;
    const marks = data.attendance[date] ??= {};
    const previous = marks[pupilId] || '';
    if (previous === status) return false;
    (data.attendanceAudit ??= []).unshift({ pupilId, date, previous, status, actor, time: Date.now() });
    marks[pupilId] = status;
    return true;
  }
  function create({ getState, pupil, teacherName, classTeacher, header, button, esc, dateText, showPage, render, announce, save, activity }) {
    const timetableViews = {
      teacher: 'Teaching schedule',
      student: 'Class schedule',
      main: 'Class 4A timetable',
      'teacher-overview': 'My timetable',
      'student-overview': 'Timetable today',
    };
    const timetableDates = {};
    const expandedTimetables = new Set();
    let classTab = 'main';
    let selectedClass = mainClass;
    let registerDate = today;
    const tag = (text, style = '') => `<span class="badge ${style}">${esc(text)}</span>`;
    const markTag = status => {
      const option = attendanceOptions.find(item => item.value === currentStatus(status));
      return `<span class="attendance-total attendance-${option.key}">${option.label}</span>`;
    };
    function statusFor(date, id) {
      return getState().management.attendance[date]?.[id] || '';
    }
    function weekControl(scope, date) {
      return `<div class="week-control" role="group" aria-label="Timetable day">${schoolWeek.map(day =>
        `<button type="button" class="week-day" data-action="schedule-day-${scope}:${day}" aria-pressed="${day === date}"><span>${weekday(day)}</span><strong>${Number(day.slice(-2))} Nov</strong></button>`).join('')}</div>`;
    }
    function lessonRows(items, scope) {
      if (!items.length) return '<p class="empty">No lessons are on the timetable for this day.</p>';
      const staffView = scope === 'teacher';
      const lessonAction = scope === 'student' ? 'See update' : 'Open lesson';
      return `<ol class="daily-lessons">${items.map(({ slot, subject, topic, grade, linked }) => {
        const [start, end] = periods[slot];
        const [symbol, colour] = subjects[subject];
        const subline = staffView ? `Class ${grade} · ${topic}` : `${topic} · ${classTeacher(grade, subject, slot)}`;
        return `<li class="day-lesson">
          <span class="slot-time"><time datetime="${start}">${start}</time><time datetime="${end}">${end}</time></span>
          <span class="subject-icon ${colour}" aria-hidden="true">${symbol}</span>
          <div><h3>${subject}</h3><p>${esc(subline)}</p></div>
          <div class="slot-actions">${staffView ? tag(grade === mainClass ? 'Main class' : 'Other class') : ''}${linked ? button(lessonAction, 'lesson') : ''}</div>
        </li>`;
      }).join('')}</ol>`;
    }
    function timetableCard(scope) {
      const date = timetableDates[scope] || today;
      const audience = scope.split('-')[0];
      const rows = audience === 'teacher' ? teacherDay(date) : childDay(date, audience === 'student' ? pupil().grade : mainClass);
      const expanded = expandedTimetables.has(scope);
      const panel = `timetable-details-${scope}`;
      const count = `${rows.length} ${rows.length === 1 ? 'lesson' : 'lessons'}`;
      return `<section class="card timetable-card ${scope === 'main' ? 'main-class-timetable' : ''}">
        <div class="timetable-head">
          <div><h2>${timetableViews[scope]}</h2><p>${dateText(date)} · ${count}</p></div>
          <button type="button" class="btn secondary timetable-toggle" data-action="schedule-expand-${scope}" aria-expanded="${expanded}" aria-controls="${panel}">
            ${expanded ? 'Collapse timetable' : 'Expand timetable'}<span class="timetable-chevron" aria-hidden="true"></span>
          </button>
        </div>
        ${expanded ? '' : `<ul class="timetable-preview" aria-label="Lessons at a glance">${rows.map(({slot, subject}) => `<li><time datetime="${periods[slot][0]}">${periods[slot][0]}</time><span>${subject}</span></li>`).join('')}</ul>`}
        <div id="${panel}" ${expanded ? '' : 'hidden'}>
          ${expanded ? weekControl(scope, date) + lessonRows(rows, audience) : ''}
        </div>
      </section>`;
    }
    function teacherTimetable() {
      return `${header('My timetable', 'Your teaching timetable includes your main class and the other classes you teach.')}
        ${mainClassCard()}${timetableCard('teacher')}`;
    }
    function studentTimetable() {
      const child = pupil();
      return `${header(esc(child.name.split(' ')[0]) + '’s Timetable', `Class ${esc(child.grade)}`)}${timetableCard('student')}`;
    }
    function mainClassCard(showLink = true) {
      const total = getState().management.pupils.filter(item => item.grade === mainClass).length;
      return `<section class="card main-class-card"><div class="main-class-info"><div class="main-class-icon" aria-hidden="true">4A</div>
        <div><p class="eyebrow">Your main class</p><h2>Class 4A</h2><p>${esc(teacherName())} · Class teacher · ${total} ${total === 1 ? 'pupil' : 'pupils'}</p></div>
        </div>${showLink ? button('View class register', 'schedule-main-register', 'secondary') : ''}</section>`;
    }
    function register(grade) {
      const pupils = getState().management.pupils.filter(item => item.grade === grade);
      return `<section class="card class-register">
        <div class="card-head"><div><h2 tabindex="-1">Class ${grade} register</h2><p class="muted small">${grade === mainClass ? 'Your main class' : `Subject class · ${otherClasses[grade].subject}`}</p></div>
        <div class="register-date"><label for="teacher-register-date">Register date</label><input type="date" id="teacher-register-date" value="${registerDate}" required></div></div>
        <div class="attendance-summary">${attendanceSummary(pupils.map(item => statusFor(registerDate, item.id)))}</div>
        ${pupils.length ? `<ul class="roster attendance-roster">${pupils.map(item => `<li><strong>${esc(item.name)}</strong>${attendanceButtons(item, statusFor(registerDate, item.id), 'schedule-mark', esc)}</li>`).join('')}</ul>` : '<p class="empty">No pupils are enrolled in this class.</p>'}
        </section>`;
    }
    function teacherClasses() {
      const other = classTab === 'other';
      return `${header('My classes', 'See your main class timetable and register, or choose another class you teach.')}
        <div class="class-tabs" role="group" aria-label="Teaching classes">
          <button type="button" class="btn ${other ? 'secondary' : 'primary'}" data-action="schedule-tab-main" aria-pressed="${!other}">Main class</button>
          <button type="button" class="btn ${other ? 'primary' : 'secondary'}" data-action="schedule-tab-other" aria-pressed="${other}">Other classes</button>
        </div>
        ${other ? `<section class="card class-assignments"><h2>Other classes you teach</h2><div class="management-list">${Object.entries(otherClasses).map(([grade, entry]) => `<div>
          <div><h3>Class ${grade} · ${entry.subject}</h3><p>${entry.days.map(day => weekday(schoolWeek[day])).join(', ')} · ${periods[entry.slot].join('–')}</p></div>
          ${button(selectedClass === grade ? 'Class open' : `Open Class ${grade}`, `schedule-class-${grade}`, selectedClass === grade ? 'primary' : 'secondary')}</div>`).join('')}</div></section>` : mainClassCard(false) + timetableCard('main')}
        ${selectedClass ? register(selectedClass) : ''}`;
    }
    function studentAttendanceCard() {
      const status = statusFor(today, pupil().id);
      return `<section class="card"><div class="card-head"><h2>Attendance today</h2>${markTag(status)}</div><p class="muted">${dateText(today)} · Class ${esc(pupil().grade)}</p>
      <div class="actions">${button('View attendance', 'attendance')}${button('Report an absence', 'absence-form')}</div></section>`;
    }
    function studentAttendance() {
      const id = pupil().id;
      return `<section class="card attendance-week"><div class="card-head"><h2>Attendance record</h2>${tag('23–27 November')}</div>
        <div class="attendance-summary">${attendanceSummary(schoolWeek.map(day => statusFor(day, id)))}</div>
        <ul class="roster">${schoolWeek.map(day => `<li><strong>${dateText(day)}${day === today ? ' · Today' : ''}</strong>${markTag(statusFor(day, id))}</li>`).join('')}</ul></section>`;
    }
    function navigate(action, role) {
      const scopeIsAvailable = scope => scope === role || scope === `${role}-overview` || (scope === 'main' && role === 'teacher');
      if (action.startsWith('schedule-expand-')) {
        const scope = action.slice('schedule-expand-'.length);
        if (!Object.hasOwn(timetableViews, scope) || !scopeIsAvailable(scope)) return;
        if (expandedTimetables.has(scope)) expandedTimetables.delete(scope);
        else expandedTimetables.add(scope);
        render();
        return document.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      }
      if (action.startsWith('schedule-day-')) {
        const [scope, date] = action.slice('schedule-day-'.length).split(':');
        if (!scopeIsAvailable(scope) || !schoolWeek.includes(date)) return;
        timetableDates[scope] = date;
        render();
        return document.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      }
      if (role !== 'teacher') return;
      if (action.startsWith('schedule-mark:')) {
        const selection = attendanceSelection(action);
        if (!selection || !available.includes(selectedClass)) return;
        const data = getState().management;
        const child = data.pupils.find(item => item.id === selection.id && item.grade === selectedClass);
        if (!child || !markRegister(data, registerDate, child.id, selection.status, teacherName())) return;
        const text = `${child.name} · ${dateText(registerDate)} · ${statusLabel(selection.status)}.`;
        activity(text);
        render();
        document.querySelector(`[data-action="${CSS.escape(action)}"]`)?.focus({ preventScroll: true });
        if (save()) announce(text);
        return;
      }
      if (action === 'schedule-main-register') {
        classTab = 'main';
        selectedClass = mainClass;
        showPage('classes');
        return document.querySelector('.class-register h2')?.focus();
      }
      if (action.startsWith('schedule-tab-')) {
        classTab = action === 'schedule-tab-main' ? 'main' : 'other';
        selectedClass = classTab === 'main' ? mainClass : '';
        render();
        return document.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      }
      if (action.startsWith('schedule-class-')) {
        const grade = action.slice('schedule-class-'.length);
        if (!Object.hasOwn(otherClasses, grade)) return;
        classTab = 'other';
        selectedClass = grade;
        render();
        document.querySelector('.class-register h2')?.scrollIntoView({ block: 'nearest' });
      }
    }
    function change(target) {
      if (target.id === 'teacher-register-date' && target.value) {
        registerDate = target.value;
        render();
        return document.querySelector('#teacher-register-date')?.focus({ preventScroll: true });
      }
    }
    function reset() {
      for (const scope of Object.keys(timetableDates)) delete timetableDates[scope];
      expandedTimetables.clear();
      registerDate = today;
      classTab = 'main';
      selectedClass = mainClass;
    }
    return { timetableCard, teacherTimetable, studentTimetable, mainClassCard, teacherClasses, studentAttendanceCard, studentAttendance, navigate, change, reset };
  }
  const mainClassSubjects = [...new Set(classFourWeek.flatMap(day => day.map(([, subject]) => subject)))];
  return { create, markRegister, mainClassSubjects, attendanceButtons, attendanceSelection, attendanceSummary, statusLabel };
})();

export { SchoolDay };
