import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import numpy as np

from live_depth_movie import CancelledMovieWindow, MovieWindow, render_window


def frame(width, height, brighter=False):
    x = np.arange(width) % 3 == 0
    values = 170 + 80 * x if brighter else 60 * x
    return np.broadcast_to(values[None, :, None], (height, width, 3)).astype(np.uint8)


class LiveDepthMovieTests(unittest.TestCase):
    def setUp(self):
        self.w, self.h = 320, 180
        self.a = frame(self.w, self.h)
        self.b = frame(self.w, self.h, True)
        self.depth = np.broadcast_to(np.linspace(0, 1, 48), (32, 48))

    def test_temporal_stride_cut_reset_and_frame_count(self):
        calls = []
        def estimate(rgb):
            calls.append(int(rgb[0, 0, 0]))
            return self.depth if calls[-1] < 100 else -self.depth

        sink = io.BytesIO()
        frames = [self.a] * 5 + [self.b] * 5
        window = MovieWindow(self.w, self.h, 24, len(frames))
        count = render_window(window, io.BytesIO(b"".join(f.tobytes() for f in frames)),
                              sink, estimate)
        self.assertEqual(count, len(frames))
        self.assertEqual(calls, [60, 60, 250, 250])
        packed = np.frombuffer(sink.getvalue(), np.uint8).reshape(count, self.h, 2*self.w, 3)
        self.assertTrue(np.any(packed[0, :, :self.w] != packed[0, :, self.w:]))
        single = io.BytesIO()
        render_window(MovieWindow(self.w, self.h, 24, 1), io.BytesIO(self.b.tobytes()),
                      single, lambda _rgb: -self.depth)
        self.assertEqual(packed[5].tobytes(), single.getvalue())

    def test_flat_depth_leaves_both_eyes_identical(self):
        sink = io.BytesIO()
        render_window(MovieWindow(self.w, self.h, 24, 1), io.BytesIO(self.a.tobytes()),
                      sink, lambda _rgb: self.depth * 0)
        packed = np.frombuffer(sink.getvalue(), np.uint8).reshape(self.h, 2*self.w, 3)
        np.testing.assert_array_equal(packed[:, :self.w], self.a)
        np.testing.assert_array_equal(packed[:, self.w:], self.a)

    def test_bounds_short_input_and_invalid_depth(self):
        with self.assertRaises(ValueError):
            MovieWindow(640, 360, 24, 97)
        with self.assertRaises(ValueError):
            MovieWindow(640, 640, 24, 1)
        with self.assertRaises(ValueError):
            MovieWindow(320, 181, 24, 1)
        window = MovieWindow(self.w, self.h, 24, 1)
        with self.assertRaises(EOFError):
            render_window(window, io.BytesIO(self.a.tobytes()[:-1]), io.BytesIO(),
                          lambda _rgb: self.depth)
        sink = io.BytesIO()
        with self.assertRaises(ValueError):
            render_window(window, io.BytesIO(self.a.tobytes()), sink,
                          lambda _rgb: self.depth * np.nan)
        self.assertEqual(sink.getvalue(), b"")

    def test_cancellation_after_depth_never_emits_the_frame(self):
        sink = io.BytesIO()
        stopped = False
        def estimate(_rgb):
            nonlocal stopped
            stopped = True
            return self.depth
        with self.assertRaises(CancelledMovieWindow):
            render_window(MovieWindow(self.w, self.h, 24, 1),
                          io.BytesIO(self.a.tobytes()), sink, estimate, lambda: stopped)
        self.assertEqual(sink.getvalue(), b"")


    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),
                         "requires local FFmpeg and FFprobe")
    def test_seek_window_can_mux_the_original_audio(self):
        ffmpeg = [shutil.which("ffmpeg"), "-hide_banner", "-loglevel", "error", "-nostdin"]
        with tempfile.TemporaryDirectory() as work:
            source = str(Path(work, "synthetic.mp4"))
            out = str(Path(work, "window.mp4"))
            subprocess.run(ffmpeg + [
                "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24:duration=4",
                "-f", "lavfi", "-i",
                "aevalsrc=if(lt(t\\,2)\\,sin(2*PI*330*t)\\,sin(2*PI*660*t)):s=48000:d=4",
                "-c:v", "libx264", "-c:a", "aac", source,
            ], check=True, timeout=25)
            rgb = subprocess.check_output(ffmpeg + [
                "-ss", "2", "-i", source, "-map", "0:v:0", "-frames:v", "24",
                "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
            ], timeout=20)
            stereo = io.BytesIO()
            self.assertEqual(render_window(MovieWindow(self.w, self.h, 24, 24),
                                           io.BytesIO(rgb), stereo, lambda _rgb: self.depth), 24)
            subprocess.run(ffmpeg + [
                "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "640x180", "-r", "24",
                "-i", "pipe:0", "-ss", "2", "-i", source, "-map", "0:v:0",
                "-map", "1:a:0", "-t", "1", "-c:v", "libx264", "-tune", "zerolatency", "-bf", "0", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-movflags", "empty_moov+frag_keyframe+default_base_moof", out,
            ], input=stereo.getvalue(), check=True, timeout=25)
            meta = json.loads(subprocess.check_output([
                shutil.which("ffprobe"), "-v", "error", "-count_frames", "-show_streams",
                "-of", "json", out,
            ], timeout=20))
            video, audio = meta["streams"]
            self.assertEqual((video["width"], video["height"], video["nb_read_frames"]),
                             (640, 180, "24"))
            self.assertEqual(audio["sample_rate"], "48000")
            self.assertLess(abs(float(audio["duration"]) - float(video["duration"])), 0.05)
            wave = subprocess.check_output(ffmpeg + [
                "-i", out, "-ss", "0.2", "-t", "0.5", "-vn", "-f", "s16le", "pipe:1",
            ], timeout=20)
            pcm = np.frombuffer(wave, dtype="<i2")
            hz = np.fft.rfftfreq(len(pcm), 1 / 48000)[np.argmax(np.abs(np.fft.rfft(pcm)))]
            self.assertAlmostEqual(hz, 660, delta=4)


if __name__ == "__main__":
    unittest.main()