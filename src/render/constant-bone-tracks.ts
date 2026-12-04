import * as THREE from 'three';

interface TrackGroup {
  tracks: THREE.KeyframeTrack[];
  removable: boolean;
}

function parseSimpleBoneTrack(name: string): {
  nodeName: string;
  propIdx: -1 | 0 | 1 | 2;
  complex: boolean;
} {
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const prop = name.slice(dot + 1);
    const propIdx: -1 | 0 | 1 | 2 =
      prop === 'position' ? 0 : prop === 'quaternion' ? 1 : prop === 'scale' ? 2 : -1;
    if (propIdx !== -1) {
      let hasSpecial = false;
      for (let i = 0; i < dot; i++) {
        const c = name.charCodeAt(i);
        if (c === 46 || c === 47 || c === 58 || c === 91 || c === 93) {
          hasSpecial = true;
          break;
        }
      }
      if (!hasSpecial) return { nodeName: name.slice(0, dot), propIdx, complex: false };
    }
  }
  const binding = THREE.PropertyBinding.parseTrackName(name);
  if (binding.objectName || binding.objectIndex || binding.propertyIndex) {
    return { nodeName: '', propIdx: -1, complex: true };
  }
  const prop = binding.propertyName;
  const propIdx: -1 | 0 | 1 | 2 =
    prop === 'position' ? 0 : prop === 'quaternion' ? 1 : prop === 'scale' ? 2 : -1;
  return { nodeName: binding.nodeName, propIdx, complex: false };
}

/** Omit bone channels that always equal the loaded rest value across the complete clip set. */
export function removeConstantBoneTracks(
  root: THREE.Object3D,
  clips: readonly THREE.AnimationClip[]
): THREE.AnimationClip[] {
  for (let i = 0; i < clips.length; i++) {
    if (clips[i].blendMode !== THREE.NormalAnimationBlendMode) return [...clips];
  }
  const nodesByName = new Map<string, THREE.Object3D>();
  root.traverse((node) => {
    if (node.name && !nodesByName.has(node.name)) nodesByName.set(node.name, node);
  });
  const byBone = new Map<THREE.Bone, [TrackGroup | undefined, TrackGroup | undefined, TrackGroup | undefined]>();
  for (let ci = 0; ci < clips.length; ci++) {
    const tracks = clips[ci].tracks;
    for (let ti = 0; ti < tracks.length; ti++) {
      const track = tracks[ti];
      const parsed = parseSimpleBoneTrack(track.name);
      // Indexed/object bindings can overlap whole-property channels; do not infer independence.
      if (parsed.complex) return [...clips];
      if (parsed.propIdx === -1) continue;
      const node =
        nodesByName.get(parsed.nodeName) ??
        THREE.PropertyBinding.findNode(root, parsed.nodeName);
      if (!(node instanceof THREE.Bone)) continue;
      let slots = byBone.get(node);
      if (!slots) {
        slots = [undefined, undefined, undefined];
        byBone.set(node, slots);
      }
      let group = slots[parsed.propIdx];
      if (!group) {
        group = { tracks: [], removable: true };
        slots[parsed.propIdx] = group;
      }
      if (!group.removable) continue;
      group.tracks.push(track);
      const stride = parsed.propIdx === 1 ? 4 : 3;
      const interp = track.getInterpolation();
      const vals = track.values;
      if (
        (interp !== THREE.InterpolateLinear && interp !== THREE.InterpolateDiscrete) ||
        vals.length !== track.times.length * stride ||
        track.times.length === 0
      ) {
        group.removable = false;
        continue;
      }
      if (stride === 3) {
        const propObj = parsed.propIdx === 0 ? node.position : node.scale;
        const r0 = propObj.x,
          r1 = propObj.y,
          r2 = propObj.z;
        if (!Number.isFinite(r0) || !Number.isFinite(r1) || !Number.isFinite(r2)) {
          group.removable = false;
          continue;
        }
        for (let i = 0; i < vals.length; i += 3) {
          if (vals[i] !== r0 || vals[i + 1] !== r1 || vals[i + 2] !== r2) {
            group.removable = false;
            break;
          }
        }
      } else {
        const q = node.quaternion;
        const r0 = q.x,
          r1 = q.y,
          r2 = q.z,
          r3 = q.w;
        if (
          !Number.isFinite(r0) ||
          !Number.isFinite(r1) ||
          !Number.isFinite(r2) ||
          !Number.isFinite(r3)
        ) {
          group.removable = false;
          continue;
        }
        for (let i = 0; i < vals.length; i += 4) {
          if (
            vals[i] !== r0 ||
            vals[i + 1] !== r1 ||
            vals[i + 2] !== r2 ||
            vals[i + 3] !== r3
          ) {
            group.removable = false;
            break;
          }
        }
      }
    }
  }
  const removed = new Set<THREE.KeyframeTrack>();
  for (const slots of byBone.values()) {
    for (let s = 0; s < 3; s++) {
      const g = slots[s];
      if (g && g.removable) {
        for (let k = 0; k < g.tracks.length; k++) removed.add(g.tracks[k]);
      }
    }
  }
  if (removed.size === 0) return clips.map((clip) => new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks], clip.blendMode));
  return clips.map(
    (clip) =>
      new THREE.AnimationClip(
        clip.name,
        clip.duration,
        clip.tracks.filter((track) => !removed.has(track)),
        clip.blendMode
      )
  );
}
