/* =============================================================
   TetraBlock PDF Editor  -  app.js
   ============================================================= */

/* PDF.js worker */
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

/* ============================================================
   STATE
   ============================================================ */
const state = {
  pdfDoc:       null,
  numPages:     0,
  currentPage:  1,
  scale:        1.0,
  rotation:     {},        // { pageNum: 0|90|180|270 }
  annotations:  {},        // { pageNum: [ann, …] }
  deletedPages: new Set(), // set of deleted page numbers
  selectedId:   null,
  undoStack:    [],
  redoStack:    [],
  currentTool:  'hand',
  toolColor:    '#FF0000',
  toolOpacity:  0.6,
  toolLineWidth: 2,
  toolFontSize: 16,
  originalPdfBytes: null,
  filename:     'document.pdf',
  // Drawing state
  isDrawing:    false,
  drawStart:    null,      // { rx, ry }
  currentPath:  [],        // [{ rx, ry }, …]
  // Dragging state (hand pan & annotation move)
  dragState:    null,
  // Note popup
  activeNoteId: null,
  // Text annotation being composed
  textInputAnn: null,
  textInputPage: null,
  // Search
  searchResults: [],
  searchIndex:  -1,
  textContent:  {},        // { pageNum: { items: [], str: '' } }
  // Context-menu last click
  ctxPage: null,
  ctxRx: 0, ctxRy: 0,
  // Right-click hit annotation
  ctxAnn: null,
};

/* ============================================================
   UTILITIES
   ============================================================ */
let _idCounter = 0;
function genId() { return 'a' + (++_idCounter) + Date.now().toString(36); }

function hexToRgbNorm(hex) {
  const c = hex.replace('#','');
  return {
    r: parseInt(c.substr(0,2),16)/255,
    g: parseInt(c.substr(2,2),16)/255,
    b: parseInt(c.substr(4,2),16)/255,
  };
}

function clamp(v,lo,hi){ return Math.max(lo,Math.min(hi,v)); }

const TOOL_NAMES = {
  hand:'손 도구', select:'선택 도구', highlight:'형광펜',
  underline:'밑줄', strikethrough:'취소선', text:'텍스트 추가',
  note:'메모', rect:'사각형', circle:'타원', arrow:'화살표',
  line:'선', draw:'자유 그리기', eraser:'지우개'
};

const TOOL_CURSORS = {
  hand: 'grab',
  select: 'default',
  highlight: 'crosshair',
  underline: 'crosshair',
  strikethrough: 'crosshair',
  text: 'text',
  note: 'cell',
  rect: 'crosshair',
  circle: 'crosshair',
  arrow: 'crosshair',
  line: 'crosshair',
  draw: 'crosshair',
  eraser: 'not-allowed',
};

/* ============================================================
   DOM REFERENCES
   ============================================================ */
function $(id){ return document.getElementById(id); }
const DOM = {
  welcome:        $('welcome-screen'),
  dropZone:       $('drop-zone'),
  editor:         $('editor'),
  fileInput:      $('file-input'),
  pagesWrapper:   $('pages-wrapper'),
  thumbsCont:     $('thumbnails-container'),
  annList:        $('annotations-list'),
  bookmarksCont:  $('bookmarks-container'),
  viewerCont:     $('viewer-container'),
  sidePanel:      $('side-panel'),
  togglePanelBtn: $('toggle-panel-btn'),
  searchBar:      $('search-bar'),
  searchInput:    $('search-input'),
  searchInfo:     $('search-info'),
  searchCaseCb:   $('search-case'),
  searchWholeCb:  $('search-whole'),
  pageNumInput:   $('page-num-input'),
  totalPagesLbl:  $('total-pages-label'),
  zoomSelect:     $('zoom-select'),
  toolColor:      $('tool-color'),
  colorBox:       $('color-box'),
  opacity:        $('tool-opacity'),
  linewidth:      $('tool-linewidth'),
  fontsize:       $('tool-fontsize'),
  notePopup:      $('note-popup'),
  noteTextarea:   $('note-textarea'),
  textOverlay:    $('text-overlay'),
  textInput:      $('text-input'),
  ctxMenu:        $('ctx-menu'),
  stFile:         $('status-file'),
  stPage:         $('status-page'),
  stZoom:         $('status-zoom'),
  stTool:         $('status-tool'),
  stAnn:          $('status-ann-count'),
  tbFilename:     $('tb-filename'),
};

/* ============================================================
   FILE OPEN
   ============================================================ */
function openFileDialog() { DOM.fileInput.value=''; DOM.fileInput.click(); }

DOM.fileInput.addEventListener('change', e => {
  const file = e.target.files[0];
  if (file) loadFile(file);
});

// Drag & drop on welcome screen
DOM.dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  DOM.dropZone.classList.add('drag-over');
});
DOM.dropZone.addEventListener('dragleave', () => DOM.dropZone.classList.remove('drag-over'));
DOM.dropZone.addEventListener('drop', e => {
  e.preventDefault();
  DOM.dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type === 'application/pdf') loadFile(file);
  else alert('PDF 파일만 열 수 있습니다.');
});

// Drag & drop on editor viewer too
DOM.viewerCont.addEventListener('dragover', e => e.preventDefault());
DOM.viewerCont.addEventListener('drop', e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file && file.type === 'application/pdf') loadFile(file);
});

$('welcome-open-btn').addEventListener('click', openFileDialog);
$('hdr-open-btn').addEventListener('click', openFileDialog);
$('hdr-save-btn').addEventListener('click', savePDF);
$('hdr-print-btn').addEventListener('click', () => window.print());

async function loadFile(file) {
  const bytes = await file.arrayBuffer();
  state.originalPdfBytes = new Uint8Array(bytes);
  state.filename = file.name;
  await loadPDF(state.originalPdfBytes);
}

async function loadPDF(bytes) {
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const doc = await loadingTask.promise;

  // Reset state
  state.pdfDoc     = doc;
  state.numPages   = doc.numPages;
  state.currentPage = 1;
  state.rotation   = {};
  state.annotations = {};
  state.deletedPages = new Set();
  state.undoStack  = [];
  state.redoStack  = [];
  state.textContent = {};
  state.searchResults = [];
  state.searchIndex = -1;
  _idCounter = 0;

  // Show editor
  DOM.welcome.classList.add('hidden');
  DOM.editor.classList.remove('hidden');

  DOM.totalPagesLbl.textContent = '/ ' + state.numPages;
  DOM.pageNumInput.max = state.numPages;
  DOM.tbFilename.textContent = state.filename;

  // Extract bookmarks
  extractBookmarks(doc);

  // Render all pages
  DOM.pagesWrapper.innerHTML = '';
  for (let p = 1; p <= state.numPages; p++) {
    await renderPage(p);
  }

  // Generate thumbnails
  generateAllThumbnails();

  // Preload text content for search
  preloadTextContent();

  updateStatus();
}

/* ============================================================
   PAGE RENDERING
   ============================================================ */
async function renderPage(pageNum) {
  if (state.deletedPages.has(pageNum)) return;

  const page = await state.pdfDoc.getPage(pageNum);
  const rotation = state.rotation[pageNum] || 0;
  const viewport = page.getViewport({ scale: state.scale, rotation });

  let wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+pageNum+'"]');
  let pdfCanvas, annCanvas;

  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'pdf-page-wrapper';
    wrapper.dataset.page = pageNum;
    wrapper.style.position = 'relative';

    pdfCanvas = document.createElement('canvas');
    pdfCanvas.className = 'pdf-canvas';

    annCanvas = document.createElement('canvas');
    annCanvas.className = 'ann-canvas';
    annCanvas.style.position = 'absolute';
    annCanvas.style.top = '0';
    annCanvas.style.left = '0';

    wrapper.appendChild(pdfCanvas);
    wrapper.appendChild(annCanvas);

    // Insert in correct order
    const existingPages = Array.from(DOM.pagesWrapper.querySelectorAll('.pdf-page-wrapper'));
    let inserted = false;
    for (const ep of existingPages) {
      if (parseInt(ep.dataset.page) > pageNum) {
        DOM.pagesWrapper.insertBefore(wrapper, ep);
        inserted = true;
        break;
      }
    }
    if (!inserted) DOM.pagesWrapper.appendChild(wrapper);

    setupCanvasEvents(annCanvas, pageNum);
  } else {
    pdfCanvas = wrapper.querySelector('.pdf-canvas');
    annCanvas = wrapper.querySelector('.ann-canvas');
  }

  pdfCanvas.width  = Math.round(viewport.width);
  pdfCanvas.height = Math.round(viewport.height);
  annCanvas.width  = Math.round(viewport.width);
  annCanvas.height = Math.round(viewport.height);
  wrapper.style.width  = Math.round(viewport.width)  + 'px';
  wrapper.style.height = Math.round(viewport.height) + 'px';

  const ctx = pdfCanvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  renderAnnotationsOnCanvas(pageNum, annCanvas);
}

