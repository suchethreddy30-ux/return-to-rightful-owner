import { Link } from "@tanstack/react-router";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export function SiteHeader({ showSignIn = true }: { showSignIn?: boolean }) {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/" aria-label="FindBack home">
          <Logo />
        </Link>
        {showSignIn ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
