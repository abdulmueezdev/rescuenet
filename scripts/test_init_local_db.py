"""Local launcher connection failures."""

import unittest
from unittest.mock import patch

import psycopg

from scripts.init_local_db import wait_for_db


@patch("scripts.init_local_db.time.sleep")
@patch("scripts.init_local_db.psycopg.connect")
class WaitForDBTest(unittest.TestCase):
    def test_auth_failure_stops_immediately(self, connect, sleep):
        for error in (
            psycopg.errors.InvalidPassword("localized message"),
            psycopg.OperationalError("FATAL: password authentication failed for user"),
        ):
            with self.subTest(error=type(error)):
                connect.reset_mock()
                connect.side_effect = error
                with self.assertRaisesRegex(
                    RuntimeError, "Credentials do not match.*Launcher recovery"
                ):
                    wait_for_db("test")
                connect.assert_called_once()
                sleep.assert_not_called()

    def test_startup_retries(self, connect, sleep):
        connection = object()
        connect.side_effect = [psycopg.OperationalError("starting up"), connection]
        self.assertIs(wait_for_db("test"), connection)
        sleep.assert_called_once_with(0.5)

    def test_startup_timeout(self, connect, sleep):
        connect.side_effect = psycopg.OperationalError("connection refused")
        with self.assertRaisesRegex(RuntimeError, "did not become ready"):
            wait_for_db("test", attempts=2)
        self.assertEqual(connect.call_count, 2)
