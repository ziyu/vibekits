import { useEffect, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CheckCircle2, GripHorizontal, Pin, Plus, Save, StickyNote, X } from "lucide-react";
import type { WidgetManifest } from "@working-kit/shared";
import {
  staticReactWidgetModule,
  useWidgetStorage,
  type WidgetComponentProps,
  type WidgetOverlayComponentProps
} from "@working-kit/widget-react";

export const STICKY_NOTES_WIDGET_ID = "com.workingkit.sticky-notes";

const NOTES_KEY = "notes";

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  color: "sunbeam" | "mint" | "coral" | "sky";
  x: number;
  y: number;
  pinned: boolean;
  updatedAt: string;
}

export const stickyNotesManifest: WidgetManifest = {
  id: STICKY_NOTES_WIDGET_ID,
  name: "桌面便签",
  version: "1.0.0",
  description: "快速写下待办、灵感和工作碎片。",
  author: "Working Kit",
  entry: "notes.html",
  icon: "sticky-note",
  permissions: ["overlay", "storage", "settings"],
  defaultWindow: {
    kind: "note",
    width: 300,
    height: 240,
    position: "freeform",
    transparent: false,
    clickThrough: false
  },
  settingsSchema: {
    color: { type: "string", default: "sunbeam" },
    pinOnTop: { type: "boolean", default: true }
  }
};

