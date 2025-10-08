'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ProfilePage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState('');
  const [timezone, setTimezone] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    async function getProfile() {
      if (user) {
        setLoading(true);
        const { data, error } = await supabase
          .from('profiles')
          .select(`full_name, timezone`)
          .eq('id', user.id)
          .single();

        if (!ignore) {
          if (error) {
            console.warn(error);
            setError('Could not fetch profile.');
          } else if (data) {
            setFullName(data.full_name || '');
            setTimezone(data.timezone || 'UTC');
          }
        }
        setLoading(false);
      }
    }

    getProfile();

    return () => {
      ignore = true;
    };
  }, [user]);

  async function updateProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage('');
    setError('');
    setLoading(true);

    if (user) {
      const updates = {
        id: user.id,
        full_name: fullName,
        timezone,
        updated_at: new Date(),
      };

      const { error } = await supabase.from('profiles').upsert(updates);

      if (error) {
        setError(error.message);
      } else {
        setMessage('Profile updated successfully!');
      }
    }
    setLoading(false);
  }

  return (
    <div className="max-w-2xl">
      <h2 className="text-3xl font-bold tracking-tight">
        User Profile
      </h2>
      <p className="mt-2 text-muted-foreground">
        Manage your personal information here.
      </p>

      <form onSubmit={updateProfile} className="mt-8 space-y-6">
        <div className="grid w-full items-center gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="text"
            value={user?.email || ''}
            disabled
            className="bg-muted"
          />
        </div>
        <div className="grid w-full items-center gap-1.5">
          <Label htmlFor="fullName">Full Name</Label>
          <Input
            id="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div className="grid w-full items-center gap-1.5">
          <Label htmlFor="timezone">Timezone</Label>
          <Input
            id="timezone"
            type="text"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          />
        </div>

        <div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Saving...' : 'Update Profile'}
          </Button>
        </div>

        {message && <p className="text-sm text-green-600">{message}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </div>
  );
}