async function rerenderAllPages() {
  for (let p = 1; p <= state.numPages; p++) {
    if (!state.deletedPages.has(p)) await renderPage(p);
  }
}

/* ============================================================
   THUMBNAIL GENERATION
   ============================================================ */
async function generateAllThumbnails() {
  DOM.thumbsCont.innerHTML = '';
  for (let p = 1; p <= state.numPages; p++) {
    if (state.deletedPages.has(p)) continue;
    await generateThumbnail(p);
  }
}

async function generateThumbnail(pageNum) {
  const page = await state.pdfDoc.getPage(pageNum);
  const rotation = state.rotation[pageNum] || 0;
  const viewport = page.getViewport({ scale: 0.18, rotation });

  const item = document.createElement('div');
  item.className = 'thumb-item' + (pageNum === state.currentPage ? ' active' : '');
  item.dataset.page = pageNum;
  item.title = pageNum + '페이지';

  const wrap = document.createElement('div');
  wrap.className = 'thumb-canvas-wrap';
  wrap.style.height = Math.round(viewport.height) + 'px';

  const canvas = document.createElement('canvas');
  canvas.width  = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  canvas.style.display = 'block';

  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  wrap.appendChild(canvas);

  const label = document.createElement('div');
  label.className = 'thumb-label';
  label.textContent = pageNum;

  item.appendChild(wrap);
  item.appendChild(label);
  item.addEventListener('click', () => goToPage(pageNum));

  DOM.thumbsCont.appendChild(item);
}

function updateThumbnailActive() {
  DOM.thumbsCont.querySelectorAll('.thumb-item').forEach(el => {
    el.classList.toggle('active', parseInt(el.dataset.page) === state.currentPage);
  });
}

/* ============================================================
   ANNOTATION RENDERING
   ============================================================ */
function renderAnnotationsOnCanvas(pageNum, annCanvas) {
  const ctx = annCanvas.getContext('2d');
  const cw = annCanvas.width;
  const ch = annCanvas.height;
  ctx.clearRect(0, 0, cw, ch);

  const anns = state.annotations[pageNum] || [];
  for (const ann of anns) {
    drawAnnotation(ctx, ann, cw, ch);
    // Selection border
    if (ann.id === state.selectedId) {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.save();
      ctx.strokeStyle = '#0A84FF';
      ctx.lineWidth = 2;
      ctx.setLineDash([4,3]);
      ctx.strokeRect(x-2, y-2, w+4, h+4);
      ctx.setLineDash([]);
      ctx.restore();
    }
  }
}

function annRect(ann, cw, ch) {
  if (ann.type === 'draw') {
    const pts = ann.points;
    if (!pts || !pts.length) return {x:0,y:0,w:0,h:0};
    let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
    for (const p of pts) {
      if(p.rx<minX) minX=p.rx; if(p.ry<minY) minY=p.ry;
      if(p.rx>maxX) maxX=p.rx; if(p.ry>maxY) maxY=p.ry;
    }
    return { x:minX*cw, y:minY*ch, w:(maxX-minX)*cw, h:(maxY-minY)*ch };
  }
  if (ann.type === 'arrow' || ann.type === 'line') {
    const x1=ann.rx*cw, y1=ann.ry*ch, x2=ann.rx2*cw, y2=ann.ry2*ch;
    return { x:Math.min(x1,x2)-10, y:Math.min(y1,y2)-10,
             w:Math.abs(x2-x1)+20, h:Math.abs(y2-y1)+20 };
  }
  return { x:ann.rx*cw, y:ann.ry*ch, w:ann.rw*cw, h:ann.rh*ch };
}

function drawAnnotation(ctx, ann, cw, ch) {
  ctx.save();
  const c = ann.color || '#FF0000';
  const op = ann.opacity !== undefined ? ann.opacity : 0.6;
  const lw = ann.lineWidth || 2;

  switch(ann.type) {
    case 'highlight': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.globalAlpha = op;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case 'underline': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(1, h*0.12);
      ctx.beginPath();
      ctx.moveTo(x, y+h);
      ctx.lineTo(x+w, y+h);
      ctx.stroke();
      // subtle tint
      ctx.globalAlpha = op*0.15;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case 'strikethrough': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(1, h*0.1);
      ctx.beginPath();
      ctx.moveTo(x, y+h*0.5);
      ctx.lineTo(x+w, y+h*0.5);
      ctx.stroke();
      ctx.globalAlpha = op*0.1;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case 'rect': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.strokeRect(x, y, w, h);
      if (ann.fill) { ctx.globalAlpha = op*0.15; ctx.fillStyle=c; ctx.fillRect(x,y,w,h); }
      break;
    }
    case 'circle': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(x+w/2, y+h/2, Math.abs(w/2), Math.abs(h/2), 0, 0, Math.PI*2);
      ctx.stroke();
      if (ann.fill) { ctx.globalAlpha=op*0.15; ctx.fillStyle=c; ctx.fill(); }
      break;
    }
    case 'arrow': {
      const x1=ann.rx*cw, y1=ann.ry*ch, x2=ann.rx2*cw, y2=ann.ry2*ch;
      const angle = Math.atan2(y2-y1, x2-x1);
      const hs = Math.max(10, lw*5);
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - hs*Math.cos(angle-0.4), y2 - hs*Math.sin(angle-0.4));
      ctx.lineTo(x2 - hs*Math.cos(angle+0.4), y2 - hs*Math.sin(angle+0.4));
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'line': {
      const x1=ann.rx*cw, y1=ann.ry*ch, x2=ann.rx2*cw, y2=ann.ry2*ch;
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1,y1); ctx.lineTo(x2,y2);
      ctx.stroke();
      break;
    }
    case 'draw': {
      const pts = ann.points;
      if (!pts || pts.length < 2) break;
      ctx.globalAlpha = op;
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].rx*cw, pts[0].ry*ch);
      for (let i=1;i<pts.length;i++) ctx.lineTo(pts[i].rx*cw, pts[i].ry*ch);
      ctx.stroke();
      break;
    }
    case 'text': {
      const {x,y,w,h} = annRect(ann,cw,ch);
      const fs = (ann.fontSize||16) * state.scale;
      ctx.globalAlpha = op;
      ctx.fillStyle = c;
      ctx.font = `${fs}px Arial, sans-serif`;
      ctx.textBaseline = 'top';
      // word-wrap
      const words = (ann.text||'').split('\n');
      let ly = y + 4;
      for (const line of words) {
        if (ly+fs > y+h && h > 10) break;
        ctx.fillText(line, x+4, ly, Math.max(10, w-8));
        ly += fs * 1.3;
      }
      // border
      ctx.globalAlpha = op*0.5;
      ctx.strokeStyle = c;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case 'note': {
      const x = ann.rx*cw, y = ann.ry*ch;
      const s = 28 * state.scale;
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#FFD700';
      ctx.strokeStyle = '#E6B800';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x,y); ctx.lineTo(x+s,y); ctx.lineTo(x+s,y+s*0.75);
      ctx.lineTo(x+s*0.6,y+s); ctx.lineTo(x,y+s); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7A6000';
      ctx.font = `bold ${Math.round(s*0.45)}px Arial`;
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('!', x+s*0.5, y+s*0.45);
      ctx.textAlign='left';
      break;
    }
    default: break;
  }
  ctx.restore();
}

/* ============================================================
   CANVAS EVENT SETUP
   ============================================================ */
function setupCanvasEvents(annCanvas, pageNum) {
  annCanvas.addEventListener('mousedown',  e => onCanvasMouseDown(e, pageNum, annCanvas));
  annCanvas.addEventListener('mousemove',  e => onCanvasMouseMove(e, pageNum, annCanvas));
  annCanvas.addEventListener('mouseup',    e => onCanvasMouseUp(e, pageNum, annCanvas));
  annCanvas.addEventListener('mouseleave', e => onCanvasMouseLeave(e, pageNum, annCanvas));
  annCanvas.addEventListener('dblclick',   e => onCanvasDblClick(e, pageNum, annCanvas));
  annCanvas.addEventListener('contextmenu', e => onCanvasContextMenu(e, pageNum, annCanvas));
}

