import { PageHeader } from '@/components/ui/PageHeader';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

export default function SettingsPage() {
  const { addToast } = useToast();
  const meQuery = useMe();
  const me = meQuery.data ?? null;
  const loading = meQuery.isLoading;
  const error = meQuery.error;

  useEffect(() => {
    if (error) addToast({ type: 'error', title: 'Failed to load settings', message: errorMessage(error) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  return (
    <div className="animate-rise-in space-y-6">
      <PageHeader eyebrow="Account" title="Settings" description="Your account profile and quick links to routing configuration" />

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-3 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i}>
                  <div className="h-3 w-20 skeleton rounded mb-2" />
                  <div className="h-4 w-32 skeleton rounded" />
                </div>
              ))}
            </div>
          ) : me ? (
            <dl className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <dt className="text-text-secondary">Username</dt>
                <dd className="font-medium">{me.username}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Email</dt>
                <dd className="font-medium">{me.email}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Role</dt>
                <dd>
                  <Badge variant={me.is_admin ? 'info' : 'secondary'}>{me.is_admin ? 'Administrator' : 'User'}</Badge>
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-text-secondary">—</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Routing configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1 text-sm">
            {[
              { href: '/source-systems', label: 'Source Systems', desc: 'Systems that send bookings — determines default CM and dispatch mode' },
              { href: '/priorities', label: 'Priority Rules', desc: 'Which channel manager to try first, per source system, airline and airport' },
              { href: '/vendors', label: 'Vendors', desc: 'Vendor records registered with each channel manager' },
              { href: '/vehicle-mapping', label: 'Vehicle Mapping', desc: 'Translates RITMO vehicle codes into each CM\'s vocabulary' },
            ].map(({ href, label, desc }) => (
              <Link
                key={href}
                to={href}
                className="flex items-center justify-between gap-4 rounded-lg px-3 py-2.5 hover:bg-ops-card2 transition-colors group"
              >
                <div>
                  <span className="font-medium text-text-primary">{label}</span>
                  <p className="text-xs text-text-secondary mt-0.5">{desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-blue transition-colors flex-shrink-0" />
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
