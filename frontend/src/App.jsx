import WhimLogo from "./components/WhimLogo.jsx";

export function App() {
  return (
    <div className="min-h-screen bg-midnight text-cloud flex flex-col items-center justify-center px-6">
      <div className="animate-fade-slide-up flex flex-col items-center gap-4 text-center">
        <WhimLogo variant="full" />
        <p className="font-display text-lg text-cloud/80">
          No plans? No problem.
        </p>
      </div>
    </div>
  );
}

export default App;
