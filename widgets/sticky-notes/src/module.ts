import type { WidgetModuleMountContext, WidgetRuntime } from "@vibekits/widget-sdk";

const NOTES_KEY = "notes";
const NOTES_CHANGED_EVENT = "notes-changed";
const NOTES_CHANNEL_ORIGIN = crypto.randomUUID();
const colors = ["sunbeam", "mint", "coral", "sky"] as const;
const DEFAULT_NOTE_WIDTH = 280;
const DEFAULT_NOTE_HEIGHT = 220;
const MIN_NOTE_WIDTH = 220;
const MIN_NOTE_HEIGHT = 170;

interface NoteItem {
  id: string;
  title: string;
  body: string;
  color: (typeof colors)[number];
  x: number;
  y: number;
  width?: number;
  height?: number;
  floatingX?: number;
  floatingY?: number;
  floatingWidth?: number;
  floatingHeight?: number;
  pinned: boolean;
  updatedAt: string;
}

const initialNotes: NoteItem[] = [
  {
    id: "note-1",
    title: "今天别忘了",
    body: "把会议结论收一下，顺手给未来的自己留条路。",
    color: "sunbeam",
    x: 28,
    y: 34,
    width: DEFAULT_NOTE_WIDTH,
    height: DEFAULT_NOTE_HEIGHT,
    pinned: true,
    updatedAt: new Date().toISOString()
  }
];

export function mount(context: WidgetModuleMountContext) {
  const { container, contribution, route, runtime, surface } = context;
  injectStyles();
  container.className = "vk-notes-widget";

  let cleanup = () => {};
  if (contribution?.slot === "background" || surface.id === "background") return mountBackground(runtime);
  if (surface.id === "note") {
    renderDesktopNote(container, runtime, route?.segments[0] ?? "floating-note");
  } else {
    renderBoard(container, runtime);
    cleanup = subscribeToNotesChanges(runtime, () => renderBoard(container, runtime));
  }

  return () => {
    cleanup();
    container.replaceChildren();
  };
}

function mountBackground(runtime: WidgetRuntime) {
  for (const note of getNotes(runtime).filter((item) => item.pinned)) {
    void openDesktopNote(runtime, note);
  }
  return () => {};
}

function renderBoard(container: HTMLElement, runtime: WidgetRuntime) {
  const notes = getNotes(runtime);
  const localNotes = notes.filter((note) => !note.pinned);
  const floatingCount = notes.length - localNotes.length;
  const board = el("div", { className: "notes-board" });
  const addButton = el("button", { className: "note-add-button", onClick: () => addNote(runtime, container) }, ["+ 新便签"]);

  for (const note of localNotes) {
    board.append(renderNoteCard(note, runtime, container));
  }
  if (localNotes.length === 0) {
    board.append(el("div", { className: "notes-empty" }, [
      el("strong", {}, ["容器里没有便签"]),
      el("span", {}, [floatingCount > 0 ? `${floatingCount} 张便签已悬浮到桌面。` : "新建一张便签，或者把悬浮便签收回。"])
    ]));
  }

  container.replaceChildren(
    el("section", { className: "note-page" }, [
      el("div", { className: "note-toolbar" }, [
        el("div", { className: "note-toolbar-copy" }, [
          el("p", { className: "eyebrow" }, ["Sticky notes"]),
          el("h2", {}, ["把脑内小纸条放到桌面上"]),
          el("span", {}, [`${localNotes.length} 张在容器中 · ${floatingCount} 张已悬浮`])
        ]),
        addButton
      ]),
      board
    ])
  );
}

