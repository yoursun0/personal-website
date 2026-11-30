# Body models

This repository did not ship a rigged body. The viewer uses the first file it can load:

1. `body.glb` — optional. Add your own rig here. It is not part of this commit.
2. `cesium-man.glb` — bundled stand-in.

## cesium-man.glb

CesiumMan from the Khronos glTF Sample Assets.

© 2017 Cesium. Licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

Source: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan

The rig has no joint named Head. Face pose is applied to the distal neck joint, `Skeleton_neck_joint_2`.