function getCanvasRatio(e, annCanvas) {
  const rect = annCanvas.getBoundingClientRect();
  return {
    rx: clamp((e.clientX - rect.left) / rect.width, 0, 1),
    ry: clamp((e.clientY - rect.top)  / rect.height, 0, 1),
  };
}

function hitTestAnnotation(annCanvas, pageNum, rx, ry) {
  const cw = annCanvas.width, ch = annCanvas.height;
  const anns = (state.annotations[pageNum] || []).slice().reverse();
  for (const ann of anns) {
    const r = annRect(ann, cw, ch);
    const ax = r.x/cw, ay = r.y/ch, aw = r.w/cw, ah = r.h/ch;
    if (rx >= ax-0.01 && rx <= ax+aw+0.01 && ry >= ay-0.01 && ry <= ay+ah+0.01) {
      return ann;
    }
  }
  return null;
}

function onCanvasMouseDown(e, pageNum, annCanvas) {
  e.preventDefault();
  hideCtxMenu();
  const { rx, ry } = getCanvasRatio(e, annCanvas);

  if (state.currentTool === 'hand') {
    state.dragState = {
      type: 'pan',
      startX: e.clientX, startY: e.clientY,
      scrollLeft: DOM.viewerCont.scrollLeft,
      scrollTop: DOM.viewerCont.scrollTop,
    };
    annCanvas.style.cursor = 'grabbing';
    return;
  }

  if (state.currentTool === 'select') {
    const ann = hitTestAnnotation(annCanvas, pageNum, rx, ry);
    if (ann) {
      pushUndo();
      state.selectedId = ann.id;
      state.dragState = {
        type: 'move', ann, pageNum, annCanvas,
        startRx: rx, startRy: ry,
        origRx: ann.rx, origRy: ann.ry,
        origRx2: ann.rx2, origRy2: ann.ry2,
        origPoints: ann.points ? ann.points.map(p=>({...p})) : null,
      };
    } else {
      state.selectedId = null;
    }
    rerenderPageAnnotations(pageNum, annCanvas);
    return;
  }

  if (state.currentTool === 'eraser') {
    const ann = hitTestAnnotation(annCanvas, pageNum, rx, ry);
    if (ann) {
      pushUndo();
      removeAnnotation(ann.id, pageNum);
      rerenderPageAnnotations(pageNum, annCanvas);
      updateAnnotationsList();
      updateStatus();
    }
    return;
  }

  if (state.currentTool === 'note') {
    pushUndo();
    const ann = {
      id: genId(), type: 'note', page: pageNum,
      rx, ry, rw: 0.04, rh: 0.06,
      color: state.toolColor, opacity: state.toolOpacity,
      text: '',
    };
    addAnnotation(ann);
    rerenderPageAnnotations(pageNum, annCanvas);
    updateAnnotationsList();
    updateStatus();
    // Show note popup immediately
    openNotePopup(ann, e.clientX, e.clientY);
    return;
  }

  if (state.currentTool === 'text') {
    // handled on mouse up (click)
    state.isDrawing = true;
    state.drawStart = { rx, ry };
    state.drawPageNum = pageNum;
    state.drawCanvas  = annCanvas;
    return;
  }

  // Drawing tools
  state.isDrawing = true;
  state.drawStart = { rx, ry };
  state.drawPageNum = pageNum;
  state.drawCanvas  = annCanvas;

  if (state.currentTool === 'draw') {
    state.currentPath = [{ rx, ry }];
  }
}

function onCanvasMouseMove(e, pageNum, annCanvas) {
  e.preventDefault();
  if (!state.isDrawing && !state.dragState) return;
  const { rx, ry } = getCanvasRatio(e, annCanvas);

  if (state.dragState) {
    const ds = state.dragState;
    if (ds.type === 'pan') {
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      DOM.viewerCont.scrollLeft = ds.scrollLeft - dx;
      DOM.viewerCont.scrollTop  = ds.scrollTop  - dy;
      return;
    }
    if (ds.type === 'move') {
      const ann = ds.ann;
      const dRx = rx - ds.startRx;
      const dRy = ry - ds.startRy;
      if (ann.type === 'arrow' || ann.type === 'line') {
        ann.rx  = ds.origRx  + dRx;
        ann.ry  = ds.origRy  + dRy;
        ann.rx2 = ds.origRx2 + dRx;
        ann.ry2 = ds.origRy2 + dRy;
      } else if (ann.type === 'draw' && ds.origPoints) {
        ann.points = ds.origPoints.map(p => ({ rx: p.rx+dRx, ry: p.ry+dRy }));
      } else {
        ann.rx = clamp(ds.origRx + dRx, 0, 1 - ann.rw);
        ann.ry = clamp(ds.origRy + dRy, 0, 1 - ann.rh);
      }
      rerenderPageAnnotations(ds.pageNum, ds.annCanvas);
      return;
    }
    return;
  }

  if (!state.isDrawing) return;

  const cw = annCanvas.width, ch = annCanvas.height;
  const ctx = annCanvas.getContext('2d');

  rerenderPageAnnotations(pageNum, annCanvas);

  // Draw preview
  const x1 = state.drawStart.rx * cw, y1 = state.drawStart.ry * ch;
  const x2 = rx*cw, y2 = ry*ch;
  const c = state.toolColor;
  const op = state.toolOpacity;
  const lw = state.toolLineWidth;

  ctx.save();
  ctx.globalAlpha = op;

  switch(state.currentTool) {
    case 'highlight':
      ctx.fillStyle = c;
      ctx.fillRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
      break;
    case 'underline':
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, Math.abs(y2-y1)*0.12);
      ctx.beginPath();
      ctx.moveTo(Math.min(x1,x2), Math.max(y1,y2));
      ctx.lineTo(Math.max(x1,x2), Math.max(y1,y2));
      ctx.stroke();
      break;
    case 'strikethrough':
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, Math.abs(y2-y1)*0.1);
      ctx.beginPath();
      ctx.moveTo(Math.min(x1,x2), (y1+y2)/2);
      ctx.lineTo(Math.max(x1,x2), (y1+y2)/2);
      ctx.stroke();
      break;
    case 'rect':
      ctx.strokeStyle = c; ctx.lineWidth = lw;
      ctx.strokeRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
      break;
    case 'circle':
      ctx.strokeStyle = c; ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse((x1+x2)/2, (y1+y2)/2, Math.abs((x2-x1)/2), Math.abs((y2-y1)/2), 0,0,Math.PI*2);
      ctx.stroke();
      break;
    case 'arrow': {
      const angle = Math.atan2(y2-y1, x2-x1);
      const hs = Math.max(10, lw*5);
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2,y2);
      ctx.lineTo(x2-hs*Math.cos(angle-0.4), y2-hs*Math.sin(angle-0.4));
      ctx.lineTo(x2-hs*Math.cos(angle+0.4), y2-hs*Math.sin(angle+0.4));
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'line':
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      break;
    case 'draw':
      state.currentPath.push({ rx, ry });
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineCap='round'; ctx.lineJoin='round';
      ctx.beginPath();
      ctx.moveTo(state.currentPath[0].rx*cw, state.currentPath[0].ry*ch);
      for (let i=1;i<state.currentPath.length;i++) {
        ctx.lineTo(state.currentPath[i].rx*cw, state.currentPath[i].ry*ch);
      }
      ctx.stroke();
      break;
    default: break;
  }
  ctx.restore();
}

