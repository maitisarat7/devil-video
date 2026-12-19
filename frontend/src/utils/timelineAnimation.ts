import type {
  OverlayItem,
  OverlayKeyframe,
  SpeedCurvePoint,
  VideoClipItem,
} from "../types/studio";

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function normalizedSpeedCurve(points: SpeedCurvePoint[] | undefined) {
  const sorted = (points ?? [])
    .filter(
      (point) =>
        Number.isFinite(point.position) &&
        Number.isFinite(point.speed)
    )
    .map((point) => ({
      position: clamp(point.position, 0, 1),
      speed: clamp(point.speed, 0.25, 4),
    }))
    .sort((a, b) => a.position - b.position);
  const unique: SpeedCurvePoint[] = [];
  for (const point of sorted) {
    const previous = unique[unique.length - 1];
    if (previous && Math.abs(previous.position - point.position) < 0.000001) {
      unique[unique.length - 1] = point;
    } else {
      unique.push(point);
    }
  }

  if (unique.length === 0) {
    return [
      { position: 0, speed: 1 },
      { position: 1, speed: 1 },
    ];
  }

  const pointsWithEndpoints = [...unique];
  if (pointsWithEndpoints[0].position > 0) {
    pointsWithEndpoints.unshift({ position: 0, speed: 1 });
  }
  if (pointsWithEndpoints[pointsWithEndpoints.length - 1].position < 1) {
    pointsWithEndpoints.push({ position: 1, speed: 1 });
  }
  return pointsWithEndpoints;
}

export function getClipSpeedAt(clip: VideoClipItem, localTime: number) {
  const position = clamp(localTime / Math.max(clip.duration, 0.001), 0, 1);
  const points = normalizedSpeedCurve(clip.speed_curve);
  for (let index = 1; index < points.length; index += 1) {
    const right = points[index];
    if (position > right.position) continue;
    const left = points[index - 1];
    const span = right.position - left.position;
    if (span <= 0) return right.speed;
    const fraction = (position - left.position) / span;
    return left.speed + (right.speed - left.speed) * fraction;
  }
  return points[points.length - 1].speed;
}

export function getClipSourceTime(clip: VideoClipItem, localTime: number) {
  const duration = Math.max(clip.duration, 0);
  const position = clamp(localTime / Math.max(duration, 0.001), 0, 1);
  const points = normalizedSpeedCurve(clip.speed_curve);
  let speedArea = 0;

  for (let index = 1; index < points.length; index += 1) {
    const left = points[index - 1];
    const right = points[index];
    if (position <= left.position) break;
    const segmentEnd = Math.min(position, right.position);
    const span = segmentEnd - left.position;
    if (span > 0) {
      const endFraction =
        (segmentEnd - left.position) / (right.position - left.position);
      const endSpeed = left.speed + (right.speed - left.speed) * endFraction;
      speedArea += (left.speed + endSpeed) * 0.5 * span;
    }
    if (segmentEnd >= position) break;
  }

  const offset = Math.max(0, clip.source_offset || 0);
  return offset + duration * speedArea;
}

export function getClipTimelineTime(clip: VideoClipItem, sourceTime: number) {
  let low = 0;
  let high = Math.max(clip.duration, 0);
  const offset = Math.max(0, clip.source_offset || 0);
  const target = Math.max(0, sourceTime - offset);
  for (let iteration = 0; iteration < 32; iteration += 1) {
    const middle = (low + high) / 2;
    if (getClipSourceTime(clip, middle) < target) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function evaluateOverlayKeyframes(
  overlay: OverlayItem,
  localTime: number
): OverlayKeyframe {
  const base: OverlayKeyframe = {
    time: 0,
    x: overlay.x,
    y: overlay.y,
    width: overlay.width,
    opacity: overlay.opacity,
    rotation: overlay.rotation ?? 0,
  };
  const frames = (overlay.keyframes ?? [])
    .filter(
      (frame) =>
        Number.isFinite(frame.time) &&
        Number.isFinite(frame.x) &&
        Number.isFinite(frame.y) &&
        Number.isFinite(frame.width) &&
        Number.isFinite(frame.opacity) &&
        Number.isFinite(frame.rotation)
    )
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return base;
  if (localTime <= frames[0].time) return frames[0];
  if (localTime >= frames[frames.length - 1].time) return frames[frames.length - 1];

  const rightIndex = frames.findIndex((frame) => frame.time >= localTime);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];
  const fraction = (localTime - left.time) / Math.max(0.001, right.time - left.time);
  return {
    time: localTime,
    x: left.x + (right.x - left.x) * fraction,
    y: left.y + (right.y - left.y) * fraction,
    width: left.width + (right.width - left.width) * fraction,
    opacity: left.opacity + (right.opacity - left.opacity) * fraction,
    rotation: left.rotation + (right.rotation - left.rotation) * fraction,
  };
}
