import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try { await login(email, password); } catch (error) { console.error('Login error:', error); } finally { setLoading(false); }
  };

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[0.92fr_1.08fr]">
      <section className="relative hidden overflow-hidden bg-[#132a49] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <img src="https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1400&q=85" alt="A quiet university library with tall bookcases" className="absolute inset-0 h-full w-full object-cover opacity-35" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#10233f]/80 via-[#10233f]/45 to-[#10233f]/95" />
        <Link to="/" className="relative flex items-center gap-3" aria-label="LearnSync home">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10"><BookOpen className="h-5 w-5" /></span>
          <span className="font-display text-lg font-extrabold">LearnSync</span>
        </Link>
        <div className="relative max-w-xl pb-6">
          <p className="mb-5 text-sm text-white/70">A quieter way to make progress</p>
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">Pick up where your curiosity left off.</h1>
          <p className="mt-5 max-w-md leading-7 text-white/75">Courses, notes, mentors and study rooms—together in one thoughtful learning space.</p>
        </div>
        <p className="relative text-xs text-white/60">LearnSync · Independent learning, shared well</p>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-16 xl:px-24">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link>
          <span className="font-display text-sm font-extrabold tracking-tight lg:hidden">LearnSync</span>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <p className="mb-3 text-sm font-semibold text-primary">Welcome back</p>
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Sign in to learn.</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Your courses and notes are right where you left them.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2"><Label htmlFor="email">Email address</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" /></div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="Enter your password" className="pr-11" />
                <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
            </div>
            <Button type="submit" className="mt-2 w-full" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">New to LearnSync? <Link to="/register" className="font-semibold text-primary hover:underline">Create an account</Link></p>
          <div className="mt-8 border-l-2 border-[hsl(var(--teal))] bg-accent/60 px-4 py-3 text-xs leading-5 text-muted-foreground">
            <p className="font-semibold text-foreground">Demo access</p>
            <p>Learner: learner@test.com · Mentor: mentor@test.com</p>
            <p>Password for both: Demo@1234 · Admin: admin@test.com</p>
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground">By signing in, you agree to use this learning space respectfully.</p>
      </section>
    </main>
  );
}
