"""Makes the pieces: python make.py FOLDER [name ...], each in a process of its own."""
import importlib
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

BOOKS = ("seahorse", "creatures", "places", "ships", "bridge", "cats")


def one(job):
    book, name, folder = job; t = time.time(); importlib.import_module(book).PIECES[name]().finish().save(folder); return f"{name}: {time.time() - t:.0f} s"


if __name__ == "__main__":
    folder, *names = sys.argv[1:]; Path(folder).mkdir(parents=True, exist_ok=True); jobs = [(b, n, folder) for b in BOOKS for n in importlib.import_module(b).PIECES if not names or n in names]
    with ProcessPoolExecutor(4, max_tasks_per_child=1) as pool:
        for done in pool.map(one, jobs):
            print(done, flush=True)
