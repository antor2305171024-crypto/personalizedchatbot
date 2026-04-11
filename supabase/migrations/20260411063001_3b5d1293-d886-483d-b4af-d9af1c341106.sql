
-- Create books table
CREATE TABLE public.books (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subject TEXT NOT NULL,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create book_chunks table for RAG
CREATE TABLE public.book_chunks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  page_number INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_book_chunks_book_id ON public.book_chunks(book_id);
CREATE INDEX idx_books_subject ON public.books(subject);

-- Enable RLS
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_chunks ENABLE ROW LEVEL SECURITY;

-- Public read access (educational app, no auth needed for reading)
CREATE POLICY "Anyone can read books" ON public.books FOR SELECT USING (true);
CREATE POLICY "Anyone can read book chunks" ON public.book_chunks FOR SELECT USING (true);

-- Allow inserts (for the processing edge function using service role)
CREATE POLICY "Service can insert books" ON public.books FOR INSERT WITH CHECK (true);
CREATE POLICY "Service can insert chunks" ON public.book_chunks FOR INSERT WITH CHECK (true);
CREATE POLICY "Service can delete books" ON public.books FOR DELETE USING (true);
CREATE POLICY "Service can delete chunks" ON public.book_chunks FOR DELETE USING (true);

-- Create storage bucket for textbooks
INSERT INTO storage.buckets (id, name, public) VALUES ('textbooks', 'textbooks', true);

-- Storage policies
CREATE POLICY "Anyone can read textbooks" ON storage.objects FOR SELECT USING (bucket_id = 'textbooks');
CREATE POLICY "Anyone can upload textbooks" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'textbooks');
