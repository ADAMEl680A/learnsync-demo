import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Layers, Plus, Search, Users, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  coverUrl?: string | null;
  published?: boolean;
  author?: { id: string; name: string; avatarUrl?: string | null };
  _count?: { enrollments: number };
}

const CATEGORIES = [
  'Web Development',
  'Data Science',
  'Computer Science',
  'Business',
  'Design',
  'Mathematics',
];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

export default function CourseCatalog() {
  const { user } = useAuth();
  const canCreate = user?.role === 'MENTOR' || user?.role === 'ADMIN';

  const [courses, setCourses] = useState<Course[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [sort, setSort] = useState('newest');

  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Web Development',
    level: 'Beginner',
    coverUrl: '',
    publish: true,
  });

  const loadCourses = async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, sort };
      if (search.trim()) params.q = search.trim();
      if (category) params.category = category;
      if (level) params.level = level;
      const res = await api.get('/courses', { params });
      setCourses(res.data.courses || []);
      setTotal(res.data.total || 0);
      setTotalPages(Math.max(1, res.data.totalPages || 1));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load courses'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      loadCourses();
    }, 250);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category, level, sort, page]);

  // Reset to first page when filters change
  useEffect(() => {
    setPage(1);
  }, [search, category, level, sort]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        level: form.level,
      };
      if (form.coverUrl.trim()) payload.coverUrl = form.coverUrl.trim();

      const created = await api.post('/courses', payload);
      const courseId = created.data.course?.id as string | undefined;
      if (courseId && form.publish) {
        await api.patch(`/courses/${courseId}`, { published: true });
      }
      toast.success(form.publish ? 'Course created and published!' : 'Course created as a draft.');
      setShowForm(false);
      setForm({
        title: '',
        description: '',
        category: 'Web Development',
        level: 'Beginner',
        coverUrl: '',
        publish: true,
      });
      setPage(1);
      await loadCourses();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to create course'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Explore courses"
        description={`${total} ${total === 1 ? 'course' : 'courses'} available to start learning today.`}
      >
        {canCreate && (
          <Button onClick={() => setShowForm((prev) => !prev)} variant={showForm ? 'outline' : 'default'}>
            {showForm ? <X className="mr-1.5 h-4 w-4" /> : <Plus className="mr-1.5 h-4 w-4" />}
            {showForm ? 'Cancel' : 'New course'}
          </Button>
        )}
      </PageHeader>

      {showForm && canCreate && (
        <Card className="mb-6">
          <h2 className="mb-4 text-lg font-semibold text-foreground">Create a new course</h2>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="course-title">Title</Label>
              <Input
                id="course-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Modern JavaScript Deep Dive"
                required
                minLength={5}
                maxLength={200}
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="course-description">Description</Label>
              <textarea
                id="course-description"
                className="textarea-input min-h-[90px]"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What will learners be able to do after this course? (at least 20 characters)"
                required
                minLength={20}
                maxLength={2000}
              />
            </div>
            <div>
              <Label htmlFor="course-category">Category</Label>
              <select
                id="course-category"
                className="select-input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="course-level">Level</Label>
              <select
                id="course-level"
                className="select-input"
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="course-cover">Cover image URL (optional)</Label>
              <Input
                id="course-cover"
                type="url"
                value={form.coverUrl}
                onChange={(e) => setForm({ ...form, coverUrl: e.target.value })}
                placeholder="https://example.com/cover.jpg"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-2">
              <input
                id="course-publish"
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={form.publish}
                onChange={(e) => setForm({ ...form, publish: e.target.checked })}
              />
              <Label htmlFor="course-publish" className="cursor-pointer">
                Publish immediately (visible in the catalog)
              </Label>
            </div>
            <div className="flex justify-end gap-2 md:col-span-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating...' : 'Create course'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filters */}
      <Card className="mb-6">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses by title or description..."
              className="pl-9"
            />
          </div>
          <select
            className="select-input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              className="select-input"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Filter by level"
            >
              <option value="">All levels</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select
              className="select-input"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort courses"
            >
              <option value="newest">Newest</option>
              <option value="most-enrolled">Most enrolled</option>
            </select>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading courses..." />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses match your filters"
          description="Try a different search term, category or level to discover more courses."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch('');
                setCategory('');
                setLevel('');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="divide-y border-y bg-card sm:grid sm:grid-cols-2 sm:divide-y-0 sm:border sm:border-l-0 xl:grid-cols-3">
            {courses.map((course, index) => {
              return (
                <Link
                  key={course.id}
                  to={`/courses/${course.id}`}
                  className={`group flex min-w-0 flex-col border-border transition-colors hover:bg-muted/50 sm:border-b sm:border-r ${index % 2 === 0 ? 'xl:border-l' : ''}`}
                >
                  <div className="relative h-36 overflow-hidden border-b bg-secondary sm:h-40">
                    {course.coverUrl ? (
                      <img
                        src={course.coverUrl}
                        alt={course.title}
                        className="absolute inset-0 h-full w-full object-cover"
                        loading="lazy"
                        onError={(event) => { event.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-between px-5 text-primary/60">
                        <BookOpen className="h-7 w-7" strokeWidth={1.5} />
                        <span className="select-none font-display text-6xl font-extrabold leading-none text-primary/10">{String(index + 1).padStart(2, '0')}</span>
                      </div>
                    )}
                    <span className="absolute left-4 top-4 border border-white/40 bg-[#10233f]/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                      {course.category}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="mb-3 flex items-center gap-2">
                      <Badge tone={course.level === 'Beginner' ? 'green' : course.level === 'Intermediate' ? 'blue' : 'purple'}>
                        {course.level}
                      </Badge>
                    </div>
                    <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug tracking-tight text-foreground group-hover:text-primary">
                      {course.title}
                    </h3>
                    <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-muted-foreground">{course.description}</p>
                    <div className="mt-5 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" />
                        {course._count?.enrollments ?? 0} enrolled
                      </span>
                      {course.author && (
                        <span className="flex items-center gap-1.5 truncate">
                          <Layers className="h-3.5 w-3.5" />
                          {course.author.name}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
