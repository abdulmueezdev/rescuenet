GRANT USAGE ON SCHEMA public TO rescuenet_runtime;
GRANT SELECT ON departments TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (disabled), DELETE ON topology_overrides TO rescuenet_runtime;
-- Reset deletes only the authenticated session's event rows; incident rows cascade their timeline.
GRANT SELECT, INSERT, DELETE ON events TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (status, updated_at, path_trace, attempt_count, ack_trace) ON notifications TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (units, status, released_at) ON allocations TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (status, version, updated_at, responded_sim_s, resolved_sim_s), DELETE
    ON incidents TO rescuenet_runtime;
GRANT SELECT, INSERT, DELETE ON resource_pools TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (response_json) ON idempotency_keys TO rescuenet_runtime;
GRANT SELECT ON alembic_version TO rescuenet_runtime;
GRANT SELECT, INSERT, UPDATE (version, sim_time_s, topology_revision, event_seq, generated,
    window_start, writes, ordinary_commands, reset_count, reset_window_start, resets_in_window)
    ON demo_sessions TO rescuenet_runtime;
REVOKE ALL ON FUNCTION public.cleanup_expired_demo_sessions(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_demo_sessions(integer) TO rescuenet_runtime;
