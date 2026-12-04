import * as THREE from 'three';

interface Envelope {
  translation: number;
  scale: number;
}

const SIMPLE_PROPS = new Set(['position', 'scale', 'quaternion']);

function parseTrackBinding(name: string): {
  nodeName: string;
  propertyName: string;
  simple: boolean;
} {
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const prop = name.slice(dot + 1);
    if (SIMPLE_PROPS.has(prop)) {
      let complex = false;
      for (let i = 0; i < dot; i++) {
        const c = name.charCodeAt(i);
        if (c === 46 || c === 47 || c === 58 || c === 91 || c === 93) {
          complex = true;
          break;
        }
      }
      if (!complex) return { nodeName: name.slice(0, dot), propertyName: prop, simple: true };
    }
  }
  const parsed = THREE.PropertyBinding.parseTrackName(name);
  return {
    nodeName: parsed.nodeName,
    propertyName: parsed.propertyName,
    simple: !parsed.objectName && parsed.propertyIndex === undefined,
  };
}

/** Conservative bounds for imported TRS rigs and ordinary (non-additive) clip blends.
 * Rotation is bounded in every direction; translation/scale include every key and
 * the rest pose. Unsupported rigs retain disabled culling instead of a guessed bound.
 * Compute once on the unplaced source scene; SkeletonUtils clones retain the sphere.
 */
