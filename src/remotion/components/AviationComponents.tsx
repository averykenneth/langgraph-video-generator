import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

type Orientation = "portrait" | "landscape";
type OrientedProps = { orientation?: Orientation };

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export const TitleCard: React.FC<OrientedProps & { title?: string; subtitle?: string }> = ({
  title = "",
  subtitle = "",
  orientation = "portrait",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entry = spring({ frame, fps, config: { damping: 12, stiffness: 110 } });
  const y = interpolate(entry, [0, 1], [60, 0]);
  const opacity = interpolate(entry, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        padding: 80,
        background:
          "radial-gradient(circle at 50% 30%, #1a2338 0%, #050810 70%)",
      }}
    >
      <div
        style={{
          fontFamily: SANS,
          fontWeight: 900,
          fontSize: orientation === "portrait" ? 120 : 96,
          color: "#ffffff",
          textAlign: "center",
          lineHeight: 1.05,
          transform: `translateY(${y}px)`,
          opacity,
          textShadow: "0 8px 32px rgba(0,0,0,0.6)",
        }}
      >
        {title}
      </div>
      {subtitle ? (
        <div
          style={{
            marginTop: 24,
            fontFamily: SANS,
            fontWeight: 500,
            fontSize: orientation === "portrait" ? 40 : 32,
            color: "#9bb0d6",
            textAlign: "center",
            opacity,
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const FrequencyDisplay: React.FC<OrientedProps & { frequency?: string; label?: string }> = ({
  frequency = "113.2",
  label = "VOR",
  orientation = "portrait",
}) => {
  return (
    <div
      style={{
        position: "absolute",
        top: orientation === "portrait" ? 160 : 60,
        right: 60,
        padding: "18px 28px",
        borderRadius: 16,
        backgroundColor: "rgba(10, 30, 10, 0.85)",
        border: "2px solid #4ade80",
        boxShadow: "0 0 24px rgba(74, 222, 128, 0.35)",
        fontFamily: MONO,
        color: "#4ade80",
      }}
    >
      <div style={{ fontSize: 22, letterSpacing: "0.2em", opacity: 0.8 }}>{label}</div>
      <div style={{ fontSize: 64, fontWeight: 900, letterSpacing: "-0.02em" }}>{frequency}</div>
    </div>
  );
};

export const VORDiagram: React.FC<
  OrientedProps & {
    radial?: number;
    cdiDots?: number;
    toFrom?: "TO" | "FROM" | "OFF";
    frequency?: string;
  }
> = ({ radial = 0, cdiDots = 0, toFrom = "TO", frequency, orientation = "portrait" }) => {
  const size = orientation === "portrait" ? 900 : 720;
  const cdiShift = Math.max(-5, Math.min(5, cdiDots)) * (size * 0.04);

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#0a0f1c",
      }}
    >
      <svg width={size} height={size} viewBox="-100 -100 200 200">
        <circle cx={0} cy={0} r={95} fill="#111827" stroke="#374151" strokeWidth={1.5} />
        {Array.from({ length: 36 }).map((_, i) => {
          const deg = i * 10;
          const isMajor = deg % 30 === 0;
          return (
            <g key={i} transform={`rotate(${deg})`}>
              <line
                x1={0}
                y1={-95}
                x2={0}
                y2={isMajor ? -85 : -90}
                stroke="#e5e7eb"
                strokeWidth={isMajor ? 1.2 : 0.6}
              />
              {isMajor ? (
                <text
                  x={0}
                  y={-72}
                  textAnchor="middle"
                  fill="#e5e7eb"
                  fontSize={8}
                  fontFamily={MONO}
                  transform={`rotate(${-deg} 0 -72)`}
                >
                  {deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : deg / 10}
                </text>
              ) : null}
            </g>
          );
        })}
        <g transform={`rotate(${radial})`}>
          <polygon points="0,-80 -4,-60 4,-60" fill="#fde047" />
          <line x1={0} y1={-60} x2={0} y2={60} stroke="#fde047" strokeWidth={1.5} />
        </g>
        <line
          x1={cdiShift}
          y1={-45}
          x2={cdiShift}
          y2={45}
          stroke="#60a5fa"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {[-4, -3, -2, -1, 1, 2, 3, 4].map((d) => (
          <circle key={d} cx={d * (200 * 0.04) / 2} cy={0} r={1.2} fill="#6b7280" />
        ))}
        {toFrom !== "OFF" ? (
          <text
            x={0}
            y={-20}
            textAnchor="middle"
            fill="#4ade80"
            fontSize={10}
            fontWeight={900}
            fontFamily={MONO}
          >
            {toFrom}
          </text>
        ) : null}
      </svg>
      {frequency ? <FrequencyDisplay frequency={frequency} label="VOR" orientation={orientation} /> : null}
    </AbsoluteFill>
  );
};

export const ILSApproach: React.FC<
  OrientedProps & {
    localizerDots?: number;
    glideslopeDots?: number;
    frequency?: string;
  }
> = ({ localizerDots = 0, glideslopeDots = 0, frequency = "109.5", orientation = "portrait" }) => {
  const size = orientation === "portrait" ? 820 : 680;
  const locShift = Math.max(-2.5, Math.min(2.5, localizerDots)) * (size * 0.08);
  const gsShift = Math.max(-2.5, Math.min(2.5, glideslopeDots)) * (size * 0.08);
  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#0a0f1c",
      }}
    >
      <svg width={size} height={size} viewBox="-100 -100 200 200">
        <rect x={-90} y={-90} width={180} height={180} rx={6} fill="#0f172a" stroke="#334155" />
        {[-2, -1, 1, 2].map((d) => (
          <circle key={`h${d}`} cx={d * 25} cy={0} r={2} fill="#6b7280" />
        ))}
        {[-2, -1, 1, 2].map((d) => (
          <circle key={`v${d}`} cx={0} cy={d * 25} r={2} fill="#6b7280" />
        ))}
        <line x1={-80} y1={0} x2={80} y2={0} stroke="#334155" strokeWidth={0.8} />
        <line x1={0} y1={-80} x2={0} y2={80} stroke="#334155" strokeWidth={0.8} />
        <line
          x1={locShift}
          y1={-80}
          x2={locShift}
          y2={80}
          stroke="#fbbf24"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <line
          x1={-80}
          y1={gsShift}
          x2={80}
          y2={gsShift}
          stroke="#60a5fa"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <text x={-75} y={-68} fill="#fbbf24" fontSize={10} fontFamily={MONO} fontWeight={700}>
          LOC
        </text>
        <text x={55} y={-68} fill="#60a5fa" fontSize={10} fontFamily={MONO} fontWeight={700}>
          G/S
        </text>
      </svg>
      <FrequencyDisplay frequency={frequency} label="ILS" orientation={orientation} />
    </AbsoluteFill>
  );
};

