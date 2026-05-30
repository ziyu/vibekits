import type { PointerEvent as ReactPointerEvent } from "react";
import { CheckCircle2, Pin, Plus, Save, StickyNote, X } from "lucide-react";
import type { NoteItem } from "../../types";

export function NotesBoard({
  notes,
  onAdd,
  onDelete,
  onDragStart,
  onPinDesktop,
  onUpdate
}: {
  notes: NoteItem[];
  onAdd: () => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string, event: ReactPointerEvent<HTMLDivElement>) => void;
  onPinDesktop: (note: NoteItem) => void;
  onUpdate: (id: string, patch: Partial<NoteItem>) => void;
}) {
  return (
    <section className="page-stack note-page">
      <div className="topbar">
        <div>
          <p className="eyebrow">Sticky notes</p>
          <h1>把脑内小纸条放到桌面上</h1>
        </div>
        <button className="primary-action" onClick={onAdd}>
          <Plus size={18} />
          新便签
        </button>
      </div>

      <div className="notes-board">
        {notes.map((note) => (
          <article className={`note-card note-${note.color}`} key={note.id} style={{ left: note.x, top: note.y }}>
            <div className="note-grip" onPointerDown={(event) => onDragStart(note.id, event)}>
              <Pin size={15} />
              <input
                aria-label="便签标题"
                value={note.title}
                onChange={(event) => onUpdate(note.id, { title: event.target.value })}
              />
              <button className="icon-button" onClick={() => onUpdate(note.id, { pinned: !note.pinned })}>
                {note.pinned ? <CheckCircle2 size={15} /> : <Pin size={15} />}
              </button>
              <button className="icon-button" onClick={() => onPinDesktop(note)} title="置顶到桌面">
                <StickyNote size={15} />
              </button>
              <button className="icon-button" onClick={() => onDelete(note.id)}>
                <X size={15} />
              </button>
            </div>
            <textarea
              aria-label="便签内容"
              value={note.body}
              onChange={(event) => onUpdate(note.id, { body: event.target.value })}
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
