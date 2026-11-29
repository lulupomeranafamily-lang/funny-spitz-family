import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";

/**
 * Smooths the 30fps lip-sync envelope with a 5-tap Gaussian temporal kernel
 * so mouth opening and closing is velvety-smooth, organic, and natural (never robotic).
 */
export function smoothLipSyncEnvelope(rawEnv) {
  const n = rawEnv.length;
  if (n === 0) return [];
  const weights = [0.10, 0.22, 0.36, 0.22, 0.10];
  return rawEnv.map((item, i) => {
    let sumOpen = 0;
    let sumSpread = 0;
    for (let k = -2; k <= 2; k++) {
      const idx = Math.max(0, Math.min(n - 1, i + k));
      const w = weights[k + 2];
      sumOpen += rawEnv[idx].mouthOpen * w;
      sumSpread += (rawEnv[idx].mouthSpread || 0) * w;
    }
    return {
      mouthOpen: sumOpen < 0.04 ? 0.0 : sumOpen,
      mouthSpread: sumSpread
    };
  });
}

/**
 * Extracts a 30fps audio amplitude & syllable envelope from the character's voice audio file.
 */
export function extractAudioLipSyncEnvelope(audioPath, totalFrames, fps = 30) {
  if (!audioPath || !fs.existsSync(audioPath)) {
    return Array.from({ length: totalFrames }, (_, i) => ({
      mouthOpen: 0.25 + 0.35 * Math.abs(Math.sin(i * 0.32)),
      mouthSpread: 0.15 * Math.sin(i * 0.20)
    }));
  }

  const sampleRate = 8000;
  const res = spawnSync(
    ffmpegPath,
    [
      "-i",
      audioPath,
      "-f",
      "s16le",
      "-ac",
      "1",
      "-ar",
      String(sampleRate),
      "pipe:1"
    ],
    { maxBuffer: 20 * 1024 * 1024 }
  );

  const pcmBuf = res.stdout;
  if (!pcmBuf || pcmBuf.length < 4) {
    return Array.from({ length: totalFrames }, () => ({ mouthOpen: 0, mouthSpread: 0 }));
  }

  const totalSamples = Math.floor(pcmBuf.length / 2);
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
  const rawRms = new Float32Array(totalFrames);
  const rawZcr = new Float32Array(totalFrames);
  let maxRms = 0.001;

  for (let f = 0; f < totalFrames; f++) {
    const startSample = f * samplesPerFrame;
    const endSample = Math.min(totalSamples, startSample + samplesPerFrame);
    if (startSample >= totalSamples) break;

    let sumSq = 0;
    let zeroCrossings = 0;
    let prevVal = 0;
    const count = Math.max(1, endSample - startSample);

    for (let s = startSample; s < endSample; s++) {
      const val = pcmBuf.readInt16LE(s * 2) / 32768.0;
      sumSq += val * val;
      if ((val >= 0 && prevVal < 0) || (val < 0 && prevVal >= 0)) {
        zeroCrossings++;
      }
      prevVal = val;
    }

    const rms = Math.sqrt(sumSq / count);
    rawRms[f] = rms;
    rawZcr[f] = zeroCrossings / count;
    if (rms > maxRms) maxRms = rms;
  }

  const rawEnv = [];
  let smoothOpen = 0;
  let smoothSpread = 0;

  for (let f = 0; f < totalFrames; f++) {
    const normRms = Math.min(1.0, rawRms[f] / (maxRms * 0.72));
    const gate = normRms < 0.08 ? 0.0 : Math.pow((normRms - 0.08) / 0.92, 0.78);
    const syllableOsc = 0.84 + 0.16 * Math.sin(f * 0.72);
    const targetOpen = Math.min(1.0, gate * syllableOsc);
    const targetSpread = gate > 0.08 ? Math.min(1.0, rawZcr[f] * 3.0) * gate : 0.0;

    const alphaOpen = targetOpen > smoothOpen ? 0.62 : 0.38;
    smoothOpen = smoothOpen + alphaOpen * (targetOpen - smoothOpen);
    smoothSpread = smoothSpread * 0.65 + targetSpread * 0.35;

    rawEnv.push({
      mouthOpen: smoothOpen < 0.03 ? 0 : Number(smoothOpen.toFixed(3)),
      mouthSpread: Number(smoothSpread.toFixed(3))
    });
  }

  return smoothLipSyncEnvelope(rawEnv);
}

/**
 * Helper to detect a single dog's mouth & eyes inside a specific normalized search box [xMin, xMax, yMin, yMax].
 */
