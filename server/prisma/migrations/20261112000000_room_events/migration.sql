BEGIN;
-- CreateTable
CREATE TABLE "room_events" (
    "id" SERIAL NOT NULL,
    "room_id" INTEGER NOT NULL,
    "kind" VARCHAR NOT NULL,
    "occurred_at" TIMESTAMP(6) NOT NULL,
    "details" JSONB NOT NULL,
    "round_id" INTEGER,
    "side_room_id" INTEGER,

    CONSTRAINT "room_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "index_room_events_on_room_date_id" ON "room_events"("room_id", "occurred_at", "id");

-- AddForeignKey
ALTER TABLE "room_events" ADD CONSTRAINT "room_events_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_events" ADD CONSTRAINT "room_events_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_events" ADD CONSTRAINT "room_events_side_room_id_fkey" FOREIGN KEY ("side_room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Source-row triggers keep API admission paths, scheduled Round completion, and
-- retries in one transactional event owner. Content tables deliberately have no trigger.
LOCK TABLE rooms, room_memberships, rounds IN SHARE ROW EXCLUSIVE MODE;

-- Backfill only facts with retained timestamps. Past setting/host changes cannot
-- be reconstructed, so recording those begins with this migration.
INSERT INTO room_events (room_id, kind, occurred_at, details)
SELECT id, 'room-created', created_at, '{}'::jsonb FROM rooms WHERE deleted_at IS NULL;
INSERT INTO room_events (room_id, kind, occurred_at, details)
SELECT m.room_id, 'member-joined', m.created_at,
       jsonb_build_object('member', COALESCE(NULLIF(m.username_override, ''), u.username))
FROM room_memberships m JOIN users u ON u.id = m.user_id
JOIN rooms r ON r.id = m.room_id WHERE NOT m.disabled AND r.deleted_at IS NULL;
INSERT INTO room_events (room_id, kind, occurred_at, details, round_id)
SELECT room_id, 'round-started', started_at, jsonb_build_object('round', name, 'roundId', id::text), id
FROM rounds WHERE room_id IS NOT NULL AND started_at IS NOT NULL AND status <> 'draft';
INSERT INTO room_events (room_id, kind, occurred_at, details, round_id)
SELECT room_id, CASE status WHEN 'archived' THEN 'round-ended' ELSE 'round-cancelled' END,
       closed_at, jsonb_build_object('round', name, 'roundId', id::text), id
FROM rounds WHERE room_id IS NOT NULL AND closed_at IS NOT NULL AND status IN ('archived', 'cancelled');

CREATE FUNCTION capture_room_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_time timestamp := transaction_timestamp() AT TIME ZONE 'UTC';
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO room_events (room_id, kind, occurred_at, details)
      VALUES (NEW.id, 'room-created', NEW.created_at, '{}'::jsonb);
    IF NEW.parent_id IS NOT NULL THEN
      INSERT INTO room_events (room_id, kind, occurred_at, details, side_room_id)
        VALUES (NEW.parent_id, 'side-room-created', NEW.created_at,
                jsonb_build_object('room', COALESCE(NEW.name, 'Untitled Room')), NEW.id);
    END IF;
  ELSIF NEW.deleted_at IS NULL THEN
    IF NEW.name IS DISTINCT FROM OLD.name THEN
      INSERT INTO room_events (room_id, kind, occurred_at, details)
        VALUES (NEW.id, 'room-renamed', event_time,
                jsonb_build_object('from', COALESCE(OLD.name, 'Untitled Room'), 'to', COALESCE(NEW.name, 'Untitled Room')));
    END IF;
    IF NEW.porosity IS DISTINCT FROM OLD.porosity THEN
      INSERT INTO room_events (room_id, kind, occurred_at, details)
        VALUES (NEW.id, 'access-changed', event_time, jsonb_build_object('access', NEW.porosity));
    END IF;
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND NEW.owner_id IS NOT NULL THEN
      INSERT INTO room_events (room_id, kind, occurred_at, details)
        SELECT NEW.id, 'host-changed', event_time, jsonb_build_object('host', username) FROM users WHERE id = NEW.owner_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capture_room_event AFTER INSERT OR UPDATE ON rooms
FOR EACH ROW EXECUTE FUNCTION capture_room_event();

CREATE FUNCTION capture_room_member_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW.disabled AND (TG_OP = 'INSERT' OR OLD.disabled) THEN
    INSERT INTO room_events (room_id, kind, occurred_at, details)
      SELECT NEW.room_id, 'member-joined',
             CASE WHEN TG_OP = 'INSERT' THEN NEW.created_at ELSE transaction_timestamp() AT TIME ZONE 'UTC' END,
             jsonb_build_object('member', COALESCE(NULLIF(NEW.username_override, ''), username))
      FROM users WHERE id = NEW.user_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capture_room_member_event AFTER INSERT OR UPDATE ON room_memberships
FOR EACH ROW EXECUTE FUNCTION capture_room_member_event();

CREATE FUNCTION capture_room_round_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_kind text; event_time timestamp;
BEGIN
  IF NEW.room_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status) THEN RETURN NEW; END IF;
  CASE NEW.status
    WHEN 'active' THEN event_kind := 'round-started'; event_time := NEW.started_at;
    WHEN 'archived' THEN event_kind := 'round-ended'; event_time := NEW.closed_at;
    WHEN 'cancelled' THEN event_kind := 'round-cancelled'; event_time := NEW.closed_at;
    ELSE RETURN NEW;
  END CASE;
  INSERT INTO room_events (room_id, kind, occurred_at, details, round_id)
    VALUES (NEW.room_id, event_kind, COALESCE(event_time, transaction_timestamp() AT TIME ZONE 'UTC'),
            jsonb_build_object('round', NEW.name, 'roundId', NEW.id::text), NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER capture_room_round_event AFTER INSERT OR UPDATE ON rounds
FOR EACH ROW EXECUTE FUNCTION capture_room_round_event();

CREATE FUNCTION notify_room_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('afire_room_changes', NEW.room_id::text);
  RETURN NEW;
END $$;
CREATE TRIGGER notify_room_event AFTER INSERT ON room_events
FOR EACH ROW EXECUTE FUNCTION notify_room_event();

COMMIT;
