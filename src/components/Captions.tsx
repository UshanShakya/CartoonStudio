// Reusable stickman-style animated on-screen text & floating callouts for future cartoon 3D shorts.
// - <Captions />: 1-2 words at a time, bold uppercase sans, thick dark outline, spring pop-in bounce,
//   and active-word yellow/gold highlight synced to words.json.
// - <Callout />: Animated floating scene labels/numbers (e.g. "2003", "$9", "GLITCH!") with spring pop-in.
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type WordTiming = {
  w: string;
  s: number;
  e: number;
};

type CaptionChunk = {
  words: WordTiming[];
  s: number;
  e: number;
  startFrame: number;
};

export const Captions: React.FC<{
  words: WordTiming[];
  maxWordsPerChunk?: number;
  bottomPercent?: number;
  fontSize?: number;
  highlightColor?: string;
}> = ({
  words,
  maxWordsPerChunk = 2,
  bottomPercent = 22,
  fontSize = 86,
  highlightColor = "#ffd84d",
}) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;

  const chunks = useMemo<CaptionChunk[]>(() => {
    const out: CaptionChunk[] = [];
    let i = 0;
    while (i < words.length) {
      const group: WordTiming[] = [words[i]];
      while (
        group.length < maxWordsPerChunk &&
        i + group.length < words.length &&
        words[i + group.length].s - group[group.length - 1].e < 0.25 &&
        group.map((x) => x.w).join(" ").length + words[i + group.length].w.length < 16
      ) {
        group.push(words[i + group.length]);
      }
      out.push({
        words: group,
        s: group[0].s,
        e: group[group.length - 1].e,
        startFrame: Math.max(0, Math.round(group[0].s * fps)),
      });
      i += group.length;
    }
    return out;
  }, [words, maxWordsPerChunk, fps]);

  const active = chunks.find((c) => t >= c.s - 0.03 && t <= c.e + 0.06);
  if (!active) return null;

  const pop = spring({
    frame: Math.max(0, frame - active.startFrame),
    fps,
    config: { damping: 12, stiffness: 260, mass: 0.55 },
  });
  const scale = interpolate(pop, [0, 1], [0.76, 1.0]);
  const translateY = interpolate(pop, [0, 1], [18, 0]);

  const k = height / 1920;
  const fs = Math.round(fontSize * k);
  const stroke = Math.max(4, Math.round(12 * k));

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: `${bottomPercent}%`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          transform: `translateY(${translateY * k}px) scale(${scale})`,
          fontFamily: "'Inter', 'Montserrat', 'Arial Black', sans-serif",
          fontWeight: 900,
          fontSize: fs,
          lineHeight: 1.05,
          letterSpacing: "0.02em",
          textAlign: "center",
          maxWidth: "88%",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: `${Math.round(38 * k)}px`,
          rowGap: `${Math.round(14 * k)}px`,
        }}
      >
        {active.words.map((wd, idx) => {
          const isSpoken = t >= wd.s - 0.02 && t <= wd.e + 0.04;
          return (
            <span
              key={`${wd.w}_${idx}`}
              style={{
                color: isSpoken ? highlightColor : "#ffffff",
                transform: isSpoken ? "scale(1.06)" : "scale(1)",
                display: "inline-block",
                padding: `0 ${Math.round(4 * k)}px`,
                WebkitTextStroke: `${stroke}px #16111a`,
                paintOrder: "stroke fill",
                textShadow: `0 ${Math.round(7 * k)}px ${Math.round(16 * k)}px rgba(0,0,0,0.5)`,
              }}
            >
              {wd.w.toUpperCase()}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const Callout: React.FC<{
  text: string;
  startFrame: number;
  endFrame: number;
  xPercent?: number;
  yPercent?: number;
  rotateDeg?: number;
  color?: string;
  fontSize?: number;
}> = ({
  text,
  startFrame,
  endFrame,
  xPercent = 50,
  yPercent = 28,
  rotateDeg = -4,
  color = "#ffd84d",
  fontSize = 72,
}) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  if (frame < startFrame || frame > endFrame) return null;

  const enter = spring({
    frame: frame - startFrame,
    fps,
    config: { damping: 11, stiffness: 240, mass: 0.6 },
  });
  const exit = interpolate(frame, [endFrame - 6, endFrame], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const k = height / 1920;
  const stroke = Math.max(4, Math.round(10 * k));

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: `${xPercent}%`,
          top: `${yPercent}%`,
          transform: `translate(-50%, -50%) rotate(${rotateDeg}deg) scale(${interpolate(enter, [0, 1], [0.4, 1])})`,
          opacity: exit,
          fontFamily: "'Inter', 'Montserrat', 'Arial Black', sans-serif",
          fontWeight: 900,
          fontSize: Math.round(fontSize * k),
          color,
          WebkitTextStroke: `${stroke}px #16111a`,
          paintOrder: "stroke fill",
          textShadow: `0 ${Math.round(8 * k)}px ${Math.round(18 * k)}px rgba(0,0,0,0.45)`,
          whiteSpace: "nowrap",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};