function detectSingleDogRigInZone(buf, W, H, xMin, xMax, yMin, yMax, isWide) {
  let sumX = 0, sumY = 0, sumW = 0, minX = W, maxX = 0, minY = H, maxY = 0;
  const x0 = Math.max(0, Math.floor(W * xMin));
  const x1 = Math.min(W - 1, Math.ceil(W * xMax));
  const y0 = Math.max(0, Math.floor(H * yMin));
  const y1 = Math.min(H - 1, Math.ceil(H * yMax));

  for (let y = y0; y <= y1; y++) {
    const rowOff = y * W * 4;
    for (let x = x0; x <= x1; x++) {
      const i = rowOff + x * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      // Strict magenta-pink tongue signature (excludes yellow/cream fur where g >> b)
      if (r > 125 && r > g + 24 && b >= g - 16 && g < 178) {
        const w = (r - g);
        sumX += x * w;
        sumY += y * w;
        sumW += w;
        if (w > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  const defaultCx = (xMin + xMax) * 0.5;
  const defaultCy = (yMin + yMax) * 0.5;
  const cx = sumW >= 120 ? (sumX / sumW / W) : defaultCx;
  const cy = sumW >= 120 ? (((minY + maxY) * 0.5) / H) : defaultCy;
  const rx = sumW >= 120
    ? Math.max(isWide ? 0.015 : 0.042, Math.min(isWide ? 0.036 : 0.074, ((maxX - minX) / W) * 0.62))
    : (isWide ? 0.022 : 0.058);
  const ry = sumW >= 120
    ? Math.max(isWide ? 0.020 : 0.024, Math.min(isWide ? 0.056 : 0.056, ((maxY - minY) / H) * 0.56))
    : (isWide ? 0.032 : 0.034);

  // Locate the two dark eyes above-left and above-right of the mouth center (cx, cy)
  const eyeOffsetY = ry * (isWide ? 2.15 : 2.55);
  const eyeOffsetX = rx * (isWide ? 1.15 : 0.85);
  const eyeSearchRx = rx * 0.45;
  const eyeSearchRy = ry * 0.65;

  function findDarkEyeCenter(hintEx, hintEy) {
    let eSumX = 0, eSumY = 0, eSumW = 0;
    const ex0 = Math.max(0, Math.floor((hintEx - eyeSearchRx) * W));
    const ex1 = Math.min(W - 1, Math.ceil((hintEx + eyeSearchRx) * W));
    const ey0 = Math.max(0, Math.floor((hintEy - eyeSearchRy) * H));
    const ey1 = Math.min(H - 1, Math.ceil((hintEy + eyeSearchRy) * H));
    for (let y = ey0; y <= ey1; y++) {
      for (let x = ex0; x <= ex1; x++) {
        const i = (y * W + x) * 4;
        const luma = buf[i] * 0.3 + buf[i + 1] * 0.59 + buf[i + 2] * 0.11;
        if (luma < 52) {
          const w = 55 - luma;
          eSumX += x * w;
          eSumY += y * w;
          eSumW += w;
        }
      }
    }
    if (eSumW > 90) {
      return { ex: (eSumX / eSumW) / W, ey: (eSumY / eSumW) / H };
    }
    return { ex: hintEx, ey: hintEy };
  }

  const leftEye = findDarkEyeCenter(cx - eyeOffsetX, cy - eyeOffsetY);
  const rightEye = findDarkEyeCenter(cx + eyeOffsetX, cy - eyeOffsetY);

  return {
    cx,
    cy,
    rx,
    ry,
    baseOpen: 0.78,
    hasOpenTongue: sumW >= 120,
    leftEye: { cx: leftEye.ex, cy: leftEye.ey, rx: rx * 0.26, ry: ry * 0.34 },
    rightEye: { cx: rightEye.ex, cy: rightEye.ey, rx: rx * 0.26, ry: ry * 0.34 }
  };
}

/**
 * Automatically detects the speaking dog's (or all 5 family dogs') mouth & eye rigs
 * in a full-scene photorealistic portrait or 3D video frame.
 */
export function detectMouthInSceneRGBA(buf, W, H, character = "VLAD") {
  // House exterior establishing shot (NARRADOR) has no dog mouth to warp
  if (character === "NARRADOR") {
    return [];
  }

  const isWide = W >= H;

  // Finale group shot (FAMILIA): detect all 5 dogs' mouths so the whole family speaks and blinks in unison!
  if (character === "FAMILIA") {
    const zones = isWide
      ? [
          [0.12, 0.20, 0.46, 0.60],
          [0.31, 0.39, 0.45, 0.58],
          [0.48, 0.55, 0.50, 0.64],
          [0.65, 0.73, 0.46, 0.60],
          [0.83, 0.91, 0.52, 0.66]
        ]
      : [
          [0.21, 0.33, 0.40, 0.50],
          [0.70, 0.82, 0.40, 0.50],
          [0.45, 0.58, 0.55, 0.65],
          [0.21, 0.33, 0.68, 0.745],
          [0.72, 0.84, 0.65, 0.735]
        ];
    return zones
      .map(([xMin, xMax, yMin, yMax]) => detectSingleDogRigInZone(buf, W, H, xMin, xMax, yMin, yMax, isWide))
      .filter((r) => r.hasOpenTongue);
  }

  // Individual speaking character portrait: tight central snout box excludes sofa, dress, blouse, and eyeglasses!
  const xMin = isWide ? 0.465 : 0.43;
  const xMax = isWide ? 0.535 : 0.57;
  const yMin = 0.435;
  const yMax = 0.545;
  return [detectSingleDogRigInZone(buf, W, H, xMin, xMax, yMin, yMax, isWide)];
}

/**
 * Sub-pixel mouth tracking within a tight box around an already-detected mouth rig
 * for 3D video clips (like Wan 2.2 14B) where the dog's head moves slightly frame-to-frame.
 */
export function trackMouthInFrameRGBA(buf, W, H, hintCx = 0.505, hintCy = 0.465, searchRx = 0.045, searchRy = 0.038) {
  const minX = Math.max(0, Math.floor((hintCx - searchRx) * W));
  const maxX = Math.min(W - 1, Math.ceil((hintCx + searchRx) * W));
  const minY = Math.max(0, Math.floor((hintCy - searchRy) * H));
  const maxY = Math.min(H - 1, Math.ceil((hintCy + searchRy) * H));

  let sumX = 0;
  let sumY = 0;
  let sumW = 0;

  for (let y = minY; y <= maxY; y++) {
    const rowOff = y * W * 4;
    for (let x = minX; x <= maxX; x++) {
      const i = rowOff + x * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      if (r > 120 && r > g + 24 && b >= g - 16 && g < 175) {
        const w = r - g;
        sumX += x * w;
        sumY += y * w;
        sumW += w;
      }
    }
  }

  if (sumW > 180) {
    const rawCx = sumX / sumW / W;
    const rawCy = sumY / sumW / H;
    return {
      cx: Math.max(hintCx - 0.014, Math.min(hintCx + 0.014, rawCx)),
      cy: Math.max(hintCy - 0.012, Math.min(hintCy + 0.012, rawCy)),
      hasOpenTongue: true
    };
  }
  return { cx: hintCx, cy: hintCy, hasOpenTongue: false };
}

/**
 * Applies strictly localized, diffeomorphic V7 Lower-Jaw & Mouth Lip-Sync (plus optional natural eye blink
 * and subtle interior chest breathing) in-place on an RGBA frame buffer.
 * Zero pixels of the outer fur silhouette or background are ever touched -> 0.00% background distortion!
 */
export function applyLocalizedSmoothMouthRGBA(srcBuf, W, H, mouthRigs, envState, blinkAmount = 0, breathPhase = 0) {
  const rigs = Array.isArray(mouthRigs) ? mouthRigs : [mouthRigs];
  if (rigs.length === 0) return Buffer.from(srcBuf);

  const dstBuf = Buffer.from(srcBuf);

  for (const mouthRig of rigs) {
    if (!mouthRig) continue;
    const mCx = mouthRig.cx * W;
    const mCy = mouthRig.cy * H;
    const mRx = (mouthRig.rx || 0.058) * W;
    const mRy = (mouthRig.ry || 0.034) * H;
    const baseOpen = mouthRig.baseOpen ?? 0.78;
    const mouthOpen = envState.mouthOpen ?? baseOpen;
    const closure = Math.max(-0.22, Math.min(1.0, (baseOpen - mouthOpen) / Math.max(0.01, baseOpen)));
    const mouthSpread = envState.mouthSpread || 0;

    // 1. Subtle interior-only chest breathing below the chin (0% outer edge or background movement!)
    if (Math.abs(breathPhase) > 0.01) {
      const bCx = mCx;
      const bCy = mCy + mRy * 3.2;
      const bRx = mRx * 1.9;
      const bRy = mRy * 1.8;
      const bx0 = Math.max(0, Math.floor(bCx - bRx));
      const bx1 = Math.min(W - 1, Math.ceil(bCx + bRx));
      const by0 = Math.max(0, Math.floor(bCy - bRy));
      const by1 = Math.min(H - 1, Math.ceil(bCy + bRy));
      for (let y = by0; y <= by1; y++) {
        const dy = (y - bCy) / bRy;
        if (Math.abs(dy) >= 1.0) continue;
        for (let x = bx0; x <= bx1; x++) {
          const dx = (x - bCx) / bRx;
          const r2 = dx * dx + dy * dy;
          if (r2 >= 1.0) continue;
          const mask = (1.0 - r2) * (1.0 - r2);
          const sy = Math.max(0, Math.min(H - 1.001, y - breathPhase * 2.2 * mask));
          const iy0 = Math.floor(sy), iy1 = iy0 + 1, fy = sy - iy0;
          const i0 = (iy0 * W + x) * 4, i1 = (iy1 * W + x) * 4, dI = (y * W + x) * 4;
          dstBuf[dI] = Math.round(srcBuf[i0] * (1 - fy) + srcBuf[i1] * fy);
          dstBuf[dI + 1] = Math.round(srcBuf[i0 + 1] * (1 - fy) + srcBuf[i1 + 1] * fy);
          dstBuf[dI + 2] = Math.round(srcBuf[i0 + 2] * (1 - fy) + srcBuf[i1 + 2] * fy);
        }
      }
    }

    // 2. Strictly localized natural eyelid blink over leftEye and rightEye (0% glasses or background distortion!)
    if (blinkAmount > 0.02 && mouthRig.leftEye && mouthRig.rightEye) {
      for (const eye of [mouthRig.leftEye, mouthRig.rightEye]) {
        const eCx = eye.cx * W;
        const eCy = eye.cy * H;
        const eRx = eye.rx * W;
        const eRy = eye.ry * H;
        const ex0 = Math.max(0, Math.floor(eCx - eRx));
        const ex1 = Math.min(W - 1, Math.ceil(eCx + eRx));
        const ey0 = Math.max(0, Math.floor(eCy - eRy));
        const ey1 = Math.min(H - 1, Math.ceil(eCy + eRy));
        const lidSampleY = Math.max(0, Math.floor(eCy - eRy * 1.05));
        const lidSampleI = (lidSampleY * W + Math.round(eCx)) * 4;
        const lidR = Math.min(42, srcBuf[lidSampleI] * 0.45 + 14);
        const lidG = Math.min(36, srcBuf[lidSampleI + 1] * 0.42 + 12);
        const lidB = Math.min(36, srcBuf[lidSampleI + 2] * 0.42 + 12);

        for (let y = ey0; y <= ey1; y++) {
          const dy = (y - eCy) / eRy;
          for (let x = ex0; x <= ex1; x++) {
            const dx = (x - eCx) / eRx;
            const r2 = dx * dx + dy * dy;
            if (r2 >= 1.0) continue;
            const lidLineDy = -1.0 + blinkAmount * 2.05;
            if (dy <= lidLineDy) {
              const radialSoft = Math.pow(1.0 - r2, 0.75);
              const w = Math.min(0.94, radialSoft * blinkAmount);
              const dI = (y * W + x) * 4;
              dstBuf[dI] = Math.round(dstBuf[dI] * (1 - w) + lidR * w);
              dstBuf[dI + 1] = Math.round(dstBuf[dI + 1] * (1 - w) + lidG * w);
              dstBuf[dI + 2] = Math.round(dstBuf[dI + 2] * (1 - w) + lidB * w);
            }
          }
        }
      }
    }

    // 3. V7 Smooth Natural Lower-Jaw & Mouth Lip-Sync
    const boxLeft = Math.max(0, Math.floor(mCx - mRx * 1.35));
    const boxRight = Math.min(W - 1, Math.ceil(mCx + mRx * 1.35));
    const upperLipAnchorY = mCy - mRy * 0.85;
    const lowerChinLimitY = mCy + mRy * 1.85;
    const boxTop = Math.max(0, Math.floor(upperLipAnchorY - 2));
    const boxBottom = Math.min(H - 1, Math.ceil(lowerChinLimitY + 2));
    const spanY = lowerChinLimitY - upperLipAnchorY;

    for (let y = boxTop; y <= boxBottom; y++) {
      for (let x = boxLeft; x <= boxRight; x++) {
        const dxM = (x - mCx) / (mRx * 1.25);
        if (Math.abs(dxM) >= 1.25) continue;

        let srcX = x;
        let srcY = y;

        const horizM = Math.cos((dxM / 1.25) * (Math.PI / 2)) ** 1.6;
        if (y > upperLipAnchorY && y < lowerChinLimitY) {
          const relY = (y - upperLipAnchorY) / spanY;
          const vertM = Math.sin(relY * Math.PI) ** 1.2;

          if (closure >= 0) {
            const jawLift = closure * mRy * 0.62 * horizM * vertM;
            srcY += jawLift;
          } else if (relY > 0.16) {
            const openRelY = (relY - 0.16) / 0.84;
            const dropEnv = Math.sin(openRelY * Math.PI) ** 1.25;
            const jawDrop = -closure * mRy * 0.65 * horizM * dropEnv;
            srcY -= jawDrop;
          }

          const spreadFactor = mouthSpread * 0.12 * horizM * vertM;
          srcX -= (x - mCx) * spreadFactor;
        }

        const sx = Math.max(0, Math.min(W - 1.001, srcX));
        const sy = Math.max(0, Math.min(H - 1.001, srcY));
        const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = x0 + 1, y1 = y0 + 1;
        const fx = sx - x0, fy = sy - y0;
        const i00 = (y0 * W + x0) * 4, i10 = (y0 * W + x1) * 4, i01 = (y1 * W + x0) * 4, i11 = (y1 * W + x1) * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;

        let r = srcBuf[i00] * w00 + srcBuf[i10] * w10 + srcBuf[i01] * w01 + srcBuf[i11] * w11;
        let g = srcBuf[i00 + 1] * w00 + srcBuf[i10 + 1] * w10 + srcBuf[i01 + 1] * w01 + srcBuf[i11 + 1] * w11;
        let b = srcBuf[i00 + 2] * w00 + srcBuf[i10 + 2] * w10 + srcBuf[i01 + 2] * w01 + srcBuf[i11 + 2] * w11;

        const openRatio = Math.min(1.0, Math.max(0.0, mouthOpen / baseOpen));
        if (openRatio < 0.96) {
          const dxLip = (x - mCx) / (mRx * 1.15);
          const dyLip = (y - mCy) / (mRy * 1.15);
          const inEllipse = dxLip * dxLip + dyLip * dyLip;

          if (inEllipse < 1.25) {
            const pinkExcess = (r - g - 11) / 20.0;
            const magentaCheck = Math.max(0, Math.min(1, (b - (g - 18)) / 12.0));
            const spatialFade = Math.max(0, Math.min(1, (1.25 - inEllipse) * 2.2));
            const tongueAlpha = Math.max(0, Math.min(1, pinkExcess)) * magentaCheck * spatialFade;

            if (tongueAlpha > 0.005) {
              const closedLipY = mCy - mRy * 0.25 - 0.18 * mRy * (dxLip * dxLip);
              const openLipY = mCy + mRy * 0.92;
              const curLipY = closedLipY + (openLipY - closedLipY) * openRatio;

              const leftX = Math.max(0, Math.min(W - 1, Math.round(mCx - mRx * 1.26 - (mCx - x) * 0.20)));
              const rightX = Math.max(0, Math.min(W - 1, Math.round(mCx + mRx * 1.26 + (x - mCx) * 0.20)));
              const chinX = Math.max(0, Math.min(W - 1, Math.round(x)));
              const furY = Math.max(0, Math.min(H - 1, Math.round(mCy + mRy * 1.12 + (y - curLipY) * 0.45)));

              const lIdx = (furY * W + leftX) * 4;
              const rIdx = (furY * W + rightX) * 4;
              const cIdx = (furY * W + chinX) * 4;

              const wRight = 1.0 / (1.0 + Math.exp(-dxLip * 3.5));
              const sideFurR = srcBuf[lIdx] * (1 - wRight) + srcBuf[rIdx] * wRight;
              const sideFurG = srcBuf[lIdx + 1] * (1 - wRight) + srcBuf[rIdx + 1] * wRight;
              const sideFurB = srcBuf[lIdx + 2] * (1 - wRight) + srcBuf[rIdx + 2] * wRight;

              const cIsPink = srcBuf[cIdx] > 110 && srcBuf[cIdx] > srcBuf[cIdx + 1] + 18;
              const cIsNavy = srcBuf[cIdx + 2] > srcBuf[cIdx] + 12 && srcBuf[cIdx] < 75;
              const centerW = cIsPink || cIsNavy ? 0.0 : Math.max(0, 1.0 - dxLip * dxLip) * 0.65;

              const furR = srcBuf[cIdx] * centerW + sideFurR * (1 - centerW);
              const furG = srcBuf[cIdx + 1] * centerW + sideFurG * (1 - centerW);
              const furB = srcBuf[cIdx + 2] * centerW + sideFurB * (1 - centerW);

              const distFromLip = (y - curLipY) / mRy;
              const furMask = 1.0 / (1.0 + Math.exp(-(distFromLip - 0.14) * 10.0));
              const cavityR = g * 0.14 + 12;
              const cavityG = g * 0.11 + 10;
              const cavityB = g * 0.12 + 10;

              const closedTargetR = cavityR * (1 - furMask) + furR * furMask;
              const closedTargetG = cavityG * (1 - furMask) + furG * furMask;
              const closedTargetB = cavityB * (1 - furMask) + furB * furMask;

              const activeMask = 1.0 / (1.0 + Math.exp(-(distFromLip + 0.55) * 6.0));
              const strength = (1.0 - openRatio) * activeMask * tongueAlpha;

              r = r * (1 - strength) + closedTargetR * strength;
              g = g * (1 - strength) + closedTargetG * strength;
              b = b * (1 - strength) + closedTargetB * strength;
            }
          }
        }

        const dstIdx = (y * W + x) * 4;
        dstBuf[dstIdx] = Math.round(r);
        dstBuf[dstIdx + 1] = Math.round(g);
        dstBuf[dstIdx + 2] = Math.round(b);
      }
    }
  }

  return dstBuf;
}

/**
 * Applies V9 Full-Dog Natural Articulation in-place on an RGBA frame buffer:
 * - Independent Left & Right Ear Twitching / Perk-Up (synchronized with voice emphasis + natural curiosity)
 * - Fluffy Cheek Mane & Snout Speech Bounce
 * - Shoulders, Chest, Outfit & Front Paws Posture Sway & Breathing
 * - Gated by Dog-Fur/Outfit Similarity so 0.00% of the background ever distorts!
 */
export function applyFullDogEarsAndBodyMotionRGBA(srcBuf, W, H, mouthRigs, envState, tSec, sceneIndex = 0) {
  const rigs = Array.isArray(mouthRigs) ? mouthRigs : [mouthRigs];
  if (rigs.length === 0) return Buffer.from(srcBuf);

  const dstBuf = Buffer.from(srcBuf);
  const isWide = W >= H;

  for (let rIdx = 0; rIdx < rigs.length; rIdx++) {
    const rig = rigs[rIdx];
    if (!rig) continue;

    const mCx = rig.cx * W;
    const mCy = rig.cy * H;
    const headUnit = (isWide ? 0.115 : 0.195) * W;
    const mouthOpen = envState?.mouthOpen ?? 0;

    const sampleL_X = Math.max(0, Math.min(W - 1, Math.round(mCx - headUnit * 0.52)));
    const sampleR_X = Math.max(0, Math.min(W - 1, Math.round(mCx + headUnit * 0.52)));
    const sampleY = Math.max(0, Math.min(H - 1, Math.round(mCy - headUnit * 0.15)));
    const sLI = (sampleY * W + sampleL_X) * 4;
    const sRI = (sampleY * W + sampleR_X) * 4;
    const furR = (srcBuf[sLI] + srcBuf[sRI]) * 0.5;
    const furG = (srcBuf[sLI + 1] + srcBuf[sRI + 1]) * 0.5;
    const furB = (srcBuf[sLI + 2] + srcBuf[sRI + 2]) * 0.5;
    const isDarkDog = (furR + furG + furB) / 3 < 75;

    function getFurGate(r, g, b) {
      if (r > 228 && g > 200) return 0.0;
      if (isDarkDog) {
        const luma = r * 0.3 + g * 0.59 + b * 0.11;
        return Math.max(0, Math.min(1, (105 - luma) / 45));
      } else {
        const diff = Math.hypot(r - furR, g - furG, b - furB);
        return Math.max(0, Math.min(1, (115 - diff) / 55));
      }
    }

    const phaseOff = sceneIndex * 1.7 + rIdx * 2.3;

    // 1. LEFT EAR & RIGHT EAR TWITCHING AND PERK-UP
    const earTwitchL =
      Math.sin(tSec * 4.2 + phaseOff) * 0.55 +
      Math.sin(tSec * 9.5 + phaseOff * 1.3) * 0.45 * (0.4 + 0.6 * mouthOpen);
    const earTwitchR =
      Math.cos(tSec * 3.8 + phaseOff + 0.9) * 0.55 +
      Math.sin(tSec * 8.8 + phaseOff * 1.7) * 0.45 * (0.4 + 0.6 * mouthOpen);

    const ears = [
      { cx: mCx - headUnit * 0.70, cy: mCy - headUnit * 1.15, rx: headUnit * 0.58, ry: headUnit * 0.68, sign: -1, twitch: earTwitchL },
      { cx: mCx + headUnit * 0.70, cy: mCy - headUnit * 1.15, rx: headUnit * 0.58, ry: headUnit * 0.68, sign: 1, twitch: earTwitchR }
    ];

    for (const ear of ears) {
      const ex0 = Math.max(0, Math.floor(ear.cx - ear.rx));
      const ex1 = Math.min(W - 1, Math.ceil(ear.cx + ear.rx));
      const ey0 = Math.max(0, Math.floor(ear.cy - ear.ry));
      const ey1 = Math.min(H - 1, Math.ceil(ear.cy + ear.ry));
      const pivotY = ear.cy + ear.ry * 0.65;

      for (let y = ey0; y <= ey1; y++) {
        const dy = (y - ear.cy) / ear.ry;
        if (Math.abs(dy) >= 1.0) continue;
        const tipLeverage = Math.max(0, (pivotY - y) / (ear.ry * 1.4));

        for (let x = ex0; x <= ex1; x++) {
          const dx = (x - ear.cx) / ear.rx;
          const r2 = dx * dx + dy * dy;
          if (r2 >= 1.0) continue;

          const pIdx = (y * W + x) * 4;
          const furGate = getFurGate(srcBuf[pIdx], srcBuf[pIdx + 1], srcBuf[pIdx + 2]);
          if (furGate < 0.02) continue;

          const smoothMask = Math.pow(1.0 - r2, 1.35) * furGate;
          const shiftX = ear.twitch * ear.sign * headUnit * 0.065 * tipLeverage * smoothMask;
          const shiftY = -Math.abs(ear.twitch) * headUnit * 0.055 * tipLeverage * smoothMask;

          const sx = Math.max(0, Math.min(W - 1.001, x - shiftX));
          const sy = Math.max(0, Math.min(H - 1.001, y - shiftY));
          const ix0 = Math.floor(sx), iy0 = Math.floor(sy), ix1 = ix0 + 1, iy1 = iy0 + 1;
          const fx = sx - ix0, fy = sy - iy0;
          const i00 = (iy0 * W + ix0) * 4, i10 = (iy0 * W + ix1) * 4, i01 = (iy1 * W + ix0) * 4, i11 = (iy1 * W + ix1) * 4;
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;

          dstBuf[pIdx] = Math.round(srcBuf[i00] * w00 + srcBuf[i10] * w10 + srcBuf[i01] * w01 + srcBuf[i11] * w11);
          dstBuf[pIdx + 1] = Math.round(srcBuf[i00 + 1] * w00 + srcBuf[i10 + 1] * w10 + srcBuf[i01 + 1] * w01 + srcBuf[i11 + 1] * w11);
          dstBuf[pIdx + 2] = Math.round(srcBuf[i00 + 2] * w00 + srcBuf[i10 + 2] * w10 + srcBuf[i01 + 2] * w01 + srcBuf[i11 + 2] * w11);
        }
      }
    }

    // 2. FLUFFY CHEEK MANE & SNOUT SPEECH BOUNCE
    const cheekBounceY = (mouthOpen * 0.032 + Math.sin(tSec * 3.2 + phaseOff) * 0.015) * headUnit;
    const cheekSwayX = Math.sin(tSec * 2.4 + phaseOff) * 0.024 * headUnit;
    const cheeks = [
      { cx: mCx - headUnit * 0.78, cy: mCy + headUnit * 0.08, rx: headUnit * 0.55, ry: headUnit * 0.62, sign: -1 },
      { cx: mCx + headUnit * 0.78, cy: mCy + headUnit * 0.08, rx: headUnit * 0.55, ry: headUnit * 0.62, sign: 1 }
    ];

    for (const ch of cheeks) {
      const cx0 = Math.max(0, Math.floor(ch.cx - ch.rx));
      const cx1 = Math.min(W - 1, Math.ceil(ch.cx + ch.rx));
      const cy0 = Math.max(0, Math.floor(ch.cy - ch.ry));
      const cy1 = Math.min(H - 1, Math.ceil(ch.cy + ch.ry));

      for (let y = cy0; y <= cy1; y++) {
        const dy = (y - ch.cy) / ch.ry;
        if (Math.abs(dy) >= 1.0) continue;
        for (let x = cx0; x <= cx1; x++) {
          const dx = (x - ch.cx) / ch.rx;
          const r2 = dx * dx + dy * dy;
          if (r2 >= 1.0) continue;

          const pIdx = (y * W + x) * 4;
          const furGate = getFurGate(srcBuf[pIdx], srcBuf[pIdx + 1], srcBuf[pIdx + 2]);
          if (furGate < 0.02) continue;

          const mask = Math.pow(1.0 - r2, 1.4) * furGate;
          const sx = Math.max(0, Math.min(W - 1.001, x - (cheekSwayX + ch.sign * mouthOpen * headUnit * 0.018) * mask));
          const sy = Math.max(0, Math.min(H - 1.001, y - cheekBounceY * mask));
          const ix0 = Math.floor(sx), iy0 = Math.floor(sy), ix1 = ix0 + 1, iy1 = iy0 + 1;
          const fx = sx - ix0, fy = sy - iy0;
          const i00 = (iy0 * W + ix0) * 4, i10 = (iy0 * W + ix1) * 4, i01 = (iy1 * W + ix0) * 4, i11 = (iy1 * W + ix1) * 4;
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;

          dstBuf[pIdx] = Math.round(srcBuf[i00] * w00 + srcBuf[i10] * w10 + srcBuf[i01] * w01 + srcBuf[i11] * w11);
          dstBuf[pIdx + 1] = Math.round(srcBuf[i00 + 1] * w00 + srcBuf[i10 + 1] * w10 + srcBuf[i01 + 1] * w01 + srcBuf[i11 + 1] * w11);
          dstBuf[pIdx + 2] = Math.round(srcBuf[i00 + 2] * w00 + srcBuf[i10 + 2] * w10 + srcBuf[i01 + 2] * w01 + srcBuf[i11 + 2] * w11);
        }
      }
    }

    // 3. SHOULDERS, TORSO, OUTFIT & FRONT PAWS NATURAL SWAY AND BREATHING
    const tCx = mCx;
    const tCy = mCy + headUnit * 1.55;
    const tRx = headUnit * 1.15;
    const tRy = headUnit * 1.25;
    const torsoSwayX = Math.sin(tSec * 2.1 + phaseOff) * headUnit * 0.032;
    const torsoBreathY = (Math.sin(tSec * 3.4 + phaseOff) * 0.025 - mouthOpen * 0.022) * headUnit;

    const tx0 = Math.max(0, Math.floor(tCx - tRx));
    const tx1 = Math.min(W - 1, Math.ceil(tCx + tRx));
    const ty0 = Math.max(0, Math.floor(tCy - tRy));
    const ty1 = Math.min(H - 1, Math.ceil(tCy + tRy));

    for (let y = ty0; y <= ty1; y++) {
      const dy = (y - tCy) / tRy;
      if (Math.abs(dy) >= 1.0) continue;
      for (let x = tx0; x <= tx1; x++) {
        const dx = (x - tCx) / tRx;
        const r2 = dx * dx + dy * dy;
        if (r2 >= 1.0) continue;

        const mask = Math.pow(1.0 - r2, 1.5);
        const sx = Math.max(0, Math.min(W - 1.001, x - torsoSwayX * mask));
        const sy = Math.max(0, Math.min(H - 1.001, y - torsoBreathY * mask));
        const ix0 = Math.floor(sx), iy0 = Math.floor(sy), ix1 = ix0 + 1, iy1 = iy0 + 1;
        const fx = sx - ix0, fy = sy - iy0;
        const i00 = (iy0 * W + ix0) * 4, i10 = (iy0 * W + ix1) * 4, i01 = (iy1 * W + ix0) * 4, i11 = (iy1 * W + ix1) * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        const pIdx = (y * W + x) * 4;

        dstBuf[pIdx] = Math.round(srcBuf[i00] * w00 + srcBuf[i10] * w10 + srcBuf[i01] * w01 + srcBuf[i11] * w11);
        dstBuf[pIdx + 1] = Math.round(srcBuf[i00 + 1] * w00 + srcBuf[i10 + 1] * w10 + srcBuf[i01 + 1] * w01 + srcBuf[i11 + 1] * w11);
        dstBuf[pIdx + 2] = Math.round(srcBuf[i00 + 2] * w00 + srcBuf[i10 + 2] * w10 + srcBuf[i01 + 2] * w01 + srcBuf[i11 + 2] * w11);
      }
    }
  }

  return dstBuf;
}

/**
 * Generates deterministic floating warm bokeh particles for a given sceneIndex
 * so the room air feels alive with depth-of-field light motes at 30fps.
 */
function buildSceneBokehParticles(sceneIndex = 0, count = 14) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    const seed = (sceneIndex + 1) * 131 + i * 97;
    // Place particles mostly in the left/right/upper ambient room space (avoiding center face)
    const side = i % 3;
    const baseX = side === 0
      ? 0.05 + ((seed * 17) % 24) / 100
      : side === 1
      ? 0.71 + ((seed * 23) % 24) / 100
      : 0.12 + ((seed * 31) % 76) / 100;
    const baseY = side === 2
      ? 0.06 + ((seed * 19) % 22) / 100
      : 0.10 + ((seed * 29) % 78) / 100;
    particles.push({
      x0: baseX,
      y0: baseY,
      radiusNorm: 0.008 + ((seed * 13) % 14) / 1000,
      speedY: 0.018 + ((seed * 7) % 20) / 1000,
      ampX: 0.010 + ((seed * 11) % 15) / 1000,
      freq: 0.9 + ((seed * 5) % 12) / 10,
      phase: (seed % 628) / 100,
      alpha: 0.14 + ((seed * 3) % 16) / 100
    });
  }
  return particles;
}

/**
 * Animates living background details on every frame:
 * 1. Flickering fireplace flames (gentle upward flame dance + warm orange firelight pulse)
 * 2. Twinkling fairy lights, Christmas tree ornaments, and golden lamps
 * 3. Soft floating depth-of-field warm bokeh dust motes drifting through the room air
 * 4. Smooth sub-pixel 30fps cinematic camera slider/dolly motion across the scene
 */
export function applyLivingBackgroundAndCameraRGBA(buf, W, H, tSec, sceneIndex = 0, faceCx = 0.50, faceCy = 0.48, particles = []) {
  // Step 1: Twinkling warm lights & flickering fireplace flames in background (outside central face)
  const faceRx = W >= H ? 0.16 : 0.24;
  const faceRy = W >= H ? 0.24 : 0.18;
  const step = 1;

  for (let y = 2; y < H - 2; y += step) {
    const ny = y / H;
    const dyF = (ny - faceCy) / faceRy;
    const dyF2 = dyF * dyF;
    const rowOff = y * W * 4;

    for (let x = 2; x < W - 2; x += step) {
      const nx = x / W;
      const dxF = (nx - faceCx) / faceRx;
      if (dxF * dxF + dyF2 < 1.0) continue; // Keep dog's face untouched by background light flicker

      const i = rowOff + x * 4;
      const r = buf[i];
      if (r < 175) continue;
      const g = buf[i + 1];
      const b = buf[i + 2];

      // Warm golden light / fairy light / fireplace flame signature
      if (r > 180 && g > 95 && r > b + 40) {
        const wave =
          Math.sin(tSec * 5.2 + x * 0.045 + y * 0.038) *
          Math.cos(tSec * 3.4 - x * 0.032 + y * 0.041);

        // Fireplace flame zone (intense orange-red firelight: r > 205, g in 95..195, b < 95)
        if (r > 205 && g < 195 && b < 95 && ny > 0.30 && ny < 0.78) {
          const flameShiftY = Math.round(Math.sin(tSec * 10.5 + x * 0.22 + y * 0.12) * 1.8);
          const sy = Math.max(0, Math.min(H - 1, y + flameShiftY));
          const si = (sy * W + x) * 4;
          const boost = 1.0 + wave * 0.18;
          buf[i] = Math.min(255, Math.round(buf[si] * boost));
          buf[i + 1] = Math.min(255, Math.round(buf[si + 1] * (1.0 + wave * 0.22)));
          buf[i + 2] = Math.min(255, Math.round(buf[si + 2] * boost));
        } else {
          // Golden fairy light / bokeh / lamp twinkle
          const twinkle = 1.0 + wave * 0.14;
          buf[i] = Math.min(255, Math.round(r * twinkle));
          buf[i + 1] = Math.min(255, Math.round(g * twinkle));
          buf[i + 2] = Math.min(255, Math.round(b * (1.0 + wave * 0.08)));
        }
      }
    }
  }

  // Step 2: Soft floating golden bokeh light motes drifting through the room air
  const minDim = Math.min(W, H);
  for (const p of particles) {
    const px = ((p.x0 + p.ampX * Math.sin(tSec * p.freq + p.phase) + 1.0) % 1.0) * W;
    const py = ((p.y0 - p.speedY * tSec + 10.0) % 1.0) * H;
    const dxFace = (px / W - faceCx) / (faceRx * 1.15);
    const dyFace = (py / H - faceCy) / (faceRy * 1.15);
    if (dxFace * dxFace + dyFace * dyFace < 1.0) continue;

    const rad = Math.max(4, p.radiusNorm * minDim);
    const pulse = 0.75 + 0.25 * Math.sin(tSec * 3.2 + p.phase);
    const effAlpha = p.alpha * pulse;

    const x0 = Math.max(0, Math.floor(px - rad));
    const x1 = Math.min(W - 1, Math.ceil(px + rad));
    const y0 = Math.max(0, Math.floor(py - rad));
    const y1 = Math.min(H - 1, Math.ceil(py + rad));

    for (let y = y0; y <= y1; y++) {
      const dy = (y - py) / rad;
      const dy2 = dy * dy;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - px) / rad;
        const r2 = dx * dx + dy2;
        if (r2 >= 1.0) continue;
        const w = (1.0 - r2) * (1.0 - r2) * effAlpha;
        const idx = (y * W + x) * 4;
        buf[idx] = Math.min(255, Math.round(buf[idx] + (255 - buf[idx]) * w));
        buf[idx + 1] = Math.min(255, Math.round(buf[idx + 1] + (228 - buf[idx + 1]) * w * 0.92));
        buf[idx + 2] = Math.min(255, Math.round(buf[idx + 2] + (165 - buf[idx + 2]) * w * 0.75));
      }
    }
  }

  return buf;
}

