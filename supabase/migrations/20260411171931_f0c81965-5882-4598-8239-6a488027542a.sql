CREATE POLICY "Anyone can delete messages"
ON public.chat_messages
FOR DELETE
USING (true);

CREATE POLICY "Anyone can delete sessions"
ON public.chat_sessions
FOR DELETE
USING (true);