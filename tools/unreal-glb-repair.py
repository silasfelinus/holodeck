"""Repair the one invalid number Unreal 5.7's glTF exporter is known to write.

Materials whose index of refraction cannot be derived come out as a bare `inf`
(or `nan`), which is not JSON, so the whole model is unreadable. That value is
replaced with the glTF default, 1.5. The replacement is never longer than the
original, so no length or offset in the file changes. Any other invalid number,
for example in geometry, is left alone and still fails inspection.
"""
import re
import struct

NON_FINITE_IOR = re.compile(
    rb'(?<!\\)("ior"\s*:\s*)([+-]?(?:inf(?:inity)?|nan(?:\([a-z]*\))?))(?=\s*[,}])', re.IGNORECASE)


def repair_non_finite_ior(path):
    """Fix the file in place; return how many values were replaced."""
    with open(path, "r+b") as handle:
        header = handle.read(20)
        if len(header) != 20 or header[:4] != b"glTF" or header[16:20] != b"JSON":
            return 0
        length = struct.unpack("<I", header[12:16])[0]
        document = handle.read(length)
        if len(document) != length:
            return 0
        fixed, count = NON_FINITE_IOR.subn(
            lambda match: match.group(1) + b"1.5".ljust(len(match.group(2))), document)
        if count:
            if len(fixed) != length:
                raise RuntimeError("Refraction repair changed the file layout")
            handle.seek(20)
            handle.write(fixed)
        return count
