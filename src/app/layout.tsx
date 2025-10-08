import './globals.css'
import { Inter } from 'next/font/google'
import { AuthProvider } from '@/components/providers/auth-provider'
import React from 'react'

const inter = Inter({ subsets: ['latin'] })

export const metadata = {
  title: 'NuExis Digital Signage',
  description: 'The future of digital signage management.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  )
}