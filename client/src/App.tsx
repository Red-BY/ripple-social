import { Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Placeholder />} />
    </Routes>
  );
}

function Placeholder() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-semibold">Ripple</h1>
      <Button asChild variant="outline">
        <a href="/api/health">API health</a>
      </Button>
    </main>
  );
}
