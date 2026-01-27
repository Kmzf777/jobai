-- Migration: Create conversation_messages table
-- Description: Stores conversation history for context

CREATE TABLE IF NOT EXISTS conversation_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for retrieving conversation history
CREATE INDEX IF NOT EXISTS idx_conversation_messages_lead_id ON conversation_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_created_at ON conversation_messages(lead_id, created_at DESC);

-- Composite index for fetching recent messages per lead
CREATE INDEX IF NOT EXISTS idx_conversation_messages_lead_recent
    ON conversation_messages(lead_id, created_at DESC);
