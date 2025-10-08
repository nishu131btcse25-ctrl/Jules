'use client';

import ProtectedRoute from '@/components/shared/protected-route';
import { useAuth } from '@/components/providers/auth-provider';
import React from 'react';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { signOut } = useAuth();

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-neutral-bg-alt">
        <header className="bg-neutral-bg-base border-b border-border-base">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between h-16">
              <h1 className="text-xl font-semibold text-text-base">
                NuExis Dashboard
              </h1>
              <button
                onClick={signOut}
                className="px-4 py-2 text-sm font-medium rounded-md text-text-muted hover:bg-neutral-bg-elevated"
              >
                Sign Out
              </button>
            </div>
          </div>
        </header>
        <main className="container p-4 mx-auto mt-4">
          {children}
        </main>
      </div>
    </ProtectedRoute>
  );
}