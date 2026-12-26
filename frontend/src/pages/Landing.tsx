import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarCheck2, MessageCircleMore, PanelTop, ShieldCheck } from 'lucide-react';
import { Button } from '../components/ui/button';

const capabilities = [
  { icon: BookOpen, title: 'A clear course path', text: 'Follow concise lessons, keep your place, and check understanding as you go.' },
  { icon: MessageCircleMore, title: 'People in the loop', text: 'Ask mentors and study with classmates in real-time rooms.' },
  { icon: CalendarCheck2, title: 'Progress you can use', text: 'Set a learning target and see the work behind your momentum.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <nav className="mx-auto flex h-[72px] max-w-[1320px] items-center justify-between px-5 sm:px-8" aria-label="Main navigation">
          <Link to="/" className="flex items-center gap-3" aria-label="LearnSync home">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><BookOpen className="h-[18px] w-[18px]" /></span>
            <span className="font-display text-lg font-extrabold tracking-tight">LearnSync</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/login"><Button variant="ghost">Sign in</Button></Link>
            <Link to="/register"><Button>Create account <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1320px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_0.84fr] lg:items-center lg:gap-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="mb-5 flex items-center gap-2 text-sm font-semibold text-primary"><span className="h-px w-7 bg-primary" />An academic space for independent learning</p>
            <h1 className="font-display text-[2.6rem] font-extrabold leading-[1.08] tracking-[-0.055em] sm:text-5xl lg:text-[3.7rem]">
              Make room for <span className="text-primary">deeper learning.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              A thoughtful place to work through courses, build a steady study practice, and learn with people who can help.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/register"><Button size="lg">Start learning <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
              <Link to="/login"><Button size="lg" variant="outline">Explore your workspace</Button></Link>
            </div>
            <div className="mt-11 flex flex-wrap gap-x-7 gap-y-3 border-t pt-5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" />Progress saved as you go</span>
              <span className="inline-flex items-center gap-2"><MessageCircleMore className="h-4 w-4 text-[hsl(var(--teal))]" />Mentors and study rooms</span>
            </div>
          </div>
          <div className="relative min-h-[340px] overflow-hidden border bg-secondary sm:min-h-[430px]">
            <img
              src="https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1200&q=85"
              alt="Sunlight falling across the reading tables of a university library"
              className="absolute inset-0 h-full w-full object-cover"
              loading="eager"
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#10233f]/80 via-[#10233f]/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
              <p className="text-sm text-white/75">A space to learn with intention</p>
              <p className="mt-1 font-display text-2xl font-bold tracking-tight">Your next chapter starts here.</p>
            </div>
            <div className="absolute left-5 top-5 flex items-center gap-2 border border-white/40 bg-[#10233f]/70 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm">
              <PanelTop className="h-4 w-4" /> Learn at your pace
            </div>
          </div>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-[1320px] gap-0 px-5 py-3 sm:px-8 md:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, text }, index) => (
              <article key={title} className={`py-7 md:px-7 ${index > 0 ? 'border-t md:border-l md:border-t-0' : ''}`}>
                <Icon className="mb-4 h-5 w-5 text-primary" strokeWidth={1.8} />
                <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto flex max-w-[1320px] flex-col gap-5 px-5 py-12 sm:px-8 sm:py-16 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight">Learning is better with a plan.</h2>
            <p className="mt-2 text-muted-foreground">Set your direction, then take the next useful step.</p>
          </div>
          <Link to="/register"><Button variant="outline">Create your account <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
        </section>
      </main>
      <footer className="border-t bg-card px-5 py-6 text-center text-xs text-muted-foreground sm:px-8">© 2026 LearnSync · Self-Directed Learning &amp; Synchronous Communication Platform</footer>
    </div>
  );
}
