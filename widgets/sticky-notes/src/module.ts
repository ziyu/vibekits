import type { WidgetModuleMountContext, WidgetRuntime } from "@working-kit/widget-sdk";

const NOTES_KEY = "notes";
const colors = ["sunbeam", "mint", "coral", "sky"] as const;

interface NoteItem {
  id: string;
  title: string;
  body: string;
  color: (typeof colors)[number];
  x: number;
  y: number;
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
    pinned: true,
    updatedAt: new Date().toISOString()
  }
];

export function mount(context: WidgetModuleMountContext) {
  const { container, route, runtime, surface } = context;
  injectStyles();
  container.className = "wk-notes-widget";

  if (surface.id === "note") renderDesktopNote(container, runtime, route?.segments[0] ?? "floating-note");
  else renderBoard(container, runtime);

  return () => container.replaceChildren();
}

function renderBoard(container: HTMLElement, runtime: WidgetRuntime) {
  const notes = getNotes(runtime);
  const board = el("div", { className: "notes-board" });
  const addButton = el("button", { className: "primary-action", onClick: () => addNote(runtime, container) }, ["+ 新便签"]);

  for (const note of notes) {
    board.append(renderNoteCard(note, runtime, container));
  }

  container.replaceChildren(
    el("section", { className: "note-page" }, [
      el("div", { className: "note-toolbar" }, [
        el("div", {}, [el("p", { className: "eyebrow" }, ["Sticky notes"]), el("h2", {}, ["把脑内小纸条放到桌面上"])]),
        addButton
      ]),
      board
    ])
  );
}

function renderNoteCard(note: NoteItem, runtime: WidgetRuntime, container: HTMLElement) {
  const card = el("article", {
    className: `note-card note-${note.color}`,
    style: `left: ${note.x}px; top: ${note.y}px;`
  });
  const title = el("input", { ariaLabel: "便签标题", value: note.title });
  const body = el("textarea", { ariaLabel: "便签内容" }, [note.body]);

  title.addEventListener("input", () => updateNote(runtime, note.id, { title: title.value }));
  body.addEventListener("input", () => updateNote(runtime, note.id, { body: body.value }));

  const grip = el("div", { className: "note-grip" }, [
    el("span", {}, ["📌"]),
    title,
    iconButton(note.pinned ? "✓" : "📌", () => updateAndRender(runtime, container, note.id, { pinned: !note.pinned }), "置顶状态"),
    iconButton("▣", () => pinNoteToDesktop(runtime, note), "置顶到桌面"),
    iconButton("×", () => deleteAndRender(runtime, container, note.id), "删除")
  ]);
  grip.addEventListener("pointerdown", (event) => beginBoardDrag(event, runtime, container, note.id));

  card.append(
    grip,
    body,
    el("div", { className: "note-foot" }, [`保存于 ${formatTime(note.updatedAt)}`])
  );
  return card;
}

function renderDesktopNote(container: HTMLElement, runtime: WidgetRuntime, noteId: string) {
  const note = getNotes(runtime).find((item) => item.id === noteId) ?? createFallbackNote(noteId);
  const title = el("input", { ariaLabel: "便签标题", value: note.title });
  const body = el("textarea", { ariaLabel: "便签内容" }, [note.body]);

  title.addEventListener("input", () => upsertNote(runtime, noteId, { ...note, title: title.value }));
  body.addEventListener("input", () => upsertNote(runtime, noteId, { ...note, body: body.value }));

  container.replaceChildren(
    el("main", { className: "desktop-note-overlay" }, [
      el("article", { className: `desktop-note-card note-${note.color}` }, [
        el("div", { className: "note-grip desktop-note-grip" }, [
          el("span", {}, ["📌"]),
          title,
          iconButton(note.pinned ? "✓" : "📌", () => upsertNote(runtime, noteId, { ...note, pinned: !note.pinned }), "置顶状态"),
          iconButton("×", () => runtime.window.closeCurrent(), "关闭便签窗口"),
          el("button", {
            className: "drag-handle",
            onPointerDown: (event: PointerEvent) => {
              event.preventDefault();
              void runtime.window.startDrag();
            },
            title: "拖动便签"
          }, ["↔"])
        ]),
        body,
        el("div", { className: "note-foot" }, ["已置顶到桌面"])
      ])
    ])
  );
}

