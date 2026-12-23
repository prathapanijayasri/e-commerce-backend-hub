import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center bg-background px-4 focus:outline-none"
    >
      <div className="surface-card p-8 text-center max-w-md w-full space-y-3">
        <h1 className="font-serif text-4xl font-semibold text-foreground">404</h1>
        <p className="text-base text-muted-foreground">Oops! Page not found.</p>
        <a
          href="/"
          className="inline-block px-5 py-2 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Return to Home
        </a>
      </div>
    </main>
  );
};

export default NotFound;
