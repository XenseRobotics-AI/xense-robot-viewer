# Xense Robot Viewer

[![Version](https://img.shields.io/badge/version-v2026.12.03.rc.1-blue.svg)](https://github.com/XenseRobotics-AI/xense-robot-viewer/tree/v2026.12.03.rc.1)
[![License](https://img.shields.io/badge/license-Apache--2.0-yellow.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-web-orange.svg)](https://github.com/XenseRobotics-AI/xense-robot-viewer)
[![JavaScript](https://img.shields.io/badge/language-JavaScript-f1e05a.svg)](https://github.com/XenseRobotics-AI/xense-robot-viewer)
[![Three.js](https://img.shields.io/badge/Three.js-0.163.0-black.svg)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-4.5.0-646cff.svg)](https://vitejs.dev/)
[![Upstream Demo](https://img.shields.io/badge/Upstream_Demo-Live-brightgreen.svg)](http://viewer.robotsfan.com/)

**Xense Robot Viewer** is maintained by [XenseRobotics-AI](https://github.com/XenseRobotics-AI) for further customization. It is a web-based 3D viewer for robot models and scenes. Built on top of [Three.js](https://threejs.org/), it provides an intuitive interface for visualizing, editing, and simulating robots directly in the browser without any installation required. This tool helps you visualize and analyze robot structures, joints, and physical properties.

[中文快速上手与操作说明](docs/usage.zh-CN.md) · [Changelog](CHANGELOG.md)

## Quick start

Use Node.js 22 and pnpm 9 to match the release build. If pnpm is missing, install it with `npm install --global pnpm@9`.

```bash
git clone https://github.com/XenseRobotics-AI/xense-robot-viewer.git
cd xense-robot-viewer
pnpm install --frozen-lockfile
pnpm dev
```

1. Open the local URL printed by Vite (normally [localhost:3000](http://localhost:3000)). In the **Files** panel, choose **Load Folder** and select the included [examples/hinge](examples/hinge) directory.
2. Select `hinge.urdf` in the file tree. Move the `hinge` slider in **Joints**. The orange pointer rotates on the gray base.
3. Open **Physical properties** and select `pointer`. Its mass is **19.84 g**, its volume is approximately **16 cm³** and its average density is approximately **1.24 g/cm³**.
4. Open **Model health report**. The example has zero errors and zero warnings. A source note is expected because it has no manufacturer manifest. On a model with a link issue, click the report entry to isolate the part, then choose **Exit isolation** to return to the assembly.

For your own model, choose a directory containing the entry file and its meshes, Xacro includes or USD layers. You can also drop a self-contained file directly into the viewport. If a referenced mesh is missing, reopen the common parent folder and select the entry again.

![Robot model and inspection panels](./docs/screenshot.png)

## Key Features

- **Format Support**:
  - **URDF**: Unified Robot Description Format
  - **Xacro**: ROS Xacro format with macro expansion and conditional logic support
  - **MJCF**: Mujoco XML format
  - **USD**: USD, USDA, USDC and USDZ in the main viewport, with joint sliders and direct link dragging
  - **STEP / STP**: Pick and isolate assembly parts, read dimensions in millimetres and move a section plane through the model.
- **Robot Types**: Serial, branched and MJCF parallel mechanisms with `connect`, `weld` and joint equality constraints
- **Visualization Tools**: Visual and collision geometry, inertia, center of mass, coordinate frames and joint axes. Marker size is adjustable from 10% to 100%.
- **Interactive Controls**: Drag joints, pose closed mechanisms, or Ctrl + click to isolate and inspect a part.
- **Axis Views**: Click an endpoint of the orientation gizmo to align the view to an axis. Click it again to flip while keeping the orbit target and distance.
- **Animation Editor (Experimental)**: Multi-clip dope sheet and Bézier graph editor with auto-key, multi-selection, undo/redo, play/record ranges, event and media tracks, pose snapshots, audio-reactive keys, live-input recording, autosave, and portable `.robotanim.json` projects
- **Measurement Tools**: Measure distances between joints and links with 3D visualization, display X/Y/Z axis projections and total distance, support ground height measurement
- **Code Editor**: Built-in CodeMirror editor with syntax highlighting and live preview
- **Physics Simulation**: Integrated MuJoCo engine for dynamics simulation (MJCF models)
- **Scene Management**: File tree and scene graph visualization with hierarchical structure, last-folder and last-file recovery, and a collapsible recent-folder bar

## Development and production builds

At startup, the development server probes native file watching. If this probe fails with `EMFILE` or `ENOSPC`, the server automatically switches to polling every 300 ms without changing system settings. Polling may use more CPU. Errors that occur later while watching project files do not trigger this fallback. To force polling (for example, on a network filesystem), run `CHOKIDAR_USEPOLLING=true CHOKIDAR_INTERVAL=300 pnpm run dev`; an explicit `CHOKIDAR_USEPOLLING=false` keeps native watching enabled and disables the automatic fallback.

Build for production:

```bash
pnpm run build
```

Output will be in the `dist/` directory.

## MJCF Parallel Mechanisms

Example mechanisms include the [Robotiq 2F-85 four-bar gripper](https://github.com/google-deepmind/mujoco_menagerie/tree/main/robotiq_2f85) and a [Stewart platform with six closed branches](https://github.com/duccuongvu/stewart_platform_mujoco). Obtain the XML and assets from the source repository, then drag the model folder into the viewer. It opens the robot model XML by default; select `scene.xml` in the file tree when you want the complete scene. Keep the XML and `assets/` together when importing your own models.

Move a Robotiq driver joint or a Stewart `joint_lu_*` slider. The selected coordinate stays fixed at your requested value while passive joints follow to close all branches. The solver changes only joints in the affected closed chain; shared ancestors and unrelated branches keep their poses. Other actuators stay fixed unless coupled to the selected actuator by a joint equality. Sliders, viewport dragging, animation and reset use the same constraint solver. Unreachable edits restore the previous valid pose and show a message in the joint panel.

Supported MJCF constraints are body/site `connect`, body/site `weld` (including relative poses), and polynomial joint equalities. Passive ball joints and floating platforms participate in closure; scalar sliders and animation tracks control hinge/slide joints. The pose editor performs kinematic closure; use **Simulate** for MuJoCo dynamics. Tendon equalities, contact-based closure and arbitrary mechanism-specific inverse kinematics are outside this support.

The importer also handles nested includes, default classes and `childclass`, multiple joints per body, joint anchors/references, degree/radian units and MJCF frame orientations. Controls use radians for rotation and meters for translation.

Additional regression models include Cassie, Robotiq 2F-85 v4, ToddlerBot 2XC and IIT SoftFoot. SoftFoot's original `scene.xml` is supported, including its loading slide and attached foot.

MJCF [`<attach>` model composition](https://mujoco.readthedocs.io/en/stable/XMLreference.html#body-attach) uses the bundled MuJoCo compiler to preserve prefixes, defaults, assets, actuators, sensors and equality references. It supports external body subtrees or whole models, nested/repeated attachments, and placement inside frames. Keep all referenced XML and asset files together; assembly imports require a model that compiles in MuJoCo. Newer self-attachment and named-frame selection syntax are outside the bundled runtime's support and report explicit errors.

On import, joints outside their limits are clamped to the nearest limit. Closed mechanisms then project the assembly within those limits, keeping already valid actuators fixed; linked joints may need to move together to achieve closure. Passive spring joints retain their current deflection whenever closure permits. Spring meshes remain rigid, so directly changing a spring joint can create a visible gap rather than a bent spring.

Run the regression suite with:

```bash
pnpm test
```

Tests cover model inspection, asset paths, USD joint limits and checksum manifests, pose presets, render scheduling, isolated selection, fixed-platform hover information, marker sizing, and recent-workspace recovery and storage.

## Preview a URDF Xacro

Open the ROS package folder (or its parent) so the viewer can read its Xacro includes, `package.xml` and mesh files. Select a `.urdf.xacro` entry in the file tree. The viewer expands its macros locally with `xacro-parser` and passes the resulting robot to the same `urdf-loader` used for URDF files. Joint controls, link inspection and collision display then work on the expanded model. [xacro-parser](https://github.com/gkjohnson/xacro-parser) · [urdf-loader](https://github.com/gkjohnson/urdf-loaders/tree/master/javascript)

Selecting `_d405.urdf.xacro` previews one D405. Selecting `test_d435_multiple_cameras.urdf.xacro` previews the two cameras defined by that assembly. The file tree, editor, source inspection and recent-file history follow the selected file. For a standalone component the viewer uses its declared defaults and a temporary mounting frame when needed. A file containing only materials or requiring additional inputs opens as source with an empty 3D viewport.

## Inspect a STEP assembly

Drop a self-contained `.step` or `.stp` into the viewport, or select it in **Files**. Click a part, or choose its assembly path in the part list. **Isolate selected** shows that instance on its own. **Restore all** brings the assembly back. Read X × Y × Z for the assembly and selected part in millimetres along the CAD axes. These dimensions come from the tessellated geometry and are approximate for curved surfaces.

Choose X, Y or Z under **Section** and move the slider to reveal the interior. Choose **Off** to restore the full surfaces. The viewer loads OpenCascade's WebAssembly importer only when opening STEP. The production build includes both upstream license files in `licenses/occt-import-js/`. [occt-import-js source](https://github.com/kovacsv/occt-import-js)

Section cuts have open edges. For a multi-file CAD assembly, export a single STEP containing its parts. Parsing runs in a browser worker and selecting a different file cancels the active import.

## Open and pose a USD robot

Drop a self-contained `.usd`, `.usda`, `.usdc`, or `.usdz` file into the viewer. If the stage references other layers or textures, open the asset folder and select the entry file in the file tree so the loader can resolve relative paths.

Drag a link in the viewport, or move its joint slider, to pose a revolute or prismatic joint and its descendants. **Limits** applies the ranges declared in the USD file. Switch it off to pose beyond those ranges and back on to bring the joints within bounds. **Reset** restores the file's initial pose.

USD uses studio lighting and neutral tone mapping so white surfaces retain visible curvature and joint seams. The **Lighting** button adjusts the strength of environment reflections. **Physical properties** shows rigid-body mass, center of mass, and inertia when available. **View source** shows the selected body's USD prim path, loaded resources, and the entry file's SHA-256. Binary files open with a read-only summary in the editor, and **Download** saves the original bytes.

## Pose Shortcuts

The separate shortcut bar beside the existing display controls provides **Zero pose** and **Initial pose** buttons. On narrower windows it moves below the original bar. The selected mode is remembered for the next model load.

- **Zero pose** sets movable joints to zero, including joints whose motion limits exclude zero.
- **Initial pose** automatically reads the current workcell's `config/start_pose.robotanim.json` from the loaded asset directory and applies the active clip at its playback start. There is no need to import JSON through the animation editor. Joints omitted by the configuration retain their model-load values.

Load the complete asset directory. Its last successfully viewed file opens first when a valid recovery record exists. Without one, `forward-01-flexiv-rizon4s-taccap.urdf` is preferred when present; otherwise the original model-selection fallback applies. You can select any workcell's URDF/Xacro/MJCF file afterward. Configurations are resolved relative to that file, with the nearest parent directory taking precedence. Named variants such as `*-taccap.urdf` use `config/start_pose.taccap.robotanim.json` when present. Robot names and configured joints must match the loaded model. If the configuration is missing or invalid, **Initial pose** is disabled with an explanation on hover; **Zero pose** remains available. USD and standalone meshes do not expose pose shortcuts.

Switching poses pauses animation recording/playback and exits an active MuJoCo simulation so the displayed robot and joint controls stay synchronized. Pose shortcuts do not replace the animation project or add keyframes. Manual joint edits clear the active preset highlight. Future shortcuts can be added to `#viewer-actions-bar` independently of the original top display bar.

The company favicon is stored at `public/branding/logo.jpg`.

## Recent Folders and Files

The file panel remembers the last folder and the last successfully viewed file in each folder. Its recent-folder bar is collapsed by default, keeping the folder name and **Open last folder** button visible. Expand it for the last file's relative path, **Choose folder**, **Clear history**, and the startup-restore setting. When read permission is already granted, startup restores the last file automatically. Otherwise, the button requests read access from a user gesture. The remembered exact relative path takes priority over the default `forward-01-flexiv-rizon4s-taccap.urdf`; missing files fall back to an available default with a notice, and failed loads do not replace a successful selection.

Recovery records live in the browser's **IndexedDB → `xense-robot-viewer-recent-workspaces` → `records`** database, scoped to the site's origin and browser profile. At most ten folders are retained, along with their directory handles, last file's relative path, selection timestamps, and the startup preference. Model contents and full operation logs are not stored, and nothing is written to the repository or uploaded. Clearing history removes saved recovery records; it does not delete local files or revoke browser permissions. Private sessions and clearing browser site data can remove these records.

Folder identity uses `FileSystemHandle.isSameEntry`, so different directories with the same name do not share a file selection. Exact relative paths also distinguish duplicate filenames. Slow loads are prevented from replacing newer selections, and cleared history propagates between tabs without stale writes recreating it. Separate browser profiles have separate records. People sharing one browser profile share its history; disable startup restore or clear history before switching people. There is no application account system that could distinguish those users.

Direct reopening requires the File System Access API in a secure context, such as a supported Chromium browser on HTTPS or localhost. Other browsers keep the file-input workflow and ask the user to select the folder again; legacy folder selections are matched only by a fingerprint of their file paths, sizes, and modification times. Browser APIs expose the folder name and internal relative paths, not the full local filesystem path such as `~/src/xense-robot-viewer`. The panel labels and tooltip make that distinction explicit. Directory enumeration skips `.git`, `.aws`, `.codex`, `.agents`, `node_modules`, `.venv`, `venv`, `__pycache__`, and `dist`.

## Model Inspection

For a robot with collision geometry, **Shift + click Collision** to overlay a cyan wireframe on the visual model. Use **Ctrl + click** on a part to inspect the fit in isolation. Click **Compare collisions** to exit the overlay. Selecting a centre-of-mass or inertia envelope error in the health report isolates its link and shows the available geometric evidence at the current pose.

On localhost, open the asset folder and select a USD in the file tree. Click **NVIDIA SimReady** next to **Model health report**, choose **Robot-Body** or **Robot-Gripper**, then click **Run official checks**. The viewer matches the selected path and file contents before running the official 4.0.0 profile on the original package. If it asks for the original file, enter its absolute path. Expand a rule to see NVIDIA’s diagnostic and prim path. **Open latest report** identifies the asset from the last run. Static deployments can import an official JSON report. [Installation and usage](docs/usage.zh-CN.md#使用-nvidia-simready-检查-usd)

Hovering over a link connected to the model's base entirely through fixed joints shows the actual base link and its information. The joint line retains the hovered link's name as `Part: <name>`. A movable ancestor keeps hover information local to the hovered link, and isolated inspection always reports the isolated link.

Ctrl + click a part in the 3D viewport to isolate that link and lock the physical-properties, mesh-statistics, and hover information to it. The part keeps its colors, transparency, and enabled overlays, including its center of mass and axes. You can toggle overlays while isolated. Ctrl + click empty viewport space or use **Exit isolation** to restore the complete model. Loading another model or starting physics simulation exits isolation.

The **Marker size** slider adjusts coordinate axes, joint arrows (including their rotation indicators), and center-of-mass markers together. It defaults to 50%, ranges from 10% to 100% of the previous marker dimensions, and updates existing and newly created helpers. Collision geometry and inertia boxes retain their physical dimensions.

The independent shortcut bar adds **Physical properties**, **View source**, **Mesh statistics**, and **Model health report**. The original display toolbar stays intact. Labels follow the viewer language and the floating panel supports dragging and resizing.

- **Physical properties**: select the whole URDF or a link, or click a link in the model/structure tree. Shows declared mass, center of mass, inertial-frame RPY, and the full symmetric inertia tensor. Whole-model COM and inertia update with the current joint pose, use root-link axes, and include rotation and the parallel-axis theorem. Missing values are reported; known-mass subtotals, COM and inertia are explicitly labeled as partial and are not presented as complete-model values.
- **View source**: load the asset directory with its `asset.json`, matching `assembly*.json`, or `<filename>.source.json`. Shows upstream repository and revision/version, the current file SHA-256, and checksum status. File records can associate a renamed copy by matching SHA-256. Assembly instances resolve component manifests and check their `inputs` hashes against component entrypoints. GNU/BSD SHA-256 checksum lists and `<filename>.sha256` sidecars are also supported. An assembly's upstream `source.sha256` is displayed separately from the generated URDF's checksum. Without metadata, upstream identity and version remain unknown.
- **Mesh statistics**: supports whole URDFs, individual links, and standalone STL/OBJ/DAE meshes. URDF statistics separate visual and collision geometry, count repeated instances, exclude viewer helpers, and update while meshes load. Each link shows only its own geometry; links without loaded visual or collision geometry show zero with an explanation. Shows triangles, vertex buffer entries, and mesh instances. File size is displayed in decimal MB (1 MB = 1,000,000 bytes), with up to three fractional digits; URDF file size excludes mesh assets and appears only for the whole model. Counts are independent of visibility; vertices are not welded. STL has no intrinsic length unit.
- **Model health report**: checks missing/invalid inertial data, principal moments and inertia inequalities, link/joint tree structure, joint axes and limits, mimic references, resource paths and mesh scales. Source checksum mismatches also appear in the report. Selecting a link issue isolates the part and keeps the report open. Export the report as JSON or run the checks again after a pose change.

Mass is displayed in grams, volume in cm³ and average density in g/cm³. The viewer uses each link's visual solids, falling back to collision solids when the link has no visual geometry. Separate instances are summed, including overlaps. Open or unloaded surfaces have no volume estimate. The URDF and exported inertia values retain SI units.

The health report checks mass and inertia on links declaring visual or collision STL assets, including missing assets. Report entries and bodies use red for errors, brown for warnings, and white for notes. Each body shows its highest severity. Coordinate frames are excluded from inertial checks. Structure, resource and provenance checks still cover the entire robot.

- Physical links with missing collision geometry or more than **15,000 collision mesh triangles per link** receive a brown warning. Repeated mesh instances count separately. Analytic primitives carry no mesh triangle cost. Counts update as the meshes load.
- Missing or invalid mass, COM and inertia on STL bodies are red errors, including an omitted COM position. A COM outside the link's local bounding box or inertia exceeding the limit implied by the mass, COM and bounds is also a red error. Each side of the box has a tolerance of 1 mm or 1% of the diagonal, whichever is larger.
- A density note shows the closest common solid material when the relative difference exceeds 25% for all three references (PLA 1.24, aluminium 6061-T6 2.70 and Q235 steel 7.85 g/cm³). The panel shows geometry and density coverage.
- Publisher checks compare manifest repositories for individual products and assembly components against a local list of manufacturer repositories. Unlisted sources require review. Missing evidence is reported separately from a checksum mismatch. A current mass record declared in an asset manifest can supply context alongside the URDF fields.

Visual meshes can use different positive scale factors along each axis, for example to flatten a decorative ring. Non-uniform collision mesh scales trigger a warning to check the collision shape. Scale values on both visual and collision meshes must contain three finite, nonzero numbers.

Inspection runs locally in the browser and does not upload models or query upstream repositories. SHA-256 requires HTTPS or localhost. Source manifests declare provenance; matching hashes establish file identity, not independent trust in a manifest. The health report does not replace dynamics simulation, collision testing, or hardware validation. Physical properties are available for URDF, expanded Xacro, and USD rigid bodies. The model health report supports URDF and expanded Xacro. Standalone meshes provide statistics and provenance.

A source sidecar can record an imported file without changing its URDF:

```json
{
  "sha256": "<current file SHA-256>",
  "source": {
    "repository": "https://github.com/organization/robot-description",
    "revision": "<upstream commit or tag>",
    "path": "urdf/robot.urdf",
    "snapshot": "local_working_tree"
  }
}
```

Save this beside `robot.urdf` as `robot.urdf.source.json` and load both files (or their parent directory).

## Contributing

We welcome contributions from the community! Whether you're fixing bugs, adding features, or improving documentation, your help is appreciated.

- **Bug Reports**: Open an [issue](https://github.com/XenseRobotics-AI/xense-robot-viewer/issues) with details
- **Feature Requests**: Open an [issue](https://github.com/XenseRobotics-AI/xense-robot-viewer/issues) to discuss ideas
- **Pull Requests**: Submit PRs with clear descriptions and tests
- Use `vYYYY.MM.DD.rc.N` for Xense Git tags and changelog headings. Use the Beijing release date and start at `rc.1` each day. Increment `N` for another release that day. Add the newest entry first, with a short title, user-visible changes and links to the relevant guide or commits. [Changelog](CHANGELOG.md)
- Set the npm version using unpadded date components, for example `2026.12.3-rc.1`. The viewer displays it as `v2026.12.03.rc.1` in **Help**. Update the README badge and create an annotated Git tag on the release commit.

## Upstream and Contributors

Xense Robot Viewer began at upstream commit `706f813`. The current integration rebases the Xense changes onto `80047f4`, the commit tagged upstream v1.5.1. It includes MJCF closed-chain posing and attachments, mobile layout, axis views and the MJCF `fromto` fixes. [Upstream repository](https://github.com/fan-ziqi/robot_viewer) · [Upstream v1.5.1](https://github.com/fan-ziqi/robot_viewer/releases/tag/v1.5.1)

Thanks to the original contributors: [fan-ziqi (Ziqi Fan)](https://github.com/fan-ziqi), [Atticli](https://github.com/Atticlmr), [Jelatine](https://github.com/Jelatine), [LueApp](https://github.com/LueApp), [RobJMal](https://github.com/RobJMal), and [Shaochang TAN](https://github.com/petertheprocess).

To fetch future upstream changes from a fresh clone:

```bash
git remote add upstream https://github.com/fan-ziqi/robot_viewer.git
git fetch upstream --tags
```

Review and merge upstream changes into a development branch as needed.

## License

This project is licensed under the [Apache License 2.0](LICENSE).

## Acknowledgements

Robot Viewer builds upon the excellent work of the open-source robotics community. This project integrates several powerful open-source projects:

- **[urdf-loader](https://github.com/gkjohnson/urdf-loaders)** - Robust URDF loading for Three.js
- **[xacro-parser](https://github.com/gkjohnson/xacro-parser)** - ROS Xacro file format parser for Javascript
- **[mujoco_wasm](https://github.com/zalo/mujoco_wasm)** - MuJoCo physics engine compiled to WebAssembly
- The default USD loader and kinematic poser use Hugging Face’s MIT-licensed npm package `@huggingface/usd-web-viewer` (0.2.1), loaded on demand. The production build includes its license and third-party notices under `licenses/huggingface-usd/`. [Upstream source](https://github.com/huggingface/huggingface.js/tree/main/packages/usd-web-viewer)
- The original standalone Hydra viewer is based on [Needle USD Viewer](https://github.com/needle-tools/usd-viewer).
- **[mechaverse](https://github.com/jurmy24/mechaverse)** - Universal 3D viewer for robot models, providing valuable design inspiration

Special thanks to all the maintainers and contributors of these projects for their foundational work.

Parts of this project were developed with the assistance of [Cursor](https://cursor.sh).
