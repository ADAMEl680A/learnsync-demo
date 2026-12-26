import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/button';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 text-center">
      <div className="mb-6 flex h-14 w-14 items-center justify-center border bg-card text-primary"><Compass className="h-6 w-6" /></div>
      <p className="font-display text-8xl font-extrabold leading-none tracking-[-0.08em] text-primary sm:text-9xl">404</p>
      <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">This page wandered off to study</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">The page you’re looking for doesn’t exist or may have moved. Choose a place to continue from.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link to={user ? '/dashboard' : '/'}><Button>{user ? <Home className="mr-2 h-4 w-4" /> : <ArrowLeft className="mr-2 h-4 w-4" />}{user ? 'Back to dashboard' : 'Back to home'}</Button></Link>
        {user && <Link to="/courses"><Button variant="outline">Explore courses</Button></Link>}
      </div>
    </main>
  );
}
