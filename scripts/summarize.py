#!/usr/bin/env python3
"""Success rates of finished evaluations, in the form of Table 1 of the paper.

    python scripts/summarize.py results/twin results/human

Each argument is an output folder of run_eval.sh: <out>/<task>/c<k>/ holds seeds.json (the scene seed of every
episode of that chunk) and the client's results. An episode is a video file
<index>_<instruction>_<True|False>.mp4, and episode <index> used the seed seeds.json["seeds"][index].

Per task the script prints the success rate over all episodes and its standard error over scene seeds (the standard
deviation of the per-seed success rates divided by the square root of the number of seeds). The standard error of
the average over tasks combines the per-task standard errors as for independent tasks.
"""
import argparse
import collections
import json
import math
import re
import statistics
from pathlib import Path

TASKS = ["place_object_scale", "stamp_seal", "open_microwave", "move_stapler_pad", "place_bread_basket",
         "place_empty_cup", "stack_blocks_three"]


def read_task(task_dir):
    """-> {seed: [successes, episodes]}, list of notes"""
    per_seed = collections.defaultdict(lambda: [0, 0])
    notes = []
    # chunk folders are c1, c2, ...; a folder set aside by run_eval.sh (c1.incomplete.<time>) is not counted
    for chunk_dir in sorted(p for p in task_dir.iterdir() if re.fullmatch(r"c\d+", p.name) and (p / "seeds.json").is_file()):
        seeds = json.loads((chunk_dir / "seeds.json").read_text())["seeds"]
        videos = sorted(chunk_dir.glob(f"stseed-*/visualization/{task_dir.name}/*.mp4"),
                        key=lambda p: int(p.name.split("_")[0]))
        indices = [int(v.name.split("_")[0]) for v in videos]
        if indices != list(range(len(seeds))):
            notes.append(f"{chunk_dir}: {len(videos)} episode videos, expected {len(seeds)} (episodes 0 to "
                         f"{len(seeds) - 1}, one each)")
        for video, index in zip(videos, indices):
            if index >= len(seeds):
                continue
            per_seed[seeds[index]][0] += video.name.endswith("_True.mp4")
            per_seed[seeds[index]][1] += 1
    return per_seed, notes


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("results", nargs="+", help="output folders of run_eval.sh")
    ap.add_argument("--per-seed", action="store_true", help="also print the successes of every scene seed")
    ap.add_argument("--json", help="write the numbers to this file")
    args = ap.parse_args()

    report = {}
    for root in map(Path, args.results):
        rows, notes = {}, []
        for task in TASKS:
            if not (root / task).is_dir():
                continue
            per_seed, task_notes = read_task(root / task)
            notes += task_notes
            if not per_seed:
                continue
            rates = [100.0 * s / n for s, n in per_seed.values()]
            rows[task] = {
                "successes": sum(s for s, _ in per_seed.values()),
                "episodes": sum(n for _, n in per_seed.values()),
                "seeds": len(per_seed),
                "se": statistics.stdev(rates) / math.sqrt(len(rates)) if len(rates) > 1 else float("nan"),
                "per_seed": {str(seed): per_seed[seed] for seed in sorted(per_seed)},
            }
            rows[task]["rate"] = 100.0 * rows[task]["successes"] / rows[task]["episodes"]
        print(f"\n{root}")
        print(f"  {'task':22s} {'success rate':>16s} {'successes':>12s} {'seeds':>6s}")
        for task, r in rows.items():
            print(f"  {task:22s} {r['rate']:8.2f} +- {r['se']:5.2f} {r['successes']:6d}/{r['episodes']:<5d} {r['seeds']:6d}")
            if args.per_seed:
                print("    " + "  ".join(f"{seed}:{s}/{n}" for seed, (s, n) in r["per_seed"].items()))
        if rows:
            mean = statistics.mean(r["rate"] for r in rows.values())
            se = math.sqrt(sum(r["se"] ** 2 for r in rows.values())) / len(rows)
            missing = "" if len(rows) == len(TASKS) else f"   ({len(rows)} of {len(TASKS)} tasks)"
            print(f"  {'average':22s} {mean:8.2f} +- {se:5.2f}{missing}")
            rows["average"] = {"rate": mean, "se": se, "tasks": len(rows)}
        for note in notes:
            print(f"  INCOMPLETE: {note}")
        report[str(root)] = rows
    if args.json:
        Path(args.json).write_text(json.dumps(report, indent=1) + "\n")


if __name__ == "__main__":
    main()
