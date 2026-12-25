<h1 align="center">Imagine in Code, Act in the World</h1>

<h3 align="center">Code-Guided World Action Models</h3>

<p align="center">
  <b>Wenrui Bao</b><sup>1</sup>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<b>Xinxin Liu</b><sup>1</sup>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<b>Bin Ren</b><sup>2</sup>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<b>Yunhao Ge</b><sup>3</sup>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<b>Yuzhang Shang</b><sup>1</sup><br>
  <sup>1</sup>University of Central Florida&nbsp;&nbsp;&nbsp;<sup>2</sup>EPFL&nbsp;&nbsp;&nbsp;<sup>3</sup>Dream Labs
</p>

<p align="center">
  <img src="assets/logo_ucf.png" height="46" align="middle" alt="University of Central Florida">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/logo_epfl.png" height="20" align="middle" alt="EPFL">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo_dreamlabs_light.png">
    <img src="assets/logo_dreamlabs.png" height="15" align="middle" alt="Dream Labs">
  </picture>
</p>

<p align="center">
  <a href="https://bwr-hhh.github.io/Coding-WAM/"><img src="assets/btn-project-page.svg" height="36" alt="Project page"></a>&nbsp;
  <img src="assets/btn-paper.svg" height="36" alt="Paper (soon)">&nbsp;
  <a href="https://huggingface.co/ruirui4/Coding-WAM"><img src="assets/btn-models.svg" height="36" alt="Models"></a>&nbsp;
  <a href="https://huggingface.co/datasets/ruirui4/Coding-WAM"><img src="assets/btn-twin-videos.svg" height="36" alt="Twin videos"></a>
</p>

<!-- TODO(release): paper link -->

<p align="center">
  <img src="assets/teaser.gif" width="100%" alt="Three trials on a real AgileX Piper arm with a blue can that occurs in no demonstration. The can goes in the bowl, on the plate and in the basket. Top: the twin video that the coding agent writes for the scene. Bottom: the real robot, which follows the twin video in closed loop.">
</p>

<p align="center">
  <sub>Three zero-shot trials on a real robot arm, with a blue can that occurs in no demonstration.<br>
  Top, the twin video that the coding agent imagines in code. Bottom, the real arm follows the twin video in closed loop.</sub>
</p>

<p align="center">
  <a href="#how-it-works">How it works</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="#results">Results</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="#setup">Setup</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="#evaluation">Evaluation</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="#notes">Notes</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="#citation">Citation</a>
</p>

---

Coding-WAM is a **strong zero-shot policy**. On the seven unseen tasks of RoboTwin 2.0, it succeeds in **61.6%** of the
episodes, against 54.6% for the baseline. On a real robot arm, it generalizes to an unseen object in new layouts,
succeeding in **24 of 30** trials.

