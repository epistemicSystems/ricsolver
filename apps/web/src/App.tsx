import { Navigate, Route, Routes } from "react-router-dom";
import { BenchScreen } from "./screens/Bench";
import { ReviewIndex, ReviewRoute } from "./screens/Review";

/**
 * The routes are kept (TDD §6), but every one of them renders the same bench frame: which state the
 * bench shows is derived from the session's evidence, so the frame never remounts between states.
 * /review/<family> is the curation tool (plan Sprint 2.3), not a bench state.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<BenchScreen />} />
      <Route path="/session/:sessionId" element={<BenchScreen />} />
      <Route path="/session/:sessionId/packet" element={<BenchScreen packetRoute />} />
      <Route path="/review" element={<ReviewIndex />} />
      <Route path="/review/:familyId" element={<ReviewRoute />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
