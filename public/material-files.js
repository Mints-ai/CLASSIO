const MaterialFiles = (()=>{
  const storeName = 'resources';
  let connection;
  function database() {
    if (!connection) connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('classroom-day-material-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => { connection = undefined; throw error; });
    return connection;
  }
  async function access(mode, makeRequest) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = makeRequest(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || new Error('Storage transaction cancelled.'));
    });
  }
  const save = (id, file) => access('readwrite', store => store.put(file, id));
  const load = id => access('readonly', store => store.get(id));
  const clear = () => access('readwrite', store => store.clear());

  function wrap(ctx, text, width) {
    return text.split(/\r?\n/).flatMap(paragraph => {
      if (!paragraph.trim()) return [''];
      const parts = [];
      let line = '';
      for (const word of paragraph.trim().split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
        if (line) parts.push(line);
        line = '';
        for (const character of word) {
          if (line && ctx.measureText(line + character).width > width) {
            parts.push(line);
            line = '';
          }
          line += character;
        }
      }
      parts.push(line);
      return parts;
    });
  }
  async function pdf(title, content) {
    const pdf = await PDFLib.PDFDocument.create();
    pdf.setTitle(title);
    const canvas = document.createElement('canvas');
    canvas.width = 1240;
    canvas.height = 1754;
    const ctx = canvas.getContext('2d');
    const margin = 96;
    const lineWidth = canvas.width - margin * 2;
    const headingSize = 'bold 52px system-ui, sans-serif';
    const bodySize = '34px system-ui, sans-serif';
    ctx.font = headingSize;
    const heading = wrap(ctx, title, lineWidth);
    ctx.font = bodySize;
    const lines = wrap(ctx, content, lineWidth);
    for (let cursor = 0; cursor < lines.length;) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#34245a';
      let y = margin;
      if (!cursor) {
        ctx.font = headingSize;
        for (const line of heading) {
          ctx.fillText(line, margin, y);
          y += 65;
        }
        y += 28;
      }
      ctx.font = bodySize;
      ctx.fillStyle = '#1b1a23';
      while (cursor < lines.length && y + 52 <= canvas.height - margin) {
        ctx.fillText(lines[cursor++], margin, y);
        y += 52;
      }
      const jpg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      const asset = await pdf.embedJpg(await jpg.arrayBuffer());
      const page = pdf.addPage([595.28, 841.89]);
      page.drawImage(asset, { x: 0, y: 0, width: 595.28, height: 841.89 });
    }
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  }
  function practiceStorage() {
    const files = new Map();
    return {
      async save(id, file) { files.set(id, file); },
      async load(id) { return files.get(id); },
    };
  }
  return { save, load, clear, pdf, practiceStorage };
})();
