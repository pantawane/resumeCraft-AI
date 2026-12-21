"""Exercise the cloud launcher without starting workers or contacting Atlas."""
import os
import secrets
import unittest
from unittest.mock import patch

with patch.dict(os.environ, {name: "1" for name in (
        "PYTHONDONTWRITEBYTECODE", "OPENBLAS_NUM_THREADS", "TOKENIZERS_PARALLELISM", "PYTHONUNBUFFERED")}):
    from scripts import cloud_stage as stage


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
