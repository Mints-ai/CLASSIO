import { SchoolDay } from "./school-day";

const SchoolManagement = (()=>{
  const grades = ['1A', '2A', '3A', '4A'];
  const demoDate = '2026-11-25';
  const sectionName = grade => `Class ${grade}`;
  const navigation = [
    ['today', 'School overview', '▦'], ['approvals', 'Pending approvals', '▣'], ['classes', 'Classes & staff', '▤'],
    ['people', 'Pupils & guardians', '♙'], ['fees', 'Fees', '₹'], ['attendance', 'Attendance', '◷'],
    ['learning', 'Learning oversight', '◒'], ['growth', 'Student growth', '◈'], ['events', 'Events', '◫'], ['clubs', 'Extracurriculars', '♧'], ['communications', 'Communications', '✉'],
  ];
  const defaultPaid = { p1: 48000, p2: 32000, p3: 24000, p4: 48000, p5: 18000, p6: 48000, anaya: 30000, p8: 48000 };
  const defaultFee = id => ({ annual: 48000, paid: defaultPaid[id] || 0, dueDate: '2026-11-30', payments: [], reminders: [] });
  const feesFor = pupils => Object.fromEntries(pupils.map(pupil => [pupil.id, defaultFee(pupil.id)]));
  const currency = amount => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  function initial() {
    return {
      staff: [{ id: 'm1', name: 'Asha Menon' }, { id: 'm2', name: 'Ravi Kumar' },
        { id: 'm3', name: 'Nisha Das' }, { id: 'm4', name: 'Meera Joseph' }],
      teachers: { '1A': 'm1', '2A': 'm2', '3A': 'm3', '4A': 'm4' },
      pupils: [
        { id: 'p1', name: 'Diya Shah', grade: '1A', guardian: 'Nila Shah' },
        { id: 'p2', name: 'Ishan Rao', grade: '1A', guardian: 'Sonia Rao' },
        { id: 'p3', name: 'Tara Singh', grade: '2A', guardian: 'Amrita Singh' },
        { id: 'p4', name: 'Dev Sharma', grade: '2A', guardian: 'Ritu Sharma' },
        { id: 'p5', name: 'Arjun Iyer', grade: '3A', guardian: 'Kavita Iyer' },
        { id: 'p6', name: 'Mira Patel', grade: '3A', guardian: 'Neha Patel' },
        { id: 'anaya', name: 'Anaya Nair', grade: '4A', guardian: 'Priya Nair' },
        { id: 'p8', name: 'Kabir Thomas', grade: '4A', guardian: 'Leena Thomas' },
      ],
      fees: {},
      requested: {},
      attendance: {
        '2026-11-23': { anaya: 'Present', p8: 'Present' },
        '2026-11-24': { anaya: 'Absent', p8: 'Present' },
      },
      notices: [],
      activity: [],
    };
  }

  function removeSeededCurrentMarks(data) {
    const marks = data.attendance[demoDate];
    if (!marks) return;
    // Older demo versions prefilled today’s register without an audit entry.
    const oldDefaults = { p1: 'Present', p2: 'Present', p3: 'Present', p4: 'Absent', p5: 'Present', p6: 'Present' };
    const recorded = new Set((data.attendanceAudit || []).filter(entry => entry.date === demoDate).map(entry => entry.pupilId));
    for (const [id, status] of Object.entries(oldDefaults)) {
      if (marks[id] === status && !recorded.has(id)) delete marks[id];
    }
  }

  function create({ getState, escape: esc, dateText, button, announce, save, render, dialog }) {
    const schoolData = () => {
      const data = getState().management;
      if (!data.fees || !Object.keys(data.fees).length) data.fees = feesFor(data.pupils);
      for (const pupil of data.pupils) {
        if (!data.fees[pupil.id]) data.fees[pupil.id] = defaultFee(pupil.id);
      }
      return data;
    };
    const title = (heading, copy) => `<header class="page-head"><p class="eyebrow">School management · Classes 1–4</p><h1>${heading}</h1><p class="page-detail">${copy}</p></header>`;
    const cardHead = (text, extra = '') => `<div class="card-head"><h2>${text}</h2>${extra}</div>`;
    const badge = (text, colour = '') => `<span class="badge ${colour}">${text}</span>`;
    const count = (n, singular, plural = singular + 's') => `${n} ${n === 1 ? singular : plural}`;
    const dropdown = (name, options, value, label) =>
      `<div class="form-row"><label for="${name}">${label}</label><select id="${name}" name="${name}">${options.map(([id, caption]) => `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(caption)}</option>`).join('')}</select></div>`;
    const gradeOptions = grades.map(grade => [grade, sectionName(grade)]);
    const staffName = id => schoolData().staff.find(member => member.id === id)?.name || 'Unassigned';
    const todayRecaps = () => [
      { grade: '1A', lesson: 'English · Beginning sounds', status: 'Published', recap: 'We listened for the first sound in familiar words and matched each sound to a picture.' },
      { grade: '2A', lesson: 'Maths · Place value', status: 'Published', recap: 'We grouped counters into tens and ones and used them to read two-digit numbers.' },
      { grade: '3A', lesson: 'EVS · Plants around us', status: 'Awaiting recap' },
      { grade: '4A', lesson: 'Maths · Comparing fractions', status: getState().published ? 'Published' : getState().draft ? 'Draft ready' : 'Awaiting recap', recap: getState().published?.parent },
    ];
    let gradeFilter = 'all';
    let feeStatusFilter = 'all';
    let registerDate = demoDate;
    function log(text) {
      const data = schoolData();
      data.activity.unshift(text);
      data.activity = data.activity.slice(0, 15);
    }
    function complete(text, { close = false, record = true } = {}) {
      if (record) log(text);
      if (close) dialog.close();
      render();
      document.querySelector('#main').focus({ preventScroll: true });
      if (save()) announce(text);
    }
    function dashboard() {
      const data = schoolData();
      const published = todayRecaps().filter(item => item.status === 'Published').length;
      const outstanding = getState().absences.filter(item => !item.ack).length;
      const marked = Object.values(data.attendance[demoDate] || {}).filter(Boolean).length;
      const pending = getState().classio.posts.filter(item => item.status === 'pending').length;
      const homework = getState().classio.posts.filter(item => item.status === 'approved' && item.type === 'homework');
      const completed = homework.reduce((count, item) => count + data.pupils.filter(pupil => pupil.grade === item.grade && getState().classio.done[`${pupil.id}:${item.id}`]).length, 0);
      const assigned = homework.reduce((count, post) => count + data.pupils.filter(pupil => pupil.grade === post.grade).length, 0);
      const feesDue = data.pupils.filter(pupil => data.fees[pupil.id].annual > data.fees[pupil.id].paid).length;
      const tiles = [
        ['Class sections', grades.length, 'View classes', 'classes', 'lavender', '▤'],
        ['Homework completed', `${completed}/${assigned}`, 'View learning oversight', 'learning', 'green', '✓'],
        ['Attendance marked', `${marked}/${data.pupils.length}`, 'Open attendance', 'attendance', 'gold', '◷'],
        ['Pending approvals', pending, 'Open approval queue', 'approvals', 'blue', '▣'],
      ];
      return `<section class="management-hero"><div><p class="eyebrow">Wednesday, 25 November · Classes 1–4</p><h1>School overview</h1><p>Review teacher posts, check class attendance and keep families up to date.</p></div>${button('Post a school notice', 'manage-notice-new', 'primary')}</section>
        <div class="management-stats">${tiles.map(([label, value, actionLabel, action, color, icon]) => `<section class="card stat-card ${color}"><div class="stat-card-head"><h2>${label}</h2><span class="stat-icon" aria-hidden="true">${icon}</span></div><div class="stat-number">${value}</div>${button(actionLabel, action, 'link')}</section>`).join('')}</div>
        <div class="grid">
          <section class="card">${cardHead('Needs attention')}
            <div class="management-list">
              <div><div><h3>Teacher posts awaiting review</h3><p>${count(pending, 'post')} in the approval queue</p></div>${button('Review teacher posts', 'approvals')}</div>
              <div><div><h3>Parent absence reports</h3><p>${outstanding ? count(outstanding, 'report') + ' waiting for acknowledgement' : 'All submitted reports are up to date.'}</p></div>${button('Review reports', 'attendance')}</div>
              <div><div><h3>Unpublished learning recaps</h3><p>${count(grades.length - published, 'class', 'classes')} awaiting an update</p></div>${button('Review recaps', 'learning')}</div>
              <div><div><h3>Outstanding fees</h3><p>${count(feesDue, 'family', 'families')} with a balance to follow up</p></div>${button('Review fees', 'fees')}</div>
              <div><div><h3>Events and clubs</h3><p>Publish activities and check family responses.</p></div><div class="actions">${button('Manage events', 'events')}${button('Manage extracurriculars', 'clubs')}</div></div>
              <div><div><h3>Parent communication</h3><p>${count(getState().messages.length, 'message')} across family and teacher conversations</p></div>${button('View activity', 'communications')}</div>
            </div>
          </section>
          <section class="card">${cardHead('Recent school activity')}${data.activity.length ? `<ul class="activity-list">${data.activity.slice(0, 6).map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : '<p class="empty">Staff changes, attendance updates and notices will appear here.</p>'}</section>
        </div>`;
    }
    function table(caption, headers, rows) {
      return `<div class="table-scroll" tabindex="0" role="region" aria-label="${caption}"><table aria-label="${caption}"><thead><tr>${headers.map(item => `<th scope="col">${item}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }
    function staff() {
      const data = schoolData();
      const classes = grades.map(grade => `<tr><th scope="row">${sectionName(grade)}</th><td>${esc(staffName(data.teachers[grade]))}</td><td>${data.pupils.filter(pupil => pupil.grade === grade).length}</td><td>${button('Assign teacher', `manage-assign-${grade}`)}</td></tr>`);
      const staffRows = data.staff.map(member => {
        const assigned = grades.filter(grade => data.teachers[grade] === member.id).map(sectionName);
        return `<tr><th scope="row">${esc(member.name)}</th><td>${assigned.join(', ') || 'Unassigned'}</td><td>${button('Edit', `manage-staff-${member.id}`)}</td></tr>`;
      });
      return `${title('Classes & staff', 'Review class sections, manage teacher records and assign class teachers.')}
        <div class="stack"><section class="card">${cardHead('Class sections')}${table('Class sections', ['Section', 'Class teacher', 'Pupils', 'Action'], classes)}</section>
        <section class="card">${cardHead('Staff directory', button('Add staff member', 'manage-staff-new', 'primary'))}${table('Staff directory', ['Name', 'Assigned sections', 'Action'], staffRows)}</section></div>`;
    }
    function classFilter() {
      return dropdown('management-grade', [['all', 'All classes'], ...gradeOptions], gradeFilter, 'Filter by class');
    }
    const byGrade = item => gradeFilter === 'all' || gradeFilter === item.grade;
    function people() {
      const matching = schoolData().pupils.filter(byGrade);
      return `${title('Pupils & guardians', 'Maintain enrolment records and match each pupil with their parent or guardian.')}
        <section class="card">${cardHead('Pupil directory', button('Add pupil', 'manage-pupil-new', 'primary'))}
        <div class="management-filters">${classFilter()}</div>
        ${matching.length ? table('Pupil directory', ['Pupil', 'Class', 'Parent or guardian', 'Action'], matching.map(pupil => `<tr><th scope="row">${esc(pupil.name)}</th><td>${sectionName(pupil.grade)}</td><td>${esc(pupil.guardian)}</td><td>${button('Edit', `manage-pupil-${pupil.id}`)}</td></tr>`)) : '<p class="empty">No pupils match this class.</p>'}</section>`;
    }
    function feeStatus(fee) {
      const balance = fee.annual - fee.paid;
      if (balance <= 0) return { label: 'Paid', colour: 'good' };
      if (fee.dueDate < new Date().toISOString().slice(0, 10)) return { label: 'Overdue', colour: 'wait' };
      return { label: 'Due', colour: 'wait' };
    }
    function fees() {
      const data = schoolData();
      const matching = data.pupils.filter(pupil => {
        if (!byGrade(pupil)) return false;
        const balance = data.fees[pupil.id].annual - data.fees[pupil.id].paid;
        return feeStatusFilter === 'all' || (feeStatusFilter === 'due' && balance > 0) || (feeStatusFilter === 'paid' && balance <= 0);
      });
      const outstanding = data.pupils.reduce((total, pupil) => total + Math.max(0, data.fees[pupil.id].annual - data.fees[pupil.id].paid), 0);
      const received = data.pupils.reduce((total, pupil) => total + data.fees[pupil.id].paid, 0);
      const dueFamilies = data.pupils.filter(pupil => data.fees[pupil.id].annual > data.fees[pupil.id].paid).length;
      const latestReminders = data.pupils.flatMap(pupil => data.fees[pupil.id].reminders.map(reminder => ({ ...reminder, pupil })))
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt)).slice(0, 8);
      return `${title('Fees', 'Track student fee balances, record payments and send fee reminders to parents.') }
        <div class="management-stats fee-stats">
          <section class="card stat-card lavender"><h2>Total fees received</h2><div class="stat-number">${currency(received)}</div></section>
          <section class="card stat-card gold"><h2>Outstanding balance</h2><div class="stat-number">${currency(outstanding)}</div></section>
          <section class="card stat-card blue"><h2>Families to follow up</h2><div class="stat-number">${dueFamilies}</div></section>
        </div>
        <section class="card"><div class="card-head"><div><h2>Student fee register</h2><p class="muted small">Annual fees and reminder actions are saved in this browser demo.</p></div></div>
          <div class="management-filters">${classFilter()}<div class="form-row"><label for="fee-status">Payment status</label><select id="fee-status"><option value="all" ${feeStatusFilter === 'all' ? 'selected' : ''}>All statuses</option><option value="due" ${feeStatusFilter === 'due' ? 'selected' : ''}>Balance due</option><option value="paid" ${feeStatusFilter === 'paid' ? 'selected' : ''}>Paid in full</option></select></div></div>
          ${matching.length ? table('Student fee register', ['Student', 'Class', 'Parent / guardian', 'Annual fee', 'Paid', 'Balance', 'Due date', 'Status', 'Reminders', 'Actions'], matching.map(pupil => {
            const fee = data.fees[pupil.id];
            const balance = Math.max(0, fee.annual - fee.paid);
            const status = feeStatus(fee);
            return `<tr><th scope="row">${esc(pupil.name)}</th><td>${sectionName(pupil.grade)}</td><td>${esc(pupil.guardian)}</td><td>${currency(fee.annual)}</td><td>${currency(fee.paid)}</td><td><strong>${currency(balance)}</strong></td><td>${esc(dateText(fee.dueDate))}</td><td>${badge(status.label, status.colour)}</td><td>${fee.reminders.length}</td><td><div class="actions">${balance ? `${button('Record payment', `manage-fee-pay-${pupil.id}`)}${button('Remind parent', `manage-fee-remind-${pupil.id}`)}` : badge('Settled', 'good')}</div></td></tr>`;
          })) : '<p class="empty">No students match these fee filters.</p>'}
        </section>
        <section class="card management-followup">${cardHead('Recent parent reminders')}
          ${latestReminders.length ? latestReminders.map(reminder => `<article class="entry"><h3>${esc(reminder.pupil.name)} · ${esc(reminder.pupil.guardian)}</h3><p>Balance at reminder: <strong>${currency(reminder.amount)}</strong></p><p class="small muted">Recorded ${esc(new Date(reminder.sentAt).toLocaleString('en-IN'))} · Visible in the linked parent view</p></article>`).join('') : '<p class="empty">No fee reminders have been recorded yet.</p>'}
          <p class="small muted">Reminders are simulated in this prototype. No message is sent outside Classio.</p>
        </section>`;
    }
    function studentFees(pupil) {
      const data = schoolData();
      const fee = data.fees[pupil.id];
      const balance = Math.max(0, fee.annual - fee.paid);
      const status = feeStatus(fee);
      const payments = [...fee.payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
      const reminders = [...fee.reminders].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
      return `<header class="page-head"><p class="eyebrow">Student view · Class ${esc(pupil.grade)}</p><h1>Fees</h1><p class="page-detail">Review ${esc(pupil.name)}’s school fee balance and payment updates.</p></header>
        <div class="grid">
          <section class="card"><div class="card-head"><h2>Fee summary</h2>${badge(status.label, status.colour)}</div>
            <dl class="fee-summary"><div><dt>Annual fee</dt><dd>${currency(fee.annual)}</dd></div><div><dt>Paid to date</dt><dd>${currency(fee.paid)}</dd></div><div><dt>Balance due</dt><dd><strong>${currency(balance)}</strong></dd></div><div><dt>Payment due date</dt><dd>${esc(dateText(fee.dueDate))}</dd></div></dl>
            <p class="small muted">For payment arrangements, please contact the school office.</p>
          </section>
          <div class="stack">
            <section class="card">${cardHead('Payment history')}${payments.length ? payments.map(payment => `<article class="entry"><strong>${currency(payment.amount)}</strong><p class="small muted">Recorded ${esc(new Date(payment.paidAt).toLocaleString('en-IN'))}</p></article>`).join('') : '<p class="empty">No payments have been recorded yet.</p>'}</section>
            <section class="card">${cardHead('School fee reminders')}${reminders.length ? reminders.map(reminder => `<article class="entry"><p><strong>Balance reminder · ${currency(reminder.amount)}</strong></p><p class="small muted">Received in this portal ${esc(new Date(reminder.sentAt).toLocaleString('en-IN'))}</p></article>`).join('') : '<p class="empty">There are no fee reminders for this student.</p>'}</section>
          </div>
        </div>`;
    }
    function attendance() {
      const data = schoolData();
      const marks = data.attendance[registerDate] || {};
      const matching = data.pupils.filter(byGrade);
      const history = (data.attendanceAudit || []).filter(entry => entry.date === registerDate && matching.some(pupil => pupil.id === entry.pupilId));
      const reports = getState().absences.filter(report => report.date === registerDate && matching.some(child => child.id === report.pupilId));
      return `${title('Attendance', 'Review the daily register and track absence reports submitted by families.')}
        <section class="card"><div class="management-filters">${classFilter()}<div class="form-row"><label for="register-date">Register date</label><input type="date" id="register-date" value="${registerDate}" required></div></div>
        <div class="attendance-summary">${SchoolDay.attendanceSummary(matching.map(pupil => marks[pupil.id]))}</div>
        ${matching.length ? table('Attendance register', ['Pupil', 'Class', 'Register status'], matching.map(pupil => `<tr><th scope="row">${esc(pupil.name)}</th><td>${sectionName(pupil.grade)}</td><td>${SchoolDay.attendanceButtons(pupil, marks[pupil.id], 'manage-mark', esc)}</td></tr>`)) : '<p class="empty">No pupils match this class.</p>'}</section>
        <section class="card management-followup">${cardHead('Parent absence reports')}
          ${reports.length ? table('Parent absence reports', ['Pupil', 'Date', 'Acknowledgement'], reports.map(report => `<tr><th scope="row">${esc(matching.find(pupil => pupil.id === report.pupilId).name)}</th><td>${esc(dateText(report.date))}</td><td>${badge(report.ack ? 'Acknowledged' : 'Awaiting teacher', report.ack ? 'good' : 'wait')}</td></tr>`)) : '<p class="empty">No reports for this date and class selection.</p>'}
          <p class="muted small">Detailed absence notes are available in the teacher view.</p>
        </section><section class="card management-followup"><h2>Register change history</h2>
        ${history.length ? history.map(entry => `<article class="entry"><strong>${esc(matching.find(pupil => pupil.id === entry.pupilId).name)}</strong><p>${esc(SchoolDay.statusLabel(entry.previous))} to ${esc(SchoolDay.statusLabel(entry.status))} · ${esc(entry.actor)} · ${esc(new Date(entry.time).toLocaleString('en-IN'))}</p></article>`).join('') : '<p class="empty">No register changes for this selection.</p>'}</section>`;
    }
    function learning() {
      const data = schoolData();
      const sections = todayRecaps().filter(byGrade);
      return `${title('Learning oversight', 'Check which classes have shared what they taught. Request a follow-up on a missing recap.')}
        <section class="card">${cardHead('Lesson recap status', badge('Wed, 25 Nov'))}<div class="management-filters">${classFilter()}</div>
        ${table('Lesson recap status', ['Class', 'Lesson', 'Class teacher', 'Status', 'Follow-up'], sections.map(item => `<tr><th scope="row">${sectionName(item.grade)}</th><td>${item.lesson}</td><td>${esc(staffName(data.teachers[item.grade]))}</td><td>${badge(item.status, item.status === 'Published' ? 'good' : 'wait')}</td><td>${item.status === 'Published' ? button('View recap', `manage-view-${item.grade}`) : data.requested[item.grade] ? badge('Requested') : button('Request recap', `manage-request-${item.grade}`)}</td></tr>`))}</section>`;
    }
    function noticesFor(grade) {
      return schoolData().notices.filter(notice => notice.grade === 'all' || notice.grade === grade);
    }
    function dataNoticeReads(notice) {
      if (!notice.id) return 0;
      return Object.keys(getState().classio.read).filter(key => key.endsWith(`:${notice.id}`)).length;
    }
    function noticeList(notices, showAudience = false) {
      return notices.length ? notices.map(notice => `<article class="entry"><h3>${esc(notice.title)}</h3>${showAudience ? `<p class="small muted">${notice.grade === 'all' ? 'All classes' : sectionName(notice.grade)}</p>` : ''}<p class="posted-body">${esc(notice.body)}</p>${showAudience ? `<p class="small muted">${dataNoticeReads(notice)} read receipt(s)</p>` : ''}</article>`).join('') : '<p class="empty">No school notices have been posted yet.</p>';
    }
    function communications() {
      const { messages } = getState();
      const incoming = messages.filter(item => item.from === 'parent').length;
      const replyCount = messages.length - incoming;
      return `${title('Communications', 'Send school notices and review communication activity.')}
        <div class="grid"><section class="card">${cardHead('School notices', button('Post a notice', 'manage-notice-new', 'primary'))}${noticeList(schoolData().notices, true)}</section>
        <section class="card">${cardHead('Family conversations')}<p><strong>${incoming}</strong> from parent · <strong>${replyCount}</strong> from teachers</p><p class="muted">The school overview shows conversation activity. The teacher and linked parent can open their messages.</p></section></div>`;
    }
    const pages = { today: dashboard, classes: staff, people, fees, attendance, learning, communications };
    function modal(title, content) {
      dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>${content}`;
      dialog.showModal();
    }
    function field(id, label, value = '') {
      return `<div class="form-row"><label for="${id}">${label}</label><input id="${id}" name="${id}" maxlength="90" value="${esc(value)}" required></div>`;
    }
    function form(id, content, label, recordId = '') {
      return `<form data-management-form="${id}" data-record-id="${esc(recordId)}">${content}<button type="submit" class="btn primary">${label}</button></form>`;
    }
    function action(key) {
      if (key.startsWith('manage-mark:')) {
        const selection = SchoolDay.attendanceSelection(key);
        if (!selection) return;
        const data = schoolData();
        const pupil = data.pupils.find(item => item.id === selection.id && byGrade(item));
        if (!pupil || !SchoolDay.markRegister(data, registerDate, pupil.id, selection.status, 'School management')) return;
        complete(`${pupil.name} · ${dateText(registerDate)} · ${SchoolDay.statusLabel(selection.status)}.`);
        document.querySelector(`[data-action="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (key.startsWith('manage-view-')) {
        const grade = key.slice('manage-view-'.length);
        const entry = todayRecaps().find(item => item.grade === grade && item.status === 'Published');
        if (entry) modal(`Published recap · ${sectionName(grade)}`, `<h3>${esc(entry.lesson)}</h3><p class="posted-body">${esc(entry.recap)}</p>${button('Close', 'close-dialog')}`);
        return;
      }
      if (key.startsWith('manage-assign-')) {
        const grade = key.slice('manage-assign-'.length);
        const data = schoolData();
        return modal(`Assign teacher · ${sectionName(grade)}`, form('assign', dropdown('staff-id', [['', 'Unassigned'], ...data.staff.map(member => [member.id, member.name])], data.teachers[grade], 'Class teacher'), 'Save assignment', grade));
      }
      if (key.startsWith('manage-staff-')) {
        const id = key.slice('manage-staff-'.length);
        const member = schoolData().staff.find(item => item.id === id);
        return modal(member ? 'Edit staff member' : 'Add staff member', form('staff', field('staff-name', 'Full name', member?.name), 'Save staff record', id));
      }
      if (key.startsWith('manage-pupil-')) {
        const id = key.slice('manage-pupil-'.length);
        const pupil = schoolData().pupils.find(item => item.id === id);
        const select = id === 'anaya' ? '<p class="small muted">Class 4A is the section linked to the demo student and teacher.</p>' : dropdown('pupil-grade', gradeOptions, pupil?.grade || (gradeFilter !== 'all' ? gradeFilter : '1A'), 'Class section');
        return modal(pupil ? 'Edit pupil' : 'Add pupil', form('pupil', field('pupil-name', 'Pupil name', pupil?.name) + select + field('guardian-name', 'Parent or guardian name', pupil?.guardian), 'Save pupil record', id));
      }
      if (key.startsWith('manage-fee-pay-')) {
        const id = key.slice('manage-fee-pay-'.length);
        const pupil = schoolData().pupils.find(item => item.id === id);
        const fee = schoolData().fees[id];
        if (!pupil || !fee || fee.annual <= fee.paid) return;
        const balance = fee.annual - fee.paid;
        return modal(`Record payment · ${esc(pupil.name)}`, `${form('fee-payment', `<p class="muted">Outstanding balance: <strong>${currency(balance)}</strong></p><div class="form-row"><label for="payment-amount">Payment amount (INR)</label><input type="number" id="payment-amount" name="payment-amount" min="1" max="${balance}" step="1" required></div>`, 'Save payment', id)}`);
      }
      if (key.startsWith('manage-fee-remind-')) {
        const id = key.slice('manage-fee-remind-'.length);
        const pupil = schoolData().pupils.find(item => item.id === id);
        const fee = schoolData().fees[id];
        if (!pupil || !fee) return;
        const balance = fee.annual - fee.paid;
        if (balance <= 0) return;
        fee.reminders.unshift({ id: crypto.randomUUID(), amount: balance, sentAt: new Date().toISOString() });
        return complete(`Fee reminder recorded for ${pupil.guardian} in the parent view. No external message was sent.`);
      }
      if (key === 'manage-notice-new') {
        return modal('Post a school notice', form('notice', dropdown('notice-grade', [['all', 'All classes'], ...gradeOptions], 'all', 'Audience') + field('notice-title', 'Title') + '<div class="form-row"><label for="notice-body">Notice</label><textarea id="notice-body" name="notice-body" maxlength="800" required></textarea></div>', 'Publish notice'));
      }
      if (key.startsWith('manage-request-')) {
        const grade = key.slice('manage-request-'.length);
        if (!grades.includes(grade) || todayRecaps().find(item => item.grade === grade).status === 'Published') return;
        schoolData().requested[grade] = true;
        complete(`Recap requested for ${sectionName(grade)}.`);
      }
    }
    function change(target) {
      if (target.id === 'management-grade') {
        gradeFilter = target.value;
        render();
        return document.querySelector('#management-grade').focus();
      }
      if (target.id === 'fee-status') {
        feeStatusFilter = target.value;
        render();
        return document.querySelector('#fee-status').focus();
      }
      if (target.id === 'register-date' && target.value) {
        registerDate = target.value;
        render();
        return document.querySelector('#register-date').focus();
      }
    }
    function submit(target) {
      const { managementForm, recordId } = target.dataset;
      const values = new FormData(target);
      const value = key => String(values.get(key) || '').trim();
      const data = schoolData();
      const options = { close: true };
      if (managementForm === 'assign') {
        data.teachers[recordId] = value('staff-id');
        return complete(`Class teacher updated for ${sectionName(recordId)}.`, options);
      }
      if (managementForm === 'staff') {
        const name = value('staff-name');
        if (!name) return announce('Enter the staff member’s name.');
        const member = data.staff.find(item => item.id === recordId);
        if (member) member.name = name;
        else data.staff.push({ id: crypto.randomUUID(), name });
        return complete(`Staff record saved for ${name}.`, options);
      }
      if (managementForm === 'pupil') {
        const name = value('pupil-name');
        const guardian = value('guardian-name');
        if (!name || !guardian) return announce('Enter both the pupil and guardian names.');
        const pupil = { name, guardian, grade: recordId === 'anaya' ? '4A' : value('pupil-grade') };
        const current = data.pupils.find(item => item.id === recordId);
        if (current) Object.assign(current, pupil);
        else data.pupils.push({ id: crypto.randomUUID(), ...pupil });
        return complete(`Pupil record saved for ${name}.`, options);
      }
      if (managementForm === 'fee-payment') {
        const pupil = data.pupils.find(item => item.id === recordId);
        const fee = data.fees[recordId];
        const amount = Number(value('payment-amount'));
        const balance = fee ? fee.annual - fee.paid : 0;
        if (!pupil || !fee || !Number.isInteger(amount) || amount < 1 || amount > balance) return announce('Enter a whole-number payment within the outstanding balance.');
        fee.paid += amount;
        fee.payments.unshift({ amount, paidAt: new Date().toISOString() });
        return complete(`Recorded ${currency(amount)} payment for ${pupil.name}.`, options);
      }
      if (managementForm === 'notice') {
        const notice = { id: crypto.randomUUID(), grade: value('notice-grade'), title: value('notice-title'), body: value('notice-body') };
        if (!notice.title || !notice.body) return announce('Enter a title and notice before publishing.');
        data.notices.unshift(notice);
        return complete(`Notice published for ${notice.grade === 'all' ? 'all classes' : sectionName(notice.grade)}.`, options);
      }
    }
    const reset = () => { gradeFilter = 'all'; feeStatusFilter = 'all'; registerDate = demoDate; };
    return { pages, action, change, submit, log, noticeList, noticesFor, studentFees, reset, staffName };
  }
  return { navigation, initial, create, removeSeededCurrentMarks };
})();

export { SchoolManagement };
