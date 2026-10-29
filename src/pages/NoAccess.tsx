import { Link } from 'react-router-dom';
import axios from 'axios';
import { Lock, WifiOff } from 'lucide-react';
import { useAccess } from '@/lib/access';
import { Button } from '@/components/ui/Button';

export default function NoAccessPage({ unreachable = false }: { unreachable?: boolean }) {
  const { home } = useAccess();

  if (unreachable) {
    return (
      <div className="max-w-md mx-auto mt-24 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-xl bg-ops-card2 flex items-center justify-center">
          <WifiOff className="h-5 w-5 text-text-tertiary" />
        </div>
        <h1 className="font-serif text-2xl font-medium text-text-primary">Can&apos;t check your access</h1>
        <p className="text-sm text-text-secondary">The server didn&apos;t answer. Try again in a moment.</p>
        <Button variant="secondary" onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }

  const signOut = async () => {
    await axios.post('/api/auth/logout').catch(() => undefined);
    window.location.assign('/login');
  };

  return (
    <div className="max-w-md mx-auto mt-24 text-center space-y-4">
      <div className="mx-auto w-12 h-12 rounded-xl bg-gold-soft flex items-center justify-center">
        <Lock className="h-5 w-5 text-accent-gold" />
      </div>
      <h1 className="font-serif text-2xl font-medium text-text-primary">No access to this page</h1>
      <p className="text-sm text-text-secondary">
        {home ? 'Your account has not been given access to this page. Ask an administrator if you need it.' : 'No pages have been assigned to your account yet. Ask an administrator for access.'}
      </p>
      <div className="flex justify-center gap-2">
        {home && <Link to={home}><Button>Go to my pages</Button></Link>}
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </div>
    </div>
  );
}
