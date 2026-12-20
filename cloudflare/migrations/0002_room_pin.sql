-- Adds boolean flag indicating whether a public room requires a 4-digit PIN.
-- The PIN itself lives strictly in RoomDO private storage, never in D1 or RoomState.
ALTER TABLE room_directory ADD COLUMN has_pin INTEGER NOT NULL DEFAULT 0;
