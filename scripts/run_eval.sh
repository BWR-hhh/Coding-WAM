#!/usr/bin/env bash
# Evaluate one model on one unseen RoboTwin task with the protocol of Table 1: the task's 20 scene seeds, 10 episodes
# per seed, as two chunks of 100 episodes served by one model server.
#
#   bash scripts/run_eval.sh twin  move_stapler_pad results/twin     # Coding-WAM, one twin video per scene seed
#   bash scripts/run_eval.sh human move_stapler_pad results/human    # human-video baseline, the task's human video
#
# Required environment:
#   ZERO_WAM_ROOT   Zero-WAM checkout with patches/zero_wam_eval.patch applied
#   ROBOTWIN_ROOT   RoboTwin 2.0 checkout prepared as in Zero-WAM's INSTALL.md
#   MODEL_PATH      model folder that matches the reference kind
#   TWIN_REFS       (twin only) folder of the released twin videos: videos/, latents/, seeds/
# Optional environment:
#   SERVER_ENV_BIN, CLIENT_ENV_BIN   bin folders of the Zero-WAM and RoboTwin Python environments, put first in PATH
#                                    for the server and the client (leave unset if one environment serves both)
#   CUDA_VISIBLE_DEVICES             GPU for the server and for the simulator's renderer
#   ROBOTWIN_DENOISER=optix          see the README, "Renderer"
#   PORT (29056), MASTER_PORT (29061), REPEATS (5 episodes per seed and chunk), CHUNKS (2),
#   SERVER_START_TIMEOUT (3600 seconds)
#
# A finished chunk is skipped when the script is run again. An unfinished chunk is moved aside
# (<chunk>.incomplete.<time>) and run again from its first episode.
set -euo pipefail

