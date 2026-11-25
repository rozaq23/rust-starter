import { LogOut, ShieldCheck, UserCog, UserRound } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { useLogout } from "@/hooks/use-logout";
import { APP_PATHS } from "@/config/app-paths";

export function UserNav() {
    const { user } = useAuth();
    const avatarUrl = useAvatarUrl();
    const handleLogout = useLogout();

    if (!user) return null;

    const initials = (user.name || user.email).slice(0, 2).toUpperCase();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                        {avatarUrl && <AvatarImage src={avatarUrl} alt="Avatar" />}
                        <AvatarFallback>{initials}</AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{user.name}</p>
                        <p className="text-xs leading-none text-muted-foreground">{user.email}</p>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* Mobile only: `/account` holds the full menu after losing its bottom-bar anchor. */}
                <DropdownMenuItem asChild className="md:hidden">
                    <Link to={APP_PATHS.ACCOUNT}>
                        <UserRound className="mr-2 h-4 w-4" />
                        <span>Saya</span>
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link to={APP_PATHS.SETTINGS_PROFILE}>
                        <UserCog className="mr-2 h-4 w-4" />
                        <span>Profil</span>
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link to={APP_PATHS.SETTINGS_SECURITY}>
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        <span>Keamanan</span>
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Log out</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