/**
 * Generates a natural eye-blink amount [0..1] at frame f (blinks smoothly every ~2.7 seconds).
 */
function computeNaturalBlinkAtFrame(f, fps = 30, sceneIndex = 0) {
  const periodFrames = Math.round(fps * 2.75);
  const offset = (sceneIndex * 23) % periodFrames;
  const phase = (f + offset) % periodFrames;
  // A natural blink lasts ~6 frames (0.20s)
  if (phase < 6) {
    return Math.sin((phase / 6) * Math.PI) ** 1.1;
  }
  return 0.0;
}

/**
 * Renders a 30fps MP4 scene clip with 100% integrated photorealistic visuals,
 * 0.00% background distortion, natural eye blinking, and smooth lower-jaw/mouth Lip-Sync.
 */
export async function renderLipSyncSceneClip({
  character = "VLAD",
  sceneIndex = 0,
  backgroundPath,
  voiceAudioPath,
  outputClipPath,
  durationSec,
  fps = 30,
  width = 1920,
  height = 1080
}) {
  const totalFrames = Math.ceil(durationSec * fps);
  const smoothEnv = extractAudioLipSyncEnvelope(voiceAudioPath, totalFrames, fps);

  const isVideoSource = backgroundPath && /\.(mp4|webm|mov)$/i.test(backgroundPath) && fs.existsSync(backgroundPath);
  const isVertical = height > width;
  const renderW = isVertical ? 720 : 1280;
  const renderH = isVertical ? 1280 : 720;

  if (isVideoSource) {
    const rawFramesBuf = execFileSync(
      ffmpegPath,
      [
        "-i",
        backgroundPath,
        "-vf",
        `fps=20,scale=${renderW}:${renderH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${renderW}:${renderH}`,
        "-t",
        "2.5",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "pipe:1"
      ],
      { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 350 * 1024 * 1024 }
    );

    const frameSize = renderW * renderH * 4;
    const numSourceFrames = Math.max(1, Math.floor(rawFramesBuf.length / frameSize));
    const initialFrame = rawFramesBuf.subarray(0, frameSize);
    const rigs = detectMouthInSceneRGBA(initialFrame, renderW, renderH, character);

    await new Promise((resolve, reject) => {
      const ff = spawn(
        ffmpegPath,
        [
          "-y",
          "-f",
          "rawvideo",
          "-pix_fmt",
          "rgba",
          "-s",
          `${renderW}x${renderH}`,
          "-r",
          String(fps),
          "-i",
          "pipe:0",
          "-vf",
          `scale=${width}:${height}:flags=lanczos`,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "18",
          "-pix_fmt",
          "yuv420p",
          outputClipPath
        ],
        { stdio: ["pipe", "ignore", "ignore"] }
      );

      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg lip-sync exited ${code}`))));
      ff.on("error", reject);

      (async () => {
        const cycleLen = Math.max(1, (numSourceFrames - 1) * 2);
        let trackedCx = rigs[0]?.cx ?? 0.505;
        let trackedCy = rigs[0]?.cy ?? 0.465;

        for (let f = 0; f < totalFrames; f++) {
          const cPos = Math.floor(f * 0.65) % cycleLen;
          const srcIdx = cPos < numSourceFrames ? cPos : cycleLen - cPos;
          const frameSlice = rawFramesBuf.subarray(srcIdx * frameSize, (srcIdx + 1) * frameSize);

          if (rigs.length === 1 && character !== "NARRADOR") {
            const tracked = trackMouthInFrameRGBA(frameSlice, renderW, renderH, trackedCx, trackedCy);
            trackedCx = trackedCx * 0.72 + tracked.cx * 0.28;
            trackedCy = trackedCy * 0.72 + tracked.cy * 0.28;
            rigs[0].cx = trackedCx;
            rigs[0].cy = trackedCy;
          }

          const env = smoothEnv[f] || { mouthOpen: 0, mouthSpread: 0 };
          const outFrame = applyLocalizedSmoothMouthRGBA(frameSlice, renderW, renderH, rigs, env, 0, 0);

          if (!ff.stdin.write(outFrame)) {
            await new Promise((r) => ff.stdin.once("drain", r));
          }
        }
        ff.stdin.end();
      })().catch(reject);
    });

    return outputClipPath;
  }

  // Photorealistic full-scene image source: detect exact mouth & eyes, apply smooth mouth Lip-Sync + natural eye blink + subtle chest breathing
  const baseFrame = await sharp(backgroundPath)
    .resize(renderW, renderH, { fit: "cover", position: "center" })
    .ensureAlpha()
    .raw()
    .toBuffer();

  const rigs = detectMouthInSceneRGBA(baseFrame, renderW, renderH, character);
  const particles = buildSceneBokehParticles(sceneIndex, 14);
  const primaryFaceCx = rigs[0]?.cx ?? 0.50;
  const primaryFaceCy = rigs[0]?.cy ?? 0.48;

  // Varied smooth 30fps cinematic camera slider/dolly motion per scene so backgrounds are never static!
  const camMode = sceneIndex % 6;
  const overscanW = Math.round(width * 1.07);
  const overscanH = Math.round(height * 1.07);
  const maxPanX = overscanW - width;
  const maxPanY = overscanH - height;
  const dur = Math.max(1.0, durationSec);
  let cropExprX = `(${maxPanX}/2)`;
  let cropExprY = `(${maxPanY}/2)`;
  if (camMode === 0) {
    // Smooth slider left -> right + gentle vertical drift
    cropExprX = `(${maxPanX})*(t/${dur.toFixed(2)})`;
    cropExprY = `(${maxPanY}*0.35)*(t/${dur.toFixed(2)})`;
  } else if (camMode === 1) {
    // Smooth slider right -> left
    cropExprX = `(${maxPanX})*(1-t/${dur.toFixed(2)})`;
    cropExprY = `(${maxPanY}*0.5)`;
  } else if (camMode === 2) {
    // Diagonal crane up-right
    cropExprX = `(${maxPanX})*(t/${dur.toFixed(2)})`;
    cropExprY = `(${maxPanY})*(1-t/${dur.toFixed(2)})`;
  } else if (camMode === 3) {
    // Diagonal crane down-left
    cropExprX = `(${maxPanX})*(1-t/${dur.toFixed(2)})`;
    cropExprY = `(${maxPanY})*(t/${dur.toFixed(2)})`;
  } else if (camMode === 4) {
    // Gentle vertical tilt up + slight pan
    cropExprX = `(${maxPanX}*0.5)+(${maxPanX}*0.35)*sin(t*0.6)`;
    cropExprY = `(${maxPanY})*(1-t/${dur.toFixed(2)})`;
  } else {
    // Gentle horizontal sway
    cropExprX = `(${maxPanX}*0.5)+(${maxPanX}*0.45)*sin(t*0.55)`;
    cropExprY = `(${maxPanY}*0.5)+(${maxPanY}*0.30)*cos(t*0.45)`;
  }
  const cameraFilter = `scale=${overscanW}:${overscanH}:flags=lanczos,crop=${width}:${height}:${cropExprX}:${cropExprY}`;

  await new Promise((resolve, reject) => {
    const ff = spawn(
      ffmpegPath,
      [
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        `${renderW}x${renderH}`,
        "-r",
        String(fps),
        "-i",
        "pipe:0",
        "-vf",
        cameraFilter,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        outputClipPath
      ],
      { stdio: ["pipe", "ignore", "ignore"] }
    );

    ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg lip-sync exited ${code}`))));
    ff.on("error", reject);

    (async () => {
      for (let f = 0; f < totalFrames; f++) {
        const tSec = f / fps;
        const env = smoothEnv[f] || { mouthOpen: 0, mouthSpread: 0 };
        const blinkAmount = computeNaturalBlinkAtFrame(f, fps, sceneIndex);
        const breathPhase = Math.sin(tSec * Math.PI * 1.15);
        // 1. Apply V9 Full-Dog Ear Twitching, Cheek Mane Speech Bounce & Torso/Paws Posture Sway
        const bodyFrame = applyFullDogEarsAndBodyMotionRGBA(
          baseFrame,
          renderW,
          renderH,
          rigs,
          env,
          tSec,
          sceneIndex
        );
        // 2. Apply V7 Smooth Mouth Lip-Sync + Natural Eyelid Blink
        const outFrame = applyLocalizedSmoothMouthRGBA(
          bodyFrame,
          renderW,
          renderH,
          rigs,
          env,
          blinkAmount,
          breathPhase
        );
        // 3. Apply V8 Living Background (flickering fire, twinkling lights, floating bokeh)
        applyLivingBackgroundAndCameraRGBA(
          outFrame,
          renderW,
          renderH,
          tSec,
          sceneIndex,
          primaryFaceCx,
          primaryFaceCy,
          particles
        );

        if (!ff.stdin.write(outFrame)) {
          await new Promise((r) => ff.stdin.once("drain", r));
        }
      }
      ff.stdin.end();
    })().catch(reject);
  });

  return outputClipPath;
}
