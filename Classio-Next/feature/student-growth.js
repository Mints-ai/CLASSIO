import { GrowthImport } from "./growth-import";
import { MaterialFiles } from "./material-files";
const StudentGrowth = (() => {
  const day = '2026-11-25';
  const exampleCsv = 'pupil_id,title,description,date,subject,score\nanaya,Reading check,Read a short passage independently.,2026-11-25,English,84';
  const types = {
    academic: ['Academic report', 'Assessment results and marks', '▤'],
    observation: ['Teacher observation', 'Classroom observations', '◉'],
    goal: ['Learning goal', 'Targets and progress', '◎'],
    support: ['Support record', 'Actions and follow-up', '◇'],
    attendance: ['Attendance record', 'Attendance and punctuality', '◷'],
    achievement: ['Achievement', 'Awards and activities', '✦'],
    portfolio: ['Portfolio item', 'Student work, projects and certificates', '▧'],
  };
  const categories = ['Academic progress', 'Social', 'Behaviour and engagement', 'Emotional wellbeing', 'Skills and talents'];
  const progress = ['Improving', 'Steady', 'Needs support'];
  const statuses = ['Open', 'In progress', 'Monitoring', 'Resolved'];
  const tabs = [['overview', 'Overview'], ['performance', 'Growth & performance'], ['support', 'Strengths & support'], ['goals', 'Learning goals'], ['portfolio', 'Portfolio'], ['history', 'Reports & history']];
  const scores = [
    ['maths-1','2026-04-17','Maths',62], ['maths-2','2026-08-19','Maths',69], ['maths-3','2026-10-09','Maths',73], ['maths-4',day,'Maths',78],
    ['english-1','2026-07-10','English',74], ['english-2','2026-10-15','English',82], ['english-3',day,'English',86],
    ['evs-1','2026-09-09','EVS',79], ['evs-2',day,'EVS',82],
  ];
  function initial() {
    return { uploads: [], records: [
      ...scores.map(([id,date,subject,score]) => ({ id,date,subject,score, pupil:'anaya', type:'academic', title:subject + ' assessment', category:categories[0], description:'Class assessment result.', visibility:'shared', author:'Meera Joseph' })),
      { id:'growth-reading', pupil:'anaya', type:'observation', date:day, title:'Reading with more confidence', description:'Anaya reads longer passages aloud with fewer pauses.', next:'Read together for ten minutes each day.', category:categories[0], progress:'Improving', visibility:'shared', author:'Meera Joseph' },
      { id:'growth-support', pupil:'anaya', type:'support', date:day, follow:'2026-12-03', title:'Comparing fractions', description:'Anaya compared fractions correctly with pictures and asked for help when the denominators differed.', next:'Use fraction strips in a short weekly practice session.', category:categories[0], progress:'Needs support', priority:'Medium', owner:'m4', caseStatus:'In progress', communication:'Discuss at the next parent check-in.', visibility:'draft', author:'Meera Joseph' },
      { id:'growth-goal', pupil:'anaya', type:'goal', date:day, follow:'2026-12-09', title:'Explain a fraction comparison', description:'Compare two picture fractions and explain which is larger.', next:'Practise with halves and quarters.', category:categories[0], completion:50, visibility:'shared', author:'Meera Joseph' },
      { id:'growth-achievement', pupil:'anaya', type:'achievement', date:day, title:'Creative teamwork', description:'Anaya helped her group build a model of the water cycle.', category:'Skills and talents', progress:'Improving', visibility:'shared', author:'Meera Joseph' },
    ] };
  }

  function create({state,pupil,author,staffName,teacherGrades,esc,dateText,button,dialog,save,render,announce,log,files}) {
    let selected = '', tab = 'overview', studentTab = 'overview', months = 3, importDraft, teacherDetails = false, teacherTab = 'performance';
    let teacherPupil = '', teacherGrade = teacherGrades[0], pupilSearch = '';
    const data = () => state().growth;
    const school = () => state().management;
    const accessible = role => role === 'student' ? [pupil()] : school().pupils.filter(item => role === 'management' || teacherGrades.includes(item.grade));
    const active = role => {
      const available = accessible(role);
      if (role === 'teacher') return available.find(item => item.id === teacherPupil);
      return available.find(item => item.id === selected) || available.find(item => item.id === pupil().id) || available[0];
    };
    const badge = (label, style = '') => `<span class="badge ${style}">${esc(label)}</span>`;
    const title = (heading, copy, extra = '') => `<header class="page-head growth-heading"><div><p class="eyebrow">Classio · Student growth</p><h1>${heading}</h1><p class="page-detail">${copy}</p></div>${extra}</header>`;
    const field = (name, label, markup) => `<div class="form-row"><label for="growth-${name}">${label}</label>${markup}</div>`;
    const input = (name, label, value = '', attrs = '') => field(name, label, `<input id="growth-${name}" name="${name}" value="${esc(value)}" ${attrs}>`);
    const area = (name, label, value = '', attrs = '') => field(name, label, `<textarea id="growth-${name}" name="${name}" maxlength="2400" ${attrs}>${esc(value)}</textarea>`);
    const option = ([value,label], picked) => `<option value="${esc(value)}" ${value === picked ? 'selected' : ''}>${esc(label)}</option>`;
    const select = (name, label, choices, picked, attrs = '') => field(name, label, `<select id="growth-${name}" name="${name}" ${attrs}>${choices.map(choice => option(choice,picked)).join('')}</select>`);
    const pairs = values => values.map(value => [value,value]);
    const selectPupil = (role, id, name = 'pupil') => select(name,'Pupil',accessible(role).map(item => [item.id,`${item.name} · Class ${item.grade}`]),id);
    const group = (...fields) => `<div class="growth-form-grid">${fields.join('')}</div>`;
    const empty = text => `<p class="empty">${text}</p>`;
    const byDate = rows => rows.slice().reverse().sort((a,b) => b.date.localeCompare(a.date));
    const recordForm = (mode, content, key = '') => `<form data-growth-form="${mode}" data-key="${esc(key)}">${content}</form>`;
    const submitButton = (label, value, style = 'primary', attrs = '') => `<button class="btn ${style}" type="submit" name="intent" value="${value}" ${attrs}>${label}</button>`;
    const formatDate = value => value ? esc(dateText(value)) : '';
    const canWrite = role => role === 'teacher';
    const allowedRecord = (role, id) => data().records.find(record => record.id === id && accessible(role).some(item => item.id === record.pupil));
    function modal(heading, content, drawer = false) {
      dialog.classList.toggle('growth-drawer', drawer);
      dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${heading}</h2>${button('Close','close-dialog')}</div>${content}`;
      if (!dialog.open) dialog.showModal();
      else dialog.querySelector('.dialog-top button').focus();
    }
    dialog.addEventListener('close', () => {
      dialog.classList.remove('growth-drawer');
      importDraft = undefined;
    });

    function teacherPupilList() {
      const query = pupilSearch.trim().toLocaleLowerCase();
      const records = accessible('teacher').filter(item =>
        item.grade === teacherGrade && item.name.toLocaleLowerCase().includes(query));
      const counts = new Map();
      for (const record of data().records) {
        if (record.visibility === 'draft') counts.set(record.pupil, (counts.get(record.pupil) || 0) + 1);
      }
      if (!records.length) return empty(query ? 'No pupils match your search.' : 'No pupils are listed for this class.');
      return `<ul class="teacher-pupil-list">${records.map(child => {
        const count = counts.get(child.id) || 0;
        return `<li><button type="button" data-action="sg-pupil:${esc(child.id)}">
          <span class="teacher-pupil-avatar" aria-hidden="true">${esc(child.name.trim().split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase())}</span>
          <span class="teacher-pupil-name"><strong>${esc(child.name)}</strong>${count ? `<small>${count} ${count === 1 ? 'draft' : 'drafts'} to review</small>` : ''}</span>
          <span class="teacher-pupil-open">Open record</span></button></li>`;
      }).join('')}</ul>`;
    }
    function teacherDirectory() {
      return title('Student growth', 'Choose a pupil to see their progress or add an update.') + `
        <section class="card teacher-pupil-directory">
          <div class="growth-form-grid">
            ${select('class','Class',teacherGrades.map(grade => [grade,`Class ${grade}`]),teacherGrade)}
            ${input('pupil-search','Search pupils',pupilSearch,'type="search" autocomplete="off" placeholder="Search by name"')}
          </div>
          <h2 id="teacher-pupil-list-heading">Pupils in Class ${esc(teacherGrade)}</h2>
          <div id="teacher-pupil-results">${teacherPupilList()}</div>
        </section>`;
    }
    function openDirectory() {
      teacherPupil = '';
      teacherDetails = false;
      teacherTab = 'performance';
    }
    function teacherDashboard(child, rows, content) {
      const drafts = rows.filter(record => record.visibility === 'draft');
      const recent = rows.filter(record => record.visibility !== 'draft').slice(0, 3);
      const reviewList = records => records.map(record => `<article class="growth-row"><div>
        <strong>${esc(record.title || 'Untitled draft')}</strong>
        <small>${types[record.type][0]}${record.visibility === 'draft' ? '' : ' · ' + formatDate(record.date)}</small></div>
        ${record.legacy ? '' : button(record.visibility === 'draft' ? 'Review' : 'Open','sg-edit:' + record.id)}</article>`).join('');
      return title('Student growth', 'Review and update this pupil’s record.') + `
        <div class="teacher-pupil-back">${button('Back to pupils','sg-pupils','secondary')}</div>
        <section class="card teacher-growth-workspace" data-growth-drop>
          <div class="growth-profile"><div><h2 id="teacher-growth-pupil-name" tabindex="-1">${esc(child.name)}</h2><p class="muted">Class ${esc(child.grade)} · Pupil ID ${esc(child.id)}</p></div></div>
          <div class="teacher-growth-actions">
            ${button('Add observation','sg-new:observation','primary')}
            ${button('Upload file','sg-upload','secondary')}
            ${button('Add another record','sg-record-options','link')}
          </div>
        </section>
        <section class="card teacher-growth-list"><h2>Drafts${drafts.length ? ' (' + drafts.length + ')' : ''}</h2>
          ${drafts.length ? reviewList(drafts) : empty('No drafts for this pupil.')}</section>
        <section class="card teacher-growth-list"><h2>Recent updates</h2>
          ${recent.length ? reviewList(recent) : empty('No updates for this pupil yet.')}</section>
        <div class="teacher-growth-details"><button class="btn secondary" type="button" data-action="sg-details" aria-expanded="${teacherDetails}" aria-controls="teacher-growth-details">${teacherDetails ? 'Hide progress and reports' : 'View progress and reports'}</button>
          <div id="teacher-growth-details" ${teacherDetails ? '' : 'hidden'}>
          ${teacherDetails ? `<nav class="growth-tabs" aria-label="Progress and reports">${tabs.filter(([key]) => key !== 'overview').map(([key,label]) =>
            `<button type="button" class="btn secondary" aria-current="${teacherTab === key ? 'page' : 'false'}" data-action="sg-tab:${key}">${esc(label)}</button>`).join('')}</nav>
            ${content[teacherTab]()}` : ''}</div></div>`;
    }

    function recordCard(record, role) {
      const privateView = role !== 'student';
      const support = record.type === 'support';
      const score = !privateView && Number.isFinite(record.score);
      const metric = score ? record.score : record.type === 'goal' ? record.completion : undefined;
      const parentRing = !privateView && Number.isFinite(metric) ? familyRing(metric, metric + '%', 'primary') : '';
      const article = record.type === 'goal' && record.completion !== undefined
        ? `<label class="growth-meter">Progress · ${record.completion}%<progress value="${record.completion}" max="100"></progress></label>` : '';
      return `<article class="card growth-record"><header><div><p class="eyebrow">${types[record.type][0]} · ${esc(record.category)}</p><h3>${esc(record.title || 'Untitled draft')}</h3></div>
        ${privateView ? badge(record.visibility === 'shared' ? 'Shared with family' : record.visibility === 'staff' ? 'Staff only' : 'Draft',record.visibility === 'shared' ? 'good' : 'wait') : ''}</header>
        <p class="muted growth-meta">${formatDate(record.date)}${record.author ? ' · ' + esc(record.author) : ''}</p>
        <div class="${parentRing ? 'sample-growth-detail' : ''}"><p class="posted-body">${esc(support && !privateView ? record.shareNote : record.description)}</p>${parentRing}</div>
        ${record.score !== undefined ? `<p><strong>${esc(record.subject)} · ${record.score}%</strong></p>` : ''}
        ${article}
        ${record.progress && (!support || privateView) ? badge(record.progress, record.progress === 'Improving' ? 'good' : record.progress === 'Needs support' ? 'wait' : '') : ''}
        ${support && record.caseStatus ? badge(record.caseStatus, record.caseStatus === 'Resolved' ? 'good' : 'wait') : ''}
        ${record.next && (!support || privateView) ? `<p class="growth-next"><strong>${support ? 'Action' : 'Next step'}</strong> ${esc(record.next)}</p>` : ''}
        ${record.follow ? `<p class="growth-meta"><strong>${support ? 'Follow-up' : 'Target date'}</strong> ${formatDate(record.follow)}</p>` : ''}
        ${support && privateView ? `<p class="growth-meta">${record.priority ? esc(record.priority) + ' priority' : ''}${record.owner ? ' · ' + esc(staffName(record.owner)) : ''}</p>${record.communication ? `<p class="growth-meta"><strong>Parent communication</strong> ${esc(record.communication)}</p>` : ''}` : ''}
        <div class="actions">${canWrite(role) && !record.legacy ? button(record.visibility === 'draft' ? 'Review record' : 'Edit record','sg-edit:' + record.id) : ''}
        ${record.file && (!support || privateView) ? button('Download attachment','sg-file:' + record.id) : ''}</div></article>`;
    }
    const cards = (records,role) => records.length ? `<div class="growth-records">${records.map(record => recordCard(record,role)).join('')}</div>` : `<section class="card">${empty('No records in this view yet.')}</section>`;
    function metrics(rows, child, role) {
      const latest = [...new Map(byDate(rows.filter(r => r.visibility !== 'draft' && r.type === 'academic' && r.score !== undefined)).reverse().map(r => [r.subject,r])).values()];
      const mark = latest.length ? Math.round(latest.reduce((sum,r) => sum + r.score,0)/latest.length) + '%' : '—';
      const register = Object.values(school().attendance).map(entries => entries[child.id]).filter(Boolean);
      const attendance = register.length ? Math.round(100 * register.filter(status => ['Present','Late'].includes(status)).length / register.length) + '%' : '—';
      const engagement = byDate(rows.filter(r => r.visibility !== 'draft' && r.category === categories[2] && r.progress))[0]?.progress || '—';
      const supportCount = rows.filter(r => r.type === 'support' && r.caseStatus !== 'Resolved').length;
      return `<div class="growth-metrics">${[['Academic progress',mark,'Latest mark per subject'],['Attendance',attendance,register.length ? 'Marked school days' : 'Register data pending'],['Engagement',engagement,'Latest engagement observation'],['Support',supportCount,role === 'student' ? 'Shared active updates' : 'Active support cases']].map(([label,value,help]) =>
        `<section class="card"><h2>${label}</h2><strong>${esc(value)}</strong><small>${help}</small></section>`).join('')}</div>`;
    }
    function familyRing(value, label, tone) {
      return `<div class="sample-growth-ring sample-growth-${tone}" style="--sample-progress:${value ?? 0}%"><strong>${esc(label)}</strong></div>`;
    }
    function familyOverview(rows, child) {
      const scores = rows.filter(record => record.type === 'academic' && Number.isFinite(record.score));
      const marks = [...new Map(scores.slice().reverse().map(record => [record.subject, record.score])).values()];
      const average = marks.length ? Math.round(marks.reduce((sum, score) => sum + score, 0) / marks.length) : null;
      const register = Object.values(school().attendance).map(entries => entries[child.id]).filter(Boolean);
      const attended = register.filter(status => status === 'Present' || status === 'Late').length;
      const attendance = register.length ? Math.round(100 * attended / register.length) : null;
      const engagement = rows.find(record => record.category === categories[2] && record.progress);
      const support = rows.filter(record => record.type === 'support' && record.caseStatus !== 'Resolved').length;
      const percentage = value => value === null ? '—' : value + '%';
      const metric = (heading, value, label, detail, tone, action = '') => `<section class="card sample-growth-stat">
        ${familyRing(value, label, tone)}<div><h2>${heading}</h2><p>${esc(detail)}</p>${action}</div></section>`;
      return `<div class="sample-growth-stats">
        ${metric('Academic progress', average, percentage(average), marks.length ? 'Average of latest subject marks' : 'No marks shared yet', 'primary', button('See subject progress', 'sg-tab:performance', 'link'))}
        ${metric('Attendance', attendance, percentage(attendance), register.length ? `${attended} of ${register.length} marked days attended` : 'No days marked yet', 'good', button('See attendance', 'attendance', 'link'))}
        ${metric('Engagement', null, '—', engagement?.progress || 'No engagement observation shared yet', 'quiet')}
        ${metric('Support', null, support, support === 1 ? 'Active shared update' : 'Active shared updates', 'quiet')}
        </div><h2 class="sample-growth-section-title">Recent updates</h2>
        ${rows.length ? `<div class="growth-records sample-growth-updates">${rows.slice(0, 4).map(record => recordCard(record, 'student')).join('')}</div>` : cards([], 'student')}`;
    }

    function performance(rows) {
      const assessments = byDate(rows.filter(record => record.type === 'academic' && record.score !== undefined));
      const latestDate = assessments[0]?.date > day ? assessments[0].date : day;
      const cutoff = new Date(latestDate + 'T00:00:00Z');
      cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
      const filtered = assessments.filter(record => record.date >= cutoff.toISOString().slice(0,10));
      const subjects = [...new Set(filtered.map(record => record.subject))];
      return `<section class="card"><div class="card-head growth-heading"><div><h2>Subject performance</h2><p class="muted">Assessment results through ${formatDate(latestDate)}.</p></div>
        <div class="growth-period" aria-label="Performance period">${[[3,'3 months'],[6,'6 months'],[12,'1 year']].map(([n,label]) => `<button type="button" class="btn secondary" aria-pressed="${n === months}" data-action="sg-period:${n}">${label}</button>`).join('')}</div></div>
        ${subjects.length ? subjects.map(subject => {
          const marks = filtered.filter(record => record.subject === subject);
          const change = marks.length > 1 ? marks[0].score - marks[1].score : null;
          return `<section class="growth-subject"><div class="card-head"><h3>${esc(subject)}</h3>${change === null ? '' : badge(`${change > 0 ? '+' : ''}${change} pts since previous`,change > 0 ? 'good' : change < 0 ? 'wait' : '')}</div>
            ${marks.length > 1 ? `<p class="growth-comparison"><span>Previous <strong>${marks[1].score}%</strong></span><span aria-hidden="true">→</span><span>Latest <strong>${marks[0].score}%</strong></span></p>` : ''}
            ${marks.slice().reverse().map(mark => `<div class="growth-mark"><span>${formatDate(mark.date)}</span><progress value="${mark.score}" max="100" aria-label="${esc(subject)} · ${formatDate(mark.date)}"></progress><strong>${mark.score}%</strong></div>`).join('')}
            ${marks[0].description ? `<p class="muted">${esc(marks[0].description)}</p>` : ''}</section>`;
        }).join('') : empty('No assessment results in this period.')}</section>`;
    }

    function dashboard(role) {
      const child = active(role);
      if (role === 'teacher' && !child) return teacherDirectory();
      if (!child) return title('Student growth','Review student progress.') + empty('No pupils are available.');
      const legacy = state().classio.grow.map(item => ({...item, type:'observation', description:item.body, category:categories[0], date:day, visibility:item.shared ? 'shared' : 'staff', legacy:true}));
      const rows = byDate([...data().records,...legacy].filter(record => record.pupil === child.id && (role !== 'student' || record.visibility === 'shared')));
      const trendRows = rows.filter(record => record.visibility !== 'draft');
      const caseRows = rows.filter(record => record.type === 'support');
      const strengths = rows.filter(record => record.type === 'achievement' || record.type === 'observation' && record.progress === 'Improving');
      const needs = rows.filter(record => record.type === 'observation' && record.progress === 'Needs support');
      const content = {
        overview: () => role === 'student' ? familyOverview(rows,child) : metrics(rows,child,role) + `<h2 class="growth-section-title">Recent updates</h2>` + cards(rows.slice(0,4),role),
        performance: () => performance(trendRows),
        support: () => `<h2 class="growth-section-title">Strengths</h2>${cards(strengths,role)}<h2 class="growth-section-title">Areas for support</h2>${cards(needs,role)}<h2 class="growth-section-title">Support & follow-up</h2>${cards(caseRows,role)}`,
        goals: () => cards(rows.filter(record => record.type === 'goal'),role),
        portfolio: () => cards(rows.filter(record => ['achievement','portfolio'].includes(record.type)),role),
        history: () => `<div class="growth-export">${button('Download progress report','sg-report')}</div>` + cards(rows,role),
      };
      if (role === 'teacher') return teacherDashboard(child, rows, content);
      const activeTab = role === 'student' ? studentTab : tab;
      const markup = title(role === 'student' ? esc(child.name.split(' ')[0]) + '’s Progress' : 'Student growth', role === 'student' ? 'View subject progress, attendance and feedback shared by teachers.' : 'Review academic progress, strengths and follow-up for each pupil.')
        + `<section class="card growth-profile"><div><h2>${esc(child.name)}</h2><p class="muted">Class ${esc(child.grade)}${role === 'teacher' ? ' · Pupil ID ' + esc(child.id) : ''}</p></div>${role !== 'student' ? selectPupil(role,child.id,'profile') : ''}</section>
        <nav class="growth-tabs" aria-label="Student growth sections">${tabs.map(([key,label]) => `<button type="button" class="btn secondary" aria-current="${activeTab === key ? 'page' : 'false'}" data-action="sg-tab:${key}">${esc(label)}</button>`).join('')}</nav>
        ${canWrite(role) && ['goals','portfolio','support'].includes(tab) ? `<div class="growth-export">${button({goals:'Add learning goal',portfolio:'Add portfolio item',support:'Add support record'}[tab],'sg-new:' + {goals:'goal',portfolio:'portfolio',support:'support'}[tab])}</div>` : ''}
        ${content[activeTab]()}`;
      return role === 'student' ? `<div class="parent-growth-page">${markup}</div>` : markup;
    }

    function editor(role, type, record = {}, upload) {
      const [label] = types[type];
      const isSupport = type === 'support';
      const isGoal = type === 'goal';
      const pupilId = record.pupil || active(role)?.id;
      const currentProgress = record.progress || 'Steady';
      const category = type === 'attendance' || record.category === 'Attendance'
        ? '<input type="hidden" name="category" value="Attendance">'
        : select('category','Category',pairs(categories),record.category || categories[0]);
      const dateAndProgress = group(input('date','Date',record.date || day,'type="date" required'),`<fieldset class="growth-progress"><legend>Progress</legend><div>${progress.map(value =>
          `<label><input type="radio" name="progress" value="${value}" ${currentProgress === value ? 'checked' : ''}><span>${value}</span></label>`).join('')}</div></fieldset>`);
      const nextStep = input('next',isSupport ? 'Action taken / support plan' : 'Next step',record.next,'maxlength="300"');
      const description = input('title',type === 'observation' ? 'Observation title' : 'Title',record.title,'maxlength="120" required')
        + area('description','Description',record.description,'required');
      const content = (type === 'observation' ? selectPupil(role,pupilId) + description + nextStep
        + `<details class="teacher-growth-more"><summary>Category, date and progress</summary>${category}${dateAndProgress}</details>`
        : group(selectPupil(role,pupilId),category) + description + dateAndProgress + nextStep)
        + (type === 'academic' ? group(input('subject','Subject',record.subject,'maxlength="45" required'),input('score','Mark (%)',record.score,'type="number" min="0" max="100" step="any" required')) : '')
        + (isGoal ? group(input('follow','Target date',record.follow,'type="date" required'),input('completion','Completion (%)',record.completion ?? 0,'type="number" min="0" max="100" required')) : '')
        + (isSupport ? group(select('priority','Priority',pairs(['Low','Medium','High']),record.priority || 'Medium'),
          select('caseStatus','Case status',pairs(statuses),record.caseStatus || 'Open'))
          + group(select('owner','Responsible teacher',school().staff.map(member => [member.id,member.name]),record.owner || school().teachers['4A']),
            input('follow','Follow-up date',record.follow,'type="date" required'))
          + area('communication','Parent communication (staff log)',record.communication)
          + area('shareNote','Family update',record.shareNote,'placeholder="Write the summary you are comfortable sharing with this family."')
          : '')
        + (record.file || upload ? `<p class="growth-note">Attached file · ${esc(upload?.name || record.file.name)}</p>` : (type === 'portfolio' ?
          field('attachment','Attachment (optional)', '<input id="growth-attachment" name="attachment" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg">') : ''))
        + `<p class="growth-note">${isSupport ? 'Families see the title, category, case status, follow-up date and the family update after you approve it. Staff notes and attachments stay in the staff view.' : 'Visible to the pupil’s family only after you approve sharing.'}</p>
        <div class="actions growth-form-actions">${submitButton('Save draft','draft','secondary','formnovalidate')}
        ${submitButton('Keep staff only','staff','secondary')}
        ${submitButton(record.visibility === 'shared' ? 'Approve and update' : 'Approve & share','shared')}</div>`;
      modal(record.id ? 'Review ' + label.toLowerCase() : 'Create ' + (type === 'observation' ? 'observation' : label.toLowerCase()),recordForm('edit',content,record.id || type),true);
      dialog.querySelector('input[name="date"]')?.addEventListener('invalid', event => {
        const details = event.target.closest('details');
        if (details) details.open = true;
      });
    }
    const finish = message => {
      dialog.close();
      render();
      if (save()) announce(message);
    };
    const clean = (values,key) => String(values.get(key) || '').trim();
    const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date + 'T00:00:00Z').toISOString().startsWith(date);

    async function saveRecord(form, role, intent) {
      const values = new FormData(form);
      const existing = allowedRecord(role,form.dataset.key);
      const type = existing?.type || form.dataset.key;
      const child = accessible(role).find(item => item.id === clean(values,'pupil'));
      if (!types[type] || !child) return announce('Choose an available pupil and record type.');
      const read = key => clean(values,key);
      const visibility = ['staff','shared'].includes(intent) ? intent : 'draft';
      const date = validDate(read('date')) ? read('date') : day;
      const title = read('title');
      const description = read('description');
      const follow = read('follow');
      const shareNote = read('shareNote');
      if (visibility !== 'draft' && (!title || !description || !validDate(read('date')))) return announce('Enter a title, description and date.');
      if (['support','goal'].includes(type) && visibility !== 'draft' && !validDate(follow)) return announce('Choose a follow-up or target date.');
      if (type === 'support' && visibility === 'shared' && !shareNote) return announce('Write a family update before approving this support record.');
      const record = { id:existing?.id || crypto.randomUUID(), pupil:child.id,type,title,description,date,category:read('category'),progress:read('progress'),
        next:read('next'),visibility,author:existing?.author || author(), file:existing?.file };
      if (type === 'academic') {
        const score = Number(read('score'));
        if (visibility !== 'draft' && (!read('subject') || !read('score') || score < 0 || score > 100)) return announce('Enter a subject and a mark from 0 to 100.');
        record.subject = read('subject');
        if (read('score') && score >= 0 && score <= 100) record.score = score;
      }
      if (type === 'goal') record.completion = Math.max(0, Math.min(100, Number(read('completion')) || 0));
      if (validDate(follow)) record.follow = follow;
      if (type === 'support') Object.assign(record,{caseStatus:read('caseStatus'),owner:read('owner'),priority:read('priority'),communication:read('communication'),shareNote});
      const upload = importDraft?.file || values.get('attachment');
      const snapshot = data();
      if (upload?.size && !record.file) {
        if (upload.size > 5_000_000) return announce('Choose an attachment up to 5 MB.');
        const extension = upload.name.split('.').pop().toLowerCase();
        if (!['pdf','doc','docx','jpg','jpeg','png'].includes(extension)) return announce('Choose a PDF, Word document or image.');
        const id = 'growth-' + record.id;
        try {
          form.inert = true;
          await files().save(id,upload);
        } catch {
          form.inert = false;
          return announce('The attachment could not be saved. Try again.');
        }
        if (snapshot !== data() || !dialog.open || !dialog.contains(form)) return;
        record.file = {id,name:upload.name};
      }
      if (existing) Object.assign(existing,record);
      else snapshot.records.push(record);
      if (importDraft?.file) snapshot.uploads.push({name:importDraft.file.name,count:1,teacher:school().teachers['4A']});
      log(`Class ${child.grade} · ${types[type][0]} ${visibility === 'shared' ? 'shared with family' : 'updated'}.`);
      finish(visibility === 'shared' ? 'Approved and shared with the family.' : visibility === 'staff' ? 'Saved for staff only.' : 'Draft saved.');
    }

    const columns = {
      pupil: ['Pupil ID','pupilid','studentid','id'], title: ['Title','title','assessment','name'],
      description: ['Description','description','notes','remark','remarks'], date: ['Date','date','assessmentdate'],
      subject: ['Subject','subject'], score: ['Mark (%)','score','mark','marks','percentage'],
    };
    const normal = text => text.toLowerCase().replace(/[^a-z0-9]/g,'');
    function previewTable(rows, headings) {
      return `<div class="growth-table" tabindex="0" aria-label="Import preview"><table><thead><tr>${headings.map(name => `<th scope="col">${esc(name)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(row => `<tr>${headings.map((_,i) => `<td>${esc(row[i] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    function mapping(draft) {
      const {head,rows,file,type = 'academic',mapping: previous = {}} = draft;
      const choices = [['','Choose column'],...head.map((name,i) => [String(i),name || `Column ${i+1}`])];
      const controls = Object.entries(columns).map(([key,[label,...aliases]]) => {
        const index = head.findIndex(name => aliases.includes(normal(name)));
        return select(key,label,choices,previous[key] ?? (index < 0 ? '' : String(index)));
      });
      modal('Preview and match data',`<p><strong>${esc(file.name)}</strong> · First worksheet for Excel · ${rows.length} row${rows.length === 1 ? '' : 's'}</p>`
        + previewTable(rows.slice(0,5),head) + recordForm('map',select('type','Record type',['academic','observation','attendance','achievement'].map(key => [key,types[key][0]]),type)
        + group(...controls) + '<p class="growth-note">Pupil ID and title are required. Map subject and mark for academic reports. Use YYYY-MM-DD or an Excel date for the date column.</p>'
        + `<div class="actions">${submitButton('Validate rows','validate')}</div>`),true);
    }
    function duplicateKey(r) {
      return [r.pupil,r.type,r.date,(r.subject || '').toLowerCase(),r.title.toLowerCase()].join('\u0000');
    }
    function validate(form, role) {
      const draft = importDraft;
      if (!draft?.rows) return;
      const values = new FormData(form);
      const type = clean(values,'type');
      if (!['academic','observation','attendance','achievement'].includes(type)) return;
      draft.type = type;
      draft.mapping = Object.fromEntries(Object.keys(columns).map(key => [key,clean(values,key)]));
      const errors = [];
      const keys = new Set(data().records.map(duplicateKey));
      const mustMap = type === 'academic' ? ['pupil','title','subject','score'] : ['pupil','title'];
      if (mustMap.some(key => draft.mapping[key] === '')) errors.push('Match every required field to a column.');
      const assigned = Object.values(draft.mapping).filter(Boolean);
      if (new Set(assigned).size !== assigned.length) errors.push('Match each field to a different column.');
      const records = errors.length ? [] : draft.rows.flatMap((row,i) => {
        const read = key => draft.mapping[key] === '' ? '' : row[Number(draft.mapping[key])] || '';
        const title = read('title');
        const id = read('pupil').toLowerCase();
        const child = accessible(role).find(item => item.id.toLowerCase() === id);
        const rawDate = read('date');
        const serial = Number(rawDate);
        const date = /^\d{4,5}$/.test(rawDate) && serial >= 61
          ? new Date(Date.UTC(1899,11,30) + serial * 86400000).toISOString().slice(0,10) : rawDate || day;
        const subject = read('subject');
        const value = read('score');
        const score = Number(value.endsWith('%') ? value.slice(0,-1) : value);
        const record = {id:crypto.randomUUID(),pupil:child?.id,title,description:read('description'),date,type,visibility:'draft',author:author(),
          category:type === 'attendance' ? 'Attendance' : categories[0], subject:type === 'academic' ? subject : undefined,score:type === 'academic' ? score : undefined};
        const key = duplicateKey(record);
        let error = '';
        if (!title || title.length > 120) error = 'Enter a title of up to 120 characters.';
        else if (!child) error = 'Pupil ID is missing or outside your classes.';
        else if (!validDate(date)) error = 'Enter a valid date.';
        else if (type === 'academic' && (!subject || !value || !Number.isFinite(score) || score < 0 || score > 100)) error = 'Enter a subject and a mark from 0 to 100.';
        else if (record.description.length > 2400) error = 'Keep the description to 2,400 characters or fewer.';
        else if (keys.has(key)) error = 'This record already exists or appears twice.';
        if (error) {errors.push(`Row ${i+2} · ${error}`); return [];}
        keys.add(key);
        return [record];
      });
      draft.validated = errors.length ? undefined : records;
      modal('Validate and confirm',`<p>${esc(draft.file.name)}</p>` + (errors.length
        ? `<h3>${errors.length} ${errors.length === 1 ? 'issue' : 'issues'} to fix</h3><ul class="growth-errors">${errors.map(error => `<li>${esc(error)}</li>`).join('')}</ul><p class="muted">Go back to change column matches, or upload a corrected file.</p>`
        : `<h3>${records.length} ${records.length === 1 ? 'record is' : 'records are'} ready to save</h3>`
          + previewTable(records.slice(0,8).map(r => [r.pupil,r.title,r.date]),['Pupil ID','Title','Date'])
          + '<p class="growth-note">These records will be saved as drafts for individual review.</p>')
        + `<div class="actions">${button('Back to matches','sg-match')}${errors.length ? '' : button('Save as drafts','sg-import','primary')}</div>`,true);
    }
    async function upload(file, role) {
      if (!canWrite(role) || !file) return;
      const draft = {file};
      modal('Reading upload','<p role="status">Preparing a preview…</p>',true);
      importDraft = draft;
      try {
        const preview = await GrowthImport.preview(file);
        if (importDraft !== draft || !dialog.open) return;
        Object.assign(draft,preview);
        if (draft.rows) return mapping(draft);
        const isPdf = /\.pdf$/i.test(file.name);
        if (isPdf) {
          draft.previewUrl = URL.createObjectURL(file);
          dialog.addEventListener('close', () => URL.revokeObjectURL(draft.previewUrl), {once:true});
        }
        modal('Review and attach document',`<p><strong>${esc(file.name)}</strong></p>
          ${isPdf ? `<iframe class="growth-document" src="${draft.previewUrl}" title="PDF preview"></iframe>` : draft.excerpt ?
          `<pre class="growth-excerpt">${esc(draft.excerpt)}</pre>` : '<p class="muted">This format can be attached to a record for manual review.</p>'}
          <p>Choose the record type and match the document to a pupil in the next step.</p>` +
          recordForm('link',select('type','Record type',Object.entries(types).map(([key,[label]]) => [key,label]),'portfolio') + submitButton('Set up record','link')),true);
      } catch (error) {
        if (importDraft === draft && dialog.open) modal('Could not preview file',`<p>${esc(error.message)}</p>`,true);
      }
    }

    async function download(record,role) {
      if (!record?.file || (role === 'student' && (record.visibility !== 'shared' || record.type === 'support'))) return;
      try {
        const file = await files().load(record.file.id);
        if (!file) return announce('This attachment is unavailable in this browser.');
        deliver(file,record.file.name);
      } catch { announce('The attachment could not be read.'); }
    }
    function deliver(blob,name) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),30000);
    }
    async function report(role) {
      const child = active(role);
      if (!child) return;
      const rows = byDate(data().records.filter(r => r.pupil === child.id && (role !== 'student' || r.visibility === 'shared')));
      const heading = `${child.name} · Class ${child.grade} progress report`;
      const lines = rows.flatMap(record => {
        const summary = role === 'student' && record.type === 'support' ? record.shareNote : record.description;
        return [`${dateText(record.date)} · ${types[record.type][0]} · ${record.title || 'Untitled draft'}`,summary,
          record.score !== undefined ? `${record.subject} · ${record.score}%` : '', record.caseStatus || '',
          record.next && (record.type !== 'support' || role !== 'student') ? `Next step: ${record.next}` : '', ''];
      });
      try { deliver(await MaterialFiles.pdf(heading,lines.join('\n') || 'No growth records.'),'classio-progress-report.pdf'); }
      catch { announce('The progress report could not be created.'); }
    }
    function action(command,role) {
      const [kind,value] = command.split(':');
      if (role === 'teacher' && kind === 'sg-pupil' && accessible(role).some(item => item.id === value)) {
        teacherPupil = value;
        teacherDetails = false;
        teacherTab = 'performance';
        render();
        document.querySelector('#teacher-growth-pupil-name')?.focus();
        return;
      }
      if (role === 'teacher' && kind === 'sg-pupils') {
        const previous = teacherPupil;
        openDirectory();
        render();
        const next = document.querySelector(`[data-action="sg-pupil:${CSS.escape(previous)}"]`) || document.querySelector('#growth-pupil-search');
        next?.focus();
        return;
      }
      if (kind === 'sg-details' && canWrite(role)) {
        teacherDetails = !teacherDetails;
        render();
        document.querySelector('[data-action="sg-details"]')?.focus();
        return;
      }
      if (kind === 'sg-tab' && tabs.some(([key]) => key === value)) {
        if (role === 'teacher') teacherTab = value;
        else if (role === 'student') studentTab = value;
        else tab = value;
        render();
        document.querySelector(`[data-action="${command}"]`)?.focus();
      }
      if (kind === 'sg-period' && [3,6,12].includes(Number(value))) {
        months = Number(value);
        render();
        document.querySelector(`[data-action="${command}"]`)?.focus();
      }
      if (kind === 'sg-report') return report(role);
      if (kind === 'sg-file') return download(allowedRecord(role,value),role);
      if (!canWrite(role)) return;
      if (kind === 'sg-record-options' && active(role)) {
        const options = ['academic', 'goal', 'support', 'achievement', 'portfolio'];
        return modal('Add another record', `<div class="actions">${options.map(key => button(types[key][0], 'sg-new:' + key)).join('')}</div>`);
      }
      if (kind === 'sg-upload' && active(role)) {
        const uploads = data().uploads.filter(item => item.teacher === school().teachers['4A']);
        return modal('Upload file', `<p class="muted">Choose a CSV, Excel, PDF or Word file up to 5 MB.</p>
          <label class="btn primary growth-browse">Choose file<input type="file" id="growth-upload" aria-label="Choose file" accept=".csv,.xlsx,.pdf,.doc,.docx"></label>
          <div class="actions">${button('Try sample import','sg-sample')}<a class="btn link" href="data:text/csv;charset=utf-8,${encodeURIComponent(exampleCsv)}" download="classio-student-records.csv">Download sample CSV</a></div>
          ${uploads.length ? `<details><summary>Import history (${uploads.length})</summary>${uploads.slice().reverse().map(item => `<p class="growth-import-history">${esc(item.name)} · ${item.count} draft${item.count === 1 ? '' : 's'}</p>`).join('')}</details>` : ''}`);
      }
      if (kind === 'sg-new' && types[value] && accessible(role).length) return editor(role,value);
      if (kind === 'sg-edit') {
        const record = allowedRecord(role,value);
        if (record) return editor(role,record.type,record);
      }
      if (kind === 'sg-sample') return upload(new File([exampleCsv],'classio-student-records.csv',{type:'text/csv'}),role);
      if (kind === 'sg-match' && importDraft?.rows) return mapping(importDraft);
      if (kind === 'sg-import' && importDraft?.validated) {
        const batch = importDraft.validated;
        const existing = new Set(data().records.map(duplicateKey));
        if (batch.some(record => existing.has(duplicateKey(record)))) return announce('A matching record already exists. Revalidate the rows.');
        data().records.push(...batch);
        data().uploads.push({name:importDraft.file.name,count:batch.length,teacher:school().teachers['4A']});
        log('Teacher imported student records for review.');
        return finish(`${batch.length} ${batch.length === 1 ? 'record saved' : 'records saved'} as drafts.`);
      }
    }
    function search(value) {
      const results = document.querySelector('#teacher-pupil-results');
      if (!results) return;
      pupilSearch = value;
      results.innerHTML = teacherPupilList();
    }
    function change(element,role) {
      if (role === 'teacher' && element.id === 'growth-class' && teacherGrades.includes(element.value)) {
        teacherGrade = element.value;
        render();
        document.querySelector('#growth-class')?.focus();
        return;
      }
      if (element.id === 'growth-profile' && accessible(role).some(item => item.id === element.value)) {
        selected = element.value;
        render();
        document.querySelector('#growth-profile')?.focus();
      }
      if (element.id === 'growth-upload') {
        const [file] = element.files;
        element.value = '';
        return upload(file,role);
      }
    }
    function drop(event,role) {
      if (!canWrite(role) || !event.target.closest('[data-growth-drop]')) return;
      event.preventDefault();
      if (event.type === 'dragover') event.dataTransfer.dropEffect = 'copy';
      if (event.type === 'drop') upload(event.dataTransfer.files[0],role);
    }
    function submit(form,role,intent) {
      if (!canWrite(role)) return;
      if (form.dataset.growthForm === 'edit') return saveRecord(form,role,intent);
      if (form.dataset.growthForm === 'map') return validate(form,role);
      if (form.dataset.growthForm === 'link' && importDraft?.file) {
        const type = clean(new FormData(form),'type');
        if (types[type]) return editor(role,type,{},importDraft.file);
      }
    }
    function reset() {
      studentTab = 'overview';
      openDirectory();
      teacherGrade = teacherGrades[0];
      pupilSearch = '';
      selected = '';
      tab = 'overview';
      months = 3;
      teacherDetails = false;
      teacherTab = 'performance';
      importDraft = undefined;
    }
    return {dashboard,action,change,drop,submit,reset,openDirectory,search};
  }
  return {initial,create};
})();

export { StudentGrowth };
