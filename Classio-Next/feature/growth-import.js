const GrowthImport = (() => {
  function csv(text) {
    const rows = [];
    let row = [], value = '', quoted = false;
    const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      if (char === '"' && quoted && input[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"' && (quoted || !value)) quoted = !quoted;
      else if (!quoted && (char === ',' || char === '\n')) {
        row.push(value.trim());
        value = '';
        if (char === '\n') {
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else value += char;
    }
    if (quoted) throw new Error('A quoted CSV field is missing its closing quote.');
    return rows;
  }

  // Read the XML parts of an Office file without unpacking unrelated entries.
  async function openOffice(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const u32 = offset => view.getUint32(offset, true);
    const u16 = offset => view.getUint16(offset, true);
    const decode = data => new TextDecoder().decode(data);
    const entries = new Map();
    let end = bytes.length - 22;
    while (end >= Math.max(0, bytes.length - 65557) && u32(end) !== 0x06054b50) end--;
    if (end < Math.max(0, bytes.length - 65557)) throw new Error('The Office file could not be opened.');
    let offset = u32(end + 16);
    for (let i = 0; i < u16(end + 10); i++) {
      if (u32(offset) !== 0x02014b50) throw new Error('Invalid Office file directory.');
      const nameLength = u16(offset + 28);
      const name = decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
      entries.set(name, { method: u16(offset + 10), compressed: u32(offset + 20), size: u32(offset + 24), head: u32(offset + 42) });
      offset += 46 + nameLength + u16(offset + 30) + u16(offset + 32);
    }
    return async name => {
      const entry = entries.get(name);
      if (!entry) return null;
      const {method, compressed, size, head} = entry;
      if (size > 8_000_000 || ![0, 8].includes(method) || u32(head) !== 0x04034b50) throw new Error('This Office file contains an unsupported part.');
      const start = head + 30 + u16(head + 26) + u16(head + 28);
      const data = bytes.subarray(start, start + compressed);
      let content = data;
      if (method === 8) {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader = stream.getReader();
        const chunks = [];
        let length = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > 8_000_000) throw new Error('The Office file exceeds the preview limit.');
            chunks.push(value);
          }
        } finally { await reader.cancel(); }
        content = await new Blob(chunks).arrayBuffer();
      }
      const xml = new DOMParser().parseFromString(decode(content), 'application/xml');
      if (xml.querySelector('parsererror')) throw new Error('Invalid XML in the Office file.');
      return xml;
    };
  }
  const nodes = (root, name) => Array.from(root?.getElementsByTagNameNS('*', name) || []);
  async function xlsx(file) {
    const read = await openOffice(file);
    const workbook = await read('xl/workbook.xml');
    const sheet = nodes(workbook, 'sheet')[0];
    const relId = sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sheet?.getAttribute('r:id');
    const links = await read('xl/_rels/workbook.xml.rels');
    const target = nodes(links, 'Relationship').find(link => link.getAttribute('Id') === relId)?.getAttribute('Target');
    if (!target) throw new Error('The workbook has no readable worksheet.');
    const path = new URL(target, 'https://local.invalid/xl/workbook.xml').pathname.slice(1);
    const xml = await read(path);
    const strings = nodes(await read('xl/sharedStrings.xml'), 'si').map(item => nodes(item, 't').map(cell => cell.textContent).join(''));
    const rows = nodes(xml, 'row').map(row => {
      const cells = [];
      for (const cell of nodes(row, 'c')) {
        const letters = (cell.getAttribute('r') || '').match(/^[A-Z]+/)?.[0];
        const index = letters ? Array.from(letters).reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length;
        if (index >= 64) continue;
        const kind = cell.getAttribute('t');
        const raw = nodes(cell, 'v')[0]?.textContent || '';
        cells[index] = kind === 's' ? strings[Number(raw)] || '' :
          kind === 'inlineStr' ? nodes(cell, 't').map(item => item.textContent).join('') : raw;
      }
      return Array.from(cells, cell => cell?.trim() || '');
    }).filter(row => row.some(Boolean));
    return rows;
  }
  async function preview(file) {
    const extension = file.name.split('.').pop().toLowerCase();
    if (!['csv', 'xlsx', 'pdf', 'docx', 'doc'].includes(extension)) throw new Error('Choose a CSV, Excel (.xlsx), PDF or Word file.');
    if (file.size > 5_000_000 || !file.size) throw new Error('Choose a file between 1 byte and 5 MB.');
    if (['csv', 'xlsx'].includes(extension)) {
      const [head, ...rows] = extension === 'csv' ? csv(await file.text()) : await xlsx(file);
      if (!head || !rows.length || rows.length > 250 || head.length > 64 || rows.some(row => row.length > 64)) throw new Error('Include a header row and 1–250 records with up to 64 columns.');
      return {head, rows};
    }
    if (extension === 'docx') {
      const read = await openOffice(file);
      const xml = await read('word/document.xml');
      return {excerpt: nodes(xml, 'p').slice(0, 35).map(p => nodes(p, 't').map(t => t.textContent).join('')).join('\n').slice(0, 4500)};
    }
    return {};
  }
  return {preview};
})();

export { GrowthImport };
