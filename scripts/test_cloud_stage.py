"""Exercise the cloud launcher without starting workers or contacting Atlas."""
import os
import secrets
import unittest
from unittest.mock import Mock, patch

with patch.dict(os.environ, {name: "1" for name in (
        "PYTHONDONTWRITEBYTECODE", "OPENBLAS_NUM_THREADS", "TOKENIZERS_PARALLELISM", "PYTHONUNBUFFERED")}):
    from scripts import cloud_stage as stage


class ShutdownTests(unittest.TestCase):
    def test_signal_as_worker_only_when_denied(self):
        child = Mock(pid=123)
        child.poll.return_value = None
        with patch.object(stage.subprocess, "run") as helper:
            stage.signal_child(10001, child, stage.signal.SIGTERM)
            helper.assert_not_called()
            child.send_signal.side_effect = PermissionError
            stage.signal_child(10001, child, stage.signal.SIGTERM)
            helper.assert_called_once()
            args, options = helper.call_args
            self.assertEqual(args[0][-2:], ["123", str(int(stage.signal.SIGTERM))])
            self.assertEqual((options["user"], options["group"]), (10001, 10001))
            self.assertEqual(options["extra_groups"], [])
            self.assertEqual(options["env"], {})
            self.assertTrue(options["check"])

    def test_reap_exited_and_stubborn_children(self):
        done, slow = Mock(), Mock()
        done.poll.return_value = 0
        slow.poll.return_value = None
        slow.wait.side_effect = [stage.subprocess.TimeoutExpired("worker", 8), 0]
        with patch.object(stage, "children", [(10001, done), (10002, slow)]), \
                patch.object(stage.signal, "SIGKILL", 9, create=True):
            stage.shutdown()
        done.send_signal.assert_not_called()
        done.wait.assert_called_once()
        self.assertEqual([call.args[0] for call in slow.send_signal.call_args_list],
                         [stage.signal.SIGTERM, 9])
        self.assertEqual(slow.wait.call_count, 2)


class CloudSessionTests(unittest.TestCase):
    def setUp(self):
        self.config = dict(RENDER_EXTERNAL_URL="https://rc-v2-stage.onrender.com",
                           RC_STAGE_ATLAS_HOST="rc-v2-stage.abcde.mongodb.net",
                           RC_STAGE_INVITE=secrets.token_hex(32),
                           RC_STAGE_PASSWORD=secrets.token_hex(32))

    def launch(self, key):
        env = self.config.copy()
        if key is not None:
            env["RC_STAGE_SESSION_KEY"] = key
        with patch.dict(os.environ, env, clear=True), patch.object(stage.os, "umask"), \
                patch.object(stage, "credential") as write, patch.object(stage, "start") as start, \
                patch.object(stage.time, "sleep", side_effect=SystemExit):
            with self.assertRaises(SystemExit):
                stage.main()
            self.assertEqual(start.call_count, 3)
            for call in start.call_args_list:
                self.assertNotIn("RC_STAGE_SESSION_KEY", call.kwargs)
            jwt, matcher, renderer = write.call_args_list
            self.assertEqual(jwt.args[:2], ("jwt_key", 10003))
            self.assertEqual(matcher.args, ("matcher_token", 10001))
            self.assertEqual(renderer.args, ("renderer_token", 10002))
            return jwt.args[2]

    def test_restart_and_rotation(self):
        key = secrets.token_urlsafe(32)
        first = self.launch(key)
        self.assertRegex(first, "^[a-f0-9]{64}$")
        self.assertEqual(first, self.launch(key))
        self.assertNotEqual(first, self.launch(secrets.token_urlsafe(32)))

    def test_missing_weak_or_shared_key_stops_startup(self):
        for key in (None, "", "short", " " * 40, self.config["RC_STAGE_PASSWORD"], self.config["RC_STAGE_INVITE"]):
            with self.assertRaisesRegex(RuntimeError, "RC_STAGE_SESSION_KEY"):
                self.launch(key)