function renderNoteCard(note: NoteItem, runtime: WidgetRuntime, container: HTMLElement) {
  const card = el("article", {
    className: `note-card note-${note.color}`,
    style: `left: ${note.x}px; top: ${note.y}px; width: ${note.width ?? DEFAULT_NOTE_WIDTH}px; height: ${note.height ?? DEFAULT_NOTE_HEIGHT}px;`
  });
  const title = editableTitle(note.title, (titleValue) => updateNote(runtime, note.id, { title: titleValue }));
  const body = el("textarea", { ariaLabel: "便签内容" }, [note.body]);
  const resizeHandle = el("button", { className: "note-resize-handle", title: "调整便签大小", ariaLabel: "调整便签大小" }, []);

  stopBoardDrag(body);
  stopBoardDrag(resizeHandle);
  body.addEventListener("input", () => updateNote(runtime, note.id, { body: body.value }));
  resizeHandle.addEventListener("pointerdown", (event) => beginBoardResize(event as PointerEvent, runtime, container, note.id));

  const grip = el("div", { className: "note-grip" }, [
    el("span", {}, ["📌"]),
    title,
    iconButton("↗", () => {
      void pinNoteToDesktop(runtime, note);
      renderBoard(container, runtime);
    }, "悬浮到桌面"),
    iconButton("×", () => deleteAndRender(runtime, container, note.id), "删除")
  ]);
  grip.addEventListener("pointerdown", (event) => beginBoardDrag(event, runtime, container, note.id));

  card.append(
    grip,
    body,
    el("div", { className: "note-foot" }, [
      el("span", {}, [`保存于 ${formatTime(note.updatedAt)}`]),
      resizeHandle
    ])
  );
  return card;
}

function renderDesktopNote(container: HTMLElement, runtime: WidgetRuntime, noteId: string) {
  const note = getNotes(runtime).find((item) => item.id === noteId) ?? createFallbackNote(noteId);
  const title = editableTitle(note.title, (titleValue) => updateNote(runtime, noteId, { title: titleValue }));
  const body = el("textarea", { ariaLabel: "便签内容" }, [note.body]);
  const resizeHandle = el("button", { className: "note-resize-handle desktop-note-resize-handle", title: "调整便签大小", ariaLabel: "调整便签大小" }, []);

  stopBoardDrag(body);
  stopBoardDrag(resizeHandle);
  body.addEventListener("input", () => updateNote(runtime, noteId, { body: body.value }));
  resizeHandle.addEventListener("pointerdown", (event) => beginDesktopResize(event as PointerEvent, runtime, noteId));

  container.replaceChildren(
    el("main", { className: "desktop-note-overlay" }, [
      el("article", { className: `desktop-note-card note-${note.color}` }, [
        el("div", { className: "note-grip desktop-note-grip" }, [
          el("span", {}, ["📌"]),
          title,
          iconButton("↙", () => {
            updateNote(runtime, noteId, { pinned: false });
            void runtime.window.closeCurrent();
          }, "收回到容器"),
          iconButton("×", () => {
            updateNote(runtime, noteId, { pinned: false });
            void runtime.window.closeCurrent();
          }, "收回并关闭便签窗口")
        ]),
        body,
        resizeHandle
      ])
    ])
  );

  const grip = container.querySelector(".desktop-note-grip") as HTMLElement | null;
  grip?.addEventListener("pointerdown", (event) => {
    beginDesktopDrag(event as PointerEvent, runtime, noteId);
  });
}

function beginDesktopDrag(event: PointerEvent, runtime: WidgetRuntime, noteId: string) {
  if ((event.target as HTMLElement | null)?.closest("button, textarea")) return;
  event.preventDefault();

  const savePosition = () => {
    window.removeEventListener("pointerup", savePosition);
    window.removeEventListener("mouseup", savePosition);
    window.setTimeout(() => {
      void saveCurrentFloatingPosition(runtime, noteId);
    }, 80);
  };

  window.addEventListener("pointerup", savePosition, { once: true });
  window.addEventListener("mouseup", savePosition, { once: true });
  Promise.resolve(runtime.window.startDrag()).finally(() => window.setTimeout(() => {
    void saveCurrentFloatingPosition(runtime, noteId);
  }, 160));
  for (const delay of [500, 1200, 2500]) {
    window.setTimeout(() => {
      void saveCurrentFloatingPosition(runtime, noteId);
    }, delay);
  }
}

async function saveCurrentFloatingPosition(runtime: WidgetRuntime, noteId: string) {
  const position = await runtime.window.positionCurrent();
  if (!position) return;
  updateNote(runtime, noteId, {
    floatingX: position.x,
    floatingY: position.y,
    pinned: true
  });
}