usage() { sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }
[[ $# -ge 2 ]] || usage
KIND=$1
TASK=$2
OUT=${3:-results/${KIND}}
[[ "${KIND}" == twin || "${KIND}" == human ]] || usage

: "${ZERO_WAM_ROOT:?Set ZERO_WAM_ROOT to the patched Zero-WAM checkout}"
: "${ROBOTWIN_ROOT:?Set ROBOTWIN_ROOT to the RoboTwin checkout}"
: "${MODEL_PATH:?Set MODEL_PATH to the model folder}"
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
PORT=${PORT:-29056}
MASTER_PORT=${MASTER_PORT:-29061}
REPEATS=${REPEATS:-5}
CHUNKS=${CHUNKS:-2}
SERVER_START_TIMEOUT=${SERVER_START_TIMEOUT:-3600}
PYTHON=${PYTHON:-python3}

mkdir -p "${OUT}"
OUT=$(cd "${OUT}" && pwd -P)
LOGS=${OUT}/logs
mkdir -p "${LOGS}" "${OUT}/${TASK}"

if ! grep -q "ICL_TEXT_OFF" "${ZERO_WAM_ROOT}/wan_va/wan_va_server.py" ||
   ! grep -q "EVAL_SEEDS_FILE" "${ZERO_WAM_ROOT}/evaluation/robotwin/eval_policy_client_openpi.py"; then
  echo "ZERO_WAM_ROOT=${ZERO_WAM_ROOT} does not have patches/zero_wam_eval.patch applied." >&2
  exit 1
fi

if [[ "${KIND}" == twin ]]; then
  : "${TWIN_REFS:?Set TWIN_REFS to the folder of the released twin videos}"
  TWIN_REFS=$(cd "${TWIN_REFS}" && pwd -P)
  SEEDS_FILE=${TWIN_REFS}/seeds/${TASK}.json
  MAP=${OUT}/twin_map.py
  "${PYTHON}" "${HERE}/scripts/make_ref_map.py" --refs "${TWIN_REFS}" --out "${MAP}"
  LATENTS=${TWIN_REFS}/latents/${TASK}
else
  SEEDS_FILE=${HERE}/seeds/${TASK}.json
  MAP=${ZERO_WAM_ROOT}/evaluation/robotwin/robotwin_icl_human_videos.py
  LATENTS=${ZERO_WAM_ROOT}/data/HumanGen/human_latents/robotwin
fi
[[ -f "${SEEDS_FILE}" ]] || { echo "no seed list ${SEEDS_FILE}" >&2; exit 1; }
[[ -d "${LATENTS}" ]] || { echo "no reference latents in ${LATENTS}" >&2; exit 1; }

SERVER_PID=""
cleanup() {
  status=$?
  trap - EXIT INT TERM
  if [[ -n "${SERVER_PID}" ]] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill -TERM -- "-${SERVER_PID}" 2>/dev/null || kill -TERM "${SERVER_PID}" 2>/dev/null || true
    wait "${SERVER_PID}" 2>/dev/null || true
  fi
  exit "${status}"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Chunks that still have to run. A chunk is finished when it holds one result video per episode.
EPISODES=$("${PYTHON}" -c 'import json, sys; print(len(json.load(open(sys.argv[1]))["seeds"]) * int(sys.argv[2]))' \
  "${SEEDS_FILE}" "${REPEATS}")
count_videos() { find "$1" -path "*/visualization/${TASK}/*.mp4" 2>/dev/null | wc -l; }
TODO=()
for c in $(seq 1 "${CHUNKS}"); do
  dir=${OUT}/${TASK}/c${c}
  if [[ -d "${dir}" ]]; then
    if [[ $(count_videos "${dir}") -eq "${EPISODES}" ]]; then
      echo "chunk ${c}: finished earlier, skipped"
      continue
    fi
    mv "${dir}" "${dir}.incomplete.$(date +%Y%m%d_%H%M%S)"
  fi
  TODO+=("${c}")
done
if ((${#TODO[@]} == 0)); then
  echo "all ${CHUNKS} chunks of ${TASK} are finished in ${OUT}/${TASK}"
  exit 0
fi

# One server for all chunks. ICL_TEXT_OFF=1: the reference comes with the empty-text embedding, as in the fine-tuning
# of both released models.
SERVER_LOG=${LOGS}/server_${TASK}_$(date +%Y%m%d_%H%M%S).log
(
  [[ -n "${SERVER_ENV_BIN:-}" ]] && export PATH="${SERVER_ENV_BIN}:${PATH}"
  export MODEL_PATH PORT MASTER_PORT ICL_TEXT_OFF=1 SAVE_ROOT="${OUT}/server_vis/${TASK}"
  exec setsid bash "${ZERO_WAM_ROOT}/evaluation/robotwin/launch_server.sh"
) > "${SERVER_LOG}" 2>&1 < /dev/null &
SERVER_PID=$!
echo "server starting (log ${SERVER_LOG})"
deadline=$((SECONDS + SERVER_START_TIMEOUT))
until curl --fail --silent --max-time 2 "http://127.0.0.1:${PORT}/healthz" > /dev/null; do
  if ! kill -0 "${SERVER_PID}" 2>/dev/null; then
    echo "the server exited before it was ready, see ${SERVER_LOG}" >&2
    exit 1
  fi
  if ((SECONDS >= deadline)); then
    echo "the server was not ready after ${SERVER_START_TIMEOUT} s, see ${SERVER_LOG}" >&2
    exit 1
  fi
  sleep 10
done
echo "server ready on port ${PORT}"

for c in "${TODO[@]}"; do
  dir=${OUT}/${TASK}/c${c}
  mkdir -p "${dir}"
  # the seed list repeated REPEATS times: episode i runs in scene seed seeds[i % 20]
  "${PYTHON}" -c 'import json, sys
info = json.load(open(sys.argv[1]))
info["seeds"] = info["seeds"] * int(sys.argv[2])
json.dump(info, open(sys.argv[3], "w"))' "${SEEDS_FILE}" "${REPEATS}" "${dir}/seeds.json"
  CLIENT_LOG=${LOGS}/client_${TASK}_c${c}.log
  echo "chunk ${c}: ${EPISODES} episodes (log ${CLIENT_LOG})"
  (
    [[ -n "${CLIENT_ENV_BIN:-}" ]] && export PATH="${CLIENT_ENV_BIN}:${PATH}"
    export ROBOTWIN_ROOT PORT SEED=0 TEST_NUM="${EPISODES}" ICL_CFG=5 TARGET_TEXT_CFG=-1
    export ICL_HUMAN_VIDEO_MAP="${MAP}" ICL_LATENT_ROOT="${LATENTS}" EVAL_SEEDS_FILE="${dir}/seeds.json"
    exec bash "${ZERO_WAM_ROOT}/evaluation/robotwin/launch_client.sh" "${dir}" "${TASK}"
  ) > "${CLIENT_LOG}" 2>&1 || echo "chunk ${c}: the client exited with status $?" >&2
  done_videos=$(count_videos "${dir}")
  if [[ "${done_videos}" -ne "${EPISODES}" ]]; then
    echo "chunk ${c}: ${done_videos} of ${EPISODES} episodes finished, see ${CLIENT_LOG}" >&2
    exit 1
  fi
  echo "chunk ${c}: $(find "${dir}" -path "*/visualization/${TASK}/*_True.mp4" | wc -l)/${EPISODES} successes"
done
echo "done: ${OUT}/${TASK}  (python scripts/summarize.py ${OUT})"