function onCanvasMouseUp(e, pageNum, annCanvas) {
  e.preventDefault();

  if (state.dragState) {
    state.dragState = null;
    annCanvas.style.cursor = TOOL_CURSORS[state.currentTool] || 'default';
    return;
  }

  if (!state.isDrawing) return;
  state.isDrawing = false;

  const { rx, ry } = getCanvasRatio(e, annCanvas);
  const ds = state.drawStart;

  if (state.currentTool === 'text') {
    // Place text box
    const ann = {
      id: genId(), type: 'text', page: pageNum,
      rx: Math.min(ds.rx, rx), ry: Math.min(ds.ry, ry),
      rw: Math.max(0.05, Math.abs(rx-ds.rx)),
      rh: Math.max(0.03, Math.abs(ry-ds.ry)),
      color: state.toolColor, opacity: state.toolOpacity,
      fontSize: state.toolFontSize, text: '',
    };
    if (ann.rw < 0.03 && ann.rh < 0.03) {
      ann.rw = 0.2; ann.rh = 0.06;
    }
    pushUndo();
    addAnnotation(ann);
    rerenderPageAnnotations(pageNum, annCanvas);
    openTextInput(ann, pageNum, annCanvas);
    return;
  }

  // Commit drawing annotation
  let ann = null;
  const minD = 0.005;
  const rw = rx - ds.rx, rh = ry - ds.ry;

  switch(state.currentTool) {
    case 'highlight':
    case 'underline':
    case 'strikethrough':
    case 'rect':
    case 'circle':
      if (Math.abs(rw) < minD && Math.abs(rh) < minD) break;
      ann = {
        id: genId(), type: state.currentTool, page: pageNum,
        rx: Math.min(ds.rx,rx), ry: Math.min(ds.ry,ry),
        rw: Math.abs(rw), rh: Math.abs(rh),
        color: state.toolColor, opacity: state.toolOpacity,
        lineWidth: state.toolLineWidth,
      };
      break;
    case 'arrow':
    case 'line':
      if (Math.abs(rw)<minD && Math.abs(rh)<minD) break;
      ann = {
        id: genId(), type: state.currentTool, page: pageNum,
        rx: ds.rx, ry: ds.ry, rx2: rx, ry2: ry,
        rw: 0, rh: 0,
        color: state.toolColor, opacity: state.toolOpacity,
        lineWidth: state.toolLineWidth,
      };
      break;
    case 'draw':
      if (state.currentPath.length > 1) {
        ann = {
          id: genId(), type: 'draw', page: pageNum,
          rx: 0, ry: 0, rw: 1, rh: 1,
          color: state.toolColor, opacity: state.toolOpacity,
          lineWidth: state.toolLineWidth,
          points: [...state.currentPath],
        };
      }
      state.currentPath = [];
      break;
    default: break;
  }

  if (ann) {
    pushUndo();
    addAnnotation(ann);
    updateAnnotationsList();
    updateStatus();
  }

  rerenderPageAnnotations(pageNum, annCanvas);
  state.drawStart = null;
}

function onCanvasMouseLeave(e, pageNum, annCanvas) {
  if (state.isDrawing && state.currentTool !== 'draw') {
    onCanvasMouseUp(e, pageNum, annCanvas);
  }
}

function onCanvasDblClick(e, pageNum, annCanvas) {
  const { rx, ry } = getCanvasRatio(e, annCanvas);
  const ann = hitTestAnnotation(annCanvas, pageNum, rx, ry);
  if (!ann) return;
  if (ann.type === 'note') {
    openNotePopup(ann, e.clientX, e.clientY);
  } else if (ann.type === 'text') {
    openTextInput(ann, pageNum, annCanvas);
  }
}

function onCanvasContextMenu(e, pageNum, annCanvas) {
  e.preventDefault();
  const { rx, ry } = getCanvasRatio(e, annCanvas);
  state.ctxPage = pageNum;
  state.ctxRx = rx; state.ctxRy = ry;
  state.ctxAnn = hitTestAnnotation(annCanvas, pageNum, rx, ry);
  showCtxMenu(e.clientX, e.clientY);
}

function rerenderPageAnnotations(pageNum, annCanvas) {
  if (!annCanvas) {
    annCanvas = document.querySelector('.pdf-page-wrapper[data-page="'+pageNum+'"] .ann-canvas');
  }
  if (annCanvas) renderAnnotationsOnCanvas(pageNum, annCanvas);
}

/* ============================================================
   ANNOTATION MANAGEMENT
   ============================================================ */
function addAnnotation(ann) {
  if (!state.annotations[ann.page]) state.annotations[ann.page] = [];
  state.annotations[ann.page].push(ann);
}

function removeAnnotation(id, pageNum) {
  if (!state.annotations[pageNum]) return;
  state.annotations[pageNum] = state.annotations[pageNum].filter(a => a.id !== id);
  if (state.selectedId === id) state.selectedId = null;
}

function findAnnotation(id) {
  for (const p in state.annotations) {
    const ann = state.annotations[p].find(a => a.id === id);
    if (ann) return { ann, pageNum: parseInt(p) };
  }
  return null;
}

function getAnnotationCount() {
  let n = 0;
  for (const p in state.annotations) n += state.annotations[p].length;
  return n;
}

/* ============================================================
   UNDO / REDO
   ============================================================ */
function cloneAnnotations() {
  const clone = {};
  for (const p in state.annotations) {
    clone[p] = state.annotations[p].map(a => {
      const c = { ...a };
      if (a.points) c.points = a.points.map(pt => ({...pt}));
      return c;
    });
  }
  return clone;
}

function pushUndo() {
  state.undoStack.push(cloneAnnotations());
  if (state.undoStack.length > 50) state.undoStack.shift();
  state.redoStack = [];
  updateUndoRedoButtons();
}

function undo() {
  if (!state.undoStack.length) return;
  state.redoStack.push(cloneAnnotations());
  state.annotations = state.undoStack.pop();
  rerenderAll();
  updateAnnotationsList();
  updateStatus();
  updateUndoRedoButtons();
}

function redo() {
  if (!state.redoStack.length) return;
  state.undoStack.push(cloneAnnotations());
  state.annotations = state.redoStack.pop();
  rerenderAll();
  updateAnnotationsList();
  updateStatus();
  updateUndoRedoButtons();
}

function rerenderAll() {
  document.querySelectorAll('.pdf-page-wrapper').forEach(w => {
    const p = parseInt(w.dataset.page);
    const ac = w.querySelector('.ann-canvas');
    if (ac) renderAnnotationsOnCanvas(p, ac);
  });
}

function updateUndoRedoButtons() {
  $('undo-btn').disabled = !state.undoStack.length;
  $('redo-btn').disabled = !state.redoStack.length;
}

/* ============================================================
   TOOL MANAGEMENT
   ============================================================ */
function setTool(tool) {
  state.currentTool = tool;
  // Update UI
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  // Update cursor on all annotation canvases
  const cursor = TOOL_CURSORS[tool] || 'default';
  document.querySelectorAll('.ann-canvas').forEach(c => c.style.cursor = cursor);
  updateStatus();
}

// Wire up toolbar tool buttons
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

/* ============================================================
   NAVIGATION
   ============================================================ */
function goToPage(num) {
  num = clamp(num, 1, state.numPages);
  state.currentPage = num;
  DOM.pageNumInput.value = num;
  const wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+num+'"]');
  if (wrapper) {
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  updateThumbnailActive();
  updateStatus();
}

$('prev-btn').addEventListener('click', () => goToPage(state.currentPage - 1));
$('next-btn').addEventListener('click', () => goToPage(state.currentPage + 1));

DOM.pageNumInput.addEventListener('change', () => {
  const v = parseInt(DOM.pageNumInput.value);
  if (!isNaN(v)) goToPage(v);
});

// Track current page via scroll
DOM.viewerCont.addEventListener('scroll', () => {
  const wrappers = document.querySelectorAll('.pdf-page-wrapper');
  const containerTop = DOM.viewerCont.getBoundingClientRect().top;
  let closestPage = 1;
  let closestDist = Infinity;
  wrappers.forEach(w => {
    const rect = w.getBoundingClientRect();
    const dist = Math.abs(rect.top - containerTop - 20);
    if (dist < closestDist) {
      closestDist = dist;
      closestPage = parseInt(w.dataset.page);
    }
  });
  if (closestPage !== state.currentPage) {
    state.currentPage = closestPage;
    DOM.pageNumInput.value = closestPage;
    updateThumbnailActive();
    updateStatus();
  }
});

/* ============================================================
   ZOOM
   ============================================================ */
async function setZoom(value) {
  if (value === 'fit-page') { await fitPage(); return; }
  if (value === 'fit-width') { await fitWidth(); return; }
  state.scale = parseFloat(value);
  DOM.zoomSelect.value = value;
  await rerenderAllPages();
  updateStatus();
}

