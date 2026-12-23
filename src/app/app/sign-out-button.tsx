import { logoutAction } from "@/app/actions/auth";
import { IconLogout } from "@/components/icons";
import { Button } from "@/components/ui/button";

export function SignOutButton({
  variant = "outline",
  className,
}: {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  className?: string;
}) {
  return (
    <form action={logoutAction} className={className}>
      <Button variant={variant} type="submit" className="w-full" title="Sign out">
        <IconLogout className="h-4 w-4 shrink-0" />
        <span className="lg:collapsed:hidden">Sign out</span>
      </Button>
    </form>
  );
}
