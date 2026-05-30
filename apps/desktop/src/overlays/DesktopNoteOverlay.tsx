import { useState } from "react";
import { CheckCircle2, GripHorizontal, Pin, Save, X } from "lucide-react";
import { initialNotes, STORAGE_KEYS } from "../constants";
import { loadJson, saveJson } from "../lib/storage";
import type { NoteItem } from "../types";
import { closeCurrentWindow, startDesktopWindowDrag } from "./windowControls";

export function DesktopNoteOverlay({ noteId }: { noteId: string }) {
  const [note, setNote] = useState<NoteItem>(() => {
    const notes = loadJson(STORAGE_KEYS.notes, initialNotes);
    return notes.find((item) => item.id === noteId) ?? {
      id: noteId,
      title: "桌面便签",
      body: "这个便签已经置顶到桌面上。",
      color: "sunbeam",
      x: 80,
      y: 80,
      pinned: true,
      updatedAt: new Date().toISOString()
    };
  });

  const updateDesktopNote = (patch: Partial<NoteItem>) => {
    const next = { ...note, ...patch, updatedAt: new Date().toISOString() };
    setNote(next);

    const notes = loadJson(STORAGE_KEYS.notes, initialNotes);
    const exists = notes.some((item) => item.id === noteId);
    const nextNotes = exists
      ? notes.map((item) => (item.id === noteId ? next : item))
      : [...notes, next];
    saveJson(STORAGE_KEYS.notes, nextNotes);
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
          <button className="icon-button" onClick={() => void closeCurrentWindow()} title="关闭便签窗口">
            <X size={15} />
          </button>
          <button
            className="drag-handle"
            onPointerDown={(event) => {
              event.preventDefault();
              void startDesktopWindowDrag();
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