async function fitPage() {
  const page = await state.pdfDoc.getPage(state.currentPage);
  const rotation = state.rotation[state.currentPage] || 0;
  const vp = page.getViewport({ scale: 1.0, rotation });
  const containerH = DOM.viewerCont.clientHeight - 40;
  const containerW = DOM.viewerCont.clientWidth  - 40;
  state.scale = Math.min(containerW / vp.width, containerH / vp.height);
  DOM.zoomSelect.value = 'fit-page';
  await rerenderAllPages();
  updateStatus();
}

async function fitWidth() {
  const page = await state.pdfDoc.getPage(state.currentPage);
  const rotation = state.rotation[state.currentPage] || 0;
  const vp = page.getViewport({ scale: 1.0, rotation });
  state.scale = (DOM.viewerCont.clientWidth - 40) / vp.width;
  DOM.zoomSelect.value = 'fit-width';
  await rerenderAllPages();
  updateStatus();
}

DOM.zoomSelect.addEventListener('change', () => setZoom(DOM.zoomSelect.value));
$('zoom-in-btn').addEventListener('click', () => {
  const steps = [0.25,0.33,0.5,0.67,0.75,1,1.25,1.5,2,3,4];
  const next = steps.find(v => v > state.scale + 0.01) || state.scale;
  setZoom(String(next));
});
$('zoom-out-btn').addEventListener('click', () => {
  const steps = [0.25,0.33,0.5,0.67,0.75,1,1.25,1.5,2,3,4];
  const prev = [...steps].reverse().find(v => v < state.scale - 0.01) || state.scale;
  setZoom(String(prev));
});

/* ============================================================
   PAGE ROTATION
   ============================================================ */
async function rotatePage(pageNum, delta) {
  const cur = state.rotation[pageNum] || 0;
  state.rotation[pageNum] = (cur + delta + 360) % 360;
  await renderPage(pageNum);
  await generateThumbnail(pageNum);
  // Refresh thumbnail item
  const old = DOM.thumbsCont.querySelector('.thumb-item[data-page="'+pageNum+'"]');
  if (old) old.remove();
  await generateThumbnail(pageNum);
  updateStatus();
}

$('rotate-cw-btn').addEventListener('click',  () => rotatePage(state.currentPage, 90));
$('rotate-ccw-btn').addEventListener('click', () => rotatePage(state.currentPage, -90));

/* ============================================================
   PAGE DELETION
   ============================================================ */
function deletePage(pageNum) {
  if (state.numPages - state.deletedPages.size <= 1) {
    alert('마지막 페이지는 삭제할 수 없습니다.');
    return;
  }
  if (!confirm(pageNum + '페이지를 삭제하시겠습니까?')) return;
  pushUndo();
  state.deletedPages.add(pageNum);
  const wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+pageNum+'"]');
  if (wrapper) wrapper.remove();
  const thumb = DOM.thumbsCont.querySelector('.thumb-item[data-page="'+pageNum+'"]');
  if (thumb) thumb.remove();
  updateStatus();
}

/* ============================================================
   SEARCH
   ============================================================ */
async function preloadTextContent() {
  for (let p = 1; p <= state.numPages; p++) {
    if (state.deletedPages.has(p)) continue;
    try {
      const page = await state.pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const str = tc.items.map(i => i.str || '').join(' ');
      state.textContent[p] = { items: tc.items, str };
    } catch(e) {}
  }
}

async function performSearch() {
  const query = DOM.searchInput.value.trim();
  clearSearchHighlights();
  state.searchResults = [];
  state.searchIndex = -1;

  if (!query) { DOM.searchInfo.textContent = '결과 없음'; return; }

  const useCase  = DOM.searchCaseCb.checked;
  const useWhole = DOM.searchWholeCb.checked;
  const flags = useCase ? 'g' : 'gi';
  let pattern = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (useWhole) pattern = '\\b' + pattern + '\\b';
  const re = new RegExp(pattern, flags);

  for (let p = 1; p <= state.numPages; p++) {
    if (state.deletedPages.has(p)) continue;
    if (!state.textContent[p]) {
      try {
        const page = await state.pdfDoc.getPage(p);
        const tc = await page.getTextContent();
        state.textContent[p] = { items: tc.items, str: tc.items.map(i=>i.str||'').join(' ') };
      } catch(e) { continue; }
    }
    const tc = state.textContent[p];
    const pageWrapper = document.querySelector('.pdf-page-wrapper[data-page="'+p+'"]');
    if (!pageWrapper) continue;
    const annCanvas = pageWrapper.querySelector('.ann-canvas');
    if (!annCanvas) continue;
    const cw = annCanvas.width, ch = annCanvas.height;

    let viewport;
    try {
      const page = await state.pdfDoc.getPage(p);
      const rot = state.rotation[p] || 0;
      viewport = page.getViewport({ scale: state.scale, rotation: rot });
    } catch(e) { continue; }

    const ctx = annCanvas.getContext('2d');
    for (const item of tc.items) {
      if (!item.str) continue;
      const m = useCase ? item.str.includes(query) : item.str.toLowerCase().includes(query.toLowerCase());
      if (!m) continue;
      // Transform item position to viewport
      const tx = item.transform;
      if (!tx) continue;
      const pt = viewport.convertToViewportPoint(tx[4], tx[5]);
      const w  = (item.width  || 50) * state.scale;
      const h  = (item.height || 12) * state.scale;
      state.searchResults.push({ page: p, x: pt[0], y: pt[1]-h, w, h });
    }
  }

  // Draw highlights
  drawSearchHighlights();
  DOM.searchInfo.textContent = state.searchResults.length
    ? state.searchResults.length + '개 결과'
    : '결과 없음';

  if (state.searchResults.length) {
    state.searchIndex = 0;
    navigateSearch(0);
  }
}

function drawSearchHighlights() {
  clearSearchHighlights();
  const byPage = {};
  state.searchResults.forEach((r,i) => {
    if (!byPage[r.page]) byPage[r.page] = [];
    byPage[r.page].push({...r, idx:i});
  });
  for (const p in byPage) {
    const wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+p+'"]');
    if (!wrapper) continue;
    let layer = wrapper.querySelector('.search-hl-layer');
    if (!layer) {
      layer = document.createElement('canvas');
      layer.className = 'search-hl-layer';
      const ac = wrapper.querySelector('.ann-canvas');
      layer.width  = ac ? ac.width  : 0;
      layer.height = ac ? ac.height : 0;
      layer.style.position = 'absolute';
      layer.style.top = '0'; layer.style.left = '0';
      layer.style.pointerEvents = 'none';
      layer.style.zIndex = '6';
      wrapper.appendChild(layer);
    }
    const ctx = layer.getContext('2d');
    ctx.clearRect(0,0,layer.width,layer.height);
    byPage[p].forEach(r => {
      ctx.fillStyle = r.idx === state.searchIndex ? 'rgba(255,100,0,0.5)' : 'rgba(255,220,0,0.4)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
    });
  }
}

function clearSearchHighlights() {
  document.querySelectorAll('.search-hl-layer').forEach(el => el.remove());
}

function navigateSearch(idx) {
  if (!state.searchResults.length) return;
  state.searchIndex = ((idx % state.searchResults.length) + state.searchResults.length) % state.searchResults.length;
  drawSearchHighlights();
  const r = state.searchResults[state.searchIndex];
  goToPage(r.page);
}

$('search-toggle-btn').addEventListener('click', toggleSearch);
$('search-close-btn').addEventListener('click', () => { toggleSearch(false); clearSearchHighlights(); });
$('search-prev-btn').addEventListener('click', () => navigateSearch(state.searchIndex - 1));
$('search-next-btn').addEventListener('click', () => navigateSearch(state.searchIndex + 1));
DOM.searchInput.addEventListener('input',  performSearch);
DOM.searchInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') navigateSearch(state.searchIndex + (e.shiftKey ? -1 : 1));
});
DOM.searchCaseCb.addEventListener('change',  performSearch);
DOM.searchWholeCb.addEventListener('change', performSearch);

function toggleSearch(forceState) {
  const show = (forceState === undefined)
    ? DOM.searchBar.classList.contains('hidden')
    : forceState;
  DOM.searchBar.classList.toggle('hidden', !show);
  if (show) { DOM.searchInput.focus(); DOM.searchInput.select(); }
  else clearSearchHighlights();
}

/* ============================================================
   BOOKMARKS
   ============================================================ */
