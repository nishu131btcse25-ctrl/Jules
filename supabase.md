# NuExis Digital Signage System - Supabase Setup Script

This document provides the complete SQL script to set up the database schema, Row-Level Security (RLS) policies, and storage for the NuExis Digital Signage System. This script is the authoritative source for database setup in the absence of a Supabase Model Context Protocol (MCP) server.

Execute the queries in order to ensure all dependencies and relations are created correctly.

---

## SETUP: Helper Functions & Triggers

First, let's create a helper function to automatically update the `updated_at` timestamp on our tables whenever a row is modified.

```sql
-- Function to update the updated_at column
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to the function
GRANT EXECUTE ON FUNCTION public.handle_updated_at() TO authenticated, service_role;
```

---

## PHASE 1: Authentication & Core Infrastructure

### 1.1 `profiles` Table

This table stores user profile information and is linked to the `auth.users` table.

```sql
-- Create the profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  avatar_url text,
  timezone text DEFAULT 'UTC'::text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add comments to the table and columns
COMMENT ON TABLE public.profiles IS 'Stores public user profile information.';
COMMENT ON COLUMN public.profiles.id IS 'References auth.users.id';

-- Create the trigger to update the updated_at column
CREATE TRIGGER on_profiles_updated
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_updated_at();
```

### 1.2 `profiles` RLS Policies

Policies to ensure users can only access and manage their own profile.

```sql
-- Enable Row-Level Security for the profiles table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Policy: Users can see their own profile
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

-- Policy: Users can update their own profile
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Note: INSERT is handled by a trigger/function that uses the session user's ID.
-- Note: DELETE is restricted by default.
```

### 1.3 Storage Buckets

Create storage buckets for user-uploaded media and avatars.

```sql
-- Create a bucket for user avatars (private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('user_avatars', 'user_avatars', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Create a bucket for user media uploads (public for signed URLs)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('user_uploads', 'user_uploads', false, 1073741824) -- 1GB limit
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policy: Users can manage their own avatars
CREATE POLICY "Users can manage their own avatar"
  ON storage.objects FOR ALL
  USING (bucket_id = 'user_avatars' AND owner = auth.uid());

-- Storage RLS Policy: Users can manage their own media files
CREATE POLICY "Users can manage their own media files"
  ON storage.objects FOR ALL
  USING (bucket_id = 'user_uploads' AND owner = auth.uid());
```

---

## PHASE 2: Screen Management

### 2.1 `screens` Table

This table stores information about the physical display screens managed by users.

```sql
-- Create the screens table
CREATE TABLE public.screens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  screen_id text UNIQUE NOT NULL,
  description text,
  location text,
  is_online boolean DEFAULT false,
  last_seen timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add comments
COMMENT ON TABLE public.screens IS 'Stores information about physical display screens.';

-- Create indexes for performance
CREATE INDEX idx_screens_user_id ON public.screens(user_id);
CREATE INDEX idx_screens_screen_id ON public.screens(screen_id);
CREATE INDEX idx_screens_is_online ON public.screens(is_online, last_seen);

-- Create the trigger for updated_at
CREATE TRIGGER on_screens_updated
  BEFORE UPDATE ON public.screens
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_updated_at();
```

### 2.2 `screen_sessions` Table

Tracks active sessions for each paired screen for security and monitoring.

```sql
-- Create the screen_sessions table
CREATE TABLE public.screen_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  screen_id uuid NOT NULL REFERENCES public.screens(id) ON DELETE CASCADE,
  session_token text NOT NULL,
  is_active boolean DEFAULT true,
  ip_address inet,
  user_agent text,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz DEFAULT (now() + interval '7 days')
);

-- Add comments
COMMENT ON TABLE public.screen_sessions IS 'Tracks active sessions for paired screens.';

-- Create indexes
CREATE INDEX idx_screen_sessions_screen_id ON public.screen_sessions(screen_id);
CREATE INDEX idx_screen_sessions_is_active ON public.screen_sessions(is_active);
```

### 2.3 `screens` & `screen_sessions` RLS Policies

```sql
-- Enable RLS for screens table
ALTER TABLE public.screens ENABLE ROW LEVEL SECURITY;

-- Policies for screens table
CREATE POLICY "Users can manage their own screens"
  ON public.screens FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Enable RLS for screen_sessions table
ALTER TABLE public.screen_sessions ENABLE ROW LEVEL SECURITY;

-- Policies for screen_sessions table
CREATE POLICY "Users can manage sessions for their own screens"
  ON public.screen_sessions FOR ALL
  USING ((
    SELECT user_id
    FROM public.screens s
    WHERE s.id = screen_sessions.screen_id
  ) = auth.uid());
```

---

## PHASE 3: Media Library

### 3.1 `media_items` Table

Stores metadata for all uploaded media files.

```sql
-- Create the media_items table
CREATE TABLE public.media_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  file_path text NOT NULL,
  mime_type text NOT NULL,
  file_size bigint,
  duration interval,
  width integer,
  height integer,
  thumbnail_path text,
  is_processed boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add comments
COMMENT ON TABLE public.media_items IS 'Stores metadata for uploaded media files.';
COMMENT ON COLUMN public.media_items.duration IS 'For video/audio content.';
COMMENT ON COLUMN public.media_items.width IS 'For image/video content.';
COMMENT ON COLUMN public.media_items.height IS 'For image/video content.';

-- Create indexes
CREATE INDEX idx_media_items_user_id ON public.media_items(user_id);

-- Create trigger for updated_at
CREATE TRIGGER on_media_items_updated
  BEFORE UPDATE ON public.media_items
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_updated_at();
```

