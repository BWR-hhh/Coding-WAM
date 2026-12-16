#!/usr/bin/env python3
"""Write the reference map that the patched Zero-WAM RoboTwin client reads for the twin videos.

    python scripts/make_ref_map.py --refs /path/to/twin_refs --out twin_map.py

The map has one entry "<task>@<seed>" per released twin video. The client looks an episode up by its task and scene
seed, and the server loads the precomputed latent <refs>/latents/<task>/seed_<seed>.pth of that video. There is no
per-task fallback entry, so an episode whose seed has no twin video stops with an error instead of running with a
wrong reference.
"""
import argparse
import json
from pathlib import Path


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--refs", required=True, help="folder with videos/, latents/ and seeds/")
    ap.add_argument("--out", required=True, help="Python file to write")
    args = ap.parse_args()

    refs = Path(args.refs).resolve()
    seed_files = sorted((refs / "seeds").glob("*.json"))
    if not seed_files:
        raise SystemExit(f"no seed lists in {refs / 'seeds'}")
    entries = []
    for seed_file in seed_files:
        info = json.loads(seed_file.read_text())
        task = info["task"]
        for seed in info["seeds"]:
            video = refs / "videos" / task / f"seed_{seed}.mp4"
            latent = refs / "latents" / task / f"seed_{seed}.pth"
            for path in (video, latent):
                if not path.is_file():
                    raise SystemExit(f"missing {path}")
            entries.append((f"{task}@{seed}", str(video)))

    lines = ['"""Twin reference videos, one per task and scene seed. Written by make_ref_map.py."""',
             "ROBOTWIN_ICL_HUMAN_VIDEOS = {"]
    lines += [f"    {key!r}: [{video!r}]," for key, video in entries]
    lines.append("}")
    Path(args.out).write_text("\n".join(lines) + "\n")
    print(f"{args.out}: {len(entries)} twin videos of {len(seed_files)} tasks")


if __name__ == "__main__":
    main()