export const InstrumentPanel: React.FC<OrientedProps & { highlight?: string }> = ({
  highlight,
  orientation = "portrait",
}) => {
  const gauges = ["ASI", "AI", "ALT", "TC", "HSI", "VSI"];
  const size = orientation === "portrait" ? 220 : 170;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0a0f1c",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, auto)",
          gap: 24,
          padding: 40,
        }}
      >
        {gauges.map((g) => (
          <div
            key={g}
            style={{
              width: size,
              height: size,
              borderRadius: "50%",
              backgroundColor: highlight === g ? "#1e3a5f" : "#0f172a",
              border: `4px solid ${highlight === g ? "#fde047" : "#334155"}`,
              boxShadow: highlight === g ? "0 0 28px rgba(253, 224, 71, 0.5)" : "none",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              color: highlight === g ? "#fde047" : "#94a3b8",
              fontFamily: MONO,
              fontWeight: 900,
              fontSize: 44,
            }}
          >
            {g}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const FlightPath: React.FC<
  OrientedProps & { path?: Array<[number, number]>; label?: string }
> = ({ path = [[10, 80], [30, 60], [55, 50], [80, 20]], label, orientation = "portrait" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateRight: "clamp",
  });
  const visibleCount = Math.max(2, Math.ceil(path.length * progress));
  const visible = path.slice(0, visibleCount);
  const points = visible.map(([x, y]) => `${x},${y}`).join(" ");

  const size = orientation === "portrait" ? 900 : 720;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0a0f1c",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <svg width={size} height={size} viewBox="0 0 100 100">
        <rect x={0} y={0} width={100} height={100} fill="#0f172a" />
        {Array.from({ length: 10 }).map((_, i) => (
          <line
            key={`h${i}`}
            x1={0}
            y1={i * 10}
            x2={100}
            y2={i * 10}
            stroke="#1e293b"
            strokeWidth={0.2}
          />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <line
            key={`v${i}`}
            x1={i * 10}
            y1={0}
            x2={i * 10}
            y2={100}
            stroke="#1e293b"
            strokeWidth={0.2}
          />
        ))}
        <polyline
          points={points}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={0.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {visible.length > 0 ? (
          <circle
            cx={visible[visible.length - 1]?.[0] ?? 0}
            cy={visible[visible.length - 1]?.[1] ?? 0}
            r={1.5}
            fill="#38bdf8"
          />
        ) : null}
      </svg>
      {label ? (
        <div
          style={{
            position: "absolute",
            top: 60,
            left: 60,
            color: "#e2e8f0",
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: orientation === "portrait" ? 52 : 40,
          }}
        >
          {label}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const ATCRadioWave: React.FC<
  OrientedProps & { frequency?: string; callsign?: string }
> = ({ frequency = "121.5", callsign = "", orientation = "portrait" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const rings = [0, 0.5, 1.0, 1.5];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#050810",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <svg width={800} height={800} viewBox="-100 -100 200 200">
        {rings.map((offset) => {
          const phase = (t - offset) % 2;
          const radius = phase < 0 ? 0 : phase * 45;
          const opacity = phase < 0 ? 0 : Math.max(0, 1 - phase / 2);
          return (
            <circle
              key={offset}
              cx={0}
              cy={0}
              r={radius}
              fill="none"
              stroke="#4ade80"
              strokeWidth={1.2}
              opacity={opacity}
            />
          );
        })}
        <circle cx={0} cy={0} r={6} fill="#4ade80" />
      </svg>
      <div
        style={{
          position: "absolute",
          bottom: 140,
          color: "#4ade80",
          fontFamily: MONO,
          fontWeight: 900,
          fontSize: orientation === "portrait" ? 80 : 60,
          textShadow: "0 0 24px rgba(74, 222, 128, 0.5)",
        }}
      >
        {frequency}
      </div>
      {callsign ? (
        <div
          style={{
            position: "absolute",
            bottom: 80,
            color: "#cbd5e1",
            fontFamily: MONO,
            fontSize: 36,
          }}
        >
          {callsign}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const WeatherOverlay: React.FC<
  OrientedProps & { station?: string; metar?: string }
> = ({ station = "KBOS", metar = "", orientation = "portrait" }) => (
  <AbsoluteFill
    style={{
      backgroundColor: "#050810",
      justifyContent: "center",
      alignItems: "center",
      padding: 80,
    }}
  >
    <div
      style={{
        fontFamily: MONO,
        color: "#7dd3fc",
        fontSize: orientation === "portrait" ? 40 : 32,
      }}
    >
      METAR
    </div>
    <div
      style={{
        fontFamily: MONO,
        fontWeight: 900,
        color: "#fff",
        fontSize: orientation === "portrait" ? 120 : 88,
        letterSpacing: "0.08em",
      }}
    >
      {station}
    </div>
    <div
      style={{
        marginTop: 32,
        fontFamily: MONO,
        color: "#cbd5e1",
        fontSize: orientation === "portrait" ? 40 : 28,
        textAlign: "center",
        maxWidth: "90%",
        lineHeight: 1.4,
      }}
    >
      {metar}
    </div>
  </AbsoluteFill>
);

export const CheckrideCountdown: React.FC<OrientedProps & { days?: number }> = ({
  days = 30,
  orientation = "portrait",
}) => (
  <AbsoluteFill
    style={{
      backgroundColor: "#050810",
      justifyContent: "center",
      alignItems: "center",
    }}
  >
    <div
      style={{
        fontFamily: MONO,
        color: "#fbbf24",
        fontSize: orientation === "portrait" ? 44 : 36,
        letterSpacing: "0.3em",
      }}
    >
      CHECKRIDE
    </div>
    <div
      style={{
        fontFamily: SANS,
        fontWeight: 900,
        color: "#fff",
        fontSize: orientation === "portrait" ? 360 : 260,
        lineHeight: 0.9,
      }}
    >
      {days}
    </div>
    <div
      style={{
        fontFamily: SANS,
        color: "#94a3b8",
        fontSize: orientation === "portrait" ? 48 : 36,
        textTransform: "uppercase",
        letterSpacing: "0.2em",
      }}
    >
      Days
    </div>
  </AbsoluteFill>
);
