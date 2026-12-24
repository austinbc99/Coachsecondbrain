# Film grading pipeline

## Setup
```
pip install ultralytics cairocffi opencv-python-headless numpy pytest
curl -L -o tools/film/yolov8m-pose.pt https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8m-pose.pt
```
The weights are 53 MB and are not committed. sha256 `dbe539ea268db2534390942cfdf206e521f376f19e5415967a57f6a2ddfa3c90`.
On a 2-core machine with no GPU, expect about half a second per frame: around a minute per 2 seconds of 60 fps film.

Clips Austin sends in chat are graded here and saved to `film/`.

1. `python3 film_tool.py CLIP.mp4 --athlete "Name" --athlete-id ID --move accel|maxv|cod|lift [--view side|front] --out OUT`
   YOLOv8m-pose → athlete tracking → foot contacts → angles at touchdown / toe-off / plant / rep bottom →
   rubric → draft grade + key frames with skeleton and angles.
2. `python3 library.py add OUT/ID/CLIP.json --repo .` copies the clip and frames into `film/` and updates `film/index.json`.
3. `python3 library.py confirm CLIP_ID B --repo . --note "..."` records Austin's grade (the label), adds a row to
   `film/dataset.jsonl` and logs any disagreement to `film/calibration.jsonl`.
4. `python3 library.py stats --repo .` shows how often the draft matches Austin, per movement.

Rubric checks (each 1–3 points, weighted, scored to 0–100, A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60):
- Acceleration: trunk lean at step 1, shin angle at touchdown on steps 1–3, foot lands under or behind the hips, hip extension at toe-off, gradual rise.
- Max velocity: tall trunk, touchdown close to the hips, knee at touchdown, front-side thigh lift at toe-off.
- Change of direction: hips lowered into the plant, knee bend on the plant leg, trunk over the plant, knee over foot (front view).
- Lifts: depth, trunk and shin angles match, same depth every rep.

Key frames: 720×1280 crop from the original video, one measured segment in red against a dashed reference, angle wedge, yellow joint dot, tags and a caption (overlay.py, Montserrat).
`--steps td:to,td:to` sets coach-checked foot contacts (frame numbers in the file) when the phone pans or the clip is 30 fps.
`--capture-fps 240` gives the real filming speed for slow-mo that was exported as a normal-speed file. The tool warns when a clip looks like one.

**v1.1** keeps v1's targets and weights and fixes measurement bugs, so v1 and v1.1 scores are not comparable. The clip already in `film/` is still a v1 grade.

Bands get retuned from `calibration.jsonl` once there are enough confirmed clips per movement.
How to film: [FILMING.md](FILMING.md).

## Match test (go / no-go)

Question: on 10 new sprint clips, is the app within one letter of the coach on at least 8?

```
python3 match_test.py add ~/clips --set holdout --move accel     # drafts are sealed; no grade is shown
python3 match_test.py next --set holdout                         # clip to grade next
python3 match_test.py grade C01 B --checks shin_td=2             # his grade first; --checks is optional (1 poor, 2 ok, 3 good)
python3 match_test.py report --set holdout                       # opens the seals once every clip is graded
```

- **Blind.** Don't run `film_tool.py` or `library.py add` on test clips before the report: both show the draft, and the app shows it beside the grade buttons. The seal is an envelope, not encryption.
- **Two sets.** `tuning` can be opened any time, is the only place to adjust the rubric, and never says GO. `holdout` is opened once. After that it is used up, and the next version needs `holdout-2` with new clips. A clip can't be in both, though a re-saved copy of the same clip looks new to the tool.
- **Unreadable clips count as misses.** They are never dropped.
- **GO** needs 10 or more graded holdout clips, 80% within one letter, one unchanged version of `film_tool.py`, and every clip graded.
- **Per clip settings.** Put a `clips.csv` in the folder: `file,move,view,athlete,capture_fps,steps`. Only `file` is required.
- **Wrong film speed?** `redo C03 FILE --capture-fps 240` works until that clip is graded, and is listed in the report.
- `add` saves after every clip, so it can be stopped and run again.
- **Privacy.** State lives in `~/film-match-test` (`--work`), never in this repo. Clips are C01, C02 and athletes A1, A2. Names are only in `private_map.json`. A cloud session's disk can be wiped, so finish in one session or save that folder somewhere private.

The report also shows what handing out the same letter every time would have scored. With "within one letter", that can be high, so a GO only means something if the reps really vary.

Tests: `python3 -m pytest tools/film/tests`. They use a made-up sprinter with known angles, so they check the maths and the rules, not how well the pose model reads real athletes.