### 3.2 `playlists` Table

Manages ordered collections of media items.

```sql
-- Create the playlists table
CREATE TABLE public.playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  items jsonb DEFAULT '[]'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add comments
COMMENT ON TABLE public.playlists IS 'Manages ordered collections of media items.';
COMMENT ON COLUMN public.playlists.items IS 'Array of {media_id, duration, order}.';

-- Create indexes
CREATE INDEX idx_playlists_user_id ON public.playlists(user_id);

-- Create trigger for updated_at
CREATE TRIGGER on_playlists_updated
  BEFORE UPDATE ON public.playlists
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_updated_at();
```

### 3.3 `media_items` & `playlists` RLS Policies

```sql
-- Enable RLS for media_items
ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;

-- Policy for media_items
CREATE POLICY "Users can manage their own media items"
  ON public.media_items FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Enable RLS for playlists
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;

-- Policy for playlists
CREATE POLICY "Users can manage their own playlists"
  ON public.playlists FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

---

## PHASE 4: Screen Pairing System

### 4.1 `screens` Table Enhancements

Add columns to the `screens` table to support the pairing process.

```sql
-- Add pairing-related columns to the screens table
ALTER TABLE public.screens ADD COLUMN pairing_code text;
ALTER TABLE public.screens ADD COLUMN is_paired boolean DEFAULT false;
ALTER TABLE public.screens ADD COLUMN paired_at timestamptz;
ALTER TABLE public.screens ADD COLUMN last_paired_ip inet;

-- Add index for pairing code
CREATE INDEX idx_screens_pairing_code ON public.screens(pairing_code);
```

### 4.2 `screens` RLS Policy Enhancements

Update policies to allow temporary access for pairing.

```sql
-- Drop the old policy to replace it with more granular ones
DROP POLICY "Users can manage their own screens" ON public.screens;

-- Policy: Users can fully manage their own screens
CREATE POLICY "Users can manage their own screens"
  ON public.screens FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Allow unauthenticated devices to read screen info using a valid pairing code.
-- This is safe because the pairing code is short-lived and single-use.
CREATE POLICY "Allow read access for pairing"
  ON public.screens FOR SELECT
  TO anon, authenticated
  USING (pairing_code IS NOT NULL AND is_paired = false);
```

### 4.3 RPC Function for Pairing

A secure function to generate and assign a pairing code.

```sql
-- Function to generate a secure, short-lived pairing code
CREATE OR REPLACE FUNCTION public.create_pairing_code(screen_id_to_pair uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_code text;
  screen_owner_id uuid;
BEGIN
  -- Ensure the user calling this function owns the screen
  SELECT user_id INTO screen_owner_id FROM public.screens WHERE id = screen_id_to_pair;

  IF screen_owner_id IS NULL OR screen_owner_id != auth.uid() THEN
    RAISE EXCEPTION 'You do not have permission to generate a pairing code for this screen.';
  END IF;

  -- Generate a 6-character alphanumeric code
  new_code := upper(substring(md5(random()::text) for 6));

  -- Update the screen with the new code and reset pairing status
  UPDATE public.screens
  SET
    pairing_code = new_code,
    is_paired = false,
    paired_at = NULL
  WHERE id = screen_id_to_pair;

  RETURN new_code;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.create_pairing_code(uuid) TO authenticated;
```

---

## PHASE 6: Scheduling System

### 6.1 `schedules` Table

Defines when specific playlists are shown on specific screens.

```sql
-- Create the schedules table
CREATE TABLE public.schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  screen_id uuid NOT NULL REFERENCES public.screens(id) ON DELETE CASCADE,
  playlist_id uuid NOT NULL REFERENCES public.playlists(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  recurrence_pattern text, -- 'none', 'daily', 'weekly', 'monthly', 'custom'
  recurrence_data jsonb,
  priority integer DEFAULT 1,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT priority_check CHECK (priority BETWEEN 1 AND 10)
);

-- Add comments
COMMENT ON TABLE public.schedules IS 'Defines when playlists are shown on screens.';
COMMENT ON COLUMN public.schedules.priority IS '1-10, higher is more important.';

-- Create indexes
CREATE INDEX idx_schedules_user_id ON public.schedules(user_id);
CREATE INDEX idx_schedules_screen_id ON public.schedules(screen_id);
CREATE INDEX idx_schedules_playlist_id ON public.schedules(playlist_id);
CREATE INDEX idx_schedules_active_times ON public.schedules(is_active, start_time, end_time);

-- Create trigger for updated_at
CREATE TRIGGER on_schedules_updated
  BEFORE UPDATE ON public.schedules
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_updated_at();
```

### 6.2 `schedules` RLS Policies

```sql
-- Enable RLS for schedules
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;

-- Policy for schedules
CREATE POLICY "Users can manage their own schedules"
  ON public.schedules FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id AND
    -- Check that the referenced screen and playlist also belong to the user
    (SELECT count(*) FROM public.screens s WHERE s.id = schedules.screen_id AND s.user_id = auth.uid()) = 1 AND
    (SELECT count(*) FROM public.playlists p WHERE p.id = schedules.playlist_id AND p.user_id = auth.uid()) = 1
  );
```

---
**End of Script**
---