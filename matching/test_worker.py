"""Run the stage-only HTTP contract locally with a temporary secret and no account data."""
import secrets
from http.client import HTTPConnection
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import uvicorn
from probe import check
from worker import create_app


class WorkerTests(unittest.TestCase):
    def test_requires_secret_and_model(self):
        with patch.object(Path, "read_bytes", return_value=b"short"):
            with self.assertRaises(RuntimeError):
                create_app()
        with patch.object(Path, "read_bytes", return_value=b"x" * 64), patch("worker.load_encoder", return_value=None):
            with self.assertRaises(RuntimeError):
                create_app()

    def test_private_routes_and_request_validation(self):
        token = secrets.token_hex(32)
        with patch.object(Path, "read_bytes", return_value=token.encode()), patch("worker.load_encoder", return_value=object()):
            app = create_app()
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, log_level="error"))
        thread = threading.Thread(target=server.run, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 5
            while not server.started and thread.is_alive() and time.monotonic() < deadline:
                time.sleep(0.02)
            self.assertTrue(server.started)
            port = server.servers[0].sockets[0].getsockname()[1]
            def request(path, **kwargs):
                return check(path, port=port, **kwargs)

            request("ready", auth=False, status=401)
            with patch.object(Path, "read_text", return_value="wrong"):
                request("ready", status=401)
            with patch.object(Path, "read_text", return_value=token):
                self.assertEqual(request("ready"), {"ready": True})
                request("ready", origin=True, status=403)
                request("render", body={}, status=404)
                result = request("score", body={"private": "sample"}, status=422)
                self.assertNotIn("sample", str(result))
                # The middleware rejects the advertised size before reading a body.
                # Writing 2 MB after rejection races the socket close on Windows.
                conn = HTTPConnection("127.0.0.1", port, timeout=5)
                try:
                    conn.request("POST", "/score", headers={
                        "Authorization": "Bearer " + token,
                        "Content-Length": "2000001",
                        "Expect": "100-continue",
                    })
                    self.assertEqual(conn.getresponse().status, 413)
                finally:
                    conn.close()
        finally:
            server.should_exit = True
            thread.join(timeout=5)
            self.assertFalse(thread.is_alive())
