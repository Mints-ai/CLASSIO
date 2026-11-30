import { MaterialFiles } from "./material-files";
const TeachingMaterials = (()=>{
  const grades = ['4A', '2A', '3A'];
  const typeNames = { pdf: 'PDF', video: 'Video', image: 'Image', textbook: 'Textbook reference', link: 'Web link', worksheet: 'Worksheet' };
  const classes = grade => `Class ${grade}`;
  const id = () => crypto.randomUUID();
  function initial() {
    return [{
      id: 'fractions-module', grade: '4A', title: 'Fractions',
      lessons: [{
        id: 'fractions-lesson', title: 'Comparing fractions',
        notes: 'Draw two equal rectangles. Shade one half of the first and one quarter of the second. Ask pupils to explain which shaded area is bigger.',
        family: 'We used pictures to compare halves and quarters.',
        resources: [{ id: 'fractions-worksheet', type: 'worksheet', title: 'Comparing fractions worksheet', href: './worksheet.html', shared: true }],
        published: null,
      }],
    }];
  }
  function create({ getState, esc, button, announce, save, render, dialog, main, queueMaterials, files }) {
    let grade = '4A';
    let moduleId = 'fractions-module';
    let lessonId = 'fractions-lesson';
    const modules = () => getState().materials;
    const selectedModule = () => modules().find(item => item.id === moduleId && item.grade === grade);
    const selectedLesson = () => selectedModule()?.lessons.find(item => item.id === lessonId);
    let previewUrl;
    function tidyPreview() {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = undefined;
    }
    dialog.addEventListener('close', () => {
      dialog.classList.remove('material-dialog-wide');
      const video = dialog.querySelector('.material-video');
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
      tidyPreview();
    });
    function selectModule(module) {
      moduleId = module?.id;
      lessonId = module?.lessons[0]?.id;
    }
    function reset({ clearFiles = true } = {}) {
      grade = '4A';
      moduleId = 'fractions-module';
      lessonId = 'fractions-lesson';
      if (clearFiles) MaterialFiles.clear().catch(() => {});
    }
    function open(title, inner, wide = false) {
      tidyPreview();
      dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${esc(title)}</h2><button class="icon-button" data-action="close-dialog" aria-label="Close">×</button></div>${inner}`;
      dialog.classList.toggle('material-dialog-wide', wide);
      if (!dialog.open) dialog.showModal();
    }
    function field(name, label, { value = '', max = 120, optional = false, type = 'text' } = {}) {
      return `<div class="form-row"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" maxlength="${max}" value="${esc(value)}" ${optional ? '' : 'required'}></div>`;
    }
    function textArea(name, label, value = '', limit = 6000, required = false) {
      return `<div class="form-row"><label for="${name}">${label}</label><textarea id="${name}" name="${name}" maxlength="${limit}" ${required ? 'required' : ''}>${esc(value)}</textarea></div>`;
    }
    function form(type, fields, label) {
      return `<form data-material-form="${type}">${fields}<button type="submit" class="btn primary">${label}</button></form>`;
    }
    function share() {
      return '<label class="material-checkbox"><input type="checkbox" name="share" checked> Include for students when I publish</label>';
    }
    function complete(message, { close = true } = {}) {
      if (close && dialog.open) dialog.close();
      render();
      main.focus({ preventScroll: true });
      if (save()) announce(message);
    }
    function resourceRows(resources, edit = false) {
      if (!resources.length) return '<p class="empty">No materials added to this lesson yet.</p>';
      return `<ul class="material-files">${resources.map(item => `<li>
        <div class="material-file-info"><span class="material-type">${typeNames[item.type]}</span><strong>${esc(item.title)}</strong>
        ${item.details ? `<small>${esc(item.details)}</small>` : ''}${edit ? `<small>${item.shared ? 'Included when published' : 'Teacher only'}</small>` : ''}</div>
        <div class="actions">${item.href ? `<a class="btn secondary" href="${esc(item.href)}" target="_blank" rel="noopener noreferrer">Open</a>` :
          item.file ? button('Open', `materials-open-${item.id}`) : ''}
        ${edit ? button(item.shared ? 'Make teacher only' : 'Include for students', `materials-share-${item.id}`) + button('Remove', `materials-remove-${item.id}`, 'link') : ''}</div>
      </li>`).join('')}</ul>`;
    }
    function teacherPage() {
      const list = modules().filter(item => item.grade === grade);
      const current = selectedModule();
      const lesson = selectedLesson();
      return `<div class="page-head"><p class="eyebrow">Teacher · Classes 1–4</p><h1>Teaching materials</h1><p class="page-detail">Organise your teaching by class, module and lesson.</p></div>
      <div class="materials-workspace">
        <aside class="card materials-nav">
          <div class="form-row"><label for="materials-class">Class</label><select id="materials-class">${grades.map(code => `<option value="${code}" ${code === grade ? 'selected' : ''}>${classes(code)}</option>`).join('')}</select></div>
          <div class="card-head"><h2>Modules</h2>${button('New module', 'materials-module-new')}</div>
          ${list.length ? `<ul class="materials-module-list">${list.map(item => `<li><button type="button" data-action="materials-module-${item.id}" aria-pressed="${item.id === moduleId}"><strong>${esc(item.title)}</strong><span>${item.lessons.length} ${item.lessons.length === 1 ? 'lesson' : 'lessons'}</span></button></li>`).join('')}</ul>` : '<p class="empty">Create the first module for this class.</p>'}
        </aside>
        <div class="stack">
          ${current ? `<section class="card"><div class="card-head"><div><p class="eyebrow">${classes(grade)} module</p><h2>${esc(current.title)}</h2></div><div class="actions">${button('Rename module', 'materials-module-rename')}${button('New lesson', 'materials-lesson-new', 'primary')}</div></div>
          ${current.lessons.length ? `<div class="actions material-lesson-list" role="group" aria-label="Module lessons">${current.lessons.map(item => `<button type="button" class="btn ${item.id === lessonId ? 'primary' : 'secondary'}" aria-pressed="${item.id === lessonId}" data-action="materials-lesson-${item.id}">${esc(item.title)}</button>`).join('')}</div>` : '<p class="empty">Add a lesson to start writing and attaching materials.</p>'}</section>` : ''}
          ${lesson ? `<section class="card"><div class="card-head"><h2>${esc(lesson.title)}</h2><span class="badge ${lesson.published ? 'good' : 'wait'}">${lesson.published ? 'Parent copy published' : 'Draft'}</span></div>
            <form data-material-form="save-lesson">
              ${field('material-lesson-title', 'Lesson title', { value: lesson.title })}
              ${textArea('material-teacher-notes', 'Teaching notes (teacher only)', lesson.notes)}
              ${textArea('material-family-note', 'Note for students (optional)', lesson.family, 2400)}
              <div class="actions"><button type="submit" class="btn secondary">Save lesson</button>${button('Open teaching view', 'materials-teach')}</div>
            </form>
          </section>
          <section class="card"><h2>Lesson resources</h2><div class="actions material-resource-actions">
            ${button('Upload file', 'materials-add-file', 'primary')}${button('Create PDF', 'materials-add-pdf')}${button('Add textbook reference', 'materials-add-textbook')}${button('Add link', 'materials-add-link')}
          </div>${resourceRows(lesson.resources, true)}</section>
          <section class="card"><div class="card-head"><h2>Share with students</h2>${button('Submit for approval', 'materials-publish', 'primary')}</div>
          <p class="muted">Send the student note and selected files for ${classes(grade)} to school management. The student copy updates after approval.</p></section>` : ''}
        </div>
      </div>`;
    }
    function studentPage(child) {
      const groups = new Map();
      for (const module of modules().filter(item => item.grade === child.grade)) {
        for (const { published } of module.lessons) {
          if (!published) continue;
          const title = published.moduleTitle || module.title;
          if (!groups.has(title)) groups.set(title, []);
          groups.get(title).push(published);
        }
      }
      const visible = [...groups].map(([title, lessons]) => ({ title, lessons }));
      return `<div class="page-head"><p class="eyebrow">${classes(child.grade)} · Student</p><h1>${esc(child.name.split(' ')[0])}’s Learning</h1><p class="page-detail">View notes, books, videos and worksheets shared for this class.</p></div>
      <div class="stack">${child.grade === '4A' ? `<section class="card"><h2>Fractions practice</h2><div class="actions">${resourceRows([{ type: 'pdf', title: 'Comparing fractions worksheet', href: './sample-fractions.pdf' }])}${button('Open lesson recap', 'lesson')}</div></section>` : ''}${visible.length ? visible.map(module => `<section class="card"><h2>${esc(module.title)}</h2>
        ${module.lessons.map(lesson => `<article class="entry"><h3>${esc(lesson.title)}</h3>${lesson.family ? `<p class="posted-body">${esc(lesson.family)}</p>` : ''}
          ${resourceRows(lesson.resources)}</article>`).join('')}</section>`).join('') : '<section class="card"><p class="empty">Published lesson materials will appear here.</p></section>'}</div>`;
    }
    function readableLink(value) {
      if (!value) return '';
      try {
        const url = new URL(value);
        if (['http:', 'https:'].includes(url.protocol)) return url.href;
      } catch {}
      return '';
    }
    async function showFile(item) {
      try {
        const storage = files();
        const file = await storage.load(item.id);
        if (storage !== files()) return;
        if (!file) return announce('This file is unavailable in this browser.');
        const url = URL.createObjectURL(file);
        const media = item.type === 'video'
          ? `<video class="material-video" controls playsinline preload="metadata" src="${url}"></video>`
          : item.type === 'image' ? `<img class="material-image" src="${url}" alt="${esc(item.title)}">`
            : `<iframe class="material-pdf" src="${url}" title="${esc(item.title)}"></iframe>`;
        open(item.title, `${media}<div class="actions"><a class="btn secondary" href="${url}" download="${esc(item.filename)}">Download file</a><a class="btn secondary" href="${url}" target="_blank" rel="noopener">Open in new tab</a></div>`, true);
        previewUrl = url;
      } catch { announce('The file could not be opened.'); }
    }
    function input(target) {
      const lesson = selectedLesson();
      if (!lesson) return;
      if (target.id === 'material-teacher-notes') lesson.notes = target.value;
      else if (target.id === 'material-family-note') lesson.family = target.value;
      else if (target.id === 'material-lesson-title' && target.value.trim()) lesson.title = target.value.trim();
      else return;
      save();
    }
    function change(target) {
      if (target.id !== 'materials-class' || !grades.includes(target.value)) return;
      grade = target.value;
      selectModule(modules().find(item => item.grade === grade));
      render();
      document.querySelector('#materials-class')?.focus();
    }
    function action(key, role, studentGrade) {
      if (key.startsWith('materials-open-') && ['teacher', 'student'].includes(role)) {
        const resourceId = key.slice('materials-open-'.length);
        const resources = role === 'teacher' ? (selectedLesson()?.resources || [])
          : modules().filter(module => module.grade === studentGrade).flatMap(module => module.lessons.flatMap(lesson => lesson.published?.resources || []));
        const item = resources.find(resource => resource.id === resourceId && resource.file);
        if (item) return showFile(item);
        return;
      }
      if (role !== 'teacher') return;
      const current = selectedModule();
      const lesson = selectedLesson();
      if (key === 'materials-module-new') return open('New module', form('new-module', field('new-module-name', 'Module name'), 'Create module'));
      if (key === 'materials-module-rename' && current) return open('Rename module', form('rename-module', field('new-module-name', 'Module name', { value: current.title }), 'Save module'));
      if (key.startsWith('materials-module-')) {
        const module = modules().find(item => item.id === key.slice('materials-module-'.length) && item.grade === grade);
        if (module) { selectModule(module); render(); main.focus({ preventScroll: true }); }
        return;
      }
      if (key === 'materials-lesson-new' && current) return open('New lesson', form('new-lesson', field('new-lesson-name', 'Lesson name'), 'Create lesson'));
      if (key.startsWith('materials-lesson-')) {
        const item = current?.lessons.find(candidate => candidate.id === key.slice('materials-lesson-'.length));
        if (item) { lessonId = item.id; render(); main.focus({ preventScroll: true }); }
        return;
      }
      if (!lesson) return;
      if (key === 'materials-add-file') {
        return open('Upload a lesson file', form('upload', field('resource-title', 'Display title (optional)', { optional: true }) +
          '<div class="form-row"><label for="material-file">PDF, video or image</label><input id="material-file" type="file" name="file" accept=".pdf,video/*,image/png,image/jpeg,image/webp,image/gif" required><small>PDFs up to 20 MB, videos up to 100 MB and images up to 10 MB.</small></div>' + share(), 'Add file'));
      }
      if (key === 'materials-add-pdf') return open('Create a PDF', form('pdf', field('resource-title', 'PDF title') + textArea('pdf-body', 'Worksheet or handout text', '', 8000, true) + share(), 'Create PDF'));
      if (key === 'materials-add-textbook') return open('Add textbook reference', form('textbook',
        field('resource-title', 'Textbook title') + field('textbook-pages', 'Chapter or page numbers') +
        field('resource-url', 'Online textbook link (optional)', { optional: true, type: 'url', max: 1000 }) + share(), 'Add textbook'));
      if (key === 'materials-add-link') return open('Add a link', form('link', field('resource-title', 'Link title') +
        field('resource-url', 'Web or video URL', { type: 'url', max: 1000 }) + share(), 'Add link'));
      if (key === 'materials-teach') return open(lesson.title, `<p class="eyebrow">${classes(grade)} · Teaching view</p><p class="posted-body teaching-notes">${esc(lesson.notes || 'No teaching notes yet.')}</p><h3>Lesson resources</h3>${resourceRows(lesson.resources)}`, true);
      if (key === 'materials-publish') {
        const snapshot = { moduleTitle: current.title, title: lesson.title, family: lesson.family, resources: lesson.resources.filter(item => item.shared).map(item => ({ ...item })) };
        if (queueMaterials({ grade, type: 'activity', title: lesson.title, body: lesson.family || 'New lesson resources are available in Class materials.', source: `materials:${lesson.id}`, snapshot })) {
          return complete(`Lesson materials submitted for approval for ${classes(grade)}.`);
        }
        return;
      }
      const operations = [['materials-share-', 'share'], ['materials-remove-', 'remove']];
      for (const [prefix, op] of operations) {
        if (!key.startsWith(prefix)) continue;
        const item = lesson.resources.find(resource => resource.id === key.slice(prefix.length));
        if (!item) return;
        if (op === 'share') item.shared = !item.shared;
        else lesson.resources = lesson.resources.filter(resource => resource !== item);
        return complete(op === 'share' ? 'Sharing choice saved to the draft.' : 'Resource removed from the draft.');
      }
    }
    async function submit(target) {
      const storage = files();
      const values = new FormData(target);
      const value = key => String(values.get(key) || '').trim();
      const operation = target.dataset.materialForm;
      const current = selectedModule();
      const lesson = selectedLesson();
      if (operation === 'new-module' || operation === 'rename-module') {
        const title = value('new-module-name');
        if (!title) return announce('Enter a module name.');
        if (operation === 'rename-module') current.title = title;
        else {
          const module = { id: id(), grade, title, lessons: [] };
          modules().push(module);
          selectModule(module);
        }
        return complete('Module saved.');
      }
      if (operation === 'new-lesson' && current) {
        const title = value('new-lesson-name');
        if (!title) return announce('Enter a lesson name.');
        lessonId = id();
        current.lessons.push({ id: lessonId, title, notes: '', family: '', resources: [], published: null });
        return complete('Lesson created.');
      }
      if (!lesson) return;
      if (operation === 'save-lesson') {
        const title = value('material-lesson-title');
        if (!title) return announce('Enter a lesson title.');
        Object.assign(lesson, { title, notes: value('material-teacher-notes'), family: value('material-family-note') });
        return complete('Lesson draft saved.', { close: false });
      }
      const title = value('resource-title');
      const shared = values.has('share');
      if (operation === 'link' || operation === 'textbook') {
        const input = value('resource-url');
        const href = readableLink(input);
        const details = value('textbook-pages');
        if (!title || (operation === 'textbook' && !details)) return announce('Complete the resource details.');
        if ((input || operation === 'link') && !href) return announce('Enter a complete https:// or http:// link.');
        lesson.resources.push({ id: id(), type: operation, title, href, details, shared });
        return complete('Resource added to the draft.');
      }
      const resource = { id: id(), title, shared, file: true };
      let blob;
      if (operation === 'upload') {
        const file = values.get('file');
        if (!(file instanceof File) || !file.size) return announce('Choose a file to upload.');
        const type = file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name)) ? 'pdf'
          : file.type.startsWith('video/') ? 'video'
            : ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) ? 'image' : '';
        if (!type) return announce('Choose a PDF, video or supported image.');
        const limit = { pdf: 20, video: 100, image: 10 }[type];
        if (file.size > limit * 1024 * 1024) return announce(`This file is above the ${limit} MB limit.`);
        Object.assign(resource, { type, title: title || file.name, filename: file.name });
        blob = type === 'pdf' && !file.type ? file.slice(0, file.size, 'application/pdf') : file;
      } else if (operation === 'pdf') {
        const content = value('pdf-body');
        if (!title || !content) return announce('Enter a title and text for the PDF.');
        Object.assign(resource, { type: 'pdf', filename: `${title.replace(/[\\/:*?"<>|]/g, '_')}.pdf` });
      } else return;
      const control = target.querySelector('button[type="submit"]');
      control.disabled = true;
      try {
        if (operation === 'pdf') blob = await MaterialFiles.pdf(title, value('pdf-body'));
        if (storage !== files()) return;
        await storage.save(resource.id, blob);
        if (!modules().some(module => module.lessons.includes(lesson))) return;
        lesson.resources.push(resource);
        complete(operation === 'pdf' ? 'PDF created and added to the lesson.' : 'File added to the lesson draft.', { close: target.isConnected });
      } catch {
        announce('The file could not be saved. Check browser storage or try a smaller file.');
      } finally { control.disabled = false; }
    }
    return { teacherPage, studentPage, action, input, change, submit, reset };
  }
  return { initial, create };
})();

export { TeachingMaterials };
