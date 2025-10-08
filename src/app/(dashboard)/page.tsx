'use client';

import { useAuth } from '@/components/providers/auth-provider';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div>
      <h2 className="text-3xl font-bold tracking-tight text-text-base">
        Welcome to your Dashboard
      </h2>
      <p className="mt-2 text-text-muted">
        Hello, {user?.email}! This is your central hub for managing screens, media, and schedules.
      </p>
    </div>
  );
}