async function extractBookmarks(doc) {
  try {
    const outline = await doc.getOutline();
    DOM.bookmarksCont.innerHTML = '';
    if (!outline || !outline.length) {
      DOM.bookmarksCont.innerHTML = '<p class="empty-panel">책갈피가 없습니다</p>';
      return;
    }
    renderOutline(outline, DOM.bookmarksCont, doc);
  } catch(e) {
    DOM.bookmarksCont.innerHTML = '<p class="empty-panel">책갈피를 불러올 수 없습니다</p>';
  }
}

function renderOutline(items, container, doc) {
  for (const item of items) {
    const el = document.createElement('div');
    el.className = 'bookmark-item';
    el.innerHTML = `<i class="fas fa-bookmark"></i><span>${item.title||'제목없음'}</span>`;
    el.addEventListener('click', async () => {
      if (item.dest) {
        try {
          const dest = Array.isArray(item.dest) ? item.dest : await doc.getDestination(item.dest);
          if (dest) {
            const ref = dest[0];
            const idx = await doc.getPageIndex(ref);
            goToPage(idx + 1);
          }
        } catch(e) {}
      }
    });
    container.appendChild(el);
    if (item.items && item.items.length) {
      const sub = document.createElement('div');
      sub.style.paddingLeft = '14px';
      renderOutline(item.items, sub, doc);
      container.appendChild(sub);
    }
  }
}

/* ============================================================
   NOTE POPUP
   ============================================================ */
function openNotePopup(ann, clientX, clientY) {
  state.activeNoteId = ann.id;
  DOM.noteTextarea.value = ann.text || '';
  const popup = DOM.notePopup;
  popup.classList.remove('hidden');
  // Position near click
  let x = clientX + 12, y = clientY;
  const pw = 260, ph = 200;
  if (x + pw > window.innerWidth) x = clientX - pw - 8;
  if (y + ph > window.innerHeight) y = window.innerHeight - ph - 8;
  popup.style.left = Math.max(4, x) + 'px';
  popup.style.top  = Math.max(4, y) + 'px';
  DOM.noteTextarea.focus();
}

function closeNotePopup() {
  DOM.notePopup.classList.add('hidden');
  state.activeNoteId = null;
}

$('note-close-btn').addEventListener('click', closeNotePopup);
$('note-save-btn').addEventListener('click', () => {
  if (!state.activeNoteId) return;
  const found = findAnnotation(state.activeNoteId);
  if (found) {
    found.ann.text = DOM.noteTextarea.value;
    rerenderPageAnnotations(found.pageNum);
    updateAnnotationsList();
  }
  closeNotePopup();
});
$('note-delete-btn').addEventListener('click', () => {
  if (!state.activeNoteId) return;
  const found = findAnnotation(state.activeNoteId);
  if (found) {
    pushUndo();
    removeAnnotation(state.activeNoteId, found.pageNum);
    rerenderPageAnnotations(found.pageNum);
    updateAnnotationsList();
    updateStatus();
  }
  closeNotePopup();
});

/* ============================================================
   TEXT INPUT OVERLAY
   ============================================================ */
function openTextInput(ann, pageNum, annCanvas) {
  state.textInputAnn  = ann;
  state.textInputPage = pageNum;
  state.textInputCanvas = annCanvas;

  const wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+pageNum+'"]');
  if (!wrapper) return;
  const wRect = wrapper.getBoundingClientRect();
  const cw = annCanvas.width, ch = annCanvas.height;

  const ov = DOM.textOverlay;
  ov.classList.remove('hidden');
  ov.style.left   = (wRect.left + ann.rx*cw) + 'px';
  ov.style.top    = (wRect.top  + ann.ry*ch) + 'px';
  ov.style.width  = (ann.rw*cw) + 'px';
  ov.style.minWidth  = '120px';
  ov.style.minHeight = (ann.rh*ch)+'px';
  ov.style.position = 'fixed';

  const ti = DOM.textInput;
  ti.style.fontSize = (ann.fontSize || 16) * state.scale + 'px';
  ti.style.color = ann.color || '#000000';
  ti.value = ann.text || '';
  ti.focus();
}

function commitTextInput() {
  if (!state.textInputAnn) return;
  const ann = state.textInputAnn;
  const txt = DOM.textInput.value;
  const found = findAnnotation(ann.id);
  if (found) {
    if (!txt.trim()) {
      removeAnnotation(ann.id, found.pageNum);
    } else {
      found.ann.text = txt;
    }
    rerenderPageAnnotations(found.pageNum, state.textInputCanvas);
    updateAnnotationsList();
    updateStatus();
  } else if (txt.trim()) {
    ann.text = txt;
    addAnnotation(ann);
    rerenderPageAnnotations(ann.page, state.textInputCanvas);
    updateAnnotationsList();
    updateStatus();
  }
  DOM.textOverlay.classList.add('hidden');
  DOM.textInput.value = '';
  state.textInputAnn = null;
}

DOM.textInput.addEventListener('blur', commitTextInput);
DOM.textInput.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    // cancel
    if (state.textInputAnn) {
      const found = findAnnotation(state.textInputAnn.id);
      if (found && !found.ann.text) removeAnnotation(state.textInputAnn.id, found.pageNum);
    }
    DOM.textOverlay.classList.add('hidden');
    DOM.textInput.value = '';
    state.textInputAnn = null;
  }
});

/* ============================================================
   CONTEXT MENU
   ============================================================ */
function showCtxMenu(x, y) {
  const menu = DOM.ctxMenu;
  menu.classList.remove('hidden');
  let mx = x, my = y;
  const mw = 200, mh = 180;
  if (mx + mw > window.innerWidth) mx = x - mw;
  if (my + mh > window.innerHeight) my = y - mh;
  menu.style.left = Math.max(0,mx) + 'px';
  menu.style.top  = Math.max(0,my) + 'px';
}

function hideCtxMenu() { DOM.ctxMenu.classList.add('hidden'); }

DOM.ctxMenu.querySelectorAll('.ctx-item').forEach(item => {
  item.addEventListener('click', () => {
    const action = item.dataset.action;
    handleCtxAction(action);
    hideCtxMenu();
  });
});

function handleCtxAction(action) {
  switch(action) {
    case 'highlight-here': case 'underline-here': {
      const type = action === 'highlight-here' ? 'highlight' : 'underline';
      if (state.ctxPage == null) break;
      const ann = {
        id: genId(), type, page: state.ctxPage,
        rx: Math.max(0,state.ctxRx-0.05), ry: Math.max(0,state.ctxRy-0.01),
        rw: 0.1, rh: 0.025,
        color: state.toolColor, opacity: state.toolOpacity,
        lineWidth: state.toolLineWidth,
      };
      pushUndo();
      addAnnotation(ann);
      rerenderPageAnnotations(state.ctxPage);
      updateAnnotationsList(); updateStatus();
      break;
    }
    case 'note-here': {
      if (state.ctxPage == null) break;
      const ann = {
        id: genId(), type: 'note', page: state.ctxPage,
        rx: state.ctxRx, ry: state.ctxRy, rw:0.04, rh:0.06,
        color: state.toolColor, opacity: state.toolOpacity, text:'',
      };
      pushUndo();
      addAnnotation(ann);
      rerenderPageAnnotations(state.ctxPage);
      updateAnnotationsList(); updateStatus();
      const wrapper = document.querySelector('.pdf-page-wrapper[data-page="'+state.ctxPage+'"]');
      if (wrapper) {
        const ac = wrapper.querySelector('.ann-canvas');
        const rect = ac ? ac.getBoundingClientRect() : wrapper.getBoundingClientRect();
        openNotePopup(ann, rect.left + ann.rx*ac.width, rect.top + ann.ry*ac.height);
      }
      break;
    }
    case 'delete-ann':
      if (state.ctxAnn) {
        const found = findAnnotation(state.ctxAnn.id);
        if (found) {
          pushUndo();
          removeAnnotation(state.ctxAnn.id, found.pageNum);
          rerenderPageAnnotations(found.pageNum);
          updateAnnotationsList(); updateStatus();
        }
      }
      break;
    case 'rotate-page-cw':
      if (state.ctxPage != null) rotatePage(state.ctxPage, 90);
      break;
    case 'delete-page':
      if (state.ctxPage != null) deletePage(state.ctxPage);
      break;
  }
}

