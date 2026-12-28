"""Render one admitted, bounded movie window via RGB pipes only."""

import contextlib
import importlib.util
import os
from pathlib import Path
import sys

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
REVISION = "5426e4f0f36572d16453bbda7a8389317b1bef99"
RENDERER = Path(__file__).resolve().with_name("live_depth_movie.py")


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise ValueError("unavailable module")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module  # dataclasses need the defining module
    spec.loader.exec_module(module)
    return module


def admit_paths(args):
    module_path, lease_path, quarantine = map(Path, args)
    if not all(path.is_absolute() for path in (module_path, lease_path, quarantine)):
        raise ValueError("invalid admission paths")
    if module_path.name != "gpu_lease.py" or not module_path.is_file() or not lease_path.is_file():
        raise ValueError("missing admission config")
    if not quarantine.parent.is_dir() or lease_path.resolve() == quarantine.resolve():
        raise ValueError("invalid quarantine")
    for key, path in (("KR_GPU_LEASE_FILE", lease_path), ("KR_GPU_QUARANTINE_FILE", quarantine)):
        if os.environ.get(key) and Path(os.environ[key]).resolve() != path.resolve():
            raise ValueError("admission config mismatch")
    return module_path, lease_path, quarantine


def load_estimator():
    # The caller holds the canonical lease before touching CUDA or the model cache.
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                      HF_HUB_DISABLE_PROGRESS_BARS="1", HF_HUB_VERBOSITY="error")
    import torch
    from torch.nn.functional import interpolate
    from transformers import AutoModelForDepthEstimation

    if not torch.cuda.is_available():
        raise RuntimeError("no CUDA")
    torch.cuda.set_per_process_memory_fraction(0.10)
    model = AutoModelForDepthEstimation.from_pretrained(
        MODEL, revision=REVISION, local_files_only=True,
    ).eval().to(device="cuda", dtype=torch.float16)

    def estimate(rgb):
        height, width, _ = rgb.shape
        ratio = 350 / max(width, height)
        size = tuple(max(28, 14 * round(axis * ratio / 14)) for axis in (height, width))
        with torch.inference_mode():
            source = torch.from_numpy(rgb).to(device="cuda", dtype=torch.float16)
            source = source.permute(2, 0, 1)[None].div_(255)
            mean = source.new_tensor([.485, .456, .406])[None, :, None, None]
            std = source.new_tensor([.229, .224, .225])[None, :, None, None]
            small = interpolate(source, size=size, mode="bilinear", align_corners=False)
            return model(pixel_values=(small - mean) / std).predicted_depth[0].float().cpu().numpy()

    return estimate


def main(args, source, sink, estimator=load_estimator):
    if len(args) != 7 or any(not n.isascii() or not n.isdecimal() or len(n) > 3 for n in args[:4]):
        return 1
    try:
        module_path, lease_path, quarantine = admit_paths(args[4:])
        with contextlib.redirect_stdout(sys.stderr):
            core = load_module("holodeck_live_depth_movie_core", RENDERER)
            window = core.MovieWindow(*map(int, args[:4]))
            lease = load_module("conductor_gpu_lease", module_path)
            with lease.GpuLease("holodeck depth movie", path=lease_path).hold("Live 3D movie") as held:
                if not held:
                    return 75
                # Fail closed on any present, unreadable or irregular marker.
                # Never clear quarantine from this helper.
                try:
                    quarantine.lstat()
                except FileNotFoundError:
                    pass
                else:
                    return 75
                count = core.render_window(window, source, sink, estimator())
                if count != window.frames or source.read(1):
                    raise ValueError("wrong window size")
                sink.flush()
        return 0
    except Exception:
        sys.stderr.write("Live 3D movie unavailable.\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:], sys.stdin.buffer, sys.stdout.buffer))
