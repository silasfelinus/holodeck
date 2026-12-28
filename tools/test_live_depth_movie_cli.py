"""Focused contract tests using synthetic RGB and a fake estimator, never CUDA."""

import importlib.util
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

HELPER = Path(__file__).resolve().with_name("live-depth-movie.py")
SPEC = importlib.util.spec_from_file_location("movie_cli_test", HELPER)
CLI = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CLI)


class MovieCliTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name).resolve()
        self.module, self.lease, self.quarantine = (
            root / "gpu_lease.py", root / "gpu.lease", root / "quarantine"
        )
        self.lease.touch()
        self.module.write_text(
            "from contextlib import contextmanager\n"
            "class GpuLease:\n"
            "    def __init__(self, owner, path): self.path = path\n"
            "    @contextmanager\n"
            "    def hold(self, purpose): yield not self.path.read_bytes()\n",
            encoding="utf-8",
        )
        self.args = ["16", "8", "24", "5", *map(str, (self.module, self.lease, self.quarantine))]

    @patch.dict(os.environ, {"KR_GPU_LEASE_FILE": "", "KR_GPU_QUARANTINE_FILE": ""})
    def test_renders_exact_sbs_rgb_and_reuses_estimator(self):
        stripe = np.tile(np.arange(16, dtype=np.uint8) * 16, (8, 1))
        frame = np.repeat(stripe[:, :, None], 3, axis=2)
        source, sink = io.BytesIO(frame.tobytes() * 5), io.BytesIO()
        opens, samples = [], []

        def estimator():
            opens.append(True)

            def infer(rgb):
                samples.append(rgb.shape)
                return np.tile(np.arange(16, dtype=np.float32), (8, 1))

            return infer

        self.assertEqual(CLI.main(self.args, source, sink, estimator), 0)
        self.assertEqual(len(opens), 1)
        self.assertEqual(samples, [(8, 16, 3), (8, 16, 3)])
        self.assertEqual(len(sink.getvalue()), len(frame.tobytes()) * 10)
        packed = np.frombuffer(sink.getvalue(), np.uint8).reshape(5, 8, 32, 3)
        # Constant dimensions line up and no framing or logs contaminate the pipe.
        self.assertEqual(tuple(packed.shape), (5, 8, 32, 3))

    @patch.dict(os.environ, {"KR_GPU_LEASE_FILE": "", "KR_GPU_QUARANTINE_FILE": ""})
    def test_rejects_missing_or_extra_rgb(self):
        frame = bytes(16 * 8 * 3)
        make_estimator = lambda: (lambda frame: np.ones((8, 16), np.float32))
        for rgb in (frame * 5 + b"!", frame * 4):
            with patch.object(sys, "stderr", io.StringIO()):
                self.assertEqual(CLI.main(self.args, io.BytesIO(rgb), io.BytesIO(), make_estimator), 1)

    def test_isolated_cli_fails_closed_on_busy_or_quarantine(self):
        env = {**os.environ, "KR_GPU_LEASE_FILE": str(self.lease),
               "KR_GPU_QUARANTINE_FILE": str(self.quarantine)}
        for marker in (self.quarantine, self.lease):
            marker.write_bytes(b"busy")
            result = subprocess.run([sys.executable, "-BI", str(HELPER), *self.args],
                                    input=b"", capture_output=True, check=False, env=env)
            self.assertEqual(result.returncode, 75)
            self.assertEqual(result.stdout, b"")
            if marker == self.quarantine:
                marker.unlink()
        self.assertEqual(self.lease.read_bytes(), b"busy")

    def test_admission_mismatch_and_out_of_bounds_never_load_model(self):
        def unexpected():
            self.fail("model initialization bypassed admission")

        with patch.object(sys, "stderr", io.StringIO()):
            with patch.dict(os.environ, {"KR_GPU_LEASE_FILE": str(self.lease.with_suffix(".other"))}):
                self.assertEqual(CLI.main(self.args, io.BytesIO(), io.BytesIO(), unexpected), 1)
            with patch.dict(os.environ, {"KR_GPU_LEASE_FILE": "", "KR_GPU_QUARANTINE_FILE": ""}):
                invalid = ["641", *self.args[1:]]
                self.assertEqual(CLI.main(invalid, io.BytesIO(), io.BytesIO(), unexpected), 1)


if __name__ == "__main__":
    unittest.main()