export function prepareAnimationBounds(
  scene: THREE.Object3D,
  clips: THREE.AnimationClip[],
  separateSortBounds = false
): void {
  const meshes: THREE.SkinnedMesh[] = [];
  const local = new Map<THREE.Object3D, Envelope>();
  const nodesByName = new Map<string, THREE.Object3D>();
  const animated = new Set<THREE.Object3D>();
  const composed = new THREE.Matrix4();
  let supported = true;
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (node.name && !nodesByName.has(node.name)) nodesByName.set(node.name, node);
    if (node instanceof THREE.SkinnedMesh) {
      node.frustumCulled = false;
      delete node.userData.animationBounds;
      delete node.userData.animationSeparateCullBounds;
      meshes.push(node);
    }
    // Imported TRS nodes only. Arbitrary authored shear needs a different bound.
    composed.compose(node.position, node.quaternion, node.scale);
    const ce = composed.elements;
    const ne = node.matrix.elements;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(ce[i] - ne[i]) > 1e-6) {
        supported = false;
        break;
      }
    }
    if (Math.abs(node.quaternion.lengthSq() - 1) > 1e-5) supported = false;
    local.set(node, {
      translation: node.position.length(),
      scale: Math.max(Math.abs(node.scale.x), Math.abs(node.scale.y), Math.abs(node.scale.z)),
    });
  });
  for (let ci = 0; ci < clips.length; ci++) {
    const clip = clips[ci];
    if (clip.blendMode !== THREE.NormalAnimationBlendMode) supported = false;
    const tracks = clip.tracks;
    for (let ti = 0; ti < tracks.length; ti++) {
      const track = tracks[ti];
      // GLTF cubic splines can report linear interpolation while replacing the factory.
      if (
        'createInterpolant' in track &&
        typeof track.createInterpolant === 'function' &&
        'isInterpolantFactoryMethodGLTFCubicSpline' in track.createInterpolant
      ) {
        supported = false;
        continue;
      }
      const binding = parseTrackBinding(track.name);
      const node =
        nodesByName.get(binding.nodeName) ??
        THREE.PropertyBinding.findNode(scene, binding.nodeName);
      const prop = binding.propertyName;
      if (
        !(node instanceof THREE.Object3D) ||
        !local.has(node) ||
        !binding.simple ||
        (prop !== 'position' && prop !== 'scale' && prop !== 'quaternion') ||
        (track.getInterpolation() !== THREE.InterpolateLinear &&
          track.getInterpolation() !== THREE.InterpolateDiscrete)
      ) {
        supported = false;
        continue;
      }
      animated.add(node);
      const size = prop === 'quaternion' ? 4 : 3;
      const values = track.values;
      if (track.getValueSize() !== size) {
        supported = false;
        continue;
      }
      const envelope = local.get(node)!;
      const len = values.length;
      if (prop === 'position') {
        let maxSq = envelope.translation * envelope.translation;
        let allFinite = true;
        for (let i = 0; i < len; i += 3) {
          const x = values[i],
            y = values[i + 1],
            z = values[i + 2];
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            allFinite = false;
            break;
          }
          const d2 = x * x + y * y + z * z;
          if (d2 > maxSq) maxSq = d2;
        }
        if (!allFinite) {
          supported = false;
          continue;
        }
        if (maxSq > envelope.translation * envelope.translation) {
          envelope.translation = Math.sqrt(maxSq);
        }
      } else if (prop === 'scale') {
        let maxScale = envelope.scale;
        let allFinite = true;
        for (let i = 0; i < len; i += 3) {
          const x = values[i],
            y = values[i + 1],
            z = values[i + 2];
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            allFinite = false;
            break;
          }
          const ax = x < 0 ? -x : x;
          const ay = y < 0 ? -y : y;
          const az = z < 0 ? -z : z;
          if (ax > maxScale) maxScale = ax;
          if (ay > maxScale) maxScale = ay;
          if (az > maxScale) maxScale = az;
        }
        if (!allFinite) {
          supported = false;
          continue;
        }
        envelope.scale = maxScale;
      } else {
        for (let i = 0; i < len; i += 4) {
          const x = values[i],
            y = values[i + 1],
            z = values[i + 2],
            w = values[i + 3];
          const err = Math.abs(x * x + y * y + z * z + w * w - 1);
          if (!(err <= 1e-5)) {
            supported = false;
            break;
          }
        }
      }
    }
  }
  if (!supported) return;
  const world = new Map<THREE.Object3D, Envelope>();
  function envelope(node: THREE.Object3D): Envelope {
    const cached = world.get(node);
    if (cached) return cached;
    const value = local.get(node)!;
    const parent = node === scene ? { translation: 0, scale: 1 } : envelope(node.parent!);
    const result = {
      translation: parent.translation + parent.scale * value.translation,
      // Covers floating-point quaternion normalization error along the chain.
      scale: parent.scale * value.scale * 1.0001,
    };
    world.set(node, result);
    return result;
  }
  for (let mi = 0; mi < meshes.length; mi++) {
    const mesh = meshes[mi];
    if (
      mesh.bindMode !== THREE.AttachedBindMode ||
      Object.keys(mesh.geometry.morphAttributes).length
    )
      continue;
    let staticPath = true;
    for (let node: THREE.Object3D | null = mesh; node; node = node === scene ? null : node.parent)
      if (animated.has(node)) staticPath = false;
    if (!staticPath || !mesh.skeleton.bones.every((bone) => local.has(bone))) continue;
    const position = mesh.geometry.getAttribute('position');
    const indices = mesh.geometry.getAttribute('skinIndex');
    const weights = mesh.geometry.getAttribute('skinWeight');
    if (!position || !indices || !weights || indices.itemSize !== 4 || weights.itemSize !== 4)
      continue;
    const boneInverses = mesh.skeleton.boneInverses;
    const boneCount = mesh.skeleton.bones.length;
    const boneInvElems = new Array<number[] | Float32Array | undefined>(boneCount);
    for (let b = 0; b < boneCount; b++) boneInvElems[b] = boneInverses[b]?.elements;
    const radiiSq = new Float64Array(boneCount);
    radiiSq.fill(-1);
    const bm = mesh.bindMatrix.elements;
    const isIdentityBind =
      bm[0] === 1 &&
      bm[1] === 0 &&
      bm[2] === 0 &&
      bm[3] === 0 &&
      bm[4] === 0 &&
      bm[5] === 1 &&
      bm[6] === 0 &&
      bm[7] === 0 &&
      bm[8] === 0 &&
      bm[9] === 0 &&
      bm[10] === 1 &&
      bm[11] === 0 &&
      bm[12] === 0 &&
      bm[13] === 0 &&
      bm[14] === 0 &&
      bm[15] === 1;
    const canFastAttr =
      !(position as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
      !(indices as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
      !(weights as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
      !position.normalized &&
      !indices.normalized &&
      !weights.normalized &&
      position.itemSize === 3;
    let valid = true,
      maxWeight = 1;
    const count = position.count;
    if (canFastAttr) {
      const posArr = position.array;
      const idxArr = indices.array;
      const wtArr = weights.array;
      for (let i = 0; i < count; i++) {
        const p3 = i * 3;
        const px = posArr[p3],
          py = posArr[p3 + 1],
          pz = posArr[p3 + 2];
        let vx: number, vy: number, vz: number;
        if (isIdentityBind) {
          vx = px;
          vy = py;
          vz = pz;
        } else {
          const w = 1 / (bm[3] * px + bm[7] * py + bm[11] * pz + bm[15]);
          vx = (bm[0] * px + bm[4] * py + bm[8] * pz + bm[12]) * w;
          vy = (bm[1] * px + bm[5] * py + bm[9] * pz + bm[13]) * w;
          vz = (bm[2] * px + bm[6] * py + bm[10] * pz + bm[14]) * w;
        }
        let sum = 0;
        const k4 = i * 4;
        for (let k = 0; k < 4; k++) {
          const weight = wtArr[k4 + k];
          if (!(weight >= 0) || !Number.isFinite(weight)) {
            valid = false;
            break;
          }
          if (weight === 0) continue;
          const joint = idxArr[k4 + k];
          const bi = Number.isInteger(joint) ? boneInvElems[joint] : undefined;
          if (!bi) {
            valid = false;
            break;
          }
          const iw = 1 / (bi[3] * vx + bi[7] * vy + bi[11] * vz + bi[15]);
          const bx = (bi[0] * vx + bi[4] * vy + bi[8] * vz + bi[12]) * iw;
          const by = (bi[1] * vx + bi[5] * vy + bi[9] * vz + bi[13]) * iw;
          const bz = (bi[2] * vx + bi[6] * vy + bi[10] * vz + bi[14]) * iw;
          const r2 = bx * bx + by * by + bz * bz;
          if (!Number.isFinite(r2)) {
            valid = false;
            break;
          }
          if (r2 > radiiSq[joint]) radiiSq[joint] = r2;
          sum += weight;
        }
        if (!valid) break;
        if (Math.abs(sum - 1) > 1e-5) {
          valid = false;
          break;
        }
        if (sum > maxWeight) maxWeight = sum;
      }
    } else {
      const vertex = new THREE.Vector3(),
        bound = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const weight = weights.getComponent(i, k),
            joint = indices.getComponent(i, k);
          if (!Number.isFinite(weight) || weight < 0) {
            valid = false;
            break;
          }
          if (!weight) continue;
          if (!Number.isInteger(joint) || !boneInverses[joint]) {
            valid = false;
            break;
          }
          const r2 = bound.copy(vertex).applyMatrix4(boneInverses[joint]).lengthSq();
          if (!Number.isFinite(r2)) {
            valid = false;
            break;
          }
          if (r2 > radiiSq[joint]) radiiSq[joint] = r2;
          sum += weight;
        }
        if (!valid) break;
        if (Math.abs(sum - 1) > 1e-5) {
          valid = false;
          break;
        }
        if (sum > maxWeight) maxWeight = sum;
      }
    }
    if (!valid) continue;
    let maxRadius = 0;
    for (let b = 0; b < boneCount; b++) {
      const r2 = radiiSq[b];
      if (r2 < 0) continue;
      const e = envelope(mesh.skeleton.bones[b]);
      const val = e.translation + e.scale * Math.sqrt(r2);
      if (val > maxRadius) maxRadius = val;
    }
    const radius = maxRadius * maxWeight;
    const inverse = mesh.bindMatrixInverse;
    // sqrt(||A||1 * ||A||infinity) bounds the operator norm, including shear.
    const m = inverse.elements;
    const row = Math.max(
      Math.abs(m[0]) + Math.abs(m[4]) + Math.abs(m[8]),
      Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]),
      Math.abs(m[2]) + Math.abs(m[6]) + Math.abs(m[10])
    );
    const column = Math.max(
      Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2]),
      Math.abs(m[4]) + Math.abs(m[5]) + Math.abs(m[6]),
      Math.abs(m[8]) + Math.abs(m[9]) + Math.abs(m[10])
    );
    const sphere = new THREE.Sphere(
      new THREE.Vector3().applyMatrix4(inverse),
      (radius * 1.0001 + 1e-4) * Math.sqrt(row * column)
    );
    if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) continue;
    mesh.boundingSphere = sphere;
    mesh.userData.animationBounds = true;
    if (separateSortBounds)
      mesh.userData.animationSeparateCullBounds = {
        center: sphere.center.toArray(),
        radius: sphere.radius,
      };
    mesh.frustumCulled = true;
  }
}

