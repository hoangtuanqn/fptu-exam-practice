"""Rebuild many exams at once, each exam in its own process (frames of one exam are drawn serially inside it): every CPU core is busy all the time.
usage: python -I tools/build_all.py [thread ...]     (no argument: every exam in out_v2/)
Measured idea: one exam alone takes about 13 s with 8 frame workers; 87 exams one after another took over 20 minutes, together they take a few minutes.
Prints one line per exam (frames drawn, rejects, frames above 720 px) and the rejects of each exam are in work/reads/<thread>_rejects.json."""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(thread):
    env = {**os.environ, "BUILD_JOBS": "1", "PYTHONIOENCODING": "utf-8"}
    r = subprocess.run([sys.executable, "-I", str(ROOT / "tools" / "build_from_reads.py"), thread], capture_output=True, text=True, encoding="utf-8", errors="replace", env=env, cwd=ROOT)
    lines = [l for l in r.stdout.splitlines() if "reads:" in l or "above 720" in l or l.startswith("EXACT") or l.startswith("  Q") or l.startswith("CHECK")]
    err = r.stderr.strip().splitlines()[-1] if r.returncode else ""
    return thread, lines, err


def main():
    threads = sys.argv[1:] or sorted(t for t in os.listdir(ROOT / "out_v2") if (ROOT / "out_v2" / t).is_dir())
    with ThreadPoolExecutor(max_workers=max(1, (os.cpu_count() or 4) - 1)) as ex:
        for thread, lines, err in ex.map(run, threads):
            head = [l for l in lines if "reads:" in l or "above 720" in l]
            print(thread, "|", " ".join(head) if head else "NO OUTPUT", "| ERROR " + err if err else "")
            for l in lines:
                if l.startswith("CHECK"):
                    print("   ", thread, l)


if __name__ == "__main__":
    main()
