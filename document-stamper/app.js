/*
 * Document Stamper — fully client-side.
 * No file is ever uploaded: everything below runs against local
 * ArrayBuffers / Blobs using pdf-lib, pdf.js, JSZip and mammoth.
 */
(function () {
  'use strict';

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  }

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const fileInfo = document.getElementById('fileInfo');
  const fileName = document.getElementById('fileName');
  const fileMeta = document.getElementById('fileMeta');
  const clearFileBtn = document.getElementById('clearFileBtn');

  const senderInput = document.getElementById('senderInput');
  const dateInput = document.getElementById('dateInput');
  const recipientInput = document.getElementById('recipientInput');

  const downloadBtn = document.getElementById('downloadBtn');
  const statusText = document.getElementById('statusText');

  const previewEmpty = document.getElementById('previewEmpty');
  const previewCanvasWrap = document.getElementById('previewCanvasWrap');
  const previewCanvas = document.getElementById('previewCanvas');
  const previewDoc = document.getElementById('previewDoc');

  const state = {
    file: null,
    fileType: null,
    arrayBuffer: null,
    outputBlob: null,
    outputFilename: null,
  };

  dateInput.value = nowLocalInputValue();

  // ---------- Upload handling ----------

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  ['dragenter', 'dragover'].forEach((evt) =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach((evt) =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    })
  );
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) handleFile(file);
  });

  clearFileBtn.addEventListener('click', () => {
    state.file = null;
    state.fileType = null;
    state.arrayBuffer = null;
    state.outputBlob = null;
    state.outputFilename = null;
    fileInput.value = '';
    fileInfo.classList.add('hidden');
    downloadBtn.disabled = true;
    showPreview('empty');
    setStatus('Upload a document to get started.');
  });

  [senderInput, dateInput, recipientInput].forEach((el) =>
    el.addEventListener('input', debounce(regeneratePreview, 250))
  );

  downloadBtn.addEventListener('click', () => {
    if (!state.outputBlob) return;
    const url = URL.createObjectURL(state.outputBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = state.outputFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  async function handleFile(file) {
    const type = detectType(file);
    if (!type) {
      setStatus('Unsupported file type. Please use a PDF, .docx or PNG/JPG image.', true);
      return;
    }
    state.file = file;
    state.fileType = type;
    state.outputBlob = null;
    state.outputFilename = null;

    fileName.textContent = file.name;
    fileMeta.textContent = `${type.toUpperCase()} · ${formatBytes(file.size)}`;
    fileInfo.classList.remove('hidden');

    try {
      state.arrayBuffer = await file.arrayBuffer();
      await regeneratePreview();
    } catch (err) {
      console.error(err);
      setStatus('Could not read that file: ' + err.message, true);
    }
  }

  function detectType(file) {
    const name = file.name.toLowerCase();
    if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
    if (
      name.endsWith('.docx') ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
      return 'docx';
    if (file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(name)) return 'image';
    return null;
  }

  // ---------- Core pipeline ----------

  // Renders (especially pdf.js's page.render on the shared preview canvas)
  // must not overlap: a debounced field edit can otherwise fire while a
  // file-upload render is still in flight and crash pdf.js. Chain every
  // call onto the previous one so they always run one at a time.
  let renderChain = Promise.resolve();
  function regeneratePreview() {
    renderChain = renderChain.then(doRegeneratePreview, doRegeneratePreview);
    return renderChain;
  }

  async function doRegeneratePreview() {
    if (!state.file || !state.arrayBuffer) return;
    downloadBtn.disabled = true;
    setStatus('Processing locally…');
    try {
      if (state.fileType === 'pdf') await processPdf();
      else if (state.fileType === 'docx') await processDocx();
      else if (state.fileType === 'image') await processImage();
      downloadBtn.disabled = !state.outputBlob;
      setStatus('Ready — this file never left your browser.');
    } catch (err) {
      console.error(err);
      setStatus('Error while stamping the document: ' + err.message, true);
    }
  }

  function getStampData() {
    return {
      sender: senderInput.value.trim() || '—',
      recipient: recipientInput.value.trim() || '—',
      dateStr: formatDateTime(dateInput.value),
    };
  }

  // ---------- PDF ----------

  async function processPdf() {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const pdfDoc = await PDFDocument.load(state.arrayBuffer);
    const page = pdfDoc.getPages()[0];
    const { width, height } = page.getSize();

    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const data = getStampData();

    const bandHeight = 92;
    const margin = 24;
    const accent = rgb(0.31, 0.27, 0.9);

    page.drawRectangle({
      x: 0,
      y: height - bandHeight,
      width,
      height: bandHeight,
      color: rgb(0.933, 0.941, 0.996),
      borderColor: accent,
      borderWidth: 1.5,
    });

    page.drawText('DOCUMENT HEADER', {
      x: margin,
      y: height - 22,
      size: 9,
      font: bold,
      color: accent,
    });

    page.drawText(`From: ${data.sender}`, {
      x: margin,
      y: height - 44,
      size: 11,
      font: regular,
      color: rgb(0.12, 0.14, 0.19),
    });
    page.drawText(`To: ${data.recipient}`, {
      x: margin,
      y: height - 64,
      size: 11,
      font: regular,
      color: rgb(0.12, 0.14, 0.19),
    });

    const dateLabel = `Date: ${data.dateStr}`;
    const dateWidth = regular.widthOfTextAtSize(dateLabel, 11);
    page.drawText(dateLabel, {
      x: Math.max(margin, width - margin - dateWidth),
      y: height - 44,
      size: 11,
      font: regular,
      color: rgb(0.12, 0.14, 0.19),
    });

    const bytes = await pdfDoc.save();
    state.outputBlob = new Blob([bytes], { type: 'application/pdf' });
    state.outputFilename = stampedName(state.file.name, 'pdf');

    await renderPdfPreview(state.outputBlob);
  }

  async function renderPdfPreview(blob) {
    const buf = await blob.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const page = await pdf.getPage(1);

    const targetWidth = previewCanvasWrap.clientWidth
      ? previewCanvasWrap.clientWidth - 32
      : 600;
    const unscaled = page.getViewport({ scale: 1 });
    const scale = Math.max(0.3, targetWidth / unscaled.width);
    const viewport = page.getViewport({ scale });

    previewCanvas.width = viewport.width;
    previewCanvas.height = viewport.height;
    const ctx = previewCanvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;

    showPreview('canvas');
  }

  // ---------- Image ----------

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not load image'));
      };
      img.src = url;
    });
  }

  async function processImage() {
    const img = await loadImageFromFile(state.file);
    const data = getStampData();
    const headerHeight = 116;

    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height + headerHeight;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#eef0fe';
    ctx.fillRect(0, 0, canvas.width, headerHeight);
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, headerHeight);
    ctx.lineTo(canvas.width, headerHeight);
    ctx.stroke();

    ctx.fillStyle = '#4f46e5';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('DOCUMENT HEADER', 20, 28);

    ctx.fillStyle = '#1f2430';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText(`From: ${data.sender}`, 20, 58);
    ctx.fillText(`To: ${data.recipient}`, 20, 84);

    const dateLabel = `Date: ${data.dateStr}`;
    const dateWidth = ctx.measureText(dateLabel).width;
    ctx.fillText(dateLabel, Math.max(20, canvas.width - dateWidth - 20), 58);

    ctx.drawImage(img, 0, headerHeight);

    previewCanvas.width = canvas.width;
    previewCanvas.height = canvas.height;
    previewCanvas.getContext('2d').drawImage(canvas, 0, 0);
    showPreview('canvas');

    const mime = mimeFromExt(state.file.name);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.95));
    state.outputBlob = blob;
    state.outputFilename = stampedName(state.file.name, extOf(state.file.name) || 'png');
  }

  // ---------- DOCX ----------

  async function processDocx() {
    const zip = await JSZip.loadAsync(state.arrayBuffer);
    const docPath = 'word/document.xml';
    const docFile = zip.file(docPath);
    if (!docFile) throw new Error('Not a valid .docx file');

    const original = await docFile.async('string');
    if (!original.includes('<w:body>')) throw new Error('Unsupported document structure');

    const data = getStampData();
    const headerXml = buildHeaderTableXml(data);
    const updated = original.replace('<w:body>', '<w:body>' + headerXml);
    zip.file(docPath, updated);

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    state.outputBlob = blob;
    state.outputFilename = stampedName(state.file.name, 'docx');

    const result = await mammoth.convertToHtml({ arrayBuffer: state.arrayBuffer });
    previewDoc.innerHTML =
      '<div class="doc-page">' + buildHeaderHtml(data) + result.value + '</div>';
    showPreview('doc');
  }

  function escapeXml(str) {
    return String(str).replace(/[<>&'"]/g, (c) => ({
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      "'": '&apos;',
      '"': '&quot;',
    }[c]));
  }

  function runXml(text, bold) {
    const rpr = bold
      ? '<w:rPr><w:b/><w:color w:val="4F46E5"/><w:sz w:val="18"/></w:rPr>'
      : '';
    return `<w:r>${rpr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
  }

  function cellXml(width, spanTwo, label, value) {
    const tcPr = `<w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${
      spanTwo ? '<w:gridSpan w:val="2"/>' : ''
    }</w:tcPr>`;
    return `<w:tc>${tcPr}<w:p>${runXml(label + ' ', true)}${runXml(value, false)}</w:p></w:tc>`;
  }

  function buildHeaderTableXml(data) {
    const row1 = `<w:tr>${cellXml(4675, false, 'From:', data.sender)}${cellXml(
      4675,
      false,
      'To:',
      data.recipient
    )}</w:tr>`;
    const row2 = `<w:tr>${cellXml(9350, true, 'Date:', data.dateStr)}</w:tr>`;
    const tblPr =
      '<w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
      '<w:top w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '<w:left w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '<w:right w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '<w:insideV w:val="single" w:sz="6" w:space="0" w:color="4F46E5"/>' +
      '</w:tblBorders><w:tblCellMar>' +
      '<w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>' +
      '<w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/>' +
      '</w:tblCellMar></w:tblPr>';
    const tblGrid = '<w:tblGrid><w:gridCol w:w="4675"/><w:gridCol w:w="4675"/></w:tblGrid>';
    return `<w:tbl>${tblPr}${tblGrid}${row1}${row2}</w:tbl><w:p/>`;
  }

  function buildHeaderHtml(data) {
    return (
      '<div class="doc-header-stamp">' +
      `<div class="doc-header-row"><span class="doc-header-label">From:</span> ${escapeHtml(
        data.sender
      )} &nbsp;&nbsp; <span class="doc-header-label">To:</span> ${escapeHtml(
        data.recipient
      )}</div>` +
      `<div class="doc-header-row"><span class="doc-header-label">Date:</span> ${escapeHtml(
        data.dateStr
      )}</div>` +
      '</div>'
    );
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // ---------- Small helpers ----------

  function showPreview(mode) {
    previewEmpty.classList.toggle('hidden', mode !== 'empty');
    previewCanvasWrap.classList.toggle('hidden', mode !== 'canvas');
    previewDoc.classList.toggle('hidden', mode !== 'doc');
  }

  function setStatus(msg, isError) {
    statusText.textContent = msg;
    statusText.classList.toggle('error', !!isError);
  }

  function nowLocalInputValue() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return value;
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  function extOf(name) {
    const m = /\.([a-z0-9]+)$/i.exec(name);
    return m ? m[1].toLowerCase() : '';
  }

  function stampedName(originalName, ext) {
    const base = originalName.replace(/\.[^.]+$/, '');
    return `${base}-stamped.${ext}`;
  }

  function mimeFromExt(name) {
    const ext = extOf(name);
    return ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function debounce(fn, wait) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }
})();