function beginDesktopResize(event: PointerEvent, runtime: WidgetRuntime, noteId: string) {
  event.preventDefault();
  const startX = event.clientX;
  const startY = event.clientY;
  const startWidth = window.innerWidth;
  const startHeight = window.innerHeight;

  const onMove = (moveEvent: PointerEvent) => {
    const width = Math.round(Math.max(MIN_NOTE_WIDTH, startWidth + moveEvent.clientX - startX));
    const height = Math.round(Math.max(MIN_NOTE_HEIGHT, startHeight + moveEvent.clientY - startY));
    void runtime.window.resizeCurrent({ width, height });
    updateNote(runtime, noteId, {
      floatingWidth: width,
      floatingHeight: height,
      pinned: true
    }, { notify: false });
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, { once: true });
}

function beginBoardDrag(event: PointerEvent, runtime: WidgetRuntime, container: HTMLElement, noteId: string) {
  if ((event.target as HTMLElement | null)?.closest("button, input, textarea")) return;
  event.preventDefault();
  const target = (event.currentTarget as HTMLElement).closest(".note-card") as HTMLElement | null;
  if (!target) return;
  const board = target.parentElement;
  if (!board) return;
  const rect = target.getBoundingClientRect();
  const boardRect = board.getBoundingClientRect();
  const offsetX = event.clientX - rect.left;
  const offsetY = event.clientY - rect.top;
  target.setPointerCapture?.(event.pointerId);

  const onMove = (moveEvent: PointerEvent) => {
    const boardWidth = board.clientWidth;
    const boardHeight = board.clientHeight;
    const maxX = Math.max(8, boardWidth - target.offsetWidth - 8);
    const maxY = Math.max(8, boardHeight - target.offsetHeight - 8);
    updateNote(runtime, noteId, {
      x: Math.max(8, Math.min(maxX, moveEvent.clientX - boardRect.left - offsetX)),
      y: Math.max(8, Math.min(maxY, moveEvent.clientY - boardRect.top - offsetY))
    }, { notify: false });
    const note = getNotes(runtime).find((item) => item.id === noteId);
    if (note) {
      target.style.left = `${note.x}px`;
      target.style.top = `${note.y}px`;
    }
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    renderBoard(container, runtime);
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, { once: true });
}

function beginBoardResize(event: PointerEvent, runtime: WidgetRuntime, container: HTMLElement, noteId: string) {
  event.preventDefault();
  const target = (event.currentTarget as HTMLElement).closest(".note-card") as HTMLElement | null;
  if (!target) return;
  const board = target.parentElement;
  if (!board) return;

  const note = getNotes(runtime).find((item) => item.id === noteId);
  if (!note) return;

  const startX = event.clientX;
  const startY = event.clientY;
  const startWidth = target.offsetWidth;
  const startHeight = target.offsetHeight;

  const onMove = (moveEvent: PointerEvent) => {
    const maxWidth = Math.max(MIN_NOTE_WIDTH, board.clientWidth - note.x - 8);
    const maxHeight = Math.max(MIN_NOTE_HEIGHT, board.clientHeight - note.y - 8);
    const width = clamp(Math.round(startWidth + moveEvent.clientX - startX), MIN_NOTE_WIDTH, maxWidth);
    const height = clamp(Math.round(startHeight + moveEvent.clientY - startY), MIN_NOTE_HEIGHT, maxHeight);
    updateNote(runtime, noteId, { width, height }, { notify: false });
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    renderBoard(container, runtime);
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, { once: true });
}

function addNote(runtime: WidgetRuntime, container: HTMLElement) {
  const notes = getNotes(runtime);
  const note: NoteItem = {
    id: crypto.randomUUID(),
    title: "新便签",
    body: "写点什么，先不用完美。",
    color: colors[notes.length % colors.length] ?? "sunbeam",
    x: 72 + notes.length * 28,
    y: 70 + notes.length * 22,
    width: DEFAULT_NOTE_WIDTH,
    height: DEFAULT_NOTE_HEIGHT,
    pinned: false,
    updatedAt: new Date().toISOString()
  };
  setNotes(runtime, [...notes, note]);
  renderBoard(container, runtime);
}

