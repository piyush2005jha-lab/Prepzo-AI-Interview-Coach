import { Maximize2, Settings, Video, VideoOff, RefreshCw } from "lucide-react";

const DEFAULT_METRICS = [
  { emoji: "👁", label: "Eye Contact", value: 0, isAvailable: false, note: "Camera-facing gaze proxy" },
  { emoji: "💪", label: "Confidence", value: 0, isAvailable: false, note: "Presentation presence proxy" },
  { emoji: "🎯", label: "Attention", value: 0, isAvailable: false, note: "Visual attention proxy" },
  { emoji: "🪑", label: "Posture", value: 0, isAvailable: false, note: "Shoulder alignment" },
  { emoji: "📷", label: "Face Visibility", value: 0, isAvailable: false, note: "Face detection confidence" },
];

const DEFAULT_FEEDBACK = [
  {
    type: "warn",
    text: "Camera is idle. Click 'Start Camera' to enable visual analysis.",
  },
];

export default function CameraAnalysis({
  videoRef,
  isCameraActive = false,
  hasPermission = null,
  permissionError = null,
  isModelLoading = false,
  faceDetected = false,
  metrics = DEFAULT_METRICS,
  feedback = DEFAULT_FEEDBACK,
  onStartCamera,
  onStopCamera,
  onExpand,
  onSettings,
}) {
  return (
    <div className="iv-camera-module">
      <div className="iv-label">AI Camera Analysis</div>

      <div className="iv-camera-panel">
        {/* Camera Preview Container */}
        <div className="iv-camera-preview">
          {/* Real video stream element */}
          <video
            ref={videoRef}
            className="iv-camera-video"
            autoPlay
            playsInline
            muted
            style={{ display: isCameraActive ? "block" : "none" }}
          />

          {/* Badges */}
          <div className="iv-cam-badge-row">
            <div className={`iv-cam-live ${isCameraActive ? "" : "idle"}`}>
              <span className="dot" />
              {isCameraActive ? (faceDetected ? "LIVE" : "SEARCHING") : "IDLE"}
            </div>

            <div className="iv-cam-vision-badge">
              {isModelLoading ? "Loading..." : "AI Vision"}
            </div>
          </div>

          {/* Idle / Error State overlay when camera is not running */}
          {!isCameraActive && (
            <div className="iv-cam-idle-content">
              {permissionError ? (
                <div className="iv-cam-error-box">
                  <p>{permissionError}</p>
                  <button
                    type="button"
                    className="iv-cam-start-btn"
                    onClick={onStartCamera}
                    style={{ margin: "4px auto 0" }}
                  >
                    <RefreshCw size={10} /> Retry Camera
                  </button>
                </div>
              ) : (
                <>
                  <div className="iv-cam-face-icon">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <path d="M23 19v-3a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                      <path d="M1 19v-3a4 4 0 013-3.87M12.5 3a4 4 0 110 8 4 4 0 010-8z" />
                    </svg>
                  </div>
                  <button
                    type="button"
                    className="iv-cam-start-btn"
                    onClick={onStartCamera}
                  >
                    <Video size={11} /> Start Camera
                  </button>
                </>
              )}
            </div>
          )}

          {/* Camera Controls */}
          <div className="iv-cam-controls">
            {isCameraActive && (
              <button
                type="button"
                className="iv-cam-icon-btn"
                title="Stop Camera"
                onClick={onStopCamera}
                style={{ color: "#ff8573" }}
              >
                <VideoOff size={11} />
              </button>
            )}

            <button
              type="button"
              className="iv-cam-icon-btn"
              title="Expand"
              onClick={onExpand}
            >
              <Maximize2 size={11} />
            </button>

            <button
              type="button"
              className="iv-cam-icon-btn"
              title="Camera settings"
              onClick={onSettings}
            >
              <Settings size={11} />
            </button>
          </div>
        </div>

        {/* Metrics List */}
        <div className="iv-cam-metrics">
          {metrics.map((metric) => {
            const isAvail = metric.isAvailable !== false && isCameraActive;
            const value = isAvail ? Math.min(100, Math.max(0, metric.value)) : 0;

            return (
              <div key={metric.label} className="iv-cam-metric-row" title={metric.note || metric.label}>
                <div className="iv-cam-metric-top">
                  <div className="iv-cam-metric-name">
                    {metric.emoji} {metric.label}
                    {isAvail && <span className="iv-cam-metric-live" />}
                  </div>

                  <div className="iv-cam-metric-pct" style={{ opacity: isAvail ? 1 : 0.4 }}>
                    {isAvail ? `${value}%` : "—"}
                  </div>
                </div>

                <div className="iv-cam-metric-bar">
                  <i
                    style={{
                      width: `${value}%`,
                      opacity: isAvail ? 1 : 0.2,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* AI Vision Feedback */}
        <div className="iv-cam-feedback">
          <div className="iv-cam-feedback-title">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M12 2L14 9L21 11L14 13L12 20L10 13L3 11L10 9L12 2Z" />
            </svg>
            AI Vision Feedback
          </div>

          {feedback.map((item, index) => (
            <div key={index} className={`iv-cam-feedback-line ${item.type}`}>
              <span className="fdot" />
              {item.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