This repository reproduces the RoboTwin 2.0 results of the paper (Table 1, the two fine-tuned models). The real-robot
experiment is shown on the [project page](https://bwr-hhh.github.io/Coding-WAM/#real-robot).

## How it works

Coding-WAM gives a world action model (WAM) a *twin video* as its reference: a video of the robot's own digital
twin carrying out the task in the scene of the episode.

1. **Imagine in code.** From one RGB-D image, the agent gets a physics twin of the scene, with one primitive per
   object. It writes the task as a short program of skills and success checks, runs the program in the twin, and
   revises it until the checks pass.
2. **Act in the world.** The accepted run is rendered from the pose of the robot's camera. This twin video shows the
   robot itself in its current scene, and the WAM follows it in closed loop from its own camera images.

<p align="center">
  <img src="docs/img/overview.webp" width="100%" alt="Overview of Coding-WAM. Top: the coding agent reads the sensor package and the instruction, writes a task program and checks it in the physics twin. Bottom: the verified run is rendered as a twin video, which the world action model follows in closed loop.">
</p>

The WAM is [Zero-WAM](https://github.com/robbyant-research/Zero-WAM), fine-tuned to follow twin videos. The baseline
is the same model fine-tuned with Zero-WAM's human videos.

## What is released

| | Where | Contents |
| --- | --- | --- |
| **Models** | [Hugging&nbsp;Face](https://huggingface.co/ruirui4/Coding-WAM) | the two fine-tuned RoboTwin models, about 74 GB |
| **Twin videos** | [Hugging&nbsp;Face](https://huggingface.co/datasets/ruirui4/Coding-WAM) | the twin videos used for Table 1, one per task and scene seed (140 videos) |
| **Evaluation pipeline** | this&nbsp;repository | a small patch for Zero-WAM's RoboTwin evaluation and the scripts in `scripts/` |
| **Project page** | [`docs/`](docs/) | the website of the paper |

The two models and the reference that each one receives at test time (Zero-WAM† is the baseline):

| Model | Folder | Reference at test time |
| --- | --- | --- |
| **Coding-WAM** | [`robotwin-twin`](https://huggingface.co/ruirui4/Coding-WAM/tree/main/robotwin-twin) | the twin video of the episode's scene, from the [twin videos](https://huggingface.co/datasets/ruirui4/Coding-WAM) |
| **Zero-WAM†** | [`robotwin-human-baseline`](https://huggingface.co/ruirui4/Coding-WAM/tree/main/robotwin-human-baseline) | Zero-WAM's human video of the task |

> [!NOTE]
> The code that produces twin videos (the coding agent and ImagineKit) and the training code are not included yet.

## Results

Zero-shot success rates (%) on the seven unseen tasks of RoboTwin 2.0, which are held out from training. Each task
has 200 episodes (20 scene seeds, 10 episodes each), and the error is the standard error over seeds.

| Task | Zero-WAM† (human video) | Coding-WAM (twin video) |
| --- | ---: | ---: |
| Place object on scale | 39.00 ± 7.14 | **59.00** ± 3.83 |
| Stamp seal | 70.50 ± 4.32 | **82.50** ± 3.69 |
| Open microwave | 37.50 ± 4.58 | **50.50** ± 4.26 |
| Move stapler to pad | 85.50 ± 3.12 | **91.50** ± 2.64 |
| Place bread in basket | 47.50 ± 6.32 | **54.00** ± 5.10 |
| Place empty cup | **92.50** ± 3.15 | 84.50 ± 3.87 |
| Stack blocks three | 9.50 ± 2.35 | 9.50 ± 2.66 |
| Average | 54.57 ± 1.78 | **61.64** ± 1.44 |

## Setup

### 1. Zero-WAM with the evaluation patch

```bash
git clone https://github.com/robbyant-research/Zero-WAM.git
cd Zero-WAM
git checkout 08e2c4a
git apply /path/to/this/repo/patches/zero_wam_eval.patch
export ZERO_WAM_ROOT=$PWD
```

The patch changes three files and leaves the default behaviour of Zero-WAM as it is.

<details>
<summary><b>What the patch changes</b></summary>
<br>

- `evaluation/robotwin/eval_policy_client_openpi.py`
  - `EVAL_SEEDS_FILE`: evaluate a fixed list of scene seeds, one episode per entry, so that both models see the same
    scenes. A listed seed is never replaced by another one.
  - A reference map entry `"<task>@<seed>"` gives that scene its own reference video.
  - `ROBOTWIN_DENOISER`: choose the ray-tracing denoiser (see [Renderer](#renderer)).
- `wan_va/wan_va_server.py`: with `ICL_TEXT_OFF=1` the reference comes with the empty-text embedding. Both released
  models were fine-tuned with language disabled and are evaluated with this setting.
- `wan_va/modules/model.py`: falls back to PyTorch attention when no flash-attn build can be imported.

</details>

### 2. Environments

Follow Zero-WAM's [`INSTALL.md`](https://github.com/robbyant-research/Zero-WAM/blob/main/INSTALL.md) for both
environments:

- the Zero-WAM environment for the model server,
- the RoboTwin 2.0 environment for the simulator (RoboTwin commit `2eeec322`), including the two success-condition
  files for `move_stapler_pad` and `stamp_seal` that Zero-WAM's evaluation protocol copies into RoboTwin.

```bash
export ROBOTWIN_ROOT=/path/to/Robotwin
```

### 3. Models and references

```bash
# both models (about 74 GB), or one of them with --include "robotwin-twin/**"
hf download ruirui4/Coding-WAM --local-dir checkpoints/Coding-WAM
# the twin videos
hf download ruirui4/Coding-WAM --repo-type dataset --local-dir twin_refs
```

`checkpoints/Coding-WAM/robotwin-twin` and `checkpoints/Coding-WAM/robotwin-human-baseline` are the two model folders.

The human-video baseline reads the latents of Zero-WAM's human videos from the HumanGen dataset:

```bash
hf download Robbyant-Research/HumanGen --repo-type dataset \
  --local-dir "${ZERO_WAM_ROOT}/data/HumanGen" \
  --include "human_latents/robotwin/**"
```

## Evaluation

`scripts/run_eval.sh` evaluates one model on one task. It starts the model server, runs two chunks of 100 episodes
(the task's 20 scene seeds, 5 episodes per seed and chunk) and stops the server.

```bash
# Coding-WAM: every scene seed has its own twin video
MODEL_PATH=$PWD/checkpoints/Coding-WAM/robotwin-twin TWIN_REFS=$PWD/twin_refs \
  bash scripts/run_eval.sh twin move_stapler_pad results/twin

# human-video baseline: the human video that Zero-WAM assigns to the task
MODEL_PATH=$PWD/checkpoints/Coding-WAM/robotwin-human-baseline \
  bash scripts/run_eval.sh human move_stapler_pad results/human
```

If the server and the simulator use different Python environments, name their `bin` folders in `SERVER_ENV_BIN`
and `CLIENT_ENV_BIN`. `CUDA_VISIBLE_DEVICES` selects the GPU. To run tasks in parallel on several GPUs, give each
run its own `PORT` and `MASTER_PORT`.

All seven tasks:

```bash
for task in place_object_scale stamp_seal open_microwave move_stapler_pad place_bread_basket place_empty_cup \
            stack_blocks_three; do
  MODEL_PATH=$PWD/checkpoints/Coding-WAM/robotwin-twin TWIN_REFS=$PWD/twin_refs \
    bash scripts/run_eval.sh twin "$task" results/twin
done
```

Success rates in the form of the table above:

```bash
python scripts/summarize.py results/twin results/human
```

A run that is started again skips the chunks that are finished. An unfinished chunk is moved aside and run again
from its first episode.

The settings are those of the paper: reference guidance scale 5 (`ICL_CFG=5`), no target-text guidance
(`TARGET_TEXT_CFG=-1`), `ICL_TEXT_OFF=1`, and the precomputed latent of every reference video.

## Notes

### Randomness

The model's sampling noise is not seeded, and RoboTwin draws the wording of each instruction at random. A new run
therefore gives different outcomes for single episodes, and its success rates differ from the table within the
variation that the standard errors describe.

### Renderer

RoboTwin's cameras are ray-traced and denoised with OIDN. On GPUs where OIDN has no CUDA backend (svulkan2 prints
`OIDN Error: unsupported device type: CUDA`) the images stay grainy. Set `ROBOTWIN_DENOISER=optix` there. The numbers
in the paper were produced on NVIDIA RTX PRO 6000 Blackwell GPUs with `ROBOTWIN_DENOISER=optix` and without
flash-attn.

### Time

One model takes roughly 100 GPU-hours for all seven tasks on one RTX PRO 6000 Blackwell GPU. `open_microwave` and
`stack_blocks_three` take about two thirds of it, because their episodes are long.

### Seeds

`seeds/<task>.json` lists the 20 scene seeds of each task. The scripted expert of RoboTwin still runs on every
episode, because its episode information gives the instruction, but its outcome does not decide whether a listed
seed is evaluated.

## Files

```text
patches/zero_wam_eval.patch   patch for Zero-WAM at commit 08e2c4a
scripts/run_eval.sh           one model, one task: server, two chunks of 100 episodes
scripts/make_ref_map.py       writes the reference map "<task>@<seed>" -> twin video (called by run_eval.sh)
scripts/summarize.py          success rate per task and its standard error over seeds
seeds/<task>.json             the 20 scene seeds of each task
docs/                         the project page
```

## Acknowledgements

We thank the authors of [Zero-WAM](https://github.com/robbyant-research/Zero-WAM) for releasing their models, code
and the HumanGen data. Coding-WAM builds directly on their work: our models are fine-tuned from the pre-trained
Zero-WAM checkpoint, the human-video baseline uses their human videos, and this evaluation is Zero-WAM's RoboTwin
evaluation with a small patch. We also thank the authors of
[RoboTwin 2.0](https://github.com/RoboTwin-Platform/RoboTwin) for the benchmark.

## License

The patch modifies files of Zero-WAM, which is released under the Apache License 2.0. This repository is released
under the same license.

## Citation

<!-- TODO(release): venue -->

```bibtex
@article{bao2026codingwam,
  title  = {Imagine in Code, Act in the World: Code-Guided World Action Models},
  author = {Bao, Wenrui and Liu, Xinxin and Ren, Bin and Ge, Yunhao and Shang, Yuzhang},
  year   = {2026}
}
```
