"""Isolated classroom sessions and incident history."""

from alembic import op

revision = "0001"
down_revision = None


def upgrade():
    op.execute("""
    CREATE TABLE demo_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash)=32),
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL CHECK (expires_at>created_at),
        seed integer NOT NULL CHECK (seed>=0),
        sim_time_s integer NOT NULL DEFAULT 0 CHECK (sim_time_s>=0),
        version integer NOT NULL DEFAULT 0 CHECK (version>=0),
        topology_revision integer NOT NULL DEFAULT 0 CHECK (topology_revision>=0),
        event_seq bigint NOT NULL DEFAULT 0 CHECK (event_seq>=0),
        generated integer NOT NULL DEFAULT 0 CHECK (generated>=0),
        window_start timestamptz NOT NULL DEFAULT now(),
        writes integer NOT NULL DEFAULT 0 CHECK (writes>=0)
    );
    CREATE INDEX session_expiry ON demo_sessions(expires_at);
    CREATE INDEX session_creation ON demo_sessions(created_at);

    CREATE TABLE departments (
        id text PRIMARY KEY CHECK (id IN ('hospital','police','fire','rescue')),
        display_name text NOT NULL,
        snapshot_router_id text UNIQUE NOT NULL,
        operations_vlan integer UNIQUE NOT NULL CHECK (operations_vlan BETWEEN 1 AND 4094)
    );
    INSERT INTO departments VALUES
      ('hospital','Hospital','HRouter',11), ('police','Police','PRouter',21),
      ('fire','Fire','FRouter',31), ('rescue','Rescue','RRouter',41);

    CREATE TABLE resource_pools (
        session_id uuid REFERENCES demo_sessions ON DELETE CASCADE,
        department_id text REFERENCES departments,
        resource_kind text CHECK (resource_kind IN ('ambulance','patrol','fire_engine','rescue_team')),
        capacity integer NOT NULL CHECK (capacity>=0),
        PRIMARY KEY (session_id,department_id,resource_kind)
    );

    CREATE TABLE incidents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id uuid NOT NULL REFERENCES demo_sessions ON DELETE CASCADE,
        type text NOT NULL CHECK (type IN ('medical','fire','security','disaster')),
        site text NOT NULL REFERENCES departments,
        affected_count integer NOT NULL CHECK (affected_count BETWEEN 0 AND 100),
        immediate_danger boolean NOT NULL, hazard_active boolean NOT NULL,
        infrastructure_blocked boolean NOT NULL,
        description varchar(200),
        scenario text CHECK (scenario IN ('medical_small','fire_multi','security','disaster_critical')),
        severity text NOT NULL CHECK (severity IN ('low','medium','high','critical')),
        score integer NOT NULL CHECK (score BETWEEN 0 AND 11),
        score_breakdown jsonb NOT NULL CHECK (jsonb_typeof(score_breakdown)='array'),
        status text NOT NULL CHECK (status IN ('reported','classified','dispatching','responding','resolved','cancelled')),
        version integer NOT NULL DEFAULT 1 CHECK (version>=1),
        reported_sim_s integer NOT NULL CHECK (reported_sim_s>=0),
        responded_sim_s integer CHECK (responded_sim_s>=reported_sim_s),
        resolved_sim_s integer CHECK (resolved_sim_s>=reported_sim_s),
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (session_id,id)
    );
    CREATE INDEX incident_status ON incidents(session_id,status,created_at);
    CREATE INDEX incident_page ON incidents(session_id,created_at,id);

    CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id uuid NOT NULL, incident_id uuid NOT NULL,
        department_id text NOT NULL REFERENCES departments,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','blocked','unreachable','acknowledged')),
        required_resources jsonb NOT NULL CHECK (jsonb_typeof(required_resources)='object'),
        path_trace jsonb,
        attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count>=0),
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (session_id,incident_id,department_id),
        FOREIGN KEY (session_id,incident_id) REFERENCES incidents(session_id,id) ON DELETE CASCADE
    );

    CREATE TABLE allocations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id uuid NOT NULL, incident_id uuid NOT NULL,
        department_id text NOT NULL, resource_kind text NOT NULL,
        units integer NOT NULL CHECK (units>0),
        status text NOT NULL CHECK (status IN ('active','released')),
        created_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz,
        CHECK ((status='released')=(released_at IS NOT NULL)),
        FOREIGN KEY (session_id,incident_id) REFERENCES incidents(session_id,id) ON DELETE CASCADE,
        FOREIGN KEY (session_id,department_id,resource_kind) REFERENCES resource_pools ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX active_allocation ON allocations(session_id,incident_id,department_id,resource_kind) WHERE status='active';
    CREATE INDEX pool_usage ON allocations(session_id,department_id,resource_kind,status);

    CREATE TABLE events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id uuid NOT NULL REFERENCES demo_sessions ON DELETE CASCADE,
        incident_id uuid,
        event_seq bigint NOT NULL CHECK (event_seq>0),
        event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 64),
        payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=8192),
        simulated_s integer NOT NULL CHECK (simulated_s>=0),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (session_id,event_seq),
        FOREIGN KEY (session_id,incident_id) REFERENCES incidents(session_id,id) ON DELETE CASCADE
    );
    CREATE INDEX incident_events ON events(session_id,incident_id,event_seq);

    CREATE TABLE topology_overrides (
        session_id uuid REFERENCES demo_sessions ON DELETE CASCADE,
        link_id text CHECK (link_id ~ '^link-(0[1-9]|[12][0-9]|3[0-4])$'),
        disabled boolean NOT NULL,
        PRIMARY KEY (session_id,link_id)
    );

    CREATE TABLE idempotency_keys (
        session_id uuid REFERENCES demo_sessions ON DELETE CASCADE,
        route varchar(80), key varchar(128),
        request_hash bytea NOT NULL CHECK (octet_length(request_hash)=32),
        status_code integer NOT NULL CHECK (status_code BETWEEN 200 AND 299),
        response_json jsonb,
        expires_at timestamptz NOT NULL,
        PRIMARY KEY (session_id,route,key)
    );
    """)


def downgrade():
    op.execute("""
        DROP TABLE idempotency_keys, topology_overrides, events, allocations, notifications,
                   incidents, resource_pools, departments, demo_sessions;
    """)