function beginBoardDrag(event: PointerEvent, runtime: WidgetRuntime, container: HTMLElement, noteId: string) {
  const target = (event.currentTarget as HTMLElement).closest(".note-card") as HTMLElement | null;
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const offsetX = event.clientX - rect.left;
  const offsetY = event.clientY - rect.top;

  const onMove = (moveEvent: PointerEvent) => {
    updateNote(runtime, noteId, {
      x: Math.max(8, Math.min(780, moveEvent.clientX - offsetX)),
      y: Math.max(8, Math.min(420, moveEvent.clientY - offsetY))
    });
    const note = getNotes(runtime).find((item) => item.id === noteId);
    if (note) target.style.cssText = `left: ${note.x}px; top: ${note.y}px;`;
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
  return runtime.overlay.open("note", {
    label: `note-${note.id}`,
    segments: [note.id],
    window: {
      width: 320,
      height: 260,
      x: bounds.left + Math.min(maxX, Math.max(20, Math.round(note.x + 340))),
      y: bounds.top + Math.min(maxY, Math.max(20, Math.round(note.y + 140))),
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

function updateNote(runtime: WidgetRuntime, id: string, patch: Partial<NoteItem>) {
  setNotes(runtime, getNotes(runtime).map((note) => note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note));
}

function upsertNote(runtime: WidgetRuntime, noteId: string, note: NoteItem) {
  const next = { ...note, id: noteId, updatedAt: new Date().toISOString() };
  const notes = getNotes(runtime);
  setNotes(runtime, notes.some((item) => item.id === noteId) ? notes.map((item) => item.id === noteId ? next : item) : [...notes, next]);
}

function getNotes(runtime: WidgetRuntime) {
  return runtime.storage.get<NoteItem[]>(NOTES_KEY, initialNotes);
}

function setNotes(runtime: WidgetRuntime, notes: NoteItem[]) {
  runtime.storage.set(NOTES_KEY, notes);
}

function createFallbackNote(noteId: string): NoteItem {
  return {
    id: noteId,
    title: "桌面便签",
    body: "这个便签已经置顶到桌面上。",
    color: "sunbeam",
    x: 80,
    y: 80,
    pinned: true,
    updatedAt: new Date().toISOString()
  };
}

function iconButton(label: string, onClick: EventListener, title: string) {
  return el("button", { className: "icon-button", onClick, title }, [label]);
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
  if (document.getElementById("wk-notes-widget-style")) return;
  const style = document.createElement("style");
  style.id = "wk-notes-widget-style";
  style.textContent = `
    .wk-notes-widget { color: #20242b; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; height: 100%; width: 100%; }
    .note-page { display: grid; gap: 16px; height: 100%; min-height: 0; }
    .note-toolbar { align-items: center; display: flex; justify-content: space-between; }
    .note-toolbar h2, .note-toolbar p { margin: 0; }
    .eyebrow { color: #5c6270; font-size: 12px; font-weight: 900; text-transform: uppercase; }
    .primary-action { background: #20242b; border: 2px solid #20242b; border-radius: 8px; box-shadow: 4px 4px 0 rgba(32,36,43,.24); color: #fff; cursor: pointer; font: inherit; font-weight: 900; padding: 10px 14px; }
    .notes-board { background: rgba(255,255,255,.42); border: 2px dashed rgba(32,36,43,.35); border-radius: 8px; min-height: 460px; overflow: hidden; position: relative; }
    .note-card, .desktop-note-card { border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 rgba(32,36,43,.24); box-sizing: border-box; display: grid; grid-template-rows: auto 1fr auto; overflow: hidden; }
    .note-card { height: 220px; position: absolute; width: 280px; }
    .desktop-note-card { height: 100%; width: 100%; }
    .note-sunbeam { background: #fff7ca; }
    .note-mint { background: #dff8ef; }
    .note-coral { background: #ffd9c9; }
    .note-sky { background: #d9edff; }
    .note-grip { align-items: center; background: rgba(255,255,255,.46); border-bottom: 2px solid rgba(32,36,43,.3); cursor: grab; display: grid; gap: 6px; grid-template-columns: auto 1fr auto auto auto; padding: 8px; }
    .desktop-note-grip { grid-template-columns: auto 1fr auto auto auto; }
    .note-grip input { background: transparent; border: 0; color: #20242b; font: inherit; font-weight: 900; min-width: 0; outline: 0; }
    textarea { background: transparent; border: 0; box-sizing: border-box; color: #20242b; font: inherit; line-height: 1.35; outline: 0; padding: 12px; resize: none; width: 100%; }
    .note-foot { align-items: center; color: #5c6270; display: flex; font-size: 12px; font-weight: 800; gap: 6px; padding: 8px 10px; }
    .desktop-note-overlay { background: transparent; height: 100%; width: 100%; }
    .icon-button, .drag-handle { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; cursor: pointer; display: flex; font: inherit; font-weight: 900; height: 30px; justify-content: center; width: 30px; }
    .drag-handle { cursor: move; }
  `;
  document.head.append(style);
}
