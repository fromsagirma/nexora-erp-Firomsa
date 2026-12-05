import { Link, useNavigate } from "react-router";
import { LogIn, LogOut, Shield, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authAdapter } from "@/features/auth/auth.adapter";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { useAuthStore } from "@/features/auth/auth.store";

function UserMenu() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const logoutLocal = useAuthStore((state) => state.logoutLocal);

  const isAuthenticated = status === AUTH_STATUS.AUTHENTICATED && Boolean(user);

  const handleLogout = async () => {
    await authAdapter.logout(refreshToken);
    logoutLocal();
    navigate("/login", { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          aria-label="Account menu"
        >
          <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="hidden max-w-[140px] truncate sm:inline">
            {isAuthenticated ? user.fullName || user.email : "Account"}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium leading-none text-foreground">
                {isAuthenticated ? user.fullName : "Not signed in"}
              </p>
              {isAuthenticated && user.role ? (
                <Badge variant="secondary" className="shrink-0 text-[11px]">
                  {user.role}
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-xs leading-none text-muted-foreground">
              {isAuthenticated ? user.email : "Sign in to start a session"}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!isAuthenticated ? (
          <DropdownMenuItem asChild>
            <Link to="/login" className="cursor-pointer">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </Link>
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem disabled className="text-xs text-muted-foreground">
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Local sign-out (no server revocation)</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              className="cursor-pointer text-destructive focus:text-destructive"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { UserMenu };
