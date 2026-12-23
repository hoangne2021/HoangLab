"""Run only the requested training job. Use a staging copy when updating a live service."""

from pathlib import Path
import os, sys, subprocess, argparse

root = Path(__file__).resolve().parent
p = argparse.ArgumentParser()
p.add_argument("project", choices=["da1", "da2", "da3", "da4"])


def run(cwd, *args):
    env = {
        **os.environ,
        "OMP_NUM_THREADS": "3",
        "MKL_NUM_THREADS": "1",
        "OPENBLAS_NUM_THREADS": "1",
    }
    subprocess.run([sys.executable, *args], cwd=cwd, env=env, check=True)


if __name__ == "__main__":
    project = p.parse_args().project
    project_dir = root / project
    if project == "da1":
        run(project_dir, "train.py")
    if project == "da2":
        run(project_dir, "scripts/train.py")
    if project == "da3":
        run(project_dir, "-m", "training.train", "uci.zip")
        run(root, "-m", "da3.api")
    if project == "da4":
        run(project_dir, "scripts/build_recommendations.py")
        run(project_dir, "build_db.py")
