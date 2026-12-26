import { FormEvent, useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  BookOpen,
  Check,
  Eye,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Card, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatRelative } from '../lib/format';

interface Note {
  id: string;
  title: string;
  contentMd: string;
  lessonId?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CourseOption {
  id: string;
  title: string;
}

interface LessonOption {
  id: string;
  title: string;
  position: number;
}

export default function Notes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [preview, setPreview] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/courses')
      .then((res) => setCourses(res.data.courses || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!courseId) {
      setLessons([]);
      setLessonId('');
      return;
    }
    api
      .get('/lessons', { params: { courseId } })
      .then((res) => setLessons(res.data.lessons || []))
      .catch(() => setLessons([]));
  }, [courseId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timeout = setTimeout(() => {
      const params: Record<string, string> = {};
      if (search.trim()) params.q = search.trim();
      api
        .get('/notes', { params })
        .then((res) => {
          if (!cancelled) setNotes(res.data.notes || []);
        })
        .catch((error) => {
          if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load notes'));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [search]);

  const resetForm = () => {
    setTitle('');
    setContentMd('');
    setCourseId('');
    setLessonId('');
    setPreview(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        contentMd: contentMd.trim(),
      };
      if (lessonId) payload.lessonId = lessonId;
      const res = await api.post('/notes', payload);
      setNotes((prev) => [res.data.note, ...prev]);
      toast.success('Note created!');
      resetForm();
      setShowForm(false);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to create note'));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (note: Note) => {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.contentMd);
  };

  const saveEdit = async (id: string) => {
    setEditBusy(true);
    try {
      const res = await api.patch(`/notes/${id}`, {
        title: editTitle.trim(),
        contentMd: editContent.trim(),
      });
      setNotes((prev) => prev.map((n) => (n.id === id ? res.data.note : n)));
      setEditingId(null);
      toast.success('Note updated.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update note'));
    } finally {
      setEditBusy(false);
    }
  };

  const handleDelete = async (note: Note) => {
    if (!window.confirm(`Delete note “${note.title}”?`)) return;
    setBusyId(note.id);
    try {
      await api.delete(`/notes/${note.id}`);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      toast.success('Note deleted.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete note'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Notes" description="Capture insights from lessons and revisit them anytime.">
        <Button
          onClick={() => {
            setShowForm((v) => !v);
            if (showForm) resetForm();
          }}
          variant={showForm ? 'outline' : 'default'}
        >
          {showForm ? <X className="mr-1.5 h-4 w-4" /> : <Plus className="mr-1.5 h-4 w-4" />}
          {showForm ? 'Cancel' : 'New note'}
        </Button>
      </PageHeader>

      {showForm && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-foreground">Create a note</h2>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="note-new-title">Title</Label>
              <Input
                id="note-new-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. HTTP request lifecycle"
                required
                minLength={3}
                maxLength={200}
              />
            </div>
            <div>
              <Label htmlFor="note-new-course">Course (optional)</Label>
              <select
                id="note-new-course"
                className="select-input"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">No specific course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="note-new-lesson">Lesson (optional)</Label>
              <select
                id="note-new-lesson"
                className="select-input"
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                disabled={!courseId}
              >
                <option value="">{courseId ? 'No specific lesson' : 'Choose a course first'}</option>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.position}. {lesson.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <Label htmlFor="note-new-content">Content (Markdown supported)</Label>
                <button
                  type="button"
                  onClick={() => setPreview((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {preview ? 'Edit' : 'Preview'}
                </button>
              </div>
              {preview ? (
                <div className="markdown min-h-[140px] rounded-md border bg-muted/30 p-3">
                  {contentMd.trim() ? <ReactMarkdown>{contentMd}</ReactMarkdown> : (
                    <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
                  )}
                </div>
              ) : (
                <textarea
                  id="note-new-content"
                  className="textarea-input min-h-[140px]"
                  value={contentMd}
                  onChange={(e) => setContentMd(e.target.value)}
                  placeholder="Write your note in Markdown — use **bold**, lists, headings and code blocks."
                  required
                  minLength={5}
                />
              )}
            </div>
            <div className="flex justify-end gap-2 md:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save note'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your notes by title or content..."
            className="pl-9"
          />
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading notes..." />
      ) : notes.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title={search ? 'No notes match your search' : 'No notes yet'}
          description={
            search
              ? 'Try a different keyword or clear the search to see all notes.'
              : 'Start capturing key ideas from your lessons. You can write notes in Markdown.'
          }
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear search
              </Button>
            ) : (
              <Button onClick={() => setShowForm(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Create your first note
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {notes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <Card key={note.id} className="flex flex-col">
                {isEditing ? (
                  <div className="space-y-3">
                    <div>
                      <Label htmlFor={`edit-title-${note.id}`} className="text-xs">
                        Title
                      </Label>
                      <Input
                        id={`edit-title-${note.id}`}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="mt-1"
                        minLength={3}
                        maxLength={200}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`edit-content-${note.id}`} className="text-xs">
                        Content (Markdown)
                      </Label>
                      <textarea
                        id={`edit-content-${note.id}`}
                        className="textarea-input mt-1 min-h-[150px]"
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        minLength={5}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={() => saveEdit(note.id)} disabled={editBusy}>
                        <Check className="mr-1 h-4 w-4" /> {editBusy ? 'Saving...' : 'Save changes'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground">{note.title}</h3>
                        <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          {note.lessonId && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                              <BookOpen className="h-3 w-3" /> Lesson note
                            </span>
                          )}
                          Updated {formatRelative(note.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={() => startEdit(note)}
                          title="Edit note"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDelete(note)}
                          disabled={busyId === note.id}
                          title="Delete note"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="markdown flex-1 rounded-lg bg-muted/30 p-3 text-sm">
                      <ReactMarkdown>{note.contentMd}</ReactMarkdown>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
