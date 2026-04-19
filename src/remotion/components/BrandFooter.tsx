export const BrandFooter: React.FC<{ orientation: "portrait" | "landscape" }> = ({
  orientation,
}) => {
  const isPortrait = orientation === "portrait";
  return (
    <div
      style={{
        position: "absolute",
        bottom: isPortrait ? 40 : 24,
        right: isPortrait ? 40 : 32,
        padding: "10px 18px",
        borderRadius: 10,
        backgroundColor: "rgba(0,0,0,0.45)",
        backdropFilter: "blur(6px)",
        color: "#fff",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontWeight: 700,
        fontSize: isPortrait ? 28 : 22,
        letterSpacing: "0.04em",
      }}
    >
      @rdvideogenerator
    </div>
  );
};
