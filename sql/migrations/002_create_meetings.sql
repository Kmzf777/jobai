-- Migration: Create meetings table
-- Description: Stores scheduled meetings with leads

CREATE TABLE IF NOT EXISTS meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    title VARCHAR(255) DEFAULT 'Reuniao VistraIA',
    scheduled_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(50) DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Business hours constraint: 07:01 to 22:59
    CONSTRAINT chk_valid_time_range CHECK (
        start_time >= '07:01:00'::TIME
        AND start_time <= '22:59:00'::TIME
    ),

    -- Each meeting is exactly 1 hour
    CONSTRAINT chk_one_hour_duration CHECK (
        end_time = start_time + INTERVAL '1 hour'
    )
);

-- Indexes for availability queries
CREATE INDEX IF NOT EXISTS idx_meetings_lead_id ON meetings(lead_id);
CREATE INDEX IF NOT EXISTS idx_meetings_scheduled_date ON meetings(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_meetings_status ON meetings(status);
CREATE INDEX IF NOT EXISTS idx_meetings_starts_at ON meetings(starts_at);

-- Composite index for conflict detection
CREATE INDEX IF NOT EXISTS idx_meetings_date_time_status
    ON meetings(scheduled_date, start_time, status)
    WHERE status = 'scheduled';
