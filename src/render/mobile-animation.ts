import * as THREE from 'three';
import type { MobilePose } from './mobile-pose';
import type { PoseLayer } from '../simulation/animation-timeline';

const activeClips = new WeakMap<THREE.AnimationMixer, string[]>();

/** Keep bindings active while their ordered blend is unchanged. All clocks,
 * weights and loop policies are still assigned absolutely for every sample. */
export function applyMobileAnimation(
  mixer: THREE.AnimationMixer,
  actions: Record<string, THREE.AnimationAction>,
  pose: MobilePose,
  layers: readonly PoseLayer[]
): void {
  const previous = activeClips.get(mixer);
  let same = !!previous && previous.length > 0 && previous[0] === pose.clip;
  if (same) {
    let idx = 1;
    for (let i = 0; i < layers.length; i++) {
      const clip = layers[i].clip;
      if (clip === pose.clip) continue;
      if (idx >= previous!.length || previous![idx] !== clip) {
        same = false;
        break;
      }
      idx++;
    }
    if (same && idx !== previous!.length) same = false;
  }
  if (!same) {
    const clips = [pose.clip];
    for (let i = 0; i < layers.length; i++) {
      const clip = layers[i].clip;
      if (clip !== pose.clip) clips.push(clip);
    }
    // Preserve the original accumulation order, including the zero-weight
    // primary during the first sample of a transition.
    mixer.stopAllAction();
    for (let i = 0; i < clips.length; i++) actions[clips[i]].reset().play();
    activeClips.set(mixer, clips);
  }
  const primary = actions[pose.clip];
  primary.enabled = true;
  primary.setLoop(pose.loop ? THREE.LoopRepeat : THREE.LoopOnce, pose.loop ? Infinity : 1);
  primary.setEffectiveWeight(0);
  primary.time = pose.time;
  primary.paused = true;
  primary.clampWhenFinished = !pose.loop;
  primary.timeScale = pose.kind === 'attack' ? pose.rate : 1;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const action = actions[layer.clip];
    action.enabled = true;
    action.setLoop(layer.loop ? THREE.LoopRepeat : THREE.LoopOnce, layer.loop ? Infinity : 1);
    action.setEffectiveWeight(layer.weight);
    action.time = layer.time;
    action.paused = true;
    action.clampWhenFinished = !layer.loop;
    action.timeScale = layer.rate;
  }
  mixer.update(0);
}