document.addEventListener('click', e => {
  if (!DOM.ctxMenu.contains(e.target)) hideCtxMenu();
  // Close dropdowns
  if (!e.target.closest('.menu-item')) {
    document.querySelectorAll('.menu-item').forEach(mi => mi.classList.remove('open'));
  }
});

/* ============================================================
   PANEL MANAGEMENT
   ============================================================ */
document.querySelectorAll('.panel-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const t = tab.dataset.tab;
    document.querySelectorAll('.panel-tab').forEach(pt => pt.classList.toggle('active', pt.dataset.tab===t));
    document.querySelectorAll('.panel-content').forEach(pc => pc.classList.toggle('active', pc.id==='panel-content-'+t));
  });
});

DOM.togglePanelBtn.addEventListener('click', togglePanel);

function togglePanel() {
  state.panelCollapsed = !state.panelCollapsed;
  DOM.sidePanel.classList.toggle('collapsed', state.panelCollapsed);
  DOM.togglePanelBtn.querySelector('i').className =
    state.panelCollapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
}

// Panel resize drag
let resizing = false, resizeStartX = 0, resizeStartW = 0;
$('panel-resizer').addEventListener('mousedown', e => {
  resizing = true;
  resizeStartX = e.clientX;
  resizeStartW = DOM.sidePanel.offsetWidth;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
});
document.addEventListener('mousemove', e => {
  if (!resizing) return;
  const newW = clamp(resizeStartW + (e.clientX - resizeStartX), 140, 400);
  DOM.sidePanel.style.width = newW + 'px';
});
document.addEventListener('mouseup', () => {
  if (resizing) { resizing = false; document.body.style.cursor=''; document.body.style.userSelect=''; }
});

/* ============================================================
   MENU BAR DROPDOWNS
   ============================================================ */
document.querySelectorAll('.menu-item').forEach(mi => {
  mi.addEventListener('click', e => {
    const wasOpen = mi.classList.contains('open');
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('open'));
    if (!wasOpen) mi.classList.toggle('open', true);
    e.stopPropagation();
  });
});

document.querySelectorAll('.dd-item').forEach(item => {
  item.addEventListener('click', e => {
    const action = item.dataset.action;
    if (action) handleMenuAction(action);
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('open'));
    e.stopPropagation();
  });
});

function handleMenuAction(action) {
  switch(action) {
    case 'open':       openFileDialog(); break;
    case 'save':       savePDF(); break;
    case 'save-as':    savePDF(); break;
    case 'print':      window.print(); break;
    case 'close-file':
      if (confirm('현재 문서를 닫겠습니까?')) {
        DOM.editor.classList.add('hidden');
        DOM.welcome.classList.remove('hidden');
        DOM.pagesWrapper.innerHTML = '';
        DOM.thumbsCont.innerHTML = '';
        state.pdfDoc = null;
      }
      break;
    case 'undo':   undo(); break;
    case 'redo':   redo(); break;
    case 'delete-selected':
      if (state.selectedId) {
        const found = findAnnotation(state.selectedId);
        if (found) {
          pushUndo();
          removeAnnotation(state.selectedId, found.pageNum);
          rerenderPageAnnotations(found.pageNum);
          updateAnnotationsList(); updateStatus();
        }
      }
      break;
    case 'find': toggleSearch(true); break;
    case 'zoom-in':  document.getElementById('zoom-in-btn').click(); break;
    case 'zoom-out': document.getElementById('zoom-out-btn').click(); break;
    case 'fit-page': setZoom('fit-page'); break;
    case 'fit-width': setZoom('fit-width'); break;
    case 'rotate-cw':  rotatePage(state.currentPage, 90); break;
    case 'rotate-ccw': rotatePage(state.currentPage, -90); break;
    case 'toggle-panel': togglePanel(); break;
    case 'tool-hand':          setTool('hand'); break;
    case 'tool-select':        setTool('select'); break;
    case 'tool-highlight':     setTool('highlight'); break;
    case 'tool-underline':     setTool('underline'); break;
    case 'tool-strikethrough': setTool('strikethrough'); break;
    case 'tool-text':          setTool('text'); break;
    case 'tool-note':          setTool('note'); break;
    case 'tool-rect':          setTool('rect'); break;
    case 'tool-circle':        setTool('circle'); break;
    case 'tool-arrow':         setTool('arrow'); break;
    case 'tool-line':          setTool('line'); break;
    case 'tool-draw':          setTool('draw'); break;
    case 'tool-eraser':        setTool('eraser'); break;
  }
}

/* ============================================================
   TOOL PROPERTY CONTROLS
   ============================================================ */
DOM.toolColor.addEventListener('input', e => {
  state.toolColor = e.target.value;
  DOM.colorBox.style.background = state.toolColor;
});
DOM.colorBox.addEventListener('click', () => DOM.toolColor.click());
DOM.colorBox.style.background = state.toolColor;

DOM.opacity.addEventListener('input', e => {
  state.toolOpacity = parseInt(e.target.value) / 100;
});
DOM.linewidth.addEventListener('input', e => {
  state.toolLineWidth = parseInt(e.target.value);
});
DOM.fontsize.addEventListener('change', e => {
  state.toolFontSize = parseInt(e.target.value);
});

/* ============================================================
   ANNOTATIONS LIST
   ============================================================ */
function updateAnnotationsList() {
  const container = DOM.annList;
  container.innerHTML = '';
  const allAnns = [];
  for (const p in state.annotations) {
    state.annotations[p].forEach(a => allAnns.push({ ...a, _page: parseInt(p) }));
  }
  allAnns.sort((a,b) => a._page - b._page);

  if (!allAnns.length) {
    container.innerHTML = '<p class="empty-panel">주석이 없습니다</p>';
    return;
  }

  const typeLabels = {
    highlight:'형광펜', underline:'밑줄', strikethrough:'취소선',
    text:'텍스트', note:'메모', rect:'사각형', circle:'타원',
    arrow:'화살표', line:'선', draw:'그리기', eraser:'지우개',
  };

  allAnns.forEach(ann => {
    const item = document.createElement('div');
    item.className = 'ann-list-item' + (ann.id === state.selectedId ? ' selected' : '');
    item.innerHTML = `
      <div class="ann-list-icon" style="background:${ann.color||'#999'}"></div>
      <div class="ann-list-info">
        <div class="ann-list-type">${typeLabels[ann.type]||ann.type}</div>
        <div class="ann-list-page">${ann._page}페이지</div>
        ${ann.text ? `<div class="ann-list-text">${ann.text}</div>` : ''}
      </div>
    `;
    item.addEventListener('click', () => {
      state.selectedId = ann.id;
      goToPage(ann._page);
      rerenderAll();
      updateAnnotationsList();
    });
    container.appendChild(item);
  });
}

/* ============================================================
   SAVE PDF
   ============================================================ */
$('save-btn').addEventListener('click', savePDF);

async function savePDF() {
  if (!state.originalPdfBytes) { alert('저장할 PDF가 없습니다.'); return; }

  const btn = $('save-btn');
  btn.textContent = '저장 중...';
  btn.disabled = true;

  try {
    const pdfDoc = await PDFLib.PDFDocument.load(state.originalPdfBytes, { ignoreEncryption: true });
    const font   = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
    const pages  = pdfDoc.getPages();

    for (let pageNum = 1; pageNum <= state.numPages; pageNum++) {
      if (state.deletedPages.has(pageNum)) continue;
      const anns = state.annotations[pageNum] || [];
      if (!anns.length) continue;

      const pdfPage = pages[pageNum - 1];
      const { width: pw, height: ph } = pdfPage.getSize();

      for (const ann of anns) {
        try {
          embedAnnotation(pdfPage, ann, pw, ph, font);
        } catch(e) { console.warn('주석 저장 오류:', e); }
      }
    }

    // Remove deleted pages (reverse order)
    const deletedSorted = Array.from(state.deletedPages).sort((a,b) => b-a);
    for (const p of deletedSorted) {
      if (p-1 < pdfDoc.getPageCount()) pdfDoc.removePage(p-1);
    }

    const bytes = await pdfDoc.save();
    downloadBytes(bytes, state.filename || 'edited.pdf');
  } catch(err) {
    console.error(err);
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    btn.innerHTML = '<i class="fas fa-download"></i> 저장';
    btn.disabled = false;
  }
}

