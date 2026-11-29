# Avatar customization and photo suggestions

The studio opens on **Face scan**, followed by **Face & hair**, **Wardrobe**, **Expressions** and **Profile picture**. Camera access is optional and starts only after the player selects Enable camera. Players can use Customize manually or a local JPEG, PNG or WebP file.

Scanning combines the existing face landmark model with Google's on-device [SelfieMulticlass segmentation model](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter). Face and hair masks supply robust colour samples; silhouette proportions choose a small set of existing hairstyles. These are editable, shape-based suggestions, not an exact reconstruction. Facial hair is suggested only when lower-face contrast is sufficiently clear; otherwise the player's current selection stays intact. Cropped or unclear hair produces alternatives or a manual-selection note.

Models are loaded only during scanning. No image, landmark mesh, segmentation mask or face embedding is uploaded or saved. The studio keeps only its editable avatar recipe, suggestion choices and bounded undo history in memory. Scan canvases and detector resources are released after processing. If the optional segmentation step fails, face shape and skin matching still work and the player sees a manual hair-selection message.

The segmentation asset is committed as `public/models/selfie_multiclass_256x256.tflite` (16,371,837 bytes), downloaded from Google's pinned version 1:

`https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite`

The 16 facial-hair styles preserve the four existing saved style keys. New beard colour, length and density fields default safely for older avatars. Beard geometry follows the cheek, jaw and actual chin; stubble stays clipped to the face, the mouth remains visible and hair scales in both face dimensions. Portraits and reactions share the fitted SVG geometry; the 3D rig supports the same saved controls.

Players can undo/redo up to 30 edits, reset individual features and compare their scan suggestion with their current edits. Use suggestion explicitly restores the generated recipe; saving normally saves the edited recipe.

Deployment needs the updated application and the new model file. No environment variables, hosted AI service or database migration is required.
