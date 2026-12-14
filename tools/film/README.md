# Film grading pipeline

Clips Austin sends in chat are graded here and saved to `film/`.

1. `python3 film_tool.py CLIP.mp4 --athlete "Name" --athlete-id ID --move accel|maxv|cod|lift [--view side|front] --out OUT`
   YOLOv8m-pose → athlete tracking → foot contacts → angles at touchdown / toe-off / plant / rep bottom →
   rubric v1 → draft grade + key frames with skeleton and angles.
2. `python3 library.py add OUT/ID/CLIP.json --repo .` copies the clip and frames into `film/` and updates `film/index.json`.
3. `python3 library.py confirm CLIP_ID B --repo . --note "..."` records Austin's grade (the label), adds a row to
   `film/dataset.jsonl` and logs any disagreement to `film/calibration.jsonl`.
4. `python3 library.py stats --repo .` shows how often the draft matches Austin, per movement.

Rubric v1 checks (each 1–3 points, weighted, scored to 0–100, A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60):
- Acceleration: trunk lean at step 1, shin angle at touchdown on steps 1–3, foot lands under or behind the hips, hip extension at toe-off, gradual rise.
- Max velocity: tall trunk, touchdown close to the hips, knee at touchdown, front-side thigh lift at toe-off.
- Change of direction: hips lowered into the plant, knee bend on the plant leg, trunk over the plant, knee over foot (front view).
- Lifts: depth, trunk and shin angles match, same depth every rep.

Key frames: 720×1280 crop from the original video, one measured segment in red against a dashed reference, angle wedge, yellow joint dot, tags and a caption (overlay.py, Montserrat).
`--steps td:to,td:to` sets coach-checked foot contacts (frames) when the phone pans or the clip is 30 fps.

Bands get retuned from `calibration.jsonl` once there are enough confirmed clips per movement.
Film: phone sideways, tripod at hip height, side-on, whole body in frame, 60 fps or slo-mo for sprints.
