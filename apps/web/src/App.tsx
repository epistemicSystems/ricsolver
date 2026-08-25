import { Navigate, Route, Routes } from "react-router-dom";
import { EntryScreen } from "./screens/Entry";
import { ResolvingScreen } from "./screens/Resolving";
import { ResolvedScreen } from "./screens/Resolved";

/** One route per screen (TDD §6). The router is supplied by main.tsx (browser) or the tests (memory). */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<EntryScreen />} />
      <Route path="/session/:sessionId" element={<ResolvingScreen />} />
      <Route path="/session/:sessionId/packet" element={<ResolvedScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
