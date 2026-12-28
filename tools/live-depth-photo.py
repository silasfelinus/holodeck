"""Render one small stereo photo from stdin without media I/O beyond pipes."""
import io
import os
import sys
import warnings

INPUT_MAX = 12 * 1024 * 1024
OUTPUT_MAX = 3 * 1024 * 1024
PIXELS_MAX = 16_777_216
SIDE_MAX = 640
MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
REVISION = "5426e4f0f36572d16453bbda7a8389317b1bef99"


def open_photo(data):
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = PIXELS_MAX
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > PIXELS_MAX or getattr(image, "n_frames", 1) != 1:
                raise ValueError("unsupported image")
            image = ImageOps.exif_transpose(image)
            image.thumbnail((SIDE_MAX, SIDE_MAX), Image.Resampling.LANCZOS)
            return image.convert("RGB")


def render(photo):
    import numpy as np
    import torch
    from torch.nn.functional import grid_sample, interpolate
    from transformers import AutoModelForDepthEstimation

    if not torch.cuda.is_available():
        raise RuntimeError("no CUDA")
    torch.cuda.set_per_process_memory_fraction(0.10)
    model = AutoModelForDepthEstimation.from_pretrained(
        MODEL, revision=REVISION, local_files_only=True,
    ).eval().to(device="cuda", dtype=torch.float16)
    width, height = photo.size
    with torch.inference_mode():
        source = torch.from_numpy(np.array(photo)).to(device="cuda", dtype=torch.float16)
        source = source.permute(2, 0, 1)[None].div_(255)
        ratio = 350 / max(width, height)
        size = tuple(max(28, 14 * round(axis * ratio / 14)) for axis in (height, width))
        mean = source.new_tensor([.485, .456, .406])[None, :, None, None]
        std = source.new_tensor([.229, .224, .225])[None, :, None, None]
        small = interpolate(source, size=size, mode="bilinear", align_corners=False)
        depth = model(pixel_values=(small - mean) / std).predicted_depth[:, None].float()
        if not torch.isfinite(depth).all():
            raise RuntimeError("invalid depth")
        spread = (depth.max() - depth.min()).clamp_min(1e-6)
        depth = (depth - depth.min()) / spread - 0.5
        depth = interpolate(depth, size=(height, width), mode="bilinear", align_corners=False)[0, 0]
        y, x = torch.meshgrid(
            torch.linspace(-1, 1, height, device="cuda"),
            torch.linspace(-1, 1, width, device="cuda"), indexing="ij",
        )
        # Keep each eye within 0.6% of the source width in either direction.
        shift = .024 * depth
        grid = torch.stack((torch.stack((x - shift, y), -1), torch.stack((x + shift, y), -1)))
        eyes = grid_sample(source.float().expand(2, -1, -1, -1), grid,
                           align_corners=True, padding_mode="border")
        packed = eyes.permute(2, 0, 3, 1).reshape(height, width * 2, 3)
        pixels = packed.clamp_(0, 1).mul_(255).round_().to(torch.uint8).cpu().numpy()
    from PIL import Image
    output = io.BytesIO()
    Image.fromarray(pixels).save(output, format="PNG")
    return output.getvalue()


def main():
    if len(sys.argv) != 4:
        return 1
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                      HF_HUB_DISABLE_PROGRESS_BARS="1", HF_HUB_VERBOSITY="error")
    try:
        import importlib.util
        from pathlib import Path

        module_path, lease_path, quarantine = (Path(arg) for arg in sys.argv[1:])
        if not all(path.is_absolute() for path in (module_path, lease_path, quarantine)):
            raise ValueError("invalid paths")
        if module_path.name != "gpu_lease.py" or not lease_path.is_file() or not quarantine.parent.is_dir():
            raise ValueError("missing admission config")
        if lease_path.resolve() == quarantine.resolve():
            raise ValueError("invalid quarantine")
        for key, path in (("KR_GPU_LEASE_FILE", lease_path), ("KR_GPU_QUARANTINE_FILE", quarantine)):
            if os.environ.get(key) and Path(os.environ[key]).resolve() != path.resolve():
                raise ValueError("admission config mismatch")
        spec = importlib.util.spec_from_file_location("conductor_gpu_lease", module_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        data = sys.stdin.buffer.read(INPUT_MAX + 1)
        if not 0 < len(data) <= INPUT_MAX:
            raise ValueError("invalid size")
        with module.GpuLease("holodeck depth photo", path=lease_path).hold("Live 3D photo") as held:
            if not held:
                return 75
            # Missing is the only clear state. An unreadable or invalid marker
            # must not let us launch CUDA, and we never clear it here.
            try:
                quarantine.lstat()
            except FileNotFoundError:
                pass
            else:
                return 75
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                png = render(open_photo(data))
            if not 0 < len(png) <= OUTPUT_MAX:
                raise ValueError("invalid output size")
            sys.stdout.buffer.write(png)
            sys.stdout.buffer.flush()
        return 0
    except Exception:
        sys.stderr.write("Live 3D photo unavailable.\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