function pinNoteToDesktop(runtime: WidgetRuntime, note: NoteItem) {
  const bounds = getScreenBounds();
  const maxX = Math.max(20, bounds.width - 340);
  const maxY = Math.max(20, bounds.height - 280);
  const floatingX = bounds.left + Math.min(maxX, Math.max(20, Math.round(note.floatingX ?? note.x + 340)));
  const floatingY = bounds.top + Math.min(maxY, Math.max(20, Math.round(note.floatingY ?? note.y + 140)));
  const next = {
    ...note,
    pinned: true,
    floatingX,
    floatingY,
    floatingWidth: note.floatingWidth ?? note.width ?? DEFAULT_NOTE_WIDTH,
    floatingHeight: note.floatingHeight ?? note.height ?? DEFAULT_NOTE_HEIGHT
  };
  updateNote(runtime, note.id, next);
  return openDesktopNote(runtime, next);
}

function openDesktopNote(runtime: WidgetRuntime, note: NoteItem) {
  const bounds = getScreenBounds();
  const width = Math.max(MIN_NOTE_WIDTH, Math.round(note.floatingWidth ?? note.width ?? DEFAULT_NOTE_WIDTH));
  const height = Math.max(MIN_NOTE_HEIGHT, Math.round(note.floatingHeight ?? note.height ?? DEFAULT_NOTE_HEIGHT));
  const maxX = Math.max(bounds.left + 20, bounds.left + bounds.width - width - 20);
  const maxY = Math.max(bounds.top + 20, bounds.top + bounds.height - height - 20);
  const x = clamp(Math.round(note.floatingX ?? bounds.left + 120), bounds.left + 20, maxX);
  const y = clamp(Math.round(note.floatingY ?? bounds.top + 120), bounds.top + 20, maxY);

  return runtime.overlay.open("note", {
    label: `note-${note.id}`,
    segments: [note.id],
    window: {
      width,
      height,
      x,
      y,
      clickThrough: false,
      transparent: true,
      focused: true,
      decorations: false,
      resizable: false
    }
  });
}

function updateAndRender(runtime: WidgetRuntime, container: HTMLElement, id: string, patch: Partial<NoteItem>) {
  updateNote(runtime, id, patch);
  renderBoard(container, runtime);
}

function deleteAndRender(runtime: WidgetRuntime, container: HTMLElement, id: string) {
  setNotes(runtime, getNotes(runtime).filter((note) => note.id !== id));
  renderBoard(container, runtime);
}

function updateNote(runtime: WidgetRuntime, id: string, patch: Partial<NoteItem>, options: { notify?: boolean } = {}) {
  setNotes(
    runtime,
    getNotes(runtime).map((note) => note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note),
    options
  );
}

function upsertNote(runtime: WidgetRuntime, noteId: string, note: NoteItem) {
  const next = { ...note, id: noteId, updatedAt: new Date().toISOString() };
  const notes = getNotes(runtime);
  setNotes(runtime, notes.some((item) => item.id === noteId) ? notes.map((item) => item.id === noteId ? next : item) : [...notes, next]);
}

function getNotes(runtime: WidgetRuntime) {
  return runtime.storage.get<NoteItem[]>(NOTES_KEY, initialNotes);
}

function setNotes(runtime: WidgetRuntime, notes: NoteItem[], options: { notify?: boolean } = {}) {
  runtime.storage.set(NOTES_KEY, notes);
  if (options.notify === false) return;
  runtime.events.emit(NOTES_CHANGED_EVENT);
  broadcastNotesChanged(runtime);
}