export const initialNotes: NoteItem[] = [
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

export const stickyNotesDefaultSettings = {
  color: "sunbeam",
  pinOnTop: true
};

export const stickyNotesWidget = staticReactWidgetModule({
  manifest: stickyNotesManifest,
  contributions: [
    {
      slot: "nav.tab",
      id: `${STICKY_NOTES_WIDGET_ID}:notes`,
      label: "便签",
      icon: <StickyNote size={18} />,
      component: NotesBoard
    },
    {
      slot: "overlay.route",
      surface: "note",
      component: DesktopNoteOverlay
    }
  ]
});

function NotesBoard({ runtime }: WidgetComponentProps) {
  const [notes, setNotes] = useNotes(runtime);
  const [drag, setDrag] = useState<{ id: string; offsetX: number; offsetY: number } | null>(null);

  useEffect(() => {
    if (!drag) return;

    const onMove = (event: PointerEvent) => {
      setNotes((current) =>
        current.map((note) =>
          note.id === drag.id
            ? {
                ...note,
                x: Math.max(8, Math.min(780, event.clientX - drag.offsetX)),
                y: Math.max(8, Math.min(380, event.clientY - drag.offsetY)),
                updatedAt: new Date().toISOString()
              }
            : note
        )
      );
    };
    const onUp = () => setDrag(null);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag, setNotes]);

  const addNote = () => {
    setNotes((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        title: "新便签",
        body: "写点什么，先不用完美。",
        color: ["mint", "coral", "sky", "sunbeam"][current.length % 4] as NoteItem["color"],
        x: 72 + current.length * 28,
        y: 70 + current.length * 22,
        pinned: false,
        updatedAt: new Date().toISOString()
      }
    ]);
  };

  const updateNote = (id: string, patch: Partial<NoteItem>) => {
    setNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note))
    );
  };

  const deleteNote = (id: string) => {
    setNotes((current) => current.filter((note) => note.id !== id));
  };

  const beginNoteDrag = (id: string, event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget.closest(".note-card") as HTMLElement | null;
    const rect = target?.getBoundingClientRect();
    setDrag({
      id,
      offsetX: rect ? event.clientX - rect.left : 12,
      offsetY: rect ? event.clientY - rect.top : 12
    });
  };

  const pinNoteToDesktop = (note: NoteItem) => {
    const bounds = getScreenBounds();
    const maxX = Math.max(20, bounds.width - 340);
    const maxY = Math.max(20, bounds.height - 280);
    const clampedX = Math.min(maxX, Math.max(20, Math.round(note.x + 340)));
    const clampedY = Math.min(maxY, Math.max(20, Math.round(note.y + 140)));

    void runtime.overlay.open("note", {
      label: `note-${note.id}`,
      segments: [note.id],
      window: {
        width: 320,
        height: 260,
        x: bounds.left + clampedX,
        y: bounds.top + clampedY,
        clickThrough: false,
        transparent: true,
        focused: true
      }
    });
  };

  return (
    <section className="page-stack note-page">
      <div className="topbar">
        <div>
          <p className="eyebrow">Sticky notes</p>
          <h1>把脑内小纸条放到桌面上</h1>
        </div>
        <button className="primary-action" onClick={addNote}>
          <Plus size={18} />
          新便签
        </button>
      </div>

      <div className="notes-board">
        {notes.map((note) => (
          <article className={`note-card note-${note.color}`} key={note.id} style={{ left: note.x, top: note.y }}>
            <div className="note-grip" onPointerDown={(event) => beginNoteDrag(note.id, event)}>
              <Pin size={15} />
              <input
                aria-label="便签标题"
                value={note.title}
                onChange={(event) => updateNote(note.id, { title: event.target.value })}
              />
              <button className="icon-button" onClick={() => updateNote(note.id, { pinned: !note.pinned })}>
                {note.pinned ? <CheckCircle2 size={15} /> : <Pin size={15} />}
              </button>
              <button className="icon-button" onClick={() => pinNoteToDesktop(note)} title="置顶到桌面">
                <StickyNote size={15} />
              </button>
              <button className="icon-button" onClick={() => deleteNote(note.id)}>
                <X size={15} />
              </button>
            </div>
            <textarea
              aria-label="便签内容"
              value={note.body}
              onChange={(event) => updateNote(note.id, { body: event.target.value })}
            />
            <div className="note-foot">
              <Save size={14} />
              {new Date(note.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function DesktopNoteOverlay({ route, runtime }: WidgetOverlayComponentProps) {
  const [notes, setNotes] = useNotes(runtime);
  const noteId = route.segments[0] ?? "floating-note";
  const note = notes.find((item) => item.id === noteId) ?? createFallbackNote(noteId);

  const updateDesktopNote = (patch: Partial<NoteItem>) => {
    const next = { ...note, ...patch, updatedAt: new Date().toISOString() };
    setNotes((current) => {
      const exists = current.some((item) => item.id === noteId);
      return exists
        ? current.map((item) => (item.id === noteId ? next : item))
        : [...current, next];
    });
  };

  return (
    <main className="desktop-overlay desktop-note-overlay">
      <article className={`desktop-note-card note-${note.color}`}>
        <div className="note-grip desktop-note-grip">
          <Pin size={15} />
          <input
            aria-label="便签标题"
            value={note.title}
            onChange={(event) => updateDesktopNote({ title: event.target.value })}
          />
          <button className="icon-button" onClick={() => updateDesktopNote({ pinned: !note.pinned })} title="置顶状态">
            {note.pinned ? <CheckCircle2 size={15} /> : <Pin size={15} />}
          </button>
          <button className="icon-button" onClick={() => void runtime.window.closeCurrent()} title="关闭便签窗口">
            <X size={15} />
          </button>
          <button
            className="drag-handle"
            onPointerDown={(event) => {
              event.preventDefault();
              void runtime.window.startDrag();
            }}
            title="拖动便签"
          >
            <GripHorizontal size={15} />
          </button>
        </div>
        <textarea
          aria-label="便签内容"
          value={note.body}
          onChange={(event) => updateDesktopNote({ body: event.target.value })}
        />
        <div className="note-foot">
          <Save size={14} />
          已置顶到桌面
        </div>
      </article>
    </main>
  );
}

function useNotes(runtime: WidgetComponentProps["runtime"]) {
  return useWidgetStorage<NoteItem[]>(runtime, NOTES_KEY, initialNotes);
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

function getScreenBounds() {
  const screenWithOffsets = window.screen as Screen & { availLeft?: number; availTop?: number };

  return {
    left: screenWithOffsets.availLeft ?? 0,
    top: screenWithOffsets.availTop ?? 0,
    width: window.screen.availWidth || window.innerWidth,
    height: window.screen.availHeight || window.innerHeight
  };
}