function embedAnnotation(pdfPage, ann, pw, ph, font) {
  const x1 = ann.rx  * pw;
  const y1 = ann.ry  * ph;
  const w  = ann.rw  * pw;
  const h  = ann.rh  * ph;
  const { r, g, b } = hexToRgbNorm(ann.color || '#FF0000');
  const color = PDFLib.rgb(r, g, b);
  const op    = ann.opacity !== undefined ? ann.opacity : 0.6;
  const lw    = ann.lineWidth || 2;

  // PDF origin is bottom-left, y-up
  // Canvas origin is top-left, y-down
  // pdfY (bottom of rect) = ph - (y1+h)/ph*ph = ph*(1 - (y1+h)/ph)
  const pdfY  = ph - (y1 + h);  // bottom of rectangle in PDF coords
  const pdfX  = x1;

  switch(ann.type) {
    case 'highlight':
      pdfPage.drawRectangle({ x:pdfX, y:pdfY, width:w, height:h,
        color, opacity:op });
      break;
    case 'underline':
      pdfPage.drawLine({ start:{x:pdfX,y:pdfY}, end:{x:pdfX+w,y:pdfY},
        color, thickness:Math.max(1,h*0.12), opacity:op });
      break;
    case 'strikethrough':
      pdfPage.drawLine({ start:{x:pdfX,y:pdfY+h*0.5}, end:{x:pdfX+w,y:pdfY+h*0.5},
        color, thickness:Math.max(1,h*0.1), opacity:op });
      break;
    case 'rect':
      pdfPage.drawRectangle({ x:pdfX, y:pdfY, width:w, height:h,
        borderColor:color, borderWidth:lw, opacity:op });
      break;
    case 'circle': {
      const cx = pdfX + w/2, cy = pdfY + h/2;
      pdfPage.drawEllipse({ x:cx, y:cy, xScale:Math.abs(w/2), yScale:Math.abs(h/2),
        borderColor:color, borderWidth:lw, opacity:op });
      break;
    }
    case 'line':
    case 'arrow': {
      const lx1 = ann.rx  * pw, ly1 = ph - ann.ry  * ph;
      const lx2 = ann.rx2 * pw, ly2 = ph - ann.ry2 * ph;
      pdfPage.drawLine({ start:{x:lx1,y:ly1}, end:{x:lx2,y:ly2},
        color, thickness:lw, opacity:op });
      if (ann.type === 'arrow') {
        const angle = Math.atan2(ly2-ly1, lx2-lx1);
        const hs = Math.max(8, lw*4);
        const ax1 = lx2 - hs*Math.cos(angle-0.4), ay1 = ly2 - hs*Math.sin(angle-0.4);
        const ax2 = lx2 - hs*Math.cos(angle+0.4), ay2 = ly2 - hs*Math.sin(angle+0.4);
        pdfPage.drawLine({ start:{x:lx2,y:ly2}, end:{x:ax1,y:ay1}, color, thickness:lw, opacity:op });
        pdfPage.drawLine({ start:{x:lx2,y:ly2}, end:{x:ax2,y:ay2}, color, thickness:lw, opacity:op });
      }
      break;
    }
    case 'draw': {
      const pts = ann.points;
      if (!pts || pts.length < 2) break;
      for (let i=1; i<pts.length; i++) {
        pdfPage.drawLine({
          start: { x:pts[i-1].rx*pw, y:ph - pts[i-1].ry*ph },
          end:   { x:pts[i].rx*pw,   y:ph - pts[i].ry*ph   },
          color, thickness:lw, opacity:op,
        });
      }
      break;
    }
    case 'text':
      if (ann.text) {
        const fs = Math.max(6, (ann.fontSize||16) * (pw / 595));
        pdfPage.drawText(ann.text, {
          x: pdfX+2, y: pdfY + h - fs - 2,
          size: fs, font, color, opacity: op,
          maxWidth: w,
        });
        pdfPage.drawRectangle({ x:pdfX, y:pdfY, width:w, height:h,
          borderColor:color, borderWidth:0.5, opacity:op*0.3 });
      }
      break;
    case 'note':
      pdfPage.drawRectangle({ x:pdfX, y:pdfY, width:Math.max(10,w), height:Math.max(10,h),
        color:PDFLib.rgb(1,0.85,0), opacity:0.9,
        borderColor:PDFLib.rgb(0.9,0.71,0), borderWidth:1 });
      if (ann.text) {
        pdfPage.drawText(ann.text.substring(0,200), {
          x:pdfX+2, y:pdfY+2, size:6, font,
          color:PDFLib.rgb(0.3,0.2,0), opacity:1,
        });
      }
      break;
    default: break;
  }
}

function downloadBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ============================================================
   STATUS BAR
   ============================================================ */
function updateStatus() {
  const active = state.numPages
    ? state.numPages - state.deletedPages.size
    : 0;
  DOM.stFile.textContent  = state.filename;
  DOM.stPage.textContent  = `페이지: ${state.currentPage} / ${state.numPages}`;
  DOM.stZoom.textContent  = Math.round(state.scale * 100) + '%';
  DOM.stTool.textContent  = TOOL_NAMES[state.currentTool] || state.currentTool;
  DOM.stAnn.textContent   = `주석: ${getAnnotationCount()}개`;
}

/* ============================================================
   KEYBOARD SHORTCUTS
   ============================================================ */
document.addEventListener('keydown', e => {
  // Don't interfere with text fields
  const tag = document.activeElement.tagName;
  const inInput = (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT');

  if (e.ctrlKey || e.metaKey) {
    switch(e.key.toLowerCase()) {
      case 'z': e.preventDefault(); undo(); break;
      case 'y': e.preventDefault(); redo(); break;
      case 's': e.preventDefault(); savePDF(); break;
      case 'o': e.preventDefault(); openFileDialog(); break;
      case 'p': e.preventDefault(); window.print(); break;
      case 'f': e.preventDefault(); toggleSearch(true); break;
      case '0': e.preventDefault(); setZoom('fit-page'); break;
      case '+': case '=': e.preventDefault(); document.getElementById('zoom-in-btn').click(); break;
      case '-': e.preventDefault(); document.getElementById('zoom-out-btn').click(); break;
    }
    return;
  }

  if (inInput) return;

  switch(e.key) {
    case 'ArrowLeft':
    case 'ArrowUp':   e.preventDefault(); goToPage(state.currentPage - 1); break;
    case 'ArrowRight':
    case 'ArrowDown': e.preventDefault(); goToPage(state.currentPage + 1); break;
    case 'Delete':
    case 'Backspace':
      if (state.selectedId) {
        const found = findAnnotation(state.selectedId);
        if (found) {
          pushUndo();
          removeAnnotation(state.selectedId, found.pageNum);
          rerenderPageAnnotations(found.pageNum);
          updateAnnotationsList(); updateStatus();
        }
      }
      break;
    case 'Escape':
      state.selectedId = null;
      rerenderAll();
      closeNotePopup();
      hideCtxMenu();
      if (!DOM.textInput.matches(':focus')) commitTextInput();
      break;
    case 'h': setTool('hand'); break;
    case 'v': setTool('select'); break;
    case 'u': setTool('highlight'); break;
    case 'i': setTool('underline'); break;
    case 'k': setTool('strikethrough'); break;
    case 't': setTool('text'); break;
    case 'n': setTool('note'); break;
    case 'r': setTool('rect'); break;
    case 'c': setTool('circle'); break;
    case 'a': setTool('arrow'); break;
    case 'l': setTool('line'); break;
    case 'd': setTool('draw'); break;
    case 'e': setTool('eraser'); break;
  }
});

/* ============================================================
   GLOBAL MOUSE-UP (for drag operations spanning canvases)
   ============================================================ */
document.addEventListener('mouseup', () => {
  if (state.dragState) {
    state.dragState = null;
    document.querySelectorAll('.ann-canvas').forEach(c => {
      c.style.cursor = TOOL_CURSORS[state.currentTool] || 'default';
    });
  }
});

/* ============================================================
   INIT
   ============================================================ */
function init() {
  updateUndoRedoButtons();
  DOM.colorBox.style.background = state.toolColor;
  setTool('hand');
  updateStatus();

  // Keyboard-accessible zoom with scroll wheel
  DOM.viewerCont.addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    if (e.deltaY < 0) document.getElementById('zoom-in-btn').click();
    else document.getElementById('zoom-out-btn').click();
  }, { passive: false });
}

init();
