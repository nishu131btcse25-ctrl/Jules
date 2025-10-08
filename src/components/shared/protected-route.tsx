'use client';

import { useAuth } from '@/components/providers/auth-provider';
import { useRouter } from 'next/navigation';
import React, { useEffect } from 'react';

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, session } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // If there's no user and no session, redirect to the auth page.
    if (!user && !session) {
      router.push('/auth');
    }
  }, [user, session, router]);

  // If a user is logged in, render the protected content.
  if (user && session) {
    return <>{children}</>;
  }

  // Otherwise, render a loading state or null while redirecting.
  // This prevents a flash of the protected content.
  return (
    <div className="flex items-center justify-center min-h-screen">
      <p>Loading...</p>
    </div>
  );
}