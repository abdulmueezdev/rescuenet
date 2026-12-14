GRANT USAGE ON SCHEMA public TO rescuenet_runtime;
GRANT SELECT ON departments, allocations, topology_overrides TO rescuenet_runtime;
GRANT SELECT, INSERT ON events, notifications TO rescuenet_runtime;
GRANT SELECT, INSERT, DELETE ON incidents, resource_pools TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (response_json) ON idempotency_keys TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (version, sim_time_s, topology_revision, event_seq, generated, window_start, writes)
    ON demo_sessions TO rescuenet_runtime;
