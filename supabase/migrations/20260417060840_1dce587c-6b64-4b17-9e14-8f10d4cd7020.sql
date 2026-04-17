
-- Create chat-images storage bucket (public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-images', 'chat-images', true)
ON CONFLICT (id) DO NOTHING;

-- Public read policy
CREATE POLICY "Anyone can view chat images"
ON storage.objects FOR SELECT
USING (bucket_id = 'chat-images');

-- Public insert policy (edge function will use service role anyway)
CREATE POLICY "Anyone can upload chat images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'chat-images');

-- Add image_url column to chat_messages
ALTER TABLE public.chat_messages
ADD COLUMN IF NOT EXISTS image_url text;