function subscribeToNotesChanges(runtime: WidgetRuntime, onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey(runtime)) onChange();
  };
  window.addEventListener("storage", onStorage);

  const channel = createNotesChannel(runtime);
  const onMessage = (event: MessageEvent) => {
    if ((event.data as { origin?: string } | null)?.origin !== NOTES_CHANNEL_ORIGIN) onChange();
  };
  channel?.addEventListener("message", onMessage);

  return () => {
    window.removeEventListener("storage", onStorage);
    channel?.removeEventListener("message", onMessage);
    channel?.close();
  };
}

function broadcastNotesChanged(runtime: WidgetRuntime) {
  const channel = createNotesChannel(runtime);
  if (!channel) return;
  channel.postMessage({ type: NOTES_CHANGED_EVENT, origin: NOTES_CHANNEL_ORIGIN });
  channel.close();
}

function createNotesChannel(runtime: WidgetRuntime) {
  if (typeof BroadcastChannel === "undefined") return null;
  return new BroadcastChannel(`vibekits.widget.${runtime.widgetId}.notes`);
}

function storageKey(runtime: WidgetRuntime) {
  return `vibekits.widget.${runtime.widgetId}.storage.${NOTES_KEY}`;
}

function createFallbackNote(noteId: string): NoteItem {
  return {
    id: noteId,
    title: "桌面便签",
    body: "这个便签已经置顶到桌面上。",
    color: "sunbeam",
    x: 80,
    y: 80,
    width: DEFAULT_NOTE_WIDTH,
    height: DEFAULT_NOTE_HEIGHT,
    floatingX: 120,
    floatingY: 120,
    floatingWidth: DEFAULT_NOTE_WIDTH,
    floatingHeight: DEFAULT_NOTE_HEIGHT,
    pinned: true,
    updatedAt: new Date().toISOString()
  };
}

function editableTitle(value: string, onCommit: (value: string) => void) {
  const title = el("strong", { className: "note-title", title: value }, [value]);
  title.addEventListener("dblclick", (event) => {
    event.preventDefault();
    event.stopPropagation();

    const input = el("input", {
      ariaLabel: "便签标题",
      className: "note-title-input",
      value
    }) as HTMLInputElement;
    stopBoardDrag(input);

    let canceled = false;
    const commit = () => {
      if (canceled) return;
      const next = input.value.trim() || "新便签";
      title.textContent = next;
      title.title = next;
      onCommit(next);
      input.replaceWith(title);
    };

    input.addEventListener("blur", commit, { once: true });
    input.addEventListener("keydown", (keyEvent) => {
      if (keyEvent.key === "Enter") input.blur();
      if (keyEvent.key === "Escape") {
        canceled = true;
        input.replaceWith(title);
      }
    });

    title.replaceWith(input);
    input.focus();
    input.select();
  });
  return title;
}

function iconButton(label: string, onClick: EventListener, title: string) {
  const button = el("button", { className: "icon-button", title }, [label]);
  stopBoardDrag(button);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick(event);
  });
  return button;
}

function stopBoardDrag(node: HTMLElement) {
  node.addEventListener("pointerdown", (event) => event.stopPropagation());
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

function getScreenBounds() {
  const screenWithOffsets = window.screen as Screen & { availLeft?: number; availTop?: number };
  return {
    left: screenWithOffsets.availLeft ?? 0,
    top: screenWithOffsets.availTop ?? 0,
    width: window.screen.availWidth || window.innerWidth,
    height: window.screen.availHeight || window.innerHeight
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, children: Array<Node | string> = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === "style") node.setAttribute("style", String(value));
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key in node) (node as unknown as Record<string, unknown>)[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) node.append(child instanceof Node ? child : document.createTextNode(child));
  return node;
}

