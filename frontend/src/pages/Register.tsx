import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try { await register(name, email, password, timezone || undefined); } catch (error) { console.error('Registration error:', error); } finally { setLoading(false); }
  };

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[0.92fr_1.08fr]">
      <section className="relative hidden overflow-hidden bg-[#132a49] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <img src="https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=1400&q=85" alt="Books and study materials in a university reading room" className="absolute inset-0 h-full w-full object-cover opacity-35" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#10233f]/80 via-[#10233f]/45 to-[#10233f]/95" />
        <Link to="/" className="relative flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10"><BookOpen className="h-5 w-5" /></span><span className="font-display text-lg font-extrabold">LearnSync</span></Link>
        <div className="relative max-w-xl pb-6"><p className="mb-5 text-sm text-white/70">Start with one good question</p><h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">Build a learning practice that lasts.</h1><p className="mt-5 max-w-md leading-7 text-white/75">Choose a course, set your pace, and bring a mentor or classmate along when you need one.</p></div>
        <p className="relative text-xs text-white/60">LearnSync · Independent learning, shared well</p>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-16 xl:px-24">
        <div className="flex items-center justify-between"><Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link><span className="font-display text-sm font-extrabold tracking-tight lg:hidden">LearnSync</span></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <p className="mb-3 text-sm font-semibold text-primary">Join the learning space</p>
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Create your account.</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">A few details, then you’re ready to begin.</p>
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div className="space-y-2"><Label htmlFor="name">Full name</Label><Input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Your name" /></div>
            <div className="space-y-2"><Label htmlFor="email">Email address</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" /></div>
            <div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /><p className="text-xs text-muted-foreground">Use at least 8 characters, including letters and digits.</p></div>
            <div className="space-y-2"><Label htmlFor="timezone">Timezone <span className="font-normal text-muted-foreground">(optional)</span></Label><select id="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="select-input"><option value="">Choose your timezone</option>{Intl.supportedValuesOf('timeZone').map((zone) => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}</select></div>
            <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Creating account…' : 'Create account'}</Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">Already have an account? <Link to="/login" className="font-semibold text-primary hover:underline">Sign in</Link></p>
        </div>
        <p className="text-center text-xs text-muted-foreground">Your learning details stay in your account.</p>
      </section>
    </main>
  );
}
