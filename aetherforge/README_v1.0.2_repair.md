# v1.0.2 repair (separate release; v1.0 and v1.0.1 unchanged)
- Fix: page crashed on load (`Cannot set properties of null (setting 'onclick')`, studio.js line 99) because index.html has no Scenario/Sequence/Recording buttons. Missing controls are now ignored, so the Entity Library, Gecko, Smoke and Add entity work. Scenario save/export/import and sequences stay unavailable until their buttons exist in index.html.
- Fix: an added Smoke entity was drawn as a gecko silhouette; it is now drawn as a smoke puff.
- Tested in headless Chromium (served from disk): both entities listed, each selectable, Add entity shows both on the canvas, no page errors. Not tested on Android touch.