function injectStyles() {
  if (document.getElementById("vk-notes-widget-style")) return;
  const style = document.createElement("style");
  style.id = "vk-notes-widget-style";
  style.textContent = `
    .vk-notes-widget { color: #20242b; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; height: 100%; width: 100%; }
    .vk-notes-widget, .vk-notes-widget * { box-sizing: border-box; }
    .note-page { display: grid; gap: 20px; grid-template-rows: auto minmax(0, 1fr); height: 100%; min-height: 0; padding: 22px 24px 26px; }
    .note-toolbar { align-items: flex-start; display: flex; gap: 18px; justify-content: space-between; padding: 0; }
    .note-toolbar-copy { display: grid; gap: 4px; min-width: 0; }
    .note-toolbar h2, .note-toolbar p { margin: 0; }
    .note-toolbar h2 { font-size: 20px; line-height: 1.18; }
    .note-toolbar-copy > span { color: #5c6270; font-size: 12px; font-weight: 900; }
    .eyebrow { color: #5c6270; font-size: 12px; font-weight: 900; line-height: 1; text-transform: uppercase; }
    .note-add-button { align-items: center; background: #20242b; border: 2px solid #20242b; border-radius: 8px; box-shadow: 4px 4px 0 rgba(32,36,43,.24); color: #fff; cursor: pointer; display: inline-flex; flex: 0 0 auto; font: inherit; font-weight: 900; justify-content: center; line-height: 1; min-height: 40px; padding: 0 14px; white-space: nowrap; }
    .notes-board { align-items: center; background: rgba(255,255,255,.42); border: 2px dashed rgba(32,36,43,.35); border-radius: 8px; display: block; min-height: 0; overflow: hidden; position: relative; }
    .notes-empty { color: #5c6270; display: grid; gap: 4px; left: 50%; place-items: center; position: absolute; text-align: center; top: 50%; transform: translate(-50%, -50%); }
    .notes-empty strong { color: #20242b; font-size: 18px; }
    .notes-empty span { font-size: 13px; font-weight: 800; }
    .note-card, .desktop-note-card { border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 rgba(32,36,43,.24); box-sizing: border-box; display: grid; overflow: hidden; }
    .note-card { grid-template-rows: auto minmax(0, 1fr) auto; height: 220px; position: absolute; width: 280px; }
    .desktop-note-card { grid-template-rows: auto minmax(0, 1fr) auto; height: 100%; width: 100%; }
    .note-sunbeam { background: #fff7ca; }
    .note-mint { background: #dff8ef; }
    .note-coral { background: #ffd9c9; }
    .note-sky { background: #d9edff; }
    .note-grip { align-items: center; background: rgba(255,255,255,.46); border-bottom: 2px solid rgba(32,36,43,.3); cursor: grab; display: grid; gap: 8px; grid-template-columns: auto minmax(0, 1fr) auto auto; padding: 8px; }
    .desktop-note-grip { grid-template-columns: auto minmax(0, 1fr) auto auto; }
    .note-title { color: #20242b; display: block; font: inherit; font-weight: 900; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .note-title-input { background: rgba(255,255,255,.72); border: 2px solid rgba(32,36,43,.35); border-radius: 6px; color: #20242b; font: inherit; font-weight: 900; min-width: 0; outline: 0; padding: 2px 6px; width: 100%; }
    textarea { background: transparent; border: 0; box-sizing: border-box; color: #20242b; font: inherit; line-height: 1.35; outline: 0; padding: 12px; resize: none; width: 100%; }
    .note-foot { align-items: center; color: #5c6270; display: flex; font-size: 12px; font-weight: 800; gap: 6px; justify-content: space-between; padding: 8px 10px; }
    .desktop-note-overlay { background: transparent; height: 100%; width: 100%; }
    .icon-button { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; cursor: pointer; display: flex; flex: 0 0 auto; font: inherit; font-weight: 900; height: 30px; justify-content: center; line-height: 1; width: 30px; }
    .note-resize-handle { background: transparent; border: 0; cursor: nwse-resize; flex: 0 0 auto; height: 22px; margin: -2px -4px -4px 0; padding: 0; position: relative; width: 22px; }
    .note-resize-handle::before, .note-resize-handle::after { background: rgba(32,36,43,.6); border-radius: 999px; bottom: 4px; content: ""; height: 2px; position: absolute; right: 2px; transform: rotate(-45deg); transform-origin: right center; }
    .note-resize-handle::before { width: 16px; }
    .note-resize-handle::after { bottom: 9px; width: 10px; }
    .desktop-note-resize-handle { justify-self: end; margin: 0 6px 6px 0; }
  `;
  document.head.append(style);
}
