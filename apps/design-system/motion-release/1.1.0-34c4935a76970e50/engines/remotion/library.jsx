import React from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  Img,
  OffthreadVideo,
  Sequence,
  registerRoot,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Adapted from reactvideoeditor/remotion-templates/templates/slide-text.tsx
// MIT grant in the pinned README. The source and revision are in library/catalog.json.
function SlideText({ params }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = spring({ frame, fps, from: 0, to: 1, durationInFrames: 30 });
  const slideX = spring({
    frame,
    fps,
    from: 200,
    to: 0,
    durationInFrames: 30,
    config: { damping: 12, mass: 0.5 },
  });
  return (
    <AbsoluteFill
      style={{
        background: params.background,
        color: params.foreground,
        fontFamily: params.font || "Rajdhani",
        justifyContent: "center",
        padding: "250px 178px 445px 106px",
      }}
    >
      <style>{`@font-face{font-family:Rajdhani;src:url('${staticFile("brand/Rajdhani-Bold.ttf")}')}@font-face{font-family:'IBM Plex Sans';src:url('${staticFile("brand/IBMPlexSans.ttf")}')}`}</style>
      {params.media &&
        (/\.(mp4|mov|webm)$/i.test(params.media) ? (
          <OffthreadVideo
            muted
            src={staticFile(params.media)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.45,
            }}
          />
        ) : (
          <Img
            src={staticFile(params.media)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.45,
            }}
          />
        ))}
      <div
        style={{
          position: "absolute",
          top: 215,
          left: 106,
          fontSize: 30,
          fontWeight: 700,
        }}
      >
        {params.demo}
      </div>
      <div
        style={{
          transform: `translateX(${slideX}px)`,
          opacity,
          fontSize: 98,
          fontWeight: 900,
          lineHeight: 0.98,
          overflowWrap: "anywhere",
          borderLeft: `12px solid ${params.accent}`,
          paddingLeft: 26,
        }}
      >
        {params.text}
      </div>
    </AbsoluteFill>
  );
}

function SelectedVideo({ visuals, sounds }) {
  return (
    <AbsoluteFill>
      {visuals.map((entry) => (
        <Sequence
          key={entry.order}
          from={Math.round(entry.start * 30)}
          durationInFrames={Math.round(entry.params.duration * 30)}
        >
          <SlideText params={entry.params} />
        </Sequence>
      ))}
      {sounds.map((sound, index) => (
        <Sequence
          key={index}
          from={Math.round(sound.start * 30)}
          durationInFrames={Math.max(1, Math.round(sound.duration * 30))}
        >
          <Audio src={staticFile(sound.name)} volume={sound.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

function Root() {
  return (
    <Composition
      id="BibliotecaRota"
      component={SelectedVideo}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={90}
      defaultProps={{ visuals: [], sounds: [], duration: 3 }}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.round(props.duration * 30),
      })}
    />
  );
}
registerRoot(Root);
