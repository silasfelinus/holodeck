"""Bounded RGB-to-SBS movie window. No files, network, model loading or leases here.

The room worker supplies a depth estimator only after it owns the shared GPU
lease. Decode, presentation timestamps, audio and captions belong to the caller.
"""
from dataclasses import dataclass
from typing import BinaryIO, Callable

import cv2
import numpy as np

MAX_SIDE = 640
MAX_SECONDS = 4
MAX_PIXELS = 640 * 360
DEPTH_INTERVAL = 3
CUT_MEAN_DELTA = 0.16
DEPTH_BLEND = 0.40


@dataclass(frozen=True)
class MovieWindow:
    width: int
    height: int
    fps: int
    frames: int

    def __post_init__(self):
        if not all(type(n) is int for n in (self.width, self.height, self.fps, self.frames)):
            raise ValueError("integer movie window required")
        if (not 2 <= self.width <= MAX_SIDE or not 2 <= self.height <= MAX_SIDE
                or self.width % 2 or self.height % 2
                or self.width * self.height > MAX_PIXELS
                or not 12 <= self.fps <= 60
                or not 1 <= self.frames <= self.fps * MAX_SECONDS):
            raise ValueError("unsupported movie window")


class CancelledMovieWindow(Exception):
    pass


def read_frame(source: BinaryIO, size: int) -> bytearray:
    frame = bytearray(size)
    view = memoryview(frame)
    offset = 0
    while offset < size:
        count = source.readinto(view[offset:])
        if not count:
            raise EOFError("incomplete movie frame")
        offset += count
    return frame


def render_window(
    window: MovieWindow,
    source: BinaryIO,
    sink: BinaryIO,
    estimate: Callable[[np.ndarray], np.ndarray],
    cancelled: Callable[[], bool] = lambda: False,
) -> int:
    """Process one window, after a seek/restart with no stale temporal state.

    Source is packed RGB24, output RGB24 with left then right on every row.
    The caller must discard the entire window on failure or cancellation and
    terminate its pipes on access loss so reads/writes cannot block teardown.
    """
    width, height = window.width, window.height
    grid_x, grid_y = np.meshgrid(np.arange(width, dtype=np.float32),
                                  np.arange(height, dtype=np.float32))
    packed = np.empty((height, 2 * width, 3), dtype=np.uint8)
    depth = None
    previous = None
    last_depth = -DEPTH_INTERVAL
    for index in range(window.frames):
        if cancelled():
            raise CancelledMovieWindow()
        frame = np.frombuffer(read_frame(source, width * height * 3), dtype=np.uint8)
        frame = frame.reshape(height, width, 3)
        small = cv2.resize(frame, (24, 14), interpolation=cv2.INTER_AREA)
        small = small.astype(np.float32) / 255
        cut = previous is not None and np.abs(small - previous).mean() >= CUT_MEAN_DELTA
        previous = small
        if depth is None or cut or index - last_depth >= DEPTH_INTERVAL:
            sample = np.asarray(estimate(frame), dtype=np.float32)
            if (sample.ndim != 2 or min(sample.shape, default=0) < 2
                    or sample.size > MAX_PIXELS or not np.isfinite(sample).all()):
                raise ValueError("invalid movie depth")
            low, high = np.percentile(sample, (2, 98))
            if high - low <= 1e-6:
                sample = np.zeros_like(sample)
            else:
                sample = np.clip((sample - low) / (high - low), 0, 1) - 0.5
            sample = cv2.resize(sample, (width, height), interpolation=cv2.INTER_LINEAR)
            depth = sample if depth is None or cut else depth + DEPTH_BLEND * (sample - depth)
            last_depth = index
        if cancelled():
            raise CancelledMovieWindow()
        # Clamp each eye to at most 0.6% of the source width, as for live photos.
        shift = np.asarray(depth * (0.012 * width), dtype=np.float32)
        packed[:, :width] = cv2.remap(frame, grid_x - shift, grid_y, cv2.INTER_LINEAR,
                                      borderMode=cv2.BORDER_REPLICATE)
        packed[:, width:] = cv2.remap(frame, grid_x + shift, grid_y, cv2.INTER_LINEAR,
                                      borderMode=cv2.BORDER_REPLICATE)
        out = memoryview(packed).cast("B")
        while len(out):
            if cancelled():
                raise CancelledMovieWindow()
            count = sink.write(out)
            if not count:
                raise OSError("movie output closed")
            out = out[count:]
    return window.frames