const cullingBounds = new WeakMap<THREE.SkinnedMesh, THREE.Sphere>();
const worldSphere = new THREE.Sphere();

/** Install on each cloned rig. Three also uses boundingSphere.center for depth
 * sorting. Keep that sphere's original first-pose sampling and use the all-clip
 * envelope only for camera/shadow rejection, preserving overlapping draw order. */
export function configureAnimationCulling(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (
      !(node instanceof THREE.SkinnedMesh) ||
      !node.userData.animationSeparateCullBounds ||
      cullingBounds.has(node)
    )
      return;
    const data = node.userData.animationSeparateCullBounds;
    const sphere = new THREE.Sphere(new THREE.Vector3().fromArray(data.center), data.radius);
    cullingBounds.set(node, sphere);
    // Three 0.186 has a nullable sort sphere and this culling hook. The
    // installed 0.183 declarations predate that runtime interface.
    const mesh = node as unknown as {
      boundingSphere: THREE.Sphere | null;
      computeBoundingSphere: () => void;
      matrixWorld: THREE.Matrix4;
      intersectsFrustum: (frustum: THREE.Frustum) => boolean;
    };
    mesh.boundingSphere = null;
    mesh.intersectsFrustum = (frustum) => {
      // The original uncullable mesh also sampled this sphere on its first
      // projection, including when outside the camera. Keep that timing intact.
      if (mesh.boundingSphere === null) mesh.computeBoundingSphere();
      return frustum.intersectsSphere(worldSphere.copy(sphere).applyMatrix4(mesh.matrixWorld));
    };
  });
}

export function animationCullingSphere(mesh: THREE.SkinnedMesh): THREE.Sphere | null {
  return cullingBounds.get(mesh) ?? mesh.boundingSphere;
}
