import { AbsoluteFill, Img, staticFile } from "remotion";
import type { Script } from "../../pipeline/types.js";

export const Thumbnail: React.FC<{ script: Script }> = ({ script }) => {
  const bg = script.thumbnail_image_file ? staticFile(script.thumbnail_image_file) : null;

  return (
    <AbsoluteFill style={{ backgroundColor: "#050810" }}>
      {bg ? (
        <Img
          src={bg}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "brightness(0.55)",
          }}
        />
      ) : null}
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "flex-start",
          padding: "0 80px",
        }}
      >
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize: 110,
            color: "#ffffff",
            letterSpacing: "-0.02em",
            lineHeight: 1.05,
            textShadow: "0 6px 24px rgba(0,0,0,0.7)",
            maxWidth: "85%",
          }}
        >
          {script.title